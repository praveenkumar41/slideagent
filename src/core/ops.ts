/**
 * Pure document operations. Shared by the editor (client), the API and the MCP
 * server so a change means the same thing no matter who makes it. Each returns
 * a new document; callers validate before persisting.
 */
import {
  ElementSchema, SlideSchema, TextElementSchema, type ProjectDoc, type Slide, type SlideElement,
} from "./schema";
import { shortId } from "./ids";

/** A slide reference: slide id, or 1-based position ("1", 1). */
export type SlideRef = string | number;

export class OpError extends Error {}

export function slideIndex(doc: ProjectDoc, ref: SlideRef): number {
  if (typeof ref === "number" || /^\d+$/.test(ref)) {
    const n = Number(ref);
    if (n < 1 || n > doc.slides.length) throw new OpError(`Slide ${n} doesn't exist (the project has ${doc.slides.length} slides; positions are 1-based).`);
    return n - 1;
  }
  const i = doc.slides.findIndex((s) => s.id === ref);
  if (i < 0) throw new OpError(`No slide with id "${ref}". Use get_project to see slide ids, or pass a 1-based position.`);
  return i;
}

export function getSlide(doc: ProjectDoc, ref: SlideRef): Slide {
  return doc.slides[slideIndex(doc, ref)];
}

function withSlide(doc: ProjectDoc, ref: SlideRef, fn: (s: Slide) => Slide): ProjectDoc {
  const i = slideIndex(doc, ref);
  const slides = doc.slides.slice();
  slides[i] = fn(slides[i]);
  return { ...doc, slides };
}

function elementIndex(slide: Slide, elementRef: string): number {
  let i = slide.elements.findIndex((e) => e.id === elementRef);
  if (i < 0) i = slide.elements.findIndex((e) => e.role === elementRef);
  if (i < 0) {
    const ids = slide.elements.map((e) => `${e.id}${e.role ? ` (${e.role})` : ""}`).join(", ");
    throw new OpError(`No element "${elementRef}" on this slide. Elements: ${ids || "none"}.`);
  }
  return i;
}

export function cloneSlide(s: Slide): Slide {
  return { ...structuredClone(s), id: shortId("s") };
}

export function addSlide(doc: ProjectDoc, slide: Partial<Slide> | undefined, position?: number): { doc: ProjectDoc; slide: Slide } {
  const s = SlideSchema.parse({
    id: shortId("s"),
    background: doc.designSystem.background,
    elements: [],
    ...slide,
  });
  if (doc.slides.some((x) => x.id === s.id)) s.id = shortId("s");
  const slides = doc.slides.slice();
  const at = position === undefined ? slides.length : Math.max(0, Math.min(slides.length, position));
  slides.splice(at, 0, s);
  return { doc: { ...doc, slides }, slide: s };
}

export function duplicateSlide(doc: ProjectDoc, ref: SlideRef): { doc: ProjectDoc; slide: Slide } {
  const i = slideIndex(doc, ref);
  const copy = cloneSlide(doc.slides[i]);
  const slides = doc.slides.slice();
  slides.splice(i + 1, 0, copy);
  return { doc: { ...doc, slides }, slide: copy };
}

export function moveSlide(doc: ProjectDoc, ref: SlideRef, toPosition: number): ProjectDoc {
  const from = slideIndex(doc, ref);
  const to = Math.max(0, Math.min(doc.slides.length - 1, toPosition - 1));
  const slides = doc.slides.slice();
  const [s] = slides.splice(from, 1);
  slides.splice(to, 0, s);
  return { ...doc, slides };
}

export function deleteSlide(doc: ProjectDoc, ref: SlideRef): ProjectDoc {
  const i = slideIndex(doc, ref);
  return { ...doc, slides: doc.slides.filter((_, j) => j !== i) };
}

export function updateSlide(doc: ProjectDoc, ref: SlideRef, patch: Partial<Pick<Slide, "purpose" | "background" | "notes" | "layout">>): ProjectDoc {
  return withSlide(doc, ref, (s) => SlideSchema.parse({ ...s, ...patch }));
}

export function replaceSlide(doc: ProjectDoc, ref: SlideRef, slide: Omit<Slide, "id"> & { id?: string }): ProjectDoc {
  return withSlide(doc, ref, (s) => SlideSchema.parse({ ...slide, id: s.id }));
}

export function addElement(doc: ProjectDoc, ref: SlideRef, element: Record<string, unknown>, layerIndex?: number): { doc: ProjectDoc; element: SlideElement } {
  let created!: SlideElement;
  const next = withSlide(doc, ref, (s) => {
    let id = typeof element.id === "string" && element.id ? element.id : shortId("e");
    if (s.elements.some((e) => e.id === id)) id = shortId("e");
    created = ElementSchema.parse({ ...element, id });
    const elements = s.elements.slice();
    const at = layerIndex === undefined ? elements.length : Math.max(0, Math.min(elements.length, layerIndex));
    elements.splice(at, 0, created);
    return { ...s, elements };
  });
  return { doc: next, element: created };
}

export function updateElement(doc: ProjectDoc, ref: SlideRef, elementRef: string, patch: Record<string, unknown>): ProjectDoc {
  return withSlide(doc, ref, (s) => {
    const i = elementIndex(s, elementRef);
    const cur = s.elements[i];
    if (patch.type && patch.type !== cur.type) throw new OpError(`Can't change element type (${cur.type} → ${String(patch.type)}). Delete it and add a new one.`);
    const merged = ElementSchema.parse({ ...cur, ...patch, id: cur.id, type: cur.type });
    const elements = s.elements.slice();
    elements[i] = merged;
    return { ...s, elements };
  });
}

export function deleteElement(doc: ProjectDoc, ref: SlideRef, elementRef: string): ProjectDoc {
  return withSlide(doc, ref, (s) => {
    const i = elementIndex(s, elementRef);
    return { ...s, elements: s.elements.filter((_, j) => j !== i) };
  });
}

export function duplicateElement(doc: ProjectDoc, ref: SlideRef, elementRef: string, offset = 40): { doc: ProjectDoc; element: SlideElement } {
  let created!: SlideElement;
  const next = withSlide(doc, ref, (s) => {
    const i = elementIndex(s, elementRef);
    const src = s.elements[i];
    created = { ...structuredClone(src), id: shortId("e"), x: src.x + offset, y: src.y + offset, name: src.name ? `${src.name} copy` : undefined };
    const elements = s.elements.slice();
    elements.splice(i + 1, 0, created);
    return { ...s, elements };
  });
  return { doc: next, element: created };
}

export type LayerMove = "forward" | "backward" | "front" | "back";

export function reorderElement(doc: ProjectDoc, ref: SlideRef, elementRef: string, move: LayerMove): ProjectDoc {
  return withSlide(doc, ref, (s) => {
    const i = elementIndex(s, elementRef);
    const elements = s.elements.slice();
    const [el] = elements.splice(i, 1);
    const to = move === "front" ? elements.length : move === "back" ? 0 : move === "forward" ? Math.min(elements.length, i + 1) : Math.max(0, i - 1);
    elements.splice(to, 0, el);
    return { ...s, elements };
  });
}

export function setText(doc: ProjectDoc, ref: SlideRef, elementRef: string, text: string): ProjectDoc {
  return withSlide(doc, ref, (s) => {
    const i = elementIndex(s, elementRef);
    const el = s.elements[i];
    if (el.type !== "text") throw new OpError(`Element "${el.id}" is a ${el.type}, not text.`);
    const elements = s.elements.slice();
    elements[i] = TextElementSchema.parse({ ...el, text });
    return { ...s, elements };
  });
}

const TEXT_STYLE_KEYS = [
  "fontFamily", "fontSize", "minFontSize", "fit", "fontWeight", "italic", "uppercase", "lineHeight", "letterSpacing",
  "textAlign", "verticalAlign", "color", "accentColor", "highlightColor", "background", "padding", "borderRadius",
  "border", "shadow", "stroke", "textShadow",
] as const;

/** Copy background and text styling (matched by element role, then by order) from one slide to another. */
export function copySlideStyle(doc: ProjectDoc, fromRef: SlideRef, toRef: SlideRef): ProjectDoc {
  const from = getSlide(doc, fromRef);
  const fromTexts = from.elements.filter((e) => e.type === "text");
  return withSlide(doc, toRef, (s) => {
    let k = 0;
    const elements = s.elements.map((el) => {
      if (el.type !== "text") return el;
      const match = fromTexts.find((f) => f.role && f.role === el.role) ?? fromTexts[k++];
      if (!match || match.type !== "text") return el;
      const style: Record<string, unknown> = {};
      for (const key of TEXT_STYLE_KEYS) style[key] = match[key];
      return TextElementSchema.parse({ ...el, ...style });
    });
    return { ...s, background: from.background, elements };
  });
}

/** Bulk edit across slides: e.g. every title 10% larger, or every body text a new color. */
export function updateElementsWhere(
  doc: ProjectDoc,
  where: { role?: string; type?: SlideElement["type"]; slides?: SlideRef[] },
  patch: Record<string, unknown>,
  fontScale?: number,
): { doc: ProjectDoc; count: number } {
  const targetSlides = where.slides?.length ? new Set(where.slides.map((r) => slideIndex(doc, r))) : null;
  let count = 0;
  const slides = doc.slides.map((s, si) => {
    if (targetSlides && !targetSlides.has(si)) return s;
    return {
      ...s,
      elements: s.elements.map((el) => {
        if (where.role && el.role !== where.role) return el;
        if (where.type && el.type !== where.type) return el;
        count++;
        const next: Record<string, unknown> = { ...el, ...patch, id: el.id, type: el.type };
        if (fontScale && (el.type === "text" || el.type === "chat")) next.fontSize = Math.round(el.fontSize * fontScale);
        return ElementSchema.parse(next);
      }),
    };
  });
  return { doc: { ...doc, slides }, count };
}

/** Rewrite every element/slide id so pasted content never collides. */
export function freshIds(el: SlideElement): SlideElement {
  return { ...structuredClone(el), id: shortId("e") };
}
