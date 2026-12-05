/**
 * MCP server (stdio). Lets Claude Code / Cursor / any MCP client drive the
 * slideshow studio. Runs as its own process against the same SQLite database
 * and data folder as the web app; the editor picks up changes live.
 *
 *   claude mcp add slideagent -- <repo>/node_modules/.bin/tsx --tsconfig <repo>/tsconfig.json <repo>/mcp/server.ts
 */
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";

// Resolve the project root from this file so the server works from any cwd.
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.env.SLIDEAGENT_ROOT ??= ROOT;

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z, ZodError } from "zod";
import * as repo from "@/core/repo";
import * as ops from "@/core/ops";
import * as svc from "@/core/service";
import * as social from "@/core/social";
import * as rsvc from "@/core/render-service";
import { formatZodError, FillSchema, HookTypeSchema, CtaTierSchema, type ProjectDoc } from "@/core/schema";
import { applyTemplateToDoc, buildSlide, SlideContentSchema, templateFromDoc, TemplateSpecSchema } from "@/core/templates/engine";
import { InspirationAnalysisSchema } from "@/core/analysis";
import { shortId } from "@/core/ids";
import { closeRenderer } from "@/render/renderer";
import { SERVER_INSTRUCTIONS, formatReference } from "./guide";

const server = new McpServer({ name: "slideagent", version: "1.0.0" }, { instructions: SERVER_INSTRUCTIONS });

type Shape = z.ZodRawShape;

function ok(data: unknown, extra: CallToolResult["content"] = []): CallToolResult {
  return { content: [{ type: "text", text: JSON.stringify(data, null, 1) }, ...extra] };
}

function errorText(e: unknown): string {
  if (e instanceof ZodError) return `Invalid input: ${formatZodError(e)}`;
  return (e as Error)?.message ?? String(e);
}

function tool<S extends Shape>(name: string, description: string, shape: S, handler: (args: z.infer<z.ZodObject<S>>) => Promise<CallToolResult> | CallToolResult) {
  server.registerTool(name, { description, inputSchema: shape }, (async (args: z.infer<z.ZodObject<S>>) => {
    try {
      return await handler(args);
    } catch (e) {
      return { isError: true, content: [{ type: "text", text: errorText(e) }] } satisfies CallToolResult;
    }
  }) as never);
}

const projectId = z.string().uuid().describe("Project id (from create_slideshow or list_projects).");
const slideRef = z.union([z.number().int().min(1), z.string().min(1)]).describe("Slide: 1-based position (1 = first) or slide id.");
const elementRef = z.string().min(1).describe("Element id, or a role such as 'title', 'body', 'kicker', 'image'.");

function mutate(id: string, reason: string, fn: (doc: ProjectDoc) => ProjectDoc) {
  return repo.mutateProject(id, "agent", reason, fn);
}

function done(p: repo.ProjectRow, extra: Record<string, unknown> = {}) {
  return ok({ ok: true, projectId: p.id, revision: p.revision, slideCount: p.doc.slides.length, editorUrl: svc.editorUrl(p.id), ...extra });
}

const png = (buf: Buffer) => ({ type: "image" as const, data: buf.toString("base64"), mimeType: "image/png" });

// ------------------------------------------------------------------ context

tool("get_brand_context", "Brand profile for the product being promoted: verified facts, audiences, voice, guardrails, learnings from past posts and CTA examples. Read this before writing any copy.", {}, () => {
  const b = repo.ensureDefaultBrand();
  return ok({ brand: b.profile, hookTypes: formatReference().hookTypes, ctaTiers: formatReference().ctaTiers });
});

tool("get_format_reference", "Reference for the slide JSON: element types and properties, fills, fonts, icons, template slots. Use when building freeform slides or editing elements.", {}, () => ok(formatReference()));

// ------------------------------------------------------------------ templates

tool("list_templates", "List visual templates (built-in and saved). Each has agentNotes describing when to use it and which content slots it fills.", {}, () => {
  return ok(
    repo.listTemplates().map((t) => ({
      id: t.id, name: t.name, builtin: t.builtin, aspect: t.spec.aspect, description: t.description, agentNotes: t.spec.agentNotes, tags: t.spec.tags,
      layouts: Object.fromEntries(Object.entries(t.spec.layouts).map(([k, l]) => [k, [...new Set(l.elements.map((e) => (e as { slot?: string }).slot).filter(Boolean))]])),
    })),
  );
});

tool("get_template", "Full template spec (design system, layouts with element geometry, sample content).", { templateId: z.string() }, ({ templateId }) => ok(repo.getTemplate(templateId).spec));

tool(
  "save_template_from_project",
  "Save a project's current design as a reusable template (each distinct slide layout becomes a template layout; elements with roles become content slots). Use after recreating an inspiration's format, so it can be reused.",
  {
    projectId,
    templateId: z.string().regex(/^[a-z0-9-]+$/).max(60).describe("New template id, lowercase-with-dashes."),
    name: z.string().min(1).max(80),
    description: z.string().max(400).optional(),
    agentNotes: z.string().max(1500).optional().describe("When to use it and what text lengths fit."),
    sourceInspiration: z.union([z.string(), z.number()]).optional(),
  },
  ({ projectId: id, templateId, name, description, agentNotes, sourceInspiration }) => {
    const p = repo.getProject(id);
    const spec = TemplateSpecSchema.parse({ ...templateFromDoc(p.doc, templateId, name, description ?? ""), agentNotes: agentNotes ?? "" });
    const insp = sourceInspiration !== undefined ? repo.getInspiration(sourceInspiration as string | number) : null;
    const t = repo.saveTemplate(spec, { sourceInspirationId: insp?.id ?? p.inspirationId });
    return ok({ ok: true, templateId: t.id, layouts: Object.keys(t.spec.layouts) });
  },
);

tool(
  "apply_template",
  "Restyle an existing project with another template, keeping its content (title/body/kicker/image/messages per slide). This is how you combine the structure of one post with the visual style of another.",
  { projectId, templateId: z.string() },
  ({ projectId: id, templateId }) => {
    const t = repo.getTemplate(templateId);
    const p = repo.getProject(id);
    const brand = svc.brandTokens(repo.getBrand(p.brandId));
    return done(mutate(id, `apply template ${templateId}`, (d) => applyTemplateToDoc(d, t.spec, brand)));
  },
);

// ------------------------------------------------------------------ projects

tool("list_projects", "List slideshow projects, newest first.", { limit: z.number().int().min(1).max(100).default(30) }, ({ limit }) =>
  ok(repo.listProjects(limit).map((p) => ({ id: p.id, title: p.title, slides: p.slideCount, aspect: p.aspect, status: p.status, source: p.source, updatedAt: p.updatedAt, editorUrl: svc.editorUrl(p.id) }))),
);

tool(
  "get_project",
  "Read a project: slides (1-based positions), elements with ids/roles/geometry/text, hook and CTA options. Use detail='full' for every element property.",
  { projectId, detail: z.enum(["summary", "full"]).default("summary") },
  ({ projectId: id, detail }) => ok(svc.describeProject(repo.getProject(id), detail)),
);

const createShape = {
  title: z.string().min(1).max(200).describe("Project title, e.g. 'snooze-math'. Used for export folder names."),
  templateId: z.string().optional().describe("Template mode: template to pour `content` into (list_templates)."),
  aspect: z.enum(["9:16", "4:5", "1:1"]).optional().describe("Canvas. Default: template's aspect, or the inspiration's, or 9:16."),
  content: z.array(SlideContentSchema).optional().describe("Template mode: one entry per slide {purpose, title?, body?, kicker?, footer?, label?, number?, bullets?, image?, messages?, layout?}."),
  slides: z
    .array(z.object({ purpose: z.string(), background: z.unknown().optional(), notes: z.string().optional(), elements: z.array(z.record(z.string(), z.unknown())) }))
    .optional()
    .describe("Freeform mode: full slides with positioned elements (see get_format_reference). Give text elements a role (title/body/kicker/footer) so templates can be applied later."),
  designSystem: z.record(z.string(), z.unknown()).optional().describe("Optional overrides: background, headingFont, bodyFont, textColor, secondaryColor, accentColor, cornerRadius, margin."),
  hookOptions: z.array(z.object({ text: z.string(), type: HookTypeSchema, why: z.string().optional() })).optional().describe("3–5 alternative hooks; the user can swap them in from the editor."),
  ctaOptions: z.array(z.object({ text: z.string(), tier: CtaTierSchema })).optional().describe("CTA alternatives across soft / medium / hard."),
  caption: z.string().max(2200).optional().describe("Post caption to paste when publishing."),
  hookType: HookTypeSchema.optional(),
  ctaType: CtaTierSchema.optional(),
  contentAngle: z.string().max(200).optional().describe("e.g. 'snooze math', 'roommate POV'"),
  sourceInspiration: z.union([z.string(), z.number()]).optional().describe("Inspiration id or number this deck is based on."),
};

tool(
  "create_slideshow",
  "Create a complete slideshow project in one call — either template mode (templateId + content) or freeform mode (slides with elements). Returns the project id, editor URL and layout warnings. Then call preview_slideshow to check it visually.",
  createShape,
  async (args) => {
    const p = svc.createSlideshow(args as svc.CreateSlideshowInput, "agent");
    const preview = await rsvc.previewProject(p.id);
    return ok({ ok: true, projectId: p.id, editorUrl: svc.editorUrl(p.id), slideCount: p.doc.slides.length, warnings: preview.warnings, slides: svc.describeProject(p).slides }, [png(preview.buffer)]);
  },
);

tool(
  "preview_slideshow",
  "Render the whole deck (or chosen slides) as one contact-sheet image so you can check layout, plus warnings for text that overflowed or was shrunk a lot.",
  { projectId, slides: z.array(z.number().int().min(1)).optional().describe("1-based positions; default all.") },
  async ({ projectId: id, slides }) => {
    const r = await rsvc.previewProject(id, slides);
    return ok({ warnings: r.warnings, editorUrl: svc.editorUrl(id) }, [png(r.buffer)]);
  },
);

tool("render_slide", "Render one slide at full export resolution (PNG) for close inspection.", { projectId, slide: z.number().int().min(1) }, async ({ projectId: id, slide }) => {
  const r = await rsvc.renderSingleSlide(id, slide);
  return ok({ width: r.slide.width, height: r.slide.height, warnings: r.warnings }, [png(r.slide.buffer)]);
});

tool(
  "export_slideshow",
  "Export slides to the local exports folder as PNG or JPEG (1080px wide), named 01-hook.png, 02-problem.png…, plus a ZIP and caption.txt. Returns the folder path.",
  { projectId, format: z.enum(["png", "jpeg"]).default("png"), zip: z.boolean().default(true), slides: z.array(z.number().int().min(1)).optional() },
  async ({ projectId: id, format, zip, slides }) => {
    const r = await rsvc.exportById(id, { format, zip, slides });
    return ok({ ok: true, folder: r.dir, zip: r.zipPath, files: r.files.map((f) => path.basename(f)), warnings: r.warnings });
  },
);

tool("set_caption", "Set the post caption saved with the project (exported as caption.txt).", { projectId, caption: z.string().max(2200) }, ({ projectId: id, caption }) =>
  done(mutate(id, "caption", (d) => ({ ...d, caption }))),
);

tool("rename_project", "Rename a project.", { projectId, title: z.string().min(1).max(200) }, ({ projectId: id, title }) => done(mutate(id, "rename", (d) => ({ ...d, title }))));

// ------------------------------------------------------------------ hooks / CTAs

tool(
  "set_hook_options",
  "Store 3–5 alternative hooks on the project; the user sees them in the editor's Hooks panel and can swap one in with a click.",
  { projectId, options: z.array(z.object({ text: z.string().min(1).max(300), type: HookTypeSchema, why: z.string().max(300).optional() })).min(1).max(8) },
  ({ projectId: id, options }) => done(mutate(id, "hook options", (d) => ({ ...d, hookOptions: options.map((o) => ({ ...o, id: shortId("h") })) }))),
);

tool(
  "set_cta_options",
  "Store CTA alternatives (soft / medium / hard) on the project for the editor's CTA panel.",
  { projectId, options: z.array(z.object({ text: z.string().min(1).max(300), tier: CtaTierSchema })).min(1).max(8) },
  ({ projectId: id, options }) => done(mutate(id, "cta options", (d) => ({ ...d, ctaOptions: options.map((o) => ({ ...o, id: shortId("c") })) }))),
);

tool(
  "apply_hook",
  "Put a hook on slide 1: replaces the text of the element with role 'title' (or the given element).",
  { projectId, text: z.string().min(1).max(300), hookType: HookTypeSchema.optional(), element: elementRef.optional() },
  ({ projectId: id, text, hookType, element }) =>
    done(
      mutate(id, "apply hook", (d) => {
        const s = d.slides[0];
        if (!s) throw new Error("Project has no slides.");
        const target = element ?? s.elements.find((e) => e.type === "text" && e.role === "title")?.id ?? s.elements.find((e) => e.type === "text")?.id;
        if (!target) throw new Error("Slide 1 has no text element to hold the hook.");
        const next = ops.setText(d, 1, target, text);
        return { ...next, meta: { ...next.meta, hookType: hookType ?? next.meta.hookType } };
      }),
    ),
);

tool(
  "apply_cta",
  "Put a CTA on the last slide: replaces the text of the element with role 'body' (or 'title', or the given element) and records the CTA tier.",
  { projectId, text: z.string().min(1).max(300), tier: CtaTierSchema, element: elementRef.optional() },
  ({ projectId: id, text, tier, element }) =>
    done(
      mutate(id, "apply cta", (d) => {
        const s = d.slides[d.slides.length - 1];
        if (!s) throw new Error("Project has no slides.");
        const target =
          element ?? s.elements.find((e) => e.type === "text" && e.role === "body")?.id ?? s.elements.find((e) => e.type === "text" && e.role === "title")?.id ?? s.elements.find((e) => e.type === "text")?.id;
        if (!target) throw new Error("The last slide has no text element for the CTA.");
        const next = ops.setText(d, d.slides.length, target, text);
        return { ...next, meta: { ...next.meta, ctaType: tier } };
      }),
    ),
);

// ------------------------------------------------------------------ slides

tool(
  "add_slide",
  "Insert a slide. Give `content` to build it from the project's template (same look as the rest), or `elements` for a freeform slide. `position` is where it ends up (1-based); default is the end.",
  {
    projectId,
    position: z.number().int().min(1).optional(),
    purpose: z.string().min(1).max(40).default("body"),
    content: SlideContentSchema.omit({ purpose: true }).optional(),
    templateId: z.string().optional().describe("Template for `content`; default the project's template."),
    elements: z.array(z.record(z.string(), z.unknown())).optional(),
    background: FillSchema.optional(),
  },
  ({ projectId: id, position, purpose, content, templateId, elements, background }) => {
    let addedId = "";
    const p = mutate(id, "add slide", (d) => {
      let slide: Record<string, unknown>;
      if (content) {
        const tid = templateId ?? d.meta.templateId;
        if (!tid) throw new Error("This project has no template; pass templateId or use `elements`.");
        const t = repo.getTemplate(tid);
        const brand = svc.brandTokens(repo.ensureDefaultBrand());
        const idx = (position ?? d.slides.length + 1) - 1;
        slide = buildSlide(t.spec, SlideContentSchema.parse({ ...content, purpose }), idx, d.slides.length + 1, brand, d.aspect);
      } else {
        slide = { purpose, elements: (elements ?? []).map((e) => ({ ...e, id: typeof e.id === "string" && e.id ? e.id : shortId("e") })) };
      }
      if (background) slide.background = background;
      const r = ops.addSlide(d, { ...slide, purpose } as never, position !== undefined ? position - 1 : undefined);
      addedId = r.slide.id;
      return r.doc;
    });
    return done(p, { slideId: addedId, position: p.doc.slides.findIndex((s) => s.id === addedId) + 1 });
  },
);

tool("duplicate_slide", "Duplicate a slide (the copy goes right after it).", { projectId, slide: slideRef }, ({ projectId: id, slide }) => {
  let newId = "";
  const p = mutate(id, "duplicate slide", (d) => {
    const r = ops.duplicateSlide(d, slide);
    newId = r.slide.id;
    return r.doc;
  });
  return done(p, { slideId: newId });
});

tool("move_slide", "Move a slide to a new 1-based position.", { projectId, slide: slideRef, toPosition: z.number().int().min(1) }, ({ projectId: id, slide, toPosition }) =>
  done(mutate(id, "move slide", (d) => ops.moveSlide(d, slide, toPosition))),
);

tool("delete_slide", "Delete a slide.", { projectId, slide: slideRef }, ({ projectId: id, slide }) => done(mutate(id, "delete slide", (d) => ops.deleteSlide(d, slide))));

tool(
  "update_slide",
  "Change a slide's purpose, background or notes. Pass `elements` to replace the slide's whole element list (rebuild one slide without touching others).",
  { projectId, slide: slideRef, purpose: z.string().min(1).max(40).optional(), background: FillSchema.optional(), notes: z.string().max(2000).optional(), elements: z.array(z.record(z.string(), z.unknown())).optional() },
  ({ projectId: id, slide, purpose, background, notes, elements }) =>
    done(
      mutate(id, "update slide", (d) => {
        const s = ops.getSlide(d, slide);
        const next = { ...s, ...(purpose ? { purpose } : {}), ...(background !== undefined ? { background } : {}), ...(notes !== undefined ? { notes } : {}) };
        if (elements) next.elements = elements.map((e) => ({ ...e, id: typeof e.id === "string" && e.id ? e.id : shortId("e") })) as never;
        return ops.replaceSlide(d, slide, next);
      }),
    ),
);

tool("set_background", "Set the background fill of one slide or all slides.", { projectId, slide: z.union([slideRef, z.literal("all")]), fill: FillSchema }, ({ projectId: id, slide, fill }) =>
  done(
    mutate(id, "background", (d) =>
      slide === "all" ? { ...d, slides: d.slides.map((s) => ({ ...s, background: fill })), designSystem: { ...d.designSystem, background: fill } } : ops.updateSlide(d, slide, { background: fill }),
    ),
  ),
);

tool("copy_slide_style", "Copy background and text styling from one slide to another (matched by element role).", { projectId, from: slideRef, to: slideRef }, ({ projectId: id, from, to }) =>
  done(mutate(id, "copy style", (d) => ops.copySlideStyle(d, from, to))),
);

// ------------------------------------------------------------------ elements

tool(
  "add_element",
  "Add an element to a slide. `element` follows get_format_reference (type, x, y, w, h + type props). Layer: appended on top unless `layer` (0 = bottom) is given.",
  { projectId, slide: slideRef, element: z.record(z.string(), z.unknown()), layer: z.number().int().min(0).optional() },
  ({ projectId: id, slide, element, layer }) => {
    let created = "";
    const p = mutate(id, "add element", (d) => {
      const r = ops.addElement(d, slide, element, layer);
      created = r.element.id;
      return r.doc;
    });
    return done(p, { elementId: created });
  },
);

tool(
  "update_element",
  "Patch an element's properties (only the keys you pass change). Example: {fontSize: 96, color: '#FFFFFF'} or {x: 100, y: 400}.",
  { projectId, slide: slideRef, element: elementRef, patch: z.record(z.string(), z.unknown()) },
  ({ projectId: id, slide, element, patch }) => done(mutate(id, "update element", (d) => ops.updateElement(d, slide, element, patch))),
);

tool(
  "update_elements",
  "Bulk-edit matching elements across slides, e.g. make every title 15% larger ({where:{role:'title'}, fontScale:1.15}) or recolor all body text.",
  {
    projectId,
    where: z.object({ role: z.string().optional(), type: z.enum(["text", "image", "shape", "icon", "chat"]).optional(), slides: z.array(slideRef).optional() }),
    patch: z.record(z.string(), z.unknown()).default({}),
    fontScale: z.number().min(0.3).max(3).optional(),
  },
  ({ projectId: id, where, patch, fontScale }) => {
    let count = 0;
    const p = mutate(id, "bulk update", (d) => {
      const r = ops.updateElementsWhere(d, where, patch, fontScale);
      count = r.count;
      return r.doc;
    });
    return done(p, { updated: count });
  },
);

tool("set_text", "Replace the text of a text element (by id or role). Supports **bold**, __accent__, ==highlight== markup.", { projectId, slide: slideRef, element: elementRef, text: z.string().max(4000) }, ({ projectId: id, slide, element, text }) =>
  done(mutate(id, "set text", (d) => ops.setText(d, slide, element, text))),
);

tool("delete_element", "Delete an element.", { projectId, slide: slideRef, element: elementRef }, ({ projectId: id, slide, element }) =>
  done(mutate(id, "delete element", (d) => ops.deleteElement(d, slide, element))),
);

tool("reorder_element", "Change an element's layer order.", { projectId, slide: slideRef, element: elementRef, move: z.enum(["forward", "backward", "front", "back"]) }, ({ projectId: id, slide, element, move }) =>
  done(mutate(id, "layer order", (d) => ops.reorderElement(d, slide, element, move))),
);

tool(
  "replace_image",
  "Point an image element at another asset (import_asset first for new images).",
  { projectId, slide: slideRef, element: elementRef, assetId: z.string().uuid() },
  ({ projectId: id, slide, element, assetId }) => {
    repo.getAsset(assetId);
    return done(mutate(id, "replace image", (d) => ops.updateElement(d, slide, element, { src: `asset:${assetId}` })));
  },
);

// ------------------------------------------------------------------ inspiration

tool(
  "import_images",
  "Save slide images as an inspiration (screenshots or image files the user gave you, or https image URLs), in slide order.",
  {
    urls: z.array(z.string().url()).max(20).optional(),
    paths: z.array(z.string()).max(20).optional().describe("Absolute local file paths (.png/.jpg/.webp)."),
    sourceUrl: z.string().url().optional().describe("The original post URL, for the record."),
    platform: z.enum(["instagram", "tiktok", "x", "web", "upload"]).optional(),
    caption: z.string().max(4000).optional(),
    author: z.string().max(120).optional(),
  },
  async (args) => {
    const insp = await svc.importImagesAsInspiration(args);
    return ok({ ok: true, inspiration: insp.number, inspirationId: insp.id, slides: insp.images.length, next: "Call get_inspiration to view the slides." });
  },
);

tool("list_inspirations", "List saved inspiration posts (#number, source, slide count, whether analysed).", {}, () =>
  ok(repo.listInspirations().map((i) => ({ number: i.number, id: i.id, title: i.title, platform: i.platform, sourceUrl: i.sourceUrl, slides: i.images.length, analysed: !!i.analysis, format: i.analysis?.formatName, createdAt: i.createdAt }))),
);

tool(
  "get_inspiration",
  "View an inspiration: every slide image (in order) plus any saved analysis and notes. Accepts the #number (e.g. 17) or id.",
  { inspiration: z.union([z.number().int(), z.string()]), includeImages: z.boolean().default(true) },
  ({ inspiration, includeImages }) => {
    const i = repo.getInspiration(inspiration as string | number);
    const images = includeImages
      ? i.images.map((im, k) => {
          const buf = fs.readFileSync(repo.inspirationImagePath(i, k));
          const mime = im.file.endsWith(".png") ? "image/png" : im.file.endsWith(".webp") ? "image/webp" : "image/jpeg";
          return { type: "image" as const, data: buf.toString("base64"), mimeType: mime };
        })
      : [];
    return ok(
      { number: i.number, id: i.id, sourceUrl: i.sourceUrl, platform: i.platform, author: i.author, caption: i.caption, notes: i.notes, slides: i.images.map((im, k) => ({ slide: k + 1, width: im.width, height: im.height })), analysis: i.analysis },
      images,
    );
  },
);

tool(
  "save_inspiration_analysis",
  "Save your structured analysis of an inspiration (format, hook mechanism, content structure, design system, per-slide layout). Paraphrase — never store the original's sentences.",
  { inspiration: z.union([z.number().int(), z.string()]), analysis: InspirationAnalysisSchema, notes: z.string().max(4000).optional() },
  ({ inspiration, analysis, notes }) => {
    const i = repo.getInspiration(inspiration as string | number);
    const u = repo.updateInspiration(i.id, { analysis, notes });
    return ok({ ok: true, inspiration: u.number });
  },
);

// ------------------------------------------------------------------ assets

tool(
  "list_assets",
  "Search the asset library (product screenshots, logo, photos, backgrounds). Filter by category, tag or free text. Use the id with image elements as src 'asset:<id>'.",
  { category: z.enum(repo.ASSET_CATEGORIES).optional(), tag: z.string().optional(), query: z.string().optional() },
  ({ category, tag, query }) =>
    ok(repo.listAssets({ category, tag, query }).map((a) => ({ id: a.id, name: a.originalName, category: a.category, tags: a.tags, width: a.width, height: a.height }))),
);

tool(
  "import_asset",
  "Add an image to the asset library from an https URL or a local file path. Only use images you're allowed to use (the user's own, their product's, or licensed stock) — never photos taken from an inspiration post.",
  { url: z.string().url().optional(), path: z.string().optional(), name: z.string().max(200).optional(), category: z.enum(repo.ASSET_CATEGORIES).default("photo"), tags: z.array(z.string()).max(20).default([]) },
  async (args) => {
    const a = await svc.importAsset(args);
    return ok({ ok: true, assetId: a.id, src: `asset:${a.id}`, width: a.width, height: a.height });
  },
);

// ------------------------------------------------------------------ accounts & performance

const accountRef = z.string().min(1).describe("Account id or handle (e.g. 'yourbrand').");

tool("list_social_accounts", "Instagram/TikTok accounts the user added (handle labels only; the app never signs in), with post counts.", {}, () => ok(social.listAccounts()));

tool(
  "record_posts",
  "Store posts and metrics the user gave you or you read with their permission (e.g. from TikTok Studio or Instagram Insights). Upserts by platform post id and appends a metrics snapshot. slideReach is the share of viewers reaching each slide (0–1, slide 1 first). Posts whose caption matches a deck's caption are linked automatically.",
  {
    account: accountRef,
    posts: z
      .array(
        z.object({
          platformPostId: z.string(),
          url: z.string().url().optional(),
          caption: z.string().optional(),
          kind: z.enum(["photo", "carousel", "video", "unknown"]).optional(),
          slideCount: z.number().int().optional(),
          postedAt: z.string().optional().describe("ISO 8601 with timezone"),
          metrics: social.MetricsSchema.optional(),
        }),
      )
      .min(1)
      .max(200),
  },
  ({ account, posts }) => {
    const a = social.getAccount(account);
    return ok({ ok: true, account: a.handle, ...social.recordPosts(a.id, posts, "agent") });
  },
);

tool(
  "get_post_performance",
  "Posts with their latest metrics and the deck each is linked to.",
  { account: accountRef.optional(), linkedOnly: z.boolean().default(false), limit: z.number().int().min(1).max(500).default(50) },
  ({ account, linkedOnly, limit }) => ok(social.listPosts({ accountId: account ? social.getAccount(account).id : undefined, linkedOnly, limit })),
);

tool(
  "link_post_to_project",
  "Link a published post to the deck that produced it (or unlink with projectId null), so its metrics count toward that deck's hook type, template and CTA tier.",
  { post: z.string().describe("Post id or platform post id"), projectId: z.string().uuid().nullable() },
  ({ post, projectId }) => {
    social.linkPost(post, projectId, "agent");
    return ok({ ok: true });
  },
);

tool(
  "get_performance_summary",
  "What has worked: median views and slide-2 reach, plus shares/saves, grouped by hook type, template, CTA tier and content angle across posts linked to decks. Check this before planning new slideshows. Small samples are flagged.",
  { account: accountRef.optional() },
  ({ account }) => ok(social.performanceSummary({ accountId: account ? social.getAccount(account).id : undefined })),
);

// ------------------------------------------------------------------ start

async function main() {
  repo.ensureDefaultBrand();
  repo.syncBuiltinTemplates();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  const shutdown = async () => {
    await closeRenderer();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
  process.stdin.on("close", shutdown);
}

main().catch((e) => {
  console.error("slideagent MCP failed to start:", e);
  process.exit(1);
});
