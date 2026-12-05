import * as repo from "@/core/repo";
import { handle, json } from "@/server/http";
import { OpError } from "@/core/ops";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => {
  const u = new URL(req.url);
  return json({ assets: repo.listAssets({ category: u.searchParams.get("category") ?? undefined, tag: u.searchParams.get("tag") ?? undefined, query: u.searchParams.get("q") ?? undefined }) });
});

/** Multipart upload: files[], category, tags (comma separated). */
export const POST = handle(async (req: Request) => {
  const form = await req.formData().catch(() => null);
  if (!form) throw new OpError("Expected multipart form data.");
  const files = form.getAll("files").filter((f): f is File => f instanceof File);
  if (!files.length) throw new OpError("No files uploaded.");
  if (files.length > 30) throw new OpError("Upload at most 30 files at once.");
  const category = String(form.get("category") ?? "photo");
  const tags = String(form.get("tags") ?? "").split(",").filter(Boolean);
  const created = [];
  for (const f of files) created.push(repo.createAsset(Buffer.from(await f.arrayBuffer()), { originalName: f.name, category, tags }));
  return json({ assets: created }, 201);
});
