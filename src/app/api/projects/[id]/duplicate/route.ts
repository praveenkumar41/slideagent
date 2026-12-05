import * as repo from "@/core/repo";
import { handle, json } from "@/server/http";

export const POST = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => json({ project: repo.duplicateProject((await params).id) }, 201));
