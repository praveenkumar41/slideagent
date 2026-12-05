/**
 * Typed data access. Every row read from SQLite is parsed; every project
 * document is validated before it is written.
 */
import fs from "node:fs";
import path from "node:path";
import { getDb, newId, nowIso } from "./db";
import { safeJoin } from "./paths";
import { safeParseProjectDoc, parseProjectDoc, type ProjectDoc } from "./schema";
import { TemplateSpecSchema, type TemplateSpec } from "./templates/engine";
import { BUILTIN_TEMPLATES } from "./templates/builtin";
import { BrandProfileSchema, SAMPLE_BRAND, type BrandProfile } from "./brand";
import { validateImage } from "./images";
import { InspirationAnalysisSchema, type InspirationAnalysis } from "./analysis";

export type Writer = "user" | "agent" | "system";

export class NotFoundError extends Error {
  constructor(what: string, id: string) {
    super(`${what} "${id}" not found.`);
  }
}
export class ConflictError extends Error {
  constructor(public currentRevision: number) {
    super(`The project changed (now revision ${currentRevision}). Reload and try again.`);
  }
}

// ---------------------------------------------------------------- brands

export interface BrandRow { id: string; slug: string; name: string; profile: BrandProfile; updatedAt: string }

export function ensureDefaultBrand(): BrandRow {
  const db = getDb();
  const row = db.prepare("SELECT * FROM brands ORDER BY created_at LIMIT 1").get() as Record<string, string> | undefined;
  if (row) return mapBrand(row);
  const id = newId();
  const t = nowIso();
  db.prepare("INSERT INTO brands (id, slug, name, profile_json, created_at, updated_at) VALUES (?,?,?,?,?,?)").run(
    id, "default", SAMPLE_BRAND.name, JSON.stringify(SAMPLE_BRAND), t, t,
  );
  return { id, slug: "default", name: SAMPLE_BRAND.name, profile: SAMPLE_BRAND, updatedAt: t };
}

function mapBrand(row: Record<string, string>): BrandRow {
  const parsed = BrandProfileSchema.safeParse(JSON.parse(row.profile_json));
  return { id: row.id, slug: row.slug, name: row.name, profile: parsed.success ? parsed.data : SAMPLE_BRAND, updatedAt: row.updated_at };
}

export function getBrand(id?: string | null): BrandRow {
  if (!id) return ensureDefaultBrand();
  const row = getDb().prepare("SELECT * FROM brands WHERE id = ?").get(id) as Record<string, string> | undefined;
  return row ? mapBrand(row) : ensureDefaultBrand();
}

export function updateBrandProfile(id: string, profile: BrandProfile): BrandRow {
  const p = BrandProfileSchema.parse(profile);
  getDb().prepare("UPDATE brands SET name = ?, profile_json = ?, updated_at = ? WHERE id = ?").run(p.name, JSON.stringify(p), nowIso(), id);
  return getBrand(id);
}

// ---------------------------------------------------------------- projects

export interface ProjectRow {
  id: string;
  title: string;
  brandId: string | null;
  status: string;
  source: string;
  inspirationId: string | null;
  templateId: string | null;
  doc: ProjectDoc;
  revision: number;
  lastWriter: Writer;
  createdAt: string;
  updatedAt: string;
  /** Set when the stored document was corrupt and a previous version was loaded instead. */
  recoveredFrom?: number;
}

type RawProject = {
  id: string; title: string; brand_id: string | null; status: string; source: string; inspiration_id: string | null;
  template_id: string | null; doc_json: string; revision: number; last_writer: Writer; created_at: string; updated_at: string;
};

function mapProject(r: RawProject): ProjectRow {
  let doc: ProjectDoc | null = null;
  let recoveredFrom: number | undefined;
  try {
    const parsed = safeParseProjectDoc(JSON.parse(r.doc_json));
    if (parsed.ok) doc = parsed.doc;
  } catch {
    /* fall through to recovery */
  }
  if (!doc) {
    // Corrupted-project protection: fall back to the newest version that still validates.
    const versions = getDb()
      .prepare("SELECT revision, doc_json FROM project_versions WHERE project_id = ? ORDER BY created_at DESC LIMIT 50")
      .all(r.id) as { revision: number; doc_json: string }[];
    for (const v of versions) {
      try {
        const parsed = safeParseProjectDoc(JSON.parse(v.doc_json));
        if (parsed.ok) {
          doc = parsed.doc;
          recoveredFrom = v.revision;
          break;
        }
      } catch {
        /* keep looking */
      }
    }
  }
  if (!doc) doc = parseProjectDoc({ title: r.title, slides: [] });
  return {
    id: r.id, title: r.title, brandId: r.brand_id, status: r.status, source: r.source, inspirationId: r.inspiration_id,
    templateId: r.template_id, doc, revision: r.revision, lastWriter: r.last_writer, createdAt: r.created_at,
    updatedAt: r.updated_at, recoveredFrom,
  };
}

export function createProject(input: {
  doc: ProjectDoc; brandId?: string; source?: string; inspirationId?: string | null; templateId?: string | null; writer?: Writer;
}): ProjectRow {
  const doc = parseProjectDoc(input.doc);
  const id = newId();
  const t = nowIso();
  const db = getDb();
  db.transaction(() => {
    db.prepare(
      `INSERT INTO projects (id, title, brand_id, status, source, inspiration_id, template_id, doc_json, revision, last_writer, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,1,?,?,?)`,
    ).run(id, doc.title, input.brandId ?? ensureDefaultBrand().id, "draft", input.source ?? "blank", input.inspirationId ?? null,
      input.templateId ?? doc.meta.templateId ?? null, JSON.stringify(doc), input.writer ?? "user", t, t);
    insertVersion(id, 1, doc, input.writer ?? "user", "created");
  }).immediate();
  return getProject(id);
}

export function getProject(id: string): ProjectRow {
  const r = getDb().prepare("SELECT * FROM projects WHERE id = ?").get(id) as RawProject | undefined;
  if (!r) throw new NotFoundError("Project", id);
  return mapProject(r);
}

export function getProjectRevision(id: string): { revision: number; lastWriter: Writer; updatedAt: string } {
  const r = getDb().prepare("SELECT revision, last_writer, updated_at FROM projects WHERE id = ?").get(id) as
    | { revision: number; last_writer: Writer; updated_at: string } | undefined;
  if (!r) throw new NotFoundError("Project", id);
  return { revision: r.revision, lastWriter: r.last_writer, updatedAt: r.updated_at };
}

export interface ProjectSummary {
  id: string; title: string; status: string; source: string; slideCount: number; aspect: string;
  createdAt: string; updatedAt: string; firstSlide: ProjectDoc["slides"][number] | null; inspirationId: string | null;
}

export function listProjects(limit = 200): ProjectSummary[] {
  const rows = getDb().prepare("SELECT * FROM projects ORDER BY updated_at DESC LIMIT ?").all(limit) as RawProject[];
  return rows.map((r) => {
    const p = mapProject(r);
    return {
      id: p.id, title: p.title, status: p.status, source: p.source, slideCount: p.doc.slides.length, aspect: p.doc.aspect,
      createdAt: p.createdAt, updatedAt: p.updatedAt, firstSlide: p.doc.slides[0] ?? null, inspirationId: p.inspirationId,
    };
  });
}

const VERSION_EVERY_MS = 60_000;
const MAX_VERSIONS = 120;

function insertVersion(projectId: string, revision: number, doc: ProjectDoc, writer: Writer, reason: string) {
  const db = getDb();
  db.prepare("INSERT INTO project_versions (id, project_id, revision, doc_json, writer, reason, created_at) VALUES (?,?,?,?,?,?,?)").run(
    newId(), projectId, revision, JSON.stringify(doc), writer, reason, nowIso(),
  );
  db.prepare(
    `DELETE FROM project_versions WHERE project_id = ? AND id NOT IN
       (SELECT id FROM project_versions WHERE project_id = ? ORDER BY created_at DESC LIMIT ?)`,
  ).run(projectId, projectId, MAX_VERSIONS);
}

function maybeSnapshot(projectId: string, revision: number, doc: ProjectDoc, writer: Writer, reason: string, force = false) {
  const last = getDb()
    .prepare("SELECT writer, created_at FROM project_versions WHERE project_id = ? ORDER BY created_at DESC LIMIT 1")
    .get(projectId) as { writer: Writer; created_at: string } | undefined;
  const stale = !last || Date.now() - Date.parse(last.created_at) > VERSION_EVERY_MS || last.writer !== writer;
  if (force || stale) insertVersion(projectId, revision, doc, writer, reason);
}

/**
 * Save a full document. With `baseRevision` the save is rejected if someone
 * else (e.g. an AI agent) wrote in the meantime.
 */
export function saveProjectDoc(
  id: string,
  docInput: unknown,
  opts: { baseRevision?: number; writer: Writer; reason?: string; snapshot?: boolean },
): ProjectRow {
  const doc = parseProjectDoc(docInput);
  const db = getDb();
  db.transaction(() => {
    const cur = db.prepare("SELECT revision FROM projects WHERE id = ?").get(id) as { revision: number } | undefined;
    if (!cur) throw new NotFoundError("Project", id);
    if (opts.baseRevision !== undefined && opts.baseRevision !== cur.revision) throw new ConflictError(cur.revision);
    const rev = cur.revision + 1;
    db.prepare("UPDATE projects SET doc_json = ?, title = ?, revision = ?, last_writer = ?, updated_at = ? WHERE id = ?").run(
      JSON.stringify(doc), doc.title, rev, opts.writer, nowIso(), id,
    );
    maybeSnapshot(id, rev, doc, opts.writer, opts.reason ?? "edit", opts.snapshot);
  }).immediate();
  return getProject(id);
}

/** Atomic read-modify-write used by agents and server-side operations. */
export function mutateProject(id: string, writer: Writer, reason: string, fn: (doc: ProjectDoc) => ProjectDoc): ProjectRow {
  const db = getDb();
  db.transaction(() => {
    const r = db.prepare("SELECT * FROM projects WHERE id = ?").get(id) as RawProject | undefined;
    if (!r) throw new NotFoundError("Project", id);
    const current = mapProject(r);
    const next = parseProjectDoc(fn(structuredClone(current.doc)));
    const rev = current.revision + 1;
    db.prepare("UPDATE projects SET doc_json = ?, title = ?, revision = ?, last_writer = ?, updated_at = ? WHERE id = ?").run(
      JSON.stringify(next), next.title, rev, writer, nowIso(), id,
    );
    maybeSnapshot(id, rev, next, writer, reason, writer === "agent");
  }).immediate();
  return getProject(id);
}

export function updateProjectFields(id: string, fields: { status?: string; title?: string }) {
  if (fields.title !== undefined) {
    mutateProject(id, "user", "rename", (d) => ({ ...d, title: fields.title! }));
  }
  if (fields.status !== undefined) {
    getDb().prepare("UPDATE projects SET status = ?, updated_at = ? WHERE id = ?").run(fields.status, nowIso(), id);
  }
  return getProject(id);
}

export function duplicateProject(id: string): ProjectRow {
  const p = getProject(id);
  return createProject({
    doc: { ...p.doc, title: `${p.doc.title} (copy)` }, brandId: p.brandId ?? undefined, source: p.source,
    inspirationId: p.inspirationId, templateId: p.templateId,
  });
}

export function deleteProject(id: string) {
  const r = getDb().prepare("DELETE FROM projects WHERE id = ?").run(id);
  if (!r.changes) throw new NotFoundError("Project", id);
}

export function listVersions(projectId: string) {
  return getDb()
    .prepare("SELECT id, revision, writer, reason, created_at FROM project_versions WHERE project_id = ? ORDER BY created_at DESC")
    .all(projectId) as { id: string; revision: number; writer: Writer; reason: string; created_at: string }[];
}

/** Keep a copy of a document in history without changing the live project (used on edit conflicts). */
export function stashVersion(projectId: string, doc: unknown, writer: Writer, reason: string) {
  const p = getProject(projectId);
  insertVersion(projectId, p.revision, parseProjectDoc(doc), writer, reason);
}

export function restoreVersion(projectId: string, versionId: string): ProjectRow {
  const v = getDb().prepare("SELECT doc_json FROM project_versions WHERE id = ? AND project_id = ?").get(versionId, projectId) as
    | { doc_json: string } | undefined;
  if (!v) throw new NotFoundError("Version", versionId);
  return saveProjectDoc(projectId, JSON.parse(v.doc_json), { writer: "user", reason: "restore", snapshot: true });
}

// ---------------------------------------------------------------- templates

export interface TemplateRow { id: string; name: string; description: string; builtin: boolean; spec: TemplateSpec; sourceInspirationId: string | null; updatedAt: string }

let builtinsSynced = false;
export function syncBuiltinTemplates() {
  if (builtinsSynced) return;
  const db = getDb();
  const t = nowIso();
  const upsert = db.prepare(
    `INSERT INTO templates (id, name, description, builtin, spec_json, created_at, updated_at) VALUES (?,?,?,1,?,?,?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, spec_json = excluded.spec_json, builtin = 1, updated_at = excluded.updated_at`,
  );
  db.transaction(() => {
    for (const s of BUILTIN_TEMPLATES) upsert.run(s.id, s.name, s.description, JSON.stringify(s), t, t);
  }).immediate();
  builtinsSynced = true;
}

function mapTemplate(r: Record<string, unknown>): TemplateRow | null {
  const parsed = TemplateSpecSchema.safeParse(JSON.parse(String(r.spec_json)));
  if (!parsed.success) return null;
  return {
    id: String(r.id), name: String(r.name), description: String(r.description), builtin: !!r.builtin, spec: parsed.data,
    sourceInspirationId: (r.source_inspiration_id as string) ?? null, updatedAt: String(r.updated_at),
  };
}

export function listTemplates(): TemplateRow[] {
  syncBuiltinTemplates();
  const rows = getDb().prepare("SELECT * FROM templates ORDER BY builtin DESC, created_at ASC").all() as Record<string, unknown>[];
  return rows.map(mapTemplate).filter((x): x is TemplateRow => !!x);
}

export function getTemplate(id: string): TemplateRow {
  syncBuiltinTemplates();
  const r = getDb().prepare("SELECT * FROM templates WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  const t = r && mapTemplate(r);
  if (!t) throw new NotFoundError("Template", id);
  return t;
}

export function saveTemplate(spec: TemplateSpec, opts: { sourceInspirationId?: string | null } = {}): TemplateRow {
  syncBuiltinTemplates();
  const s = TemplateSpecSchema.parse(spec);
  const existing = getDb().prepare("SELECT builtin FROM templates WHERE id = ?").get(s.id) as { builtin: number } | undefined;
  if (existing?.builtin) throw new Error(`"${s.id}" is a built-in template id. Choose another id.`);
  const t = nowIso();
  getDb()
    .prepare(
      `INSERT INTO templates (id, name, description, builtin, spec_json, source_inspiration_id, created_at, updated_at) VALUES (?,?,?,0,?,?,?,?)
       ON CONFLICT(id) DO UPDATE SET name = excluded.name, description = excluded.description, spec_json = excluded.spec_json, updated_at = excluded.updated_at`,
    )
    .run(s.id, s.name, s.description, JSON.stringify(s), opts.sourceInspirationId ?? null, t, t);
  return getTemplate(s.id);
}

export function deleteTemplate(id: string) {
  const t = getTemplate(id);
  if (t.builtin) throw new Error("Built-in templates can't be deleted.");
  getDb().prepare("DELETE FROM templates WHERE id = ?").run(id);
}

// ---------------------------------------------------------------- assets

export const ASSET_CATEGORIES = ["app-ui", "logo", "product", "background", "photo", "icon", "avatar"] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];

export interface AssetRow {
  id: string; filename: string; originalName: string; mime: string; width: number; height: number; bytes: number;
  category: string; tags: string[]; sourceUrl: string | null; createdAt: string;
}

function mapAsset(r: Record<string, unknown>): AssetRow {
  return {
    id: String(r.id), filename: String(r.filename), originalName: String(r.original_name), mime: String(r.mime),
    width: Number(r.width), height: Number(r.height), bytes: Number(r.bytes), category: String(r.category),
    tags: JSON.parse(String(r.tags_json)) as string[], sourceUrl: (r.source_url as string) ?? null, createdAt: String(r.created_at),
  };
}

export function normalizeTags(tags: string[] | undefined): string[] {
  return [...new Set((tags ?? []).map((t) => t.trim().toLowerCase().replace(/\s+/g, "-").slice(0, 40)).filter(Boolean))].slice(0, 20);
}

export function createAsset(buf: Buffer, opts: { originalName: string; category?: string; tags?: string[]; sourceUrl?: string | null }): AssetRow {
  const info = validateImage(buf);
  const id = newId();
  const filename = `${id}.${info.ext}`;
  fs.writeFileSync(safeJoin("assets", filename), buf);
  const category = (ASSET_CATEGORIES as readonly string[]).includes(opts.category ?? "") ? opts.category! : "photo";
  getDb()
    .prepare(
      `INSERT INTO assets (id, filename, original_name, mime, width, height, bytes, category, tags_json, source_url, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(id, filename, path.basename(opts.originalName).slice(0, 200) || filename, info.mime, info.width, info.height, buf.length,
      category, JSON.stringify(normalizeTags(opts.tags)), opts.sourceUrl ?? null, nowIso());
  return getAsset(id);
}

export function getAsset(id: string): AssetRow {
  const r = getDb().prepare("SELECT * FROM assets WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  if (!r) throw new NotFoundError("Asset", id);
  return mapAsset(r);
}

export function findAsset(id: string): AssetRow | null {
  const r = getDb().prepare("SELECT * FROM assets WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return r ? mapAsset(r) : null;
}

export function assetPath(a: AssetRow): string {
  return safeJoin("assets", a.filename);
}

export function listAssets(filter: { category?: string; tag?: string; query?: string } = {}): AssetRow[] {
  const rows = (getDb().prepare("SELECT * FROM assets ORDER BY created_at DESC").all() as Record<string, unknown>[]).map(mapAsset);
  const q = filter.query?.toLowerCase().trim();
  const tag = filter.tag?.toLowerCase().trim();
  return rows.filter(
    (a) =>
      (!filter.category || a.category === filter.category) &&
      (!tag || a.tags.includes(tag)) &&
      (!q || a.originalName.toLowerCase().includes(q) || a.tags.some((t) => t.includes(q)) || a.category.includes(q)),
  );
}

export function updateAsset(id: string, fields: { tags?: string[]; category?: string; originalName?: string }) {
  const a = getAsset(id);
  const category = fields.category && (ASSET_CATEGORIES as readonly string[]).includes(fields.category) ? fields.category : a.category;
  getDb()
    .prepare("UPDATE assets SET tags_json = ?, category = ?, original_name = ? WHERE id = ?")
    .run(JSON.stringify(fields.tags ? normalizeTags(fields.tags) : a.tags), category, fields.originalName?.slice(0, 200) ?? a.originalName, id);
  return getAsset(id);
}

export function deleteAsset(id: string) {
  const a = getAsset(id);
  getDb().prepare("DELETE FROM assets WHERE id = ?").run(id);
  fs.rmSync(assetPath(a), { force: true });
}

// ---------------------------------------------------------------- inspirations

export interface InspirationImage { file: string; width: number; height: number; sourceUrl?: string }
export interface InspirationRow {
  id: string; number: number; sourceUrl: string | null; platform: string; title: string; images: InspirationImage[];
  analysis: InspirationAnalysis | null; notes: string; caption: string; author: string; createdAt: string; updatedAt: string;
}

function mapInspiration(r: Record<string, unknown>): InspirationRow {
  let analysis: InspirationAnalysis | null = null;
  if (r.analysis_json) {
    const p = InspirationAnalysisSchema.safeParse(JSON.parse(String(r.analysis_json)));
    analysis = p.success ? p.data : null;
  }
  return {
    id: String(r.id), number: Number(r.number), sourceUrl: (r.source_url as string) ?? null, platform: String(r.platform),
    title: String(r.title), images: JSON.parse(String(r.images_json)), analysis, notes: String(r.notes), caption: String(r.caption),
    author: String(r.author), createdAt: String(r.created_at), updatedAt: String(r.updated_at),
  };
}

export function createInspiration(input: {
  images: { buf: Buffer; sourceUrl?: string }[]; sourceUrl?: string | null; platform: string; title?: string; caption?: string; author?: string;
}): InspirationRow {
  if (!input.images.length) throw new Error("At least one image is required.");
  if (input.images.length > 20) throw new Error("At most 20 slides per inspiration.");
  const validated = input.images.map((im) => ({ ...im, info: validateImage(im.buf) }));
  const id = newId();
  const db = getDb();
  const images: InspirationImage[] = validated.map((im, i) => {
    const file = `${String(i + 1).padStart(2, "0")}.${im.info.ext}`;
    fs.mkdirSync(safeJoin("inspiration", id), { recursive: true });
    fs.writeFileSync(safeJoin("inspiration", id, file), im.buf);
    return { file, width: im.info.width, height: im.info.height, sourceUrl: im.sourceUrl };
  });
  const t = nowIso();
  db.transaction(() => {
    const n = (db.prepare("SELECT COALESCE(MAX(number), 0) + 1 AS n FROM inspirations").get() as { n: number }).n;
    db.prepare(
      `INSERT INTO inspirations (id, number, source_url, platform, title, images_json, notes, caption, author, created_at, updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    ).run(id, n, input.sourceUrl ?? null, input.platform, input.title ?? "", JSON.stringify(images), "", (input.caption ?? "").slice(0, 4000),
      (input.author ?? "").slice(0, 120), t, t);
  }).immediate();
  return getInspiration(id);
}

export function getInspiration(idOrNumber: string | number): InspirationRow {
  const db = getDb();
  const asNum = typeof idOrNumber === "number" ? idOrNumber : /^#?\d+$/.test(idOrNumber) ? Number(String(idOrNumber).replace("#", "")) : null;
  const r = (asNum !== null
    ? db.prepare("SELECT * FROM inspirations WHERE number = ?").get(asNum)
    : db.prepare("SELECT * FROM inspirations WHERE id = ?").get(idOrNumber)) as Record<string, unknown> | undefined;
  if (!r) throw new NotFoundError("Inspiration", String(idOrNumber));
  return mapInspiration(r);
}

export function listInspirations(): InspirationRow[] {
  return (getDb().prepare("SELECT * FROM inspirations ORDER BY number DESC").all() as Record<string, unknown>[]).map(mapInspiration);
}

export function inspirationImagePath(insp: InspirationRow, index: number): string {
  const im = insp.images[index];
  if (!im) throw new NotFoundError("Inspiration image", `${insp.number}/${index + 1}`);
  return safeJoin("inspiration", insp.id, im.file);
}

export function updateInspiration(id: string, fields: { analysis?: InspirationAnalysis; notes?: string; title?: string }) {
  const cur = getInspiration(id);
  const analysis = fields.analysis ? InspirationAnalysisSchema.parse(fields.analysis) : cur.analysis;
  getDb()
    .prepare("UPDATE inspirations SET analysis_json = ?, notes = ?, title = ?, updated_at = ? WHERE id = ?")
    .run(analysis ? JSON.stringify(analysis) : null, (fields.notes ?? cur.notes).slice(0, 4000),
      (fields.title ?? (cur.title || analysis?.summary?.slice(0, 120) || "")).slice(0, 200), nowIso(), cur.id);
  return getInspiration(cur.id);
}

export function deleteInspiration(id: string) {
  const insp = getInspiration(id);
  getDb().prepare("DELETE FROM inspirations WHERE id = ?").run(insp.id);
  fs.rmSync(safeJoin("inspiration", insp.id), { recursive: true, force: true });
}

// ---------------------------------------------------------------- generations / exports

export function recordGeneration(g: {
  projectId: string; hook?: string; hookType?: string; templateId?: string; contentAngle?: string; ctaType?: string;
  slideCount: number; sourceInspirationId?: string | null; agent?: string;
}) {
  getDb()
    .prepare(
      `INSERT INTO generations (id, project_id, hook, hook_type, template_id, content_angle, cta_type, slide_count, source_inspiration_id, agent, created_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(newId(), g.projectId, g.hook ?? null, g.hookType ?? null, g.templateId ?? null, g.contentAngle ?? null, g.ctaType ?? null,
      g.slideCount, g.sourceInspirationId ?? null, g.agent ?? "mcp", nowIso());
}

export function recordExport(e: { projectId: string; format: string; dir: string; zipPath: string | null; files: string[] }) {
  const id = newId();
  getDb()
    .prepare("INSERT INTO exports (id, project_id, format, dir, zip_path, files_json, created_at) VALUES (?,?,?,?,?,?,?)")
    .run(id, e.projectId, e.format, e.dir, e.zipPath, JSON.stringify(e.files), nowIso());
  getDb().prepare("UPDATE projects SET status = 'exported' WHERE id = ?").run(e.projectId);
  return id;
}

export function listExports(projectId: string) {
  return getDb().prepare("SELECT * FROM exports WHERE project_id = ? ORDER BY created_at DESC").all(projectId) as {
    id: string; format: string; dir: string; zip_path: string | null; files_json: string; created_at: string;
  }[];
}

export function getExport(id: string) {
  const r = getDb().prepare("SELECT * FROM exports WHERE id = ?").get(id) as
    | { id: string; project_id: string; format: string; dir: string; zip_path: string | null; files_json: string; created_at: string } | undefined;
  if (!r) throw new NotFoundError("Export", id);
  return r;
}
