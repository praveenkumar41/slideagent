import { afterAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import { fixture, setupTempDataDir } from "../helpers";

setupTempDataDir("repo");
const repo = await import("@/core/repo");
const { getDb, closeDb } = await import("@/core/db");
const { parseProjectDoc } = await import("@/core/schema");
const ops = await import("@/core/ops");
afterAll(() => closeDb());

const doc = (title = "Deck") => parseProjectDoc({ title, slides: [{ id: "s1", purpose: "hook", elements: [{ id: "t", role: "title", type: "text", x: 0, y: 0, w: 100, h: 100, text: "Hi" }] }] });

describe("projects", () => {
  it("create → edit → save → reload", () => {
    const p = repo.createProject({ doc: doc() });
    const edited = ops.addSlide(ops.setText(p.doc, 1, "title", "Changed"), { purpose: "cta" }).doc;
    const saved = repo.saveProjectDoc(p.id, edited, { baseRevision: p.revision, writer: "user" });
    expect(saved.revision).toBe(2);
    const reloaded = repo.getProject(p.id);
    expect(reloaded.doc.slides).toHaveLength(2);
    expect(reloaded.doc.slides[0].elements[0].type === "text" && reloaded.doc.slides[0].elements[0].text).toBe("Changed");
  });

  it("rejects a stale save after an agent edit (no silent overwrite)", () => {
    const p = repo.createProject({ doc: doc() });
    repo.mutateProject(p.id, "agent", "agent edit", (d) => ops.setText(d, 1, "title", "From agent"));
    expect(() => repo.saveProjectDoc(p.id, doc(), { baseRevision: p.revision, writer: "user" })).toThrow(repo.ConflictError);
    expect(repo.getProject(p.id).lastWriter).toBe("agent");
  });

  it("never persists an invalid document", () => {
    const p = repo.createProject({ doc: doc() });
    expect(() => repo.saveProjectDoc(p.id, { title: "", slides: "nope" }, { writer: "user" })).toThrow();
    expect(() => repo.mutateProject(p.id, "agent", "bad", (d) => ({ ...d, slides: [{ ...d.slides[0], background: "url(x)" }] } as never))).toThrow();
    expect(repo.getProject(p.id).revision).toBe(1);
  });

  it("recovers from a corrupted stored document using version history", () => {
    const p = repo.createProject({ doc: doc("Recover me") });
    getDb().prepare("UPDATE projects SET doc_json = ? WHERE id = ?").run("{corrupt", p.id);
    const r = repo.getProject(p.id);
    expect(r.recoveredFrom).toBe(1);
    expect(r.doc.title).toBe("Recover me");
  });

  it("keeps versions and restores them", () => {
    const p = repo.createProject({ doc: doc() });
    repo.mutateProject(p.id, "agent", "rewrite", (d) => ops.setText(d, 1, "title", "v2"));
    const versions = repo.listVersions(p.id);
    const first = versions.find((v) => v.reason === "created")!;
    const restored = repo.restoreVersion(p.id, first.id);
    expect(restored.doc.slides[0].elements[0].type === "text" && restored.doc.slides[0].elements[0].text).toBe("Hi");
  });

  it("duplicates and deletes", () => {
    const p = repo.createProject({ doc: doc("Original") });
    const copy = repo.duplicateProject(p.id);
    expect(copy.title).toBe("Original (copy)");
    repo.deleteProject(p.id);
    expect(() => repo.getProject(p.id)).toThrow(repo.NotFoundError);
  });
});

describe("inspirations and assets", () => {
  it("numbers inspirations sequentially and finds them by #number", () => {
    const img = { buf: fs.readFileSync(fixture("IMG_001.jpg")) };
    const a = repo.createInspiration({ images: [img, { buf: fs.readFileSync(fixture("IMG_002.jpg")) }], platform: "upload" });
    const b = repo.createInspiration({ images: [img], platform: "upload" });
    expect(b.number).toBe(a.number + 1);
    expect(repo.getInspiration(`#${a.number}`).id).toBe(a.id);
    expect(fs.existsSync(repo.inspirationImagePath(a, 1))).toBe(true);
  });

  it("stores tagged assets and searches by tag", () => {
    const a = repo.createAsset(fs.readFileSync(fixture("IMG_003.jpg")), { originalName: "../../evil name.jpg", category: "photo", tags: ["Bed", "morning light"] });
    expect(a.originalName).toBe("evil name.jpg");
    expect(a.tags).toEqual(["bed", "morning-light"]);
    expect(repo.listAssets({ tag: "bed" }).map((x) => x.id)).toContain(a.id);
    expect(() => repo.createAsset(Buffer.from("not an image"), { originalName: "x.png" })).toThrow();
  });

  it("seeds the 12+ built-in templates and protects them", () => {
    expect(repo.listTemplates().filter((t) => t.builtin).length).toBeGreaterThanOrEqual(12);
    expect(() => repo.deleteTemplate("notes-app")).toThrow(/Built-in/);
  });
});
