import { z } from "zod";
import * as repo from "@/core/repo";
import { handle, json, readJson } from "@/server/http";

/** Keep the editor's unsaved document in history (used when an edit conflict is resolved in favour of the server). */
export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { doc, reason } = z.object({ doc: z.unknown(), reason: z.string().max(80).default("unsaved local edits") }).parse(await readJson(req));
  repo.stashVersion(id, doc, "user", reason);
  return json({ ok: true });
});
