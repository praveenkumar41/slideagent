import { describe, expect, it } from "vitest";
import { BUILTIN_TEMPLATES } from "@/core/templates/builtin";
import { applyTemplateToDoc, buildDoc, extractContent, templateFromDoc, pickLayout } from "@/core/templates/engine";
import { safeParseProjectDoc } from "@/core/schema";

const brand = { displayName: "Sprig", handle: "@sprig.demo" };

describe("built-in templates", () => {
  it("ships at least 12 templates", () => expect(BUILTIN_TEMPLATES.length).toBeGreaterThanOrEqual(12));

  for (const t of BUILTIN_TEMPLATES) {
    it(`${t.id} builds a valid document from its sample`, () => {
      const doc = buildDoc({ template: t, title: t.name, slides: t.sample, brand });
      expect(safeParseProjectDoc(doc).ok).toBe(true);
      expect(doc.slides).toHaveLength(t.sample.length);
      expect(doc.meta.templateId).toBe(t.id);
    });
  }

  it("fills brand tokens and drops empty optional slots", () => {
    const t = BUILTIN_TEMPLATES.find((x) => x.id === "x-post")!;
    const doc = buildDoc({ template: t, title: "x", slides: [{ purpose: "hook", body: "hello" }], brand });
    const texts = doc.slides[0].elements.filter((e) => e.type === "text").map((e) => (e.type === "text" ? e.text : ""));
    expect(texts).toContain("Sprig");
    expect(texts).toContain("@sprig.demo");
    expect(texts).toContain("S"); // avatar initial when no avatar asset
  });

  it("uses the cover layout for slide 1 and the purpose map otherwise", () => {
    const t = BUILTIN_TEMPLATES.find((x) => x.id === "listicle")!;
    expect(pickLayout(t, { purpose: "hook" }, 0, 3)).toBe("cover");
    expect(pickLayout(t, { purpose: "insight" }, 1, 3)).toBe("body");
  });
});

describe("content and style are independent", () => {
  it("restyling keeps every slide's text", () => {
    const notes = BUILTIN_TEMPLATES.find((x) => x.id === "notes-app")!;
    const listicle = BUILTIN_TEMPLATES.find((x) => x.id === "listicle")!;
    const doc = buildDoc({ template: notes, title: "a", slides: [{ purpose: "hook", title: "Hook A", body: "Sub A" }, { purpose: "insight", title: "Point B", body: "Body B" }], brand });
    const restyled = applyTemplateToDoc(doc, listicle, brand);
    expect(restyled.meta.templateId).toBe("listicle");
    expect(restyled.slides.map((s) => s.id)).toEqual(doc.slides.map((s) => s.id));
    expect(extractContent(restyled.slides[0]).title).toBe("Hook A");
    expect(extractContent(restyled.slides[1]).body).toBe("Body B");
    expect(restyled.designSystem.background).toBe(listicle.designSystem.background);
  });

  it("a project can be saved as a template and reused", () => {
    const t = BUILTIN_TEMPLATES.find((x) => x.id === "editorial")!;
    const doc = buildDoc({ template: t, title: "a", slides: t.sample, brand });
    const spec = templateFromDoc(doc, "my-editorial", "My editorial");
    const again = buildDoc({ template: spec, title: "b", slides: [{ purpose: "hook", title: "New", body: "Text" }], brand });
    expect(extractContent(again.slides[0]).title).toBe("New");
  });
});
