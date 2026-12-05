import * as repo from "@/core/repo";
import { handle, json } from "@/server/http";

export const dynamic = "force-dynamic";

/** Cheap poll used by the editor to notice agent edits. */
export const GET = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => json(repo.getProjectRevision((await params).id)));
