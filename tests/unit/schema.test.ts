import { describe, expect, it } from "vitest";
import { ElementSchema, parseProjectDoc, safeParseProjectDoc, ColorSchema, canvasSize } from "@/core/schema";

const slide = (elements: unknown[] = [], id = "s1") => ({ id, purpose: "hook", elements });
const text = (id: string, extra: Record<string, unknown> = {}) => ({ id, type: "text", x: 0, y: 0, w: 100, h: 100, text: "hi", ...extra });

describe("project schema", () => {
  it("fills defaults for a minimal document", () => {
    const doc = parseProjectDoc({ title: "t", slides: [slide([text("a")])] });
    expect(doc.aspect).toBe("9:16");
    expect(doc.designSystem.headingFont).toBe("inter");
    const el = doc.slides[0].elements[0];
    expect(el.type === "text" && el.fit).toBe("shrink");
    expect(doc.hookOptions).toEqual([]);
  });

  it("rejects duplicate slide and element ids", () => {
    expect(safeParseProjectDoc({ title: "t", slides: [slide([], "x"), slide([], "x")] }).ok).toBe(false);
    expect(safeParseProjectDoc({ title: "t", slides: [slide([text("a"), text("a")])] }).ok).toBe(false);
  });

  it("refuses CSS injection through colors", () => {
    expect(ColorSchema.safeParse("#fff").success).toBe(true);
    expect(ColorSchema.safeParse("rgba(0,0,0,0.5)").success).toBe(true);
    expect(ColorSchema.safeParse("red; background:url(http://x)").success).toBe(false);
    expect(ColorSchema.safeParse("expression(alert(1))").success).toBe(false);
  });

  it("only accepts stored assets as image sources", () => {
    const base = { id: "i", type: "image", x: 0, y: 0, w: 10, h: 10 };
    expect(ElementSchema.safeParse({ ...base, src: "https://evil.example/x.png" }).success).toBe(false);
    expect(ElementSchema.safeParse({ ...base, src: "file:///etc/passwd" }).success).toBe(false);
    expect(ElementSchema.safeParse({ ...base, src: "asset:123e4567-e89b-12d3-a456-426614174000" }).success).toBe(true);
  });

  it("rejects unknown element types and fonts with readable errors", () => {
    const r = safeParseProjectDoc({ title: "t", slides: [slide([{ ...text("a"), fontFamily: "Comic Sans" }])] });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(/fontFamily/);
    expect(ElementSchema.safeParse({ id: "z", type: "video", x: 0, y: 0, w: 1, h: 1 }).success).toBe(false);
  });

  it("knows the export sizes per aspect", () => {
    expect(canvasSize("9:16")).toEqual({ width: 1080, height: 1920 });
    expect(canvasSize("4:5")).toEqual({ width: 1080, height: 1350 });
  });
});
