import { cancelJob, getJob } from "@/server/agent";
import { handle, json } from "@/server/http";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = handle(async (_req: Request, { params }: Ctx) => {
  const job = getJob((await params).id);
  return job ? json({ job }) : json({ error: "Job not found" }, 404);
});

export const DELETE = handle(async (_req: Request, { params }: Ctx) => {
  cancelJob((await params).id);
  return json({ ok: true });
});
