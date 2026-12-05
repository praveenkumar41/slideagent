import fs from "node:fs";
import * as repo from "@/core/repo";
import { handle } from "@/server/http";

export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string; n: string }> }) => {
  const { id, n } = await params;
  const insp = repo.getInspiration(id);
  const idx = Number(n) - 1;
  const file = repo.inspirationImagePath(insp, idx);
  const ext = file.split(".").pop();
  return new Response(fs.readFileSync(file), {
    headers: { "content-type": ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg", "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
  });
});
