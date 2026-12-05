/**
 * The project document is the single source of truth for a slideshow.
 * Editor, renderer, exporter and MCP all read and write this shape, and every
 * write goes through `parseProjectDoc` so a malformed AI response can never be
 * persisted.
 */
import { z } from "zod";
import { FONT_KEYS } from "./fonts";

export const ASPECTS = {
  "9:16": { width: 1080, height: 1920, label: "TikTok 9:16" },
  "4:5": { width: 1080, height: 1350, label: "Instagram 4:5" },
  "1:1": { width: 1080, height: 1080, label: "Square 1:1" },
} as const;
export type Aspect = keyof typeof ASPECTS;
export const AspectSchema = z.enum(["9:16", "4:5", "1:1"]);

// Colors are interpolated into inline CSS, so only well-formed color syntax is
// accepted. This blocks CSS injection through AI- or user-supplied values.
const COLOR_RE =
  /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?\s*(,\s*[\d.]+%?\s*)?\)|hsla?\(\s*[\d.]+(deg)?\s*,\s*[\d.]+%\s*,\s*[\d.]+%\s*(,\s*[\d.]+%?\s*)?\)|transparent|white|black)$/;
export const ColorSchema = z
  .string()
  .trim()
  .regex(COLOR_RE, "Use a hex color like #1A1A1A, rgb()/rgba(), hsl()/hsla(), 'white', 'black' or 'transparent'");

export const GradientSchema = z.object({
  type: z.enum(["linear", "radial"]).default("linear"),
  angle: z.number().min(0).max(360).default(180),
  stops: z
    .array(z.object({ color: ColorSchema, at: z.number().min(0).max(100) }))
    .min(2)
    .max(6),
});
export type Gradient = z.infer<typeof GradientSchema>;

/** A fill is either a solid color or a gradient. */
export const FillSchema = z.union([ColorSchema, GradientSchema]);
export type Fill = z.infer<typeof FillSchema>;

export const ShadowSchema = z.object({
  x: z.number().min(-200).max(200).default(0),
  y: z.number().min(-200).max(200).default(8),
  blur: z.number().min(0).max(300).default(24),
  spread: z.number().min(-100).max(100).default(0),
  color: ColorSchema.default("rgba(0,0,0,0.25)"),
});

export const BorderSchema = z.object({
  width: z.number().min(0).max(60),
  color: ColorSchema,
});

export const FontKeySchema = z.enum(FONT_KEYS);

const IdSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/, "IDs may only contain letters, numbers, _ and -");
/** Image sources always point at a stored asset ("asset:<uuid>"), never a remote URL. */
export const AssetRefSchema = z
  .string()
  .regex(/^asset:[0-9a-f-]{36}$/, "Image src must be 'asset:<asset id>'. Import images with import_asset first.");

const base = {
  id: IdSchema,
  name: z.string().max(80).optional(),
  /** Semantic role used to move content between templates (title, body, cta, image…). */
  role: z.string().max(40).optional(),
  x: z.number().min(-4000).max(8000),
  y: z.number().min(-4000).max(8000),
  w: z.number().min(1).max(8000),
  h: z.number().min(1).max(8000),
  rotation: z.number().min(-360).max(360).default(0),
  opacity: z.number().min(0).max(1).default(1),
  hidden: z.boolean().default(false),
  locked: z.boolean().default(false),
  /**
   * Auto-stack: place this element `gap` px below the rendered content of another
   * element on the same slide (resolved at render time). Text keeps its bottom
   * edge and grows/shrinks upward; other elements just move.
   */
  below: z.object({ id: z.string().min(1).max(64), gap: z.number().min(-200).max(600).default(40) }).optional(),
};

export const TextElementSchema = z.object({
  ...base,
  type: z.literal("text"),
  /** Plain text. Supports **bold**, __accent color__ and ==highlight== markers and line breaks. */
  text: z.string().max(4000),
  fontFamily: FontKeySchema.default("inter"),
  /** Maximum font size; with fit="shrink" the renderer shrinks text until it fits the box. */
  fontSize: z.number().min(8).max(400).default(56),
  minFontSize: z.number().min(8).max(400).optional(),
  fit: z.enum(["shrink", "none"]).default("shrink"),
  fontWeight: z.number().int().min(100).max(900).default(400),
  italic: z.boolean().default(false),
  uppercase: z.boolean().default(false),
  lineHeight: z.number().min(0.7).max(3).default(1.25),
  letterSpacing: z.number().min(-20).max(40).default(0),
  textAlign: z.enum(["left", "center", "right"]).default("left"),
  verticalAlign: z.enum(["top", "middle", "bottom"]).default("top"),
  color: ColorSchema.default("#111111"),
  accentColor: ColorSchema.optional(),
  highlightColor: ColorSchema.optional(),
  background: FillSchema.optional(),
  padding: z.number().min(0).max(300).default(0),
  borderRadius: z.number().min(0).max(1000).default(0),
  border: BorderSchema.optional(),
  shadow: ShadowSchema.optional(),
  /** Text outline (TikTok-style caption stroke). */
  stroke: BorderSchema.optional(),
  textShadow: ShadowSchema.optional(),
  /** When true the background box hugs the text instead of filling the whole frame (chat bubbles, caption pills). */
  hug: z.boolean().default(false),
});

export const ImageFiltersSchema = z.object({
  brightness: z.number().min(0).max(300).default(100),
  contrast: z.number().min(0).max(300).default(100),
  saturate: z.number().min(0).max(300).default(100),
  grayscale: z.number().min(0).max(100).default(0),
  sepia: z.number().min(0).max(100).default(0),
  blur: z.number().min(0).max(80).default(0),
});

export const ImageElementSchema = z.object({
  ...base,
  type: z.literal("image"),
  src: AssetRefSchema,
  fit: z.enum(["cover", "contain"]).default("cover"),
  /** Crop focus in percent (0–100). */
  focusX: z.number().min(0).max(100).default(50),
  focusY: z.number().min(0).max(100).default(50),
  /** Crop zoom: 1 = no zoom. */
  zoom: z.number().min(1).max(5).default(1),
  borderRadius: z.number().min(0).max(1000).default(0),
  mask: z.enum(["none", "circle"]).default("none"),
  border: BorderSchema.optional(),
  shadow: ShadowSchema.optional(),
  filters: ImageFiltersSchema.optional(),
  /** Color wash over the image, e.g. a dark overlay so white text stays readable. */
  overlay: z.object({ fill: FillSchema, opacity: z.number().min(0).max(1) }).optional(),
  /** Draw the image inside a simple phone frame (for app screenshots). */
  frame: z.enum(["none", "phone"]).default("none"),
});

export const ShapeElementSchema = z.object({
  ...base,
  type: z.literal("shape"),
  shape: z.enum(["rect", "ellipse"]).default("rect"),
  fill: FillSchema.default("#EEEEEE"),
  borderRadius: z.number().min(0).max(1000).default(0),
  border: BorderSchema.optional(),
  shadow: ShadowSchema.optional(),
  /** Frosted-glass blur of whatever is behind the shape (px). */
  backdropBlur: z.number().min(0).max(80).default(0),
});

export const ICON_NAMES = [
  "alarm-clock", "bell", "bell-off", "bed", "moon", "sun", "sunrise", "coffee", "check", "check-circle",
  "x", "x-circle", "arrow-right", "arrow-down", "heart", "message-circle", "repeat", "share", "bookmark",
  "qr-code", "scan-line", "smartphone", "clock", "zap", "star", "thumbs-up", "flame", "battery-low",
  "chevron-left", "chevron-right", "more-horizontal", "badge-check", "arrow-big-up", "arrow-big-down",
] as const;

export const IconElementSchema = z.object({
  ...base,
  type: z.literal("icon"),
  icon: z.enum(ICON_NAMES),
  color: ColorSchema.default("#111111"),
  strokeWidth: z.number().min(0.5).max(4).default(2),
  filled: z.boolean().default(false),
});

export const ChatMessageSchema = z.object({
  from: z.enum(["me", "them"]),
  text: z.string().min(1).max(600),
});

/** A whole chat thread laid out automatically (bubbles stack and wrap exactly). */
export const ChatElementSchema = z.object({
  ...base,
  type: z.literal("chat"),
  messages: z.array(ChatMessageSchema).min(1).max(30),
  style: z.enum(["imessage", "dm-dark"]).default("imessage"),
  fontFamily: FontKeySchema.default("inter"),
  fontSize: z.number().min(16).max(120).default(46),
  gap: z.number().min(0).max(120).default(18),
  meColor: ColorSchema.optional(),
  themColor: ColorSchema.optional(),
});

export const ElementSchema = z.discriminatedUnion("type", [
  TextElementSchema,
  ImageElementSchema,
  ShapeElementSchema,
  IconElementSchema,
  ChatElementSchema,
]);
export type SlideElement = z.infer<typeof ElementSchema>;
export type TextElement = z.infer<typeof TextElementSchema>;
export type ImageElement = z.infer<typeof ImageElementSchema>;
export type ShapeElement = z.infer<typeof ShapeElementSchema>;
export type IconElement = z.infer<typeof IconElementSchema>;
export type ChatElement = z.infer<typeof ChatElementSchema>;
export type ElementType = SlideElement["type"];

export const SlideSchema = z.object({
  id: IdSchema,
  /** Storytelling role: hook, problem, insight, solution, cta… Free-form but short. */
  purpose: z.string().min(1).max(40).default("body"),
  /** Template layout this slide was built from (informational). */
  layout: z.string().max(60).optional(),
  background: FillSchema.default("#FFFFFF"),
  notes: z.string().max(2000).optional(),
  elements: z.array(ElementSchema).max(80),
});
export type Slide = z.infer<typeof SlideSchema>;

export const DesignSystemSchema = z.object({
  background: FillSchema.default("#FFFFFF"),
  headingFont: FontKeySchema.default("inter"),
  bodyFont: FontKeySchema.default("inter"),
  textColor: ColorSchema.default("#111111"),
  secondaryColor: ColorSchema.default("#6B7280"),
  accentColor: ColorSchema.default("#F59E0B"),
  cornerRadius: z.number().min(0).max(1000).default(24),
  margin: z.number().min(0).max(300).default(88),
  spacing: z.enum(["tight", "regular", "airy"]).default("regular"),
});
export type DesignSystem = z.infer<typeof DesignSystemSchema>;

export const HOOK_TYPES = [
  "curiosity", "pov", "confession", "contrarian", "question", "warning", "mistake", "list",
  "comparison", "story", "surprising-fact", "relatable-problem", "me-meme",
] as const;
export const HookTypeSchema = z.enum(HOOK_TYPES);
export const CtaTierSchema = z.enum(["soft", "medium", "hard"]);

export const HookOptionSchema = z.object({
  id: IdSchema,
  text: z.string().min(1).max(300),
  type: HookTypeSchema,
  why: z.string().max(300).optional(),
});
export const CtaOptionSchema = z.object({
  id: IdSchema,
  text: z.string().min(1).max(300),
  tier: CtaTierSchema,
});

export const ProjectMetaSchema = z.object({
  templateId: z.string().max(80).optional(),
  sourceInspirationId: z.string().max(64).optional(),
  hookType: HookTypeSchema.optional(),
  contentAngle: z.string().max(200).optional(),
  ctaType: CtaTierSchema.optional(),
  /** Ordered storytelling structure, e.g. ["hook","problem","insight","cta"]. */
  contentStructure: z.array(z.string().max(40)).max(30).optional(),
});

export const ProjectDocSchema = z.object({
  version: z.literal(1).default(1),
  title: z.string().min(1).max(200),
  aspect: AspectSchema.default("9:16"),
  designSystem: DesignSystemSchema.default(DesignSystemSchema.parse({})),
  slides: z.array(SlideSchema).max(40),
  meta: ProjectMetaSchema.default({}),
  hookOptions: z.array(HookOptionSchema).max(8).default([]),
  ctaOptions: z.array(CtaOptionSchema).max(8).default([]),
  /** Post caption to paste when publishing. */
  caption: z.string().max(2200).default(""),
});
export type ProjectDoc = z.infer<typeof ProjectDocSchema>;
export type ProjectDocInput = z.input<typeof ProjectDocSchema>;

export function parseProjectDoc(input: unknown): ProjectDoc {
  const doc = ProjectDocSchema.parse(input);
  assertUniqueIds(doc);
  return doc;
}

export function safeParseProjectDoc(input: unknown): { ok: true; doc: ProjectDoc } | { ok: false; error: string } {
  const r = ProjectDocSchema.safeParse(input);
  if (!r.success) return { ok: false, error: formatZodError(r.error) };
  try {
    assertUniqueIds(r.data);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
  return { ok: true, doc: r.data };
}

function assertUniqueIds(doc: ProjectDoc) {
  const slideIds = new Set<string>();
  for (const s of doc.slides) {
    if (slideIds.has(s.id)) throw new Error(`Duplicate slide id "${s.id}"`);
    slideIds.add(s.id);
    const elIds = new Set<string>();
    for (const e of s.elements) {
      if (elIds.has(e.id)) throw new Error(`Duplicate element id "${e.id}" on slide "${s.id}"`);
      elIds.add(e.id);
    }
  }
}

export function formatZodError(err: z.ZodError): string {
  return err.issues
    .slice(0, 8)
    .map((i) => `${i.path.length ? i.path.join(".") : "(root)"}: ${i.message}`)
    .join("; ");
}

export function canvasSize(aspect: Aspect) {
  return { width: ASPECTS[aspect].width, height: ASPECTS[aspect].height };
}
