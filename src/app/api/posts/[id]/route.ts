import { z } from "zod";
import { linkPost, setManualMetrics } from "@/core/social";
import { handle, json, readJson } from "@/server/http";

/** Link a post to the deck it came from, and/or record downloads & purchases attributed to it. */
export const PATCH = handle(async (req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const body = z
    .object({
      projectId: z.string().uuid().nullable().optional(),
      downloads: z.number().int().min(0).nullable().optional(),
      purchases: z.number().int().min(0).nullable().optional(),
      profileVisits: z.number().int().min(0).nullable().optional(),
    })
    .parse(await readJson(req));
  if (body.projectId !== undefined) linkPost(id, body.projectId, "manual");
  if (body.downloads !== undefined || body.purchases !== undefined || body.profileVisits !== undefined) setManualMetrics(id, body);
  return json({ ok: true });
});
