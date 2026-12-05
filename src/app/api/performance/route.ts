import { performanceSummary } from "@/core/social";
import { handle, json } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => json({ summary: performanceSummary({ accountId: new URL(req.url).searchParams.get("accountId") ?? undefined }) }));
