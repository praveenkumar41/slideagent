import { z } from "zod";
import * as repo from "@/core/repo";
import { handle, json, readJson } from "@/server/http";

type Ctx = { params: Promise<{ id: string }> };

export const PATCH = handle(async (req: Request, { params }: Ctx) => {
  const body = z.object({ tags: z.array(z.string().max(40)).max(20).optional(), category: z.string().optional(), originalName: z.string().max(200).optional() }).parse(await readJson(req));
  return json({ asset: repo.updateAsset((await params).id, body) });
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  repo.deleteAsset((await params).id);
  return json({ ok: true });
});
