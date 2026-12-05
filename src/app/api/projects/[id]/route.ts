import { z } from "zod";
import * as repo from "@/core/repo";
import { handle, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: Request, { params }: Ctx) => json({ project: repo.getProject((await params).id) }));

const SaveBody = z.object({ doc: z.unknown(), baseRevision: z.number().int().optional() });

/** Full-document save from the editor. Rejected with 409 if an agent wrote in the meantime. */
export const PUT = handle(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const body = SaveBody.parse(await readJson(req));
  const p = repo.saveProjectDoc(id, body.doc, { baseRevision: body.baseRevision, writer: "user" });
  return json({ revision: p.revision, updatedAt: p.updatedAt });
});

const PatchBody = z.object({ title: z.string().min(1).max(200).optional(), status: z.enum(["draft", "ready", "exported", "posted"]).optional() });

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  return json({ project: repo.updateProjectFields(id, PatchBody.parse(await readJson(req))) });
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  repo.deleteProject((await params).id);
  return json({ ok: true });
});
