import fs from "node:fs";
import path from "node:path";
import * as repo from "@/core/repo";
import { isInsideDataDir } from "@/core/paths";
import { handle } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const e = repo.getExport((await params).id);
  if (!e.zip_path || !isInsideDataDir(e.zip_path) || !fs.existsSync(e.zip_path)) return new Response("ZIP not found", { status: 404 });
  const buf = fs.readFileSync(e.zip_path);
  return new Response(buf, {
    headers: { "content-type": "application/zip", "content-disposition": `attachment; filename="${path.basename(e.zip_path)}"` },
  });
});
