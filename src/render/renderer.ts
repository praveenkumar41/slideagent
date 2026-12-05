/**
 * Headless Chromium renderer. One browser is shared per process and closed
 * after a minute idle. Screenshots are taken per slide element at device scale
 * 1, so a 9:16 slide is exactly 1080×1920 pixels.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import type { Browser, Page } from "playwright";
import { canvasSize, type ProjectDoc } from "@/core/schema";
import { areaDir } from "@/core/paths";
import { slidesHtml } from "./html";
import { fitAllText, type FitReport } from "./fit";

let browserPromise: Promise<Browser> | null = null;
let idleTimer: NodeJS.Timeout | null = null;
let active = 0;

async function getBrowser(): Promise<Browser> {
  if (idleTimer) clearTimeout(idleTimer);
  if (!browserPromise) {
    browserPromise = import("playwright").then(({ chromium }) => chromium.launch({ args: ["--font-render-hinting=none", "--disable-lcd-text"] }));
    browserPromise.catch(() => (browserPromise = null));
  }
  return browserPromise;
}

function scheduleClose() {
  if (idleTimer) clearTimeout(idleTimer);
  idleTimer = setTimeout(async () => {
    if (active > 0 || !browserPromise) return;
    const b = await browserPromise.catch(() => null);
    browserPromise = null;
    await b?.close().catch(() => {});
  }, 60_000);
  idleTimer.unref?.();
}

export async function closeRenderer() {
  if (idleTimer) clearTimeout(idleTimer);
  const b = await browserPromise?.catch(() => null);
  browserPromise = null;
  await b?.close().catch(() => {});
}

async function withPage<T>(viewport: { width: number; height: number }, html: string, fn: (page: Page) => Promise<T>): Promise<T> {
  active++;
  const browser = await getBrowser();
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, javaScriptEnabled: true, offline: true });
  const tmp = path.join(areaDir("tmp"), `render-${crypto.randomUUID()}.html`);
  try {
    fs.writeFileSync(tmp, html);
    const page = await ctx.newPage();
    await page.goto(pathToFileURL(tmp).href, { waitUntil: "load" });
    // esbuild/tsx (keepNames) wraps functions with __name(); fitAllText is serialised into the page, so shim it.
    await page.evaluate("globalThis.__name = globalThis.__name || ((f) => f)");
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(Array.from(document.images).map((img) => (img.complete ? null : img.decode().catch(() => null))));
    });
    return await fn(page);
  } finally {
    fs.rmSync(tmp, { force: true });
    await ctx.close().catch(() => {});
    active--;
    scheduleClose();
  }
}

export interface RenderedSlide { index: number; slideId: string; purpose: string; buffer: Buffer; width: number; height: number }
export interface RenderResult { slides: RenderedSlide[]; fit: FitReport[] }

export async function renderSlides(doc: ProjectDoc, opts: { format?: "png" | "jpeg"; quality?: number; indexes?: number[] } = {}): Promise<RenderResult> {
  const { width, height } = canvasSize(doc.aspect);
  const indexes = opts.indexes ?? doc.slides.map((_, i) => i);
  const slides = indexes.map((i) => doc.slides[i]).filter(Boolean);
  if (!slides.length) throw new Error("Nothing to render: the project has no slides.");
  return withPage({ width, height }, slidesHtml(doc, slides, { layout: "stack" }), async (page) => {
    const fit = await page.evaluate(fitAllText, undefined);
    const out: RenderedSlide[] = [];
    for (const [k, s] of slides.entries()) {
      const buffer = await page.locator(`[data-slide="${s.id}"]`).screenshot({
        type: opts.format ?? "png",
        quality: opts.format === "jpeg" ? (opts.quality ?? 92) : undefined,
        animations: "disabled",
      });
      out.push({ index: indexes[k], slideId: s.id, purpose: s.purpose, buffer, width, height });
    }
    return { slides: out, fit };
  });
}

/** One image showing every slide small, for agents to review a whole deck at a glance. */
export async function renderContactSheet(doc: ProjectDoc, opts: { indexes?: number[]; cellWidth?: number } = {}): Promise<{ buffer: Buffer; fit: FitReport[] }> {
  const indexes = opts.indexes ?? doc.slides.map((_, i) => i);
  const slides = indexes.map((i) => doc.slides[i]).filter(Boolean);
  if (!slides.length) throw new Error("Nothing to render: the project has no slides.");
  const cols = Math.min(5, slides.length);
  const cellWidth = opts.cellWidth ?? (slides.length <= 2 ? 420 : 300);
  return withPage({ width: 1600, height: 1200 }, slidesHtml(doc, slides, { layout: "sheet", columns: cols, cellWidth }), async (page) => {
    const fit = await page.evaluate(fitAllText, undefined);
    const buffer = await page.locator(".sheet").screenshot({ type: "png" });
    return { buffer, fit };
  });
}

/** Human-readable layout problems an agent should fix. */
export function fitWarnings(doc: ProjectDoc, fit: FitReport[]): string[] {
  const warnings: string[] = [];
  for (const r of fit) {
    const si = doc.slides.findIndex((s) => s.id === r.slideId);
    if (si < 0) continue;
    const label = `slide ${si + 1}, element "${r.elementId}"`;
    if (r.overflow) warnings.push(`${label}: text overflows its box even at ${r.fontSize}px. Shorten the text or enlarge the box.`);
    else if (r.fontSize < r.maxFontSize * 0.7) warnings.push(`${label}: text was shrunk from ${r.maxFontSize}px to ${r.fontSize}px to fit; consider fewer words.`);
  }
  return warnings;
}
