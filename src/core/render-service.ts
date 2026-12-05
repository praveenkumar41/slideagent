/**
 * Rendering services (Playwright + react-dom/server). Imported by the MCP
 * server and the render worker only; the Next.js app reaches these through
 * `src/server/render-client.ts`, which runs them in a child process.
 */
import * as repo from "./repo";
import { exportProject, type ExportFormat } from "./exporter";
import { renderContactSheet, renderSlides, fitWarnings } from "@/render/renderer";


export async function previewProject(projectId: string, slides?: number[]) {
  const p = repo.getProject(projectId);
  const indexes = slides?.map((n) => n - 1);
  const sheet = await renderContactSheet(p.doc, { indexes });
  return { buffer: sheet.buffer, warnings: fitWarnings(p.doc, sheet.fit), project: p };
}

export async function renderSingleSlide(projectId: string, slideNumber: number, format: ExportFormat = "png") {
  const p = repo.getProject(projectId);
  if (slideNumber < 1 || slideNumber > p.doc.slides.length) throw new Error(`Slide ${slideNumber} doesn't exist (project has ${p.doc.slides.length}).`);
  const r = await renderSlides(p.doc, { format, indexes: [slideNumber - 1] });
  return { slide: r.slides[0], warnings: fitWarnings(p.doc, r.fit) };
}

export async function exportById(projectId: string, opts: { format?: ExportFormat; zip?: boolean; slides?: number[] } = {}) {
  const p = repo.getProject(projectId);
  if (!p.doc.slides.length) throw new Error("This project has no slides to export.");
  const brand = repo.getBrand(p.brandId);
  return exportProject(p.id, p.doc, { brandSlug: brand.profile.persona.displayName || brand.name, format: opts.format, zip: opts.zip, indexes: opts.slides?.map((n) => n - 1) });
}

