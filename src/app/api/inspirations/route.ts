import * as repo from "@/core/repo";
import * as svc from "@/core/service";
import { OpError } from "@/core/ops";
import { handle, json } from "@/server/http";

export const dynamic = "force-dynamic";
export const maxDuration = 120;

export const GET = handle(async () => json({ inspirations: repo.listInspirations() }));

/** Screenshots (multipart files[] + optional sourceUrl kept as a reference). */
export const POST = handle(async (req: Request) => {
  const form = await req.formData().catch(() => null);
  if (!form) throw new OpError("Expected multipart files.");
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!files.length) throw new OpError("Add at least one screenshot.");
  const sourceUrl = String(form.get("sourceUrl") ?? "").trim() || undefined;
  const buffers = await Promise.all(files.map(async (f) => ({ buf: Buffer.from(await f.arrayBuffer()), name: f.name })));
  const insp = await svc.importImagesAsInspiration({ buffers, sourceUrl, platform: sourceUrl ? undefined : "upload" });
  return json({ inspiration: insp }, 201);
});
