/**
 * Builds a standalone HTML document for a set of slides. Used by the exporter
 * and by contact-sheet previews for agents. Assets and fonts are referenced as
 * file:// URLs so rendering never touches the network.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { FONTS } from "@/core/fonts";
import { canvasSize, type ProjectDoc, type Slide } from "@/core/schema";
import { projectRoot } from "@/core/paths";
import { assetPath, findAsset } from "@/core/repo";
import { SlideView, type AssetResolver } from "./SlideView";

let fontCss: string | null = null;

export function localFontCss(): string {
  if (fontCss) return fontCss;
  const parts: string[] = [];
  for (const f of FONTS) {
    for (const rel of f.cssFiles) {
      const file = path.join(projectRoot(), "node_modules", rel);
      const dir = path.dirname(file);
      const css = fs.readFileSync(file, "utf8").replace(/url\((['"]?)\.\/([^)'"]+)\1\)/g, (_m, _q, p) => `url("${pathToFileURL(path.join(dir, p)).href}")`);
      parts.push(css);
    }
  }
  fontCss = parts.join("\n");
  return fontCss;
}

export const fileAssetResolver: AssetResolver = (id) => {
  const a = findAsset(id);
  if (!a) return null;
  const p = assetPath(a);
  return fs.existsSync(p) ? pathToFileURL(p).href : null;
};

const BASE_CSS = `
*,*::before,*::after{box-sizing:border-box}
html,body{margin:0;padding:0;background:transparent}
[data-slide] p{margin:0}
`;

export function slidesHtml(doc: ProjectDoc, slides: Slide[], opts: { layout: "stack" | "sheet"; columns?: number; cellWidth?: number } = { layout: "stack" }): string {
  const { width, height } = canvasSize(doc.aspect);
  let body: string;
  if (opts.layout === "stack") {
    body = slides
      .map((s) => `<div class="slot" style="width:${width}px;height:${height}px">${renderToStaticMarkup(<SlideView slide={s} width={width} height={height} resolveAsset={fileAssetResolver} />)}</div>`)
      .join("");
  } else {
    const cellW = opts.cellWidth ?? 270;
    const scale = cellW / width;
    const cellH = Math.round(height * scale);
    const cols = opts.columns ?? Math.min(5, slides.length);
    body = `<div class="sheet" style="display:grid;grid-template-columns:repeat(${cols},${cellW}px);gap:28px 16px;padding:20px;background:#18181b;width:max-content">${slides
      .map(
        (s, i) =>
          `<div><div style="font:600 15px system-ui;color:#e4e4e7;margin-bottom:6px">${i + 1}. ${escapeHtml(s.purpose)}</div><div style="width:${cellW}px;height:${cellH}px;overflow:hidden;border-radius:6px"><div style="transform:scale(${scale});transform-origin:0 0;width:${width}px;height:${height}px">${renderToStaticMarkup(
            <SlideView slide={s} width={width} height={height} resolveAsset={fileAssetResolver} />,
          )}</div></div></div>`,
      )
      .join("")}</div>`;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>${localFontCss()}${BASE_CSS}</style></head><body>${body}</body></html>`;
}

function escapeHtml(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
