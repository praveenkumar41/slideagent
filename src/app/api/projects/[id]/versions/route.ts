import { z } from "zod";
import * as repo from "@/core/repo";
import { handle, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: Request, { params }: Ctx) => json({ versions: repo.listVersions((await params).id) }));

/** Restore a version (the current state is kept in history first). */
export const POST = handle(async (req: Request, { params }: Ctx) => {
  const { id } = await params;
  const { versionId } = z.object({ versionId: z.string().uuid() }).parse(await readJson(req));
  const cur = repo.getProject(id);
  repo.stashVersion(id, cur.doc, "user", "before restore");
  return json({ project: repo.restoreVersion(id, versionId) });
});
