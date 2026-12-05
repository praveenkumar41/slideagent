import { z } from "zod";
import * as repo from "@/core/repo";
import { handle, json, readJson } from "@/server/http";

type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: Request, { params }: Ctx) => json({ inspiration: repo.getInspiration((await params).id) }));

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const body = z.object({ notes: z.string().max(4000).optional(), title: z.string().max(200).optional() }).parse(await readJson(req));
  return json({ inspiration: repo.updateInspiration(repo.getInspiration((await params).id).id, body) });
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  repo.deleteInspiration((await params).id);
  return json({ ok: true });
});
