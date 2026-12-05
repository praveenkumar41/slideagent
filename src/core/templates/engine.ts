/**
 * Templates hold VISUAL layout. Slide content (title/body/image/messages…) is
 * held separately as `SlideContent`. Instantiating = content × layout, which is
 * what lets any storytelling structure be poured into any visual style.
 */
import { z } from "zod";
import {
  AspectSchema, ChatMessageSchema, DesignSystemSchema, ElementSchema, FillSchema, ProjectDocSchema,
  canvasSize, type Aspect, type ProjectDoc, type Slide, type SlideElement, type DesignSystem,
} from "../schema";
import { shortId } from "../ids";

export const SLOT_NAMES = ["title", "body", "kicker", "footer", "number", "image", "messages", "avatar", "label"] as const;
export const SlotSchema = z.enum(SLOT_NAMES);
export type SlotName = z.infer<typeof SlotSchema>;

/** Content for one slide, independent of any visual template. */
export const SlideContentSchema = z.object({
  purpose: z.string().min(1).max(40).default("body"),
  /** Force a specific template layout (e.g. "cover", "body", "cta"). */
  layout: z.string().max(60).optional(),
  title: z.string().max(600).optional(),
  body: z.string().max(2000).optional(),
  kicker: z.string().max(200).optional(),
  footer: z.string().max(300).optional(),
  label: z.string().max(120).optional(),
  number: z.string().max(12).optional(),
  bullets: z.array(z.string().max(300)).max(12).optional(),
  /** Asset id (uuid) or "asset:<uuid>" for the slide's main image. */
  image: z.string().max(80).optional(),
  messages: z.array(ChatMessageSchema).max(30).optional(),
  notes: z.string().max(2000).optional(),
});
export type SlideContent = z.infer<typeof SlideContentSchema>;
export type SlideContentInput = z.input<typeof SlideContentSchema>;

/** Template element = a normal element plus slot wiring. */
const TemplateElementSchema = z
  .object({
    slot: SlotSchema.optional(),
    /** Only include when this slot has content. */
    when: SlotSchema.optional(),
    /** Only include when this slot is empty. */
    unless: SlotSchema.optional(),
    /** Text used when the slot is empty (instead of dropping the element). */
    fallback: z.string().max(300).optional(),
  })
  .passthrough();

export const TemplateLayoutSchema = z.object({
  background: FillSchema,
  elements: z.array(TemplateElementSchema),
});

export const TemplateSpecSchema = z.object({
  id: z.string().min(1).max(80).regex(/^[a-z0-9-]+$/),
  name: z.string().min(1).max(80),
  description: z.string().max(400).default(""),
  /** Short guidance for AI agents: when to use this template, what text lengths fit. */
  agentNotes: z.string().max(1500).default(""),
  tags: z.array(z.string().max(30)).max(12).default([]),
  aspect: AspectSchema.default("9:16"),
  designSystem: DesignSystemSchema,
  layouts: z.record(z.string().regex(/^[a-z0-9-]+$/), TemplateLayoutSchema),
  /** purpose → layout name. Unknown purposes use defaultLayout; slide 1 uses "cover" if present. */
  purposeMap: z.record(z.string(), z.string()).default({}),
  defaultLayout: z.string(),
  sample: z.array(SlideContentSchema).min(1).max(12),
});
export type TemplateSpec = z.infer<typeof TemplateSpecSchema>;
export type TemplateSpecInput = z.input<typeof TemplateSpecSchema>;

export interface BrandTokens {
  displayName: string;
  handle: string;
  avatarAssetId?: string;
}

export function normalizeAssetRef(v: string | undefined): string | undefined {
  if (!v) return undefined;
  return v.startsWith("asset:") ? v : `asset:${v}`;
}

function contentValue(c: SlideContent, slot: SlotName, brand: BrandTokens): unknown {
  switch (slot) {
    case "body": {
      const bullets = c.bullets?.length ? c.bullets.map((b) => `• ${b}`).join("\n") : "";
      return [c.body, bullets].filter(Boolean).join(c.body && bullets ? "\n\n" : "") || undefined;
    }
    case "image":
      return normalizeAssetRef(c.image);
    case "avatar":
      return normalizeAssetRef(brand.avatarAssetId);
    case "messages":
      return c.messages?.length ? c.messages : undefined;
    default:
      return c[slot] || undefined;
  }
}

function fillTokens(s: string, brand: BrandTokens, index: number, total: number) {
  return s
    .replaceAll("{{brand.displayName}}", brand.displayName)
    .replaceAll("{{brand.handle}}", brand.handle)
    .replaceAll("{{brand.initial}}", (brand.displayName.trim()[0] ?? "M").toUpperCase())
    .replaceAll("{{index}}", String(index + 1))
    .replaceAll("{{total}}", String(total));
}

export function pickLayout(t: TemplateSpec, c: SlideContent, index: number, total: number): string {
  if (c.layout && t.layouts[c.layout]) return c.layout;
  const mapped = t.purposeMap[c.purpose];
  if (mapped && t.layouts[mapped]) return mapped;
  if (index === 0 && t.layouts.cover) return "cover";
  if (index === total - 1 && c.purpose === "cta" && t.layouts.cta) return "cta";
  return t.defaultLayout;
}

/** Scale vertical geometry when a template is used at a different aspect. */
function adaptY(el: Record<string, unknown>, from: Aspect, to: Aspect) {
  if (from === to) return el;
  const ratio = canvasSize(to).height / canvasSize(from).height;
  const out = { ...el };
  if (typeof out.y === "number") out.y = Math.round(out.y * ratio);
  if (typeof out.h === "number") out.h = Math.max(1, Math.round(out.h * ratio));
  return out;
}

export function buildSlide(
  t: TemplateSpec,
  content: SlideContent,
  index: number,
  total: number,
  brand: BrandTokens,
  aspect: Aspect = t.aspect,
): Slide {
  const layoutName = pickLayout(t, content, index, total);
  const layout = t.layouts[layoutName];
  const elements: SlideElement[] = [];
  for (const raw of layout.elements) {
    const { slot, when, unless, fallback, ...rest } = raw as z.infer<typeof TemplateElementSchema>;
    if (when && contentValue(content, when, brand) === undefined) continue;
    if (unless && contentValue(content, unless, brand) !== undefined) continue;
    const el: Record<string, unknown> = adaptY({ ...rest }, t.aspect, aspect);
    if (slot) {
      const v = contentValue(content, slot, brand);
      if (v === undefined) {
        if (fallback === undefined) continue;
        if (el.type === "text") el.text = fallback;
      } else if (slot === "image" || slot === "avatar") el.src = v;
      else if (slot === "messages") el.messages = v;
      else el.text = v;
      el.role = slot;
    }
    if (typeof el.text === "string") el.text = fillTokens(el.text, brand, index, total);
    elements.push(ElementSchema.parse(el));
  }
  return {
    id: shortId("s"),
    purpose: content.purpose,
    layout: layoutName,
    background: layout.background,
    notes: content.notes,
    elements,
  };
}

export function buildDoc(opts: {
  template: TemplateSpec;
  title: string;
  slides: SlideContent[];
  brand: BrandTokens;
  aspect?: Aspect;
  designOverrides?: Partial<DesignSystem>;
  meta?: ProjectDoc["meta"];
  caption?: string;
}): ProjectDoc {
  const aspect = opts.aspect ?? opts.template.aspect;
  const total = opts.slides.length;
  const doc = ProjectDocSchema.parse({
    title: opts.title,
    aspect,
    designSystem: { ...opts.template.designSystem, ...opts.designOverrides },
    slides: opts.slides.map((c, i) => buildSlide(opts.template, c, i, total, opts.brand, aspect)),
    meta: { ...opts.meta, templateId: opts.template.id, contentStructure: opts.slides.map((s) => s.purpose) },
    caption: opts.caption ?? "",
  });
  return doc;
}

/** Read slot content back out of a slide (via element roles) so it can be re-poured into another template. */
export function extractContent(slide: Slide): SlideContent {
  const c: SlideContent = { purpose: slide.purpose, notes: slide.notes };
  for (const el of slide.elements) {
    const role = el.role as SlotName | undefined;
    if (!role || !(SLOT_NAMES as readonly string[]).includes(role)) continue;
    if (el.type === "text" && role !== "image" && role !== "avatar" && role !== "messages") {
      if (!c[role]) c[role] = el.text;
    } else if (el.type === "image" && role === "image") c.image = el.src;
    else if (el.type === "chat" && role === "messages") c.messages = el.messages;
  }
  return c;
}

export function applyTemplateToDoc(doc: ProjectDoc, t: TemplateSpec, brand: BrandTokens): ProjectDoc {
  const contents = doc.slides.map(extractContent);
  const total = contents.length;
  return ProjectDocSchema.parse({
    ...doc,
    designSystem: t.designSystem,
    slides: contents.map((c, i) => ({ ...buildSlide(t, c, i, total, brand, doc.aspect), id: doc.slides[i].id })),
    meta: { ...doc.meta, templateId: t.id },
  });
}

/** Turn an existing project into a reusable template: each distinct slide layout becomes a template layout. */
export function templateFromDoc(doc: ProjectDoc, id: string, name: string, description = ""): TemplateSpec {
  const layouts: TemplateSpec["layouts"] = {};
  const purposeMap: Record<string, string> = {};
  doc.slides.forEach((s, i) => {
    const key = i === 0 ? "cover" : s.purpose === "cta" ? "cta" : (s.layout && /^[a-z0-9-]+$/.test(s.layout) ? s.layout : `layout-${i + 1}`);
    if (layouts[key]) return;
    layouts[key] = {
      background: s.background,
      elements: s.elements.map((el) => {
        const role = el.role as SlotName | undefined;
        const isSlot = role && (SLOT_NAMES as readonly string[]).includes(role);
        return isSlot ? { ...el, slot: role } : { ...el };
      }),
    };
    if (i > 0) purposeMap[s.purpose] ??= key;
  });
  const defaultLayout = Object.keys(layouts).find((k) => k !== "cover" && k !== "cta") ?? Object.keys(layouts)[0];
  return TemplateSpecSchema.parse({
    id,
    name,
    description,
    aspect: doc.aspect,
    designSystem: doc.designSystem,
    layouts,
    purposeMap,
    defaultLayout,
    sample: doc.slides.slice(0, 6).map(extractContent),
  });
}
