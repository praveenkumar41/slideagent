import * as repo from "@/core/repo";
import { handle, json } from "@/server/http";

type Ctx = { params: Promise<{ id: string }> };
export const GET = handle(async (_req: Request, { params }: Ctx) => json({ template: repo.getTemplate((await params).id) }));
export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  repo.deleteTemplate((await params).id);
  return json({ ok: true });
});
