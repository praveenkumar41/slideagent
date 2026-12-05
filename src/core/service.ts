/**
 * Application services: the operations exposed to both the web API and the MCP
 * server. Thin orchestration over repo + ops + renderer.
 */
import fs from "node:fs";
import path from "node:path";
import { execFile } from "node:child_process";
import { z } from "zod";
import * as repo from "./repo";
import { DesignSystemSchema, ProjectDocSchema, SlideSchema, formatZodError, HookOptionSchema, CtaOptionSchema, AspectSchema, HookTypeSchema, CtaTierSchema, type ProjectDoc, type Slide } from "./schema";
import { buildDoc, SlideContentSchema, type BrandTokens } from "./templates/engine";
import { fetchImage, validateImage, ImageValidationError } from "./images";
import { isInsideDataDir } from "./paths";
import { plainText } from "./text";
import { shortId } from "./ids";

export function brandTokens(brand: repo.BrandRow): BrandTokens {
  return {
    displayName: brand.profile.persona.displayName,
    handle: brand.profile.persona.handle,
    avatarAssetId: brand.profile.persona.avatarAssetId && repo.findAsset(brand.profile.persona.avatarAssetId) ? brand.profile.persona.avatarAssetId : undefined,
  };
}

// ------------------------------------------------------------ create slideshow

export const CreateSlideshowSchema = z
  .object({
    title: z.string().min(1).max(200),
    templateId: z.string().max(80).optional(),
    aspect: AspectSchema.optional(),
    /** Template mode: content per slide, poured into the template's layouts. */
    content: z.array(SlideContentSchema).min(1).max(30).optional(),
    /** Freeform mode: complete slides with positioned elements (used to recreate a novel format). */
    slides: z
      .array(
        z.object({
          purpose: z.string().min(1).max(40),
          layout: z.string().max(60).optional(),
          background: z.unknown().optional(),
          notes: z.string().max(2000).optional(),
          elements: z.array(z.record(z.string(), z.unknown())).max(80),
        }),
      )
      .min(1)
      .max(30)
      .optional(),
    designSystem: DesignSystemSchema.partial().optional(),
    hookOptions: z.array(HookOptionSchema.omit({ id: true })).max(8).optional(),
    ctaOptions: z.array(CtaOptionSchema.omit({ id: true })).max(8).optional(),
    caption: z.string().max(2200).optional(),
    hookType: HookTypeSchema.optional(),
    ctaType: CtaTierSchema.optional(),
    contentAngle: z.string().max(200).optional(),
    sourceInspiration: z.union([z.string(), z.number()]).optional(),
  })
  .refine((v) => !!v.content !== !!v.slides, { message: "Provide either `content` (with a templateId) or `slides` (freeform), not both." })
  .refine((v) => !v.content || !!v.templateId, { message: "`content` needs a `templateId`. Call list_templates to pick one." });
export type CreateSlideshowInput = z.input<typeof CreateSlideshowSchema>;

export function createSlideshow(input: CreateSlideshowInput, writer: repo.Writer = "agent") {
  const v = CreateSlideshowSchema.parse(input);
  const brand = repo.ensureDefaultBrand();
  const insp = v.sourceInspiration !== undefined ? repo.getInspiration(v.sourceInspiration as string | number) : null;
  let doc: ProjectDoc;
  const meta = { hookType: v.hookType, ctaType: v.ctaType, contentAngle: v.contentAngle, sourceInspirationId: insp?.id };
  if (v.content) {
    const t = repo.getTemplate(v.templateId!);
    for (const c of v.content) if (c.image) assertAssetExists(c.image);
    doc = buildDoc({ template: t.spec, title: v.title, slides: v.content, brand: brandTokens(brand), aspect: v.aspect, designOverrides: v.designSystem, meta, caption: v.caption });
  } else {
    const slides = v.slides!.map((s, i) => {
      const r = SlideSchema.safeParse({
        ...s,
        id: shortId("s"),
        elements: s.elements.map((e) => ({ ...e, id: typeof e.id === "string" && e.id ? e.id : shortId("e") })),
      });
      if (!r.success) throw new Error(`Slide ${i + 1}: ${formatZodError(r.error)}`);
      return r.data;
    });
    for (const s of slides) for (const el of s.elements) if (el.type === "image") assertAssetExists(el.src);
    doc = ProjectDocSchema.parse({
      title: v.title,
      aspect: v.aspect ?? (insp?.analysis?.aspect && insp.analysis.aspect !== "other" ? insp.analysis.aspect : "9:16"),
      designSystem: v.designSystem ?? {},
      slides,
      meta: { ...meta, templateId: v.templateId, contentStructure: slides.map((s) => s.purpose) },
      caption: v.caption ?? "",
    });
  }
  doc.hookOptions = (v.hookOptions ?? []).map((h) => ({ ...h, id: shortId("h") }));
  doc.ctaOptions = (v.ctaOptions ?? []).map((c) => ({ ...c, id: shortId("c") }));
  const project = repo.createProject({
    doc, brandId: brand.id, source: insp ? `inspiration #${insp.number}` : v.templateId ? `template: ${v.templateId}` : "agent", inspirationId: insp?.id ?? null,
    templateId: v.templateId ?? null, writer,
  });
  const hook = firstText(doc.slides[0]);
  repo.recordGeneration({
    projectId: project.id, hook, hookType: v.hookType, templateId: v.templateId, contentAngle: v.contentAngle, ctaType: v.ctaType,
    slideCount: doc.slides.length, sourceInspirationId: insp?.id ?? null, agent: writer === "agent" ? "mcp" : "app",
  });
  return project;
}

function assertAssetExists(ref: string) {
  const id = ref.replace(/^asset:/, "");
  if (!repo.findAsset(id)) throw new Error(`Asset "${id}" doesn't exist. Use list_assets or import_asset first.`);
}

function firstText(slide: Slide | undefined): string | undefined {
  if (!slide) return undefined;
  const t = slide.elements.find((e) => e.type === "text" && (e.role === "title" || e.role === "body")) ?? slide.elements.find((e) => e.type === "text");
  return t && t.type === "text" ? plainText(t.text).slice(0, 300) : undefined;
}

// ------------------------------------------------------------ inspiration import

const IMAGE_EXT = /\.(png|jpe?g|webp)$/i;

export async function importImagesAsInspiration(input: {
  urls?: string[]; paths?: string[]; buffers?: { buf: Buffer; name?: string }[]; sourceUrl?: string; platform?: string; caption?: string; author?: string; title?: string;
}) {
  const images: { buf: Buffer; sourceUrl?: string }[] = [];
  for (const b of input.buffers ?? []) images.push({ buf: b.buf });
  for (const p of input.paths ?? []) images.push({ buf: readLocalImage(p) });
  for (const u of input.urls ?? []) {
    const { buf } = await fetchImage(u);
    images.push({ buf, sourceUrl: u });
  }
  if (!images.length) throw new Error("No images given. Pass urls, paths or uploaded files.");
  let platform = input.platform ?? "upload";
  if (!input.platform && input.sourceUrl) {
    const host = safeHost(input.sourceUrl);
    platform = host.includes("instagram") ? "instagram" : host.includes("tiktok") ? "tiktok" : host.includes("x.com") || host.includes("twitter") ? "x" : "web";
  }
  return repo.createInspiration({ images, sourceUrl: input.sourceUrl ?? null, platform, caption: input.caption, author: input.author, title: input.title });
}

function safeHost(u: string) {
  try {
    return new URL(u).hostname;
  } catch {
    return "";
  }
}

/** Read an image file from local disk for import. Only image files are accepted, and content is validated. */
export function readLocalImage(p: string): Buffer {
  const full = path.resolve(p.replace(/^~(?=\/)/, process.env.HOME ?? "~"));
  if (!IMAGE_EXT.test(full)) throw new ImageValidationError(`Only .png, .jpg, .jpeg or .webp files can be imported (got ${path.basename(full)}).`);
  const st = fs.statSync(full, { throwIfNoEntry: false });
  if (!st?.isFile()) throw new ImageValidationError(`File not found: ${full}`);
  const buf = fs.readFileSync(full);
  validateImage(buf);
  return buf;
}

export async function importAsset(input: { url?: string; path?: string; buf?: Buffer; name?: string; category?: string; tags?: string[] }) {
  let buf: Buffer;
  let name = input.name ?? "image";
  let sourceUrl: string | null = null;
  if (input.buf) buf = input.buf;
  else if (input.path) {
    buf = readLocalImage(input.path);
    name = input.name ?? path.basename(input.path);
  } else if (input.url) {
    buf = (await fetchImage(input.url)).buf;
    sourceUrl = input.url;
    name = input.name ?? path.basename(new URL(input.url).pathname) ?? "image";
  } else throw new Error("Provide a url or a local path.");
  return repo.createAsset(buf, { originalName: name, category: input.category, tags: input.tags, sourceUrl });
}

/** Reveal an export folder in Finder. Only paths inside the data directory are allowed. */
export function openFolder(dir: string): Promise<void> {
  if (!isInsideDataDir(dir) || !fs.existsSync(dir)) return Promise.reject(new Error("Folder not found."));
  return new Promise((resolve, reject) => {
    const cmd = process.platform === "darwin" ? "open" : process.platform === "win32" ? "explorer" : "xdg-open";
    execFile(cmd, [dir], (err) => (err ? reject(err) : resolve()));
  });
}

// ------------------------------------------------------------ agent views

/** Compact, token-friendly view of a project for agents. */
export function describeProject(p: repo.ProjectRow, detail: "summary" | "full" = "summary") {
  const base = {
    id: p.id, title: p.doc.title, aspect: p.doc.aspect, revision: p.revision, status: p.status, source: p.source,
    editorUrl: editorUrl(p.id), meta: p.doc.meta, caption: p.doc.caption,
    hookOptions: p.doc.hookOptions, ctaOptions: p.doc.ctaOptions,
    designSystem: p.doc.designSystem,
  };
  if (detail === "full") return { ...base, slides: p.doc.slides.map((s, i) => ({ position: i + 1, ...s })) };
  return {
    ...base,
    slides: p.doc.slides.map((s, i) => ({
      position: i + 1, id: s.id, purpose: s.purpose, layout: s.layout, background: s.background,
      elements: s.elements.map((e) => {
        const box = { x: Math.round(e.x), y: Math.round(e.y), w: Math.round(e.w), h: Math.round(e.h) };
        if (e.type === "text") return { id: e.id, type: e.type, role: e.role, ...box, text: e.text, font: e.fontFamily, fontSize: e.fontSize, weight: e.fontWeight, color: e.color, ...(e.below ? { below: e.below } : {}) };
        if (e.type === "image") return { id: e.id, type: e.type, role: e.role, ...box, src: e.src, frame: e.frame };
        if (e.type === "chat") return { id: e.id, type: e.type, role: e.role, ...box, messages: e.messages };
        if (e.type === "icon") return { id: e.id, type: e.type, ...box, icon: e.icon };
        return { id: e.id, type: e.type, role: e.role, ...box, fill: e.fill };
      }),
    })),
  };
}

export function editorUrl(projectId: string) {
  const port = process.env.SLIDEAGENT_PORT ?? "3200";
  return `http://localhost:${port}/projects/${projectId}`;
}

export function inspirationUrl(id: string) {
  const port = process.env.SLIDEAGENT_PORT ?? "3200";
  return `http://localhost:${port}/inspiration/${id}`;
}
