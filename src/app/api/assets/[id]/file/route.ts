import fs from "node:fs";
import * as repo from "@/core/repo";
import { handle } from "@/server/http";

export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const a = repo.getAsset((await params).id);
  const buf = fs.readFileSync(repo.assetPath(a));
  return new Response(buf, { headers: { "content-type": a.mime, "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff" } });
});
