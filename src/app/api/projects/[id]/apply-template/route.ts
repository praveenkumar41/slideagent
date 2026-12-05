import { z } from "zod";
import * as repo from "@/core/repo";
import { applyTemplateToDoc } from "@/core/templates/engine";
import { brandTokens } from "@/core/service";
import { handle, json, readJson } from "@/server/http";

/** Returns the restyled document; the editor applies it as an undoable edit. */
export const POST = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const { templateId, doc } = z.object({ templateId: z.string(), doc: z.unknown().optional() }).parse(await readJson(req));
  const p = repo.getProject(id);
  const t = repo.getTemplate(templateId);
  const base = doc ? (await import("@/core/schema")).parseProjectDoc(doc) : p.doc;
  return json({ doc: applyTemplateToDoc(base, t.spec, brandTokens(repo.getBrand(p.brandId))) });
});
