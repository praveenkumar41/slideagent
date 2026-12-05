import fs from "node:fs";
import path from "node:path";
import { zipSync } from "fflate";
import type { ProjectDoc } from "./schema";
import { slugify } from "./text";
import { areaDir, safeJoin } from "./paths";
import { renderSlides, fitWarnings } from "@/render/renderer";
import { recordExport } from "./repo";

export type ExportFormat = "png" | "jpeg";

function localDate(d = new Date()) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Deterministic folder name: <brand>-<title>-<YYYY-MM-DD> */
export function exportFolderName(brandSlug: string, title: string, date = new Date()): string {
  return `${slugify(brandSlug, 20)}-${slugify(title, 48)}-${localDate(date)}`;
}

/** Deterministic file name: 01-hook.png */
export function slideFileName(index: number, purpose: string, ext: "png" | "jpg"): string {
  return `${String(index + 1).padStart(2, "0")}-${slugify(purpose, 24)}.${ext}`;
}

function uniqueDir(base: string): string {
  let name = base;
  for (let n = 2; fs.existsSync(safeJoin("exports", name)); n++) name = `${base}-${n}`;
  return name;
}

export interface ExportResult { exportId: string; dir: string; zipPath: string | null; files: string[]; warnings: string[] }

export async function exportProject(
  projectId: string,
  doc: ProjectDoc,
  opts: { brandSlug: string; format?: ExportFormat; zip?: boolean; indexes?: number[]; quality?: number },
): Promise<ExportResult> {
  const format = opts.format ?? "png";
  const ext = format === "jpeg" ? "jpg" : "png";
  const { slides, fit } = await renderSlides(doc, { format, quality: opts.quality, indexes: opts.indexes });
  areaDir("exports");
  const folder = uniqueDir(exportFolderName(opts.brandSlug, doc.title));
  const dir = safeJoin("exports", folder);
  fs.mkdirSync(dir, { recursive: true });
  const files: string[] = [];
  const zipEntries: Record<string, Uint8Array> = {};
  for (const s of slides) {
    const name = slideFileName(s.index, s.purpose, ext);
    fs.writeFileSync(path.join(dir, name), s.buffer);
    files.push(path.join(dir, name));
    zipEntries[`${folder}/${name}`] = s.buffer;
  }
  if (doc.caption.trim()) {
    fs.writeFileSync(path.join(dir, "caption.txt"), doc.caption.trim() + "\n");
    zipEntries[`${folder}/caption.txt`] = new TextEncoder().encode(doc.caption.trim() + "\n");
  }
  let zipPath: string | null = null;
  if (opts.zip !== false) {
    zipPath = safeJoin("exports", `${folder}.zip`);
    fs.writeFileSync(zipPath, zipSync(zipEntries, { level: 0 }));
  }
  const exportId = recordExport({ projectId, format, dir, zipPath, files });
  return { exportId, dir, zipPath, files, warnings: fitWarnings(doc, fit) };
}
