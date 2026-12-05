import { z } from "zod";
import * as repo from "@/core/repo";
import { listJobs, reapOrphanJobs, startJob } from "@/server/agent";
import { handle, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => {
  reapOrphanJobs();
  const u = new URL(req.url);
  return json({ jobs: listJobs({ projectId: u.searchParams.get("projectId") ?? undefined, inspirationId: u.searchParams.get("inspirationId") ?? undefined }) });
});

const Body = z.object({
  kind: z.enum(["replicate", "edit", "generate"]),
  projectId: z.string().uuid().optional(),
  inspiration: z.union([z.string(), z.number()]).optional(),
  instruction: z.string().max(4000).optional(),
  selectedSlide: z.number().int().min(1).optional(),
});

export const POST = handle(async (req: Request) => {
  const b = Body.parse(await readJson(req));
  if (b.kind === "edit" && !b.projectId) throw new Error("Editing needs a projectId.");
  if (b.kind === "edit" && !b.instruction?.trim()) throw new Error("Tell Claude what to change.");
  if (b.kind === "generate" && !b.instruction?.trim()) throw new Error("Describe the slideshow you want.");
  let inspirationId: string | undefined;
  let inspirationNumber: number | undefined;
  if (b.kind === "replicate") {
    if (b.inspiration === undefined) throw new Error("Replicating needs an inspiration.");
    const i = repo.getInspiration(b.inspiration as string | number);
    inspirationId = i.id;
    inspirationNumber = i.number;
  }
  if (b.projectId) repo.getProject(b.projectId);
  return json({ job: startJob({ kind: b.kind, projectId: b.projectId, inspirationId, inspirationNumber, instruction: b.instruction, selectedSlide: b.selectedSlide }) }, 201);
});
