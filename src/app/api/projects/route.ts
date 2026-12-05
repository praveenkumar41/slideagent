import { z } from "zod";
import * as repo from "@/core/repo";
import { ProjectDocSchema, AspectSchema } from "@/core/schema";
import { buildDoc } from "@/core/templates/engine";
import { brandTokens } from "@/core/service";
import { handle, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = handle(async () => json({ projects: repo.listProjects() }));

const CreateBody = z.object({
  title: z.string().min(1).max(200).default("Untitled slideshow"),
  templateId: z.string().optional(),
  aspect: AspectSchema.optional(),
});

/** Create a blank project, or one pre-filled with a template's sample slides. */
export const POST = handle(async (req: Request) => {
  const body = CreateBody.parse(await readJson(req));
  const brand = repo.ensureDefaultBrand();
  if (body.templateId) {
    const t = repo.getTemplate(body.templateId);
    const doc = buildDoc({ template: t.spec, title: body.title, slides: t.spec.sample, brand: brandTokens(brand), aspect: body.aspect });
    const p = repo.createProject({ doc, brandId: brand.id, source: `template: ${t.id}`, templateId: t.id });
    return json({ project: p }, 201);
  }
  const doc = ProjectDocSchema.parse({
    title: body.title,
    aspect: body.aspect ?? "9:16",
    slides: [{ id: "s_first", purpose: "hook", background: "#FFFFFF", elements: [] }],
  });
  return json({ project: repo.createProject({ doc, brandId: brand.id, source: "blank" }) }, 201);
});
