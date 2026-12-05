import { z } from "zod";
import { exportInWorker } from "@/server/render-client";
import * as repo from "@/core/repo";
import { handle, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
type Ctx = { params: Promise<{ id: string }> };

const Body = z.object({ format: z.enum(["png", "jpeg"]).default("png"), slides: z.array(z.number().int().min(1)).optional(), zip: z.boolean().default(true) });

export const POST = handle(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const body = Body.parse(await readJson(req));
  repo.getProject(id);
  const r = await exportInWorker(id, body);
  return json({ exportId: r.exportId, dir: r.dir, zip: !!r.zipPath, files: r.files.map((f) => f.split("/").pop()), warnings: r.warnings });
});

export const GET = handle(async (_req: Request, { params }: Ctx) => json({ exports: repo.listExports((await params).id) }));
