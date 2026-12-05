import { describe, expect, it } from "vitest";
import * as ops from "@/core/ops";
import { parseProjectDoc } from "@/core/schema";

const doc = () =>
  parseProjectDoc({
    title: "t",
    slides: [
      { id: "a", purpose: "hook", elements: [{ id: "t1", role: "title", type: "text", x: 0, y: 0, w: 100, h: 100, text: "Hook", fontSize: 80, color: "#ffffff" }] },
      { id: "b", purpose: "body", elements: [{ id: "t2", role: "title", type: "text", x: 0, y: 0, w: 100, h: 100, text: "Body", fontSize: 40 }] },
      { id: "c", purpose: "cta", elements: [] },
    ],
  });

describe("slide operations", () => {
  it("resolves slides by 1-based position or id with helpful errors", () => {
    expect(ops.getSlide(doc(), 2).id).toBe("b");
    expect(ops.getSlide(doc(), "c").id).toBe("c");
    expect(() => ops.getSlide(doc(), 9)).toThrow(/doesn't exist/);
    expect(() => ops.getSlide(doc(), "nope")).toThrow(/No slide/);
  });

  it("adds, duplicates, moves and deletes", () => {
    let d = ops.addSlide(doc(), { purpose: "insight" }, 1).doc;
    expect(d.slides.map((s) => s.purpose)).toEqual(["hook", "insight", "body", "cta"]);
    const dup = ops.duplicateSlide(d, "a");
    expect(dup.doc.slides[1].elements[0].id).toBe("t1");
    expect(dup.slide.id).not.toBe("a");
    d = ops.moveSlide(dup.doc, "c", 1);
    expect(d.slides[0].id).toBe("c");
    d = ops.deleteSlide(d, "c");
    expect(d.slides.find((s) => s.id === "c")).toBeUndefined();
  });

  it("patches elements without changing their type", () => {
    const d = ops.updateElement(doc(), 1, "title", { fontSize: 96 });
    const el = d.slides[0].elements[0];
    expect(el.type === "text" && el.fontSize).toBe(96);
    expect(() => ops.updateElement(doc(), 1, "t1", { type: "shape" })).toThrow(/Can't change element type/);
    expect(() => ops.updateElement(doc(), 1, "t1", { color: "red;}" })).toThrow();
  });

  it("orders layers", () => {
    let d = ops.addElement(doc(), 1, { type: "shape", x: 0, y: 0, w: 10, h: 10 }).doc;
    const shapeId = d.slides[0].elements[1].id;
    d = ops.reorderElement(d, 1, shapeId, "back");
    expect(d.slides[0].elements[0].id).toBe(shapeId);
  });

  it("copies text style by role and bulk-scales headings", () => {
    let d = ops.copySlideStyle(doc(), 1, 2);
    const t2 = d.slides[1].elements[0];
    expect(t2.type === "text" && t2.color).toBe("#ffffff");
    expect(t2.type === "text" && t2.text).toBe("Body");
    const r = ops.updateElementsWhere(doc(), { role: "title" }, {}, 1.5);
    expect(r.count).toBe(2);
    d = r.doc;
    const a = d.slides[0].elements[0];
    expect(a.type === "text" && a.fontSize).toBe(120);
  });
});
