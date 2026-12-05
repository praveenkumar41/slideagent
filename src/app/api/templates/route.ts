import { z } from "zod";
import * as repo from "@/core/repo";
import { templateFromDoc } from "@/core/templates/engine";
import { slugify } from "@/core/text";
import { handle, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = handle(async () => json({ templates: repo.listTemplates() }));

/** "Save current design as template". */
export const POST = handle(async (req: Request) => {
  const body = z.object({ projectId: z.string().uuid(), name: z.string().min(1).max(80), description: z.string().max(400).default("") }).parse(await readJson(req));
  const p = repo.getProject(body.projectId);
  let id = slugify(body.name, 50);
  if (repo.listTemplates().some((t) => t.id === id && t.builtin)) id = `${id}-custom`;
  const spec = templateFromDoc(p.doc, id, body.name, body.description);
  return json({ template: repo.saveTemplate(spec, { sourceInspirationId: p.inspirationId }) }, 201);
});
