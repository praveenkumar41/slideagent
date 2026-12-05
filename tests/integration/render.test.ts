import { afterAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { setupTempDataDir, pngSize } from "../helpers";

setupTempDataDir("render");
const repo = await import("@/core/repo");
const { exportById } = await import("@/core/render-service");
const { closeRenderer } = await import("@/render/renderer");
const { BUILTIN_TEMPLATES } = await import("@/core/templates/builtin");
const { buildDoc } = await import("@/core/templates/engine");
const { parseProjectDoc } = await import("@/core/schema");
afterAll(() => closeRenderer());

const brand = { displayName: "Sprig", handle: "@sprig.demo" };

describe("export", () => {
  it("renders every slide at 1080×1920 with deterministic names, a ZIP and the caption", async () => {
    const t = BUILTIN_TEMPLATES.find((x) => x.id === "listicle")!;
    const p = repo.createProject({ doc: { ...buildDoc({ template: t, title: "Snooze facts", slides: t.sample, brand }), caption: "save this" } });
    const r = await exportById(p.id, { format: "png" });
    expect(r.files.map((f) => path.basename(f))).toEqual(["01-hook.png", "02-insight.png", "03-insight.png", "04-cta.png"]);
    for (const f of r.files) expect(pngSize(fs.readFileSync(f))).toEqual({ width: 1080, height: 1920 });
    expect(fs.existsSync(r.zipPath!)).toBe(true);
    expect(fs.readFileSync(path.join(r.dir, "caption.txt"), "utf8").trim()).toBe("save this");
    expect(r.warnings).toEqual([]);
    expect(repo.getProject(p.id).status).toBe("exported");
  });

  it("exports 4:5 at 1080×1350, JPEG and single slides", async () => {
    const doc = parseProjectDoc({ title: "Square-ish", aspect: "4:5", slides: [{ id: "a", purpose: "hook", background: "#123456", elements: [] }, { id: "b", purpose: "cta", elements: [] }] });
    const p = repo.createProject({ doc });
    const r = await exportById(p.id, { format: "png", slides: [2], zip: false });
    expect(r.files.map((f) => path.basename(f))).toEqual(["02-cta.png"]);
    expect(pngSize(fs.readFileSync(r.files[0]))).toEqual({ width: 1080, height: 1350 });
    const j = await exportById(p.id, { format: "jpeg", zip: false });
    expect(j.files[0].endsWith(".jpg")).toBe(true);
    expect(fs.readFileSync(j.files[0]).subarray(0, 2).toString("hex")).toBe("ffd8");
  });

  it("warns when text can't fit its box", async () => {
    const doc = parseProjectDoc({ title: "Overflow", slides: [{ id: "a", purpose: "hook", elements: [{ id: "t", type: "text", x: 0, y: 0, w: 300, h: 60, fontSize: 80, minFontSize: 40, text: "this is far too much text for a tiny box ".repeat(4) }] }] });
    const p = repo.createProject({ doc });
    const r = await exportById(p.id, { zip: false });
    expect(r.warnings.join(" ")).toMatch(/overflows/);
  });

  it("refuses to export an empty project", async () => {
    const p = repo.createProject({ doc: parseProjectDoc({ title: "Empty", slides: [] }) });
    await expect(exportById(p.id, {})).rejects.toThrow(/no slides/);
  });
});
