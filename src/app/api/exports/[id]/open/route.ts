import * as repo from "@/core/repo";
import { openFolder } from "@/core/service";
import { handle, json } from "@/server/http";

/** Reveal an export folder in Finder (path comes from the DB, never from the request). */
export const POST = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const e = repo.getExport((await params).id);
  await openFolder(e.dir);
  return json({ ok: true });
});
