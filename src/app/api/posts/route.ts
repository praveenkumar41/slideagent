import { listPosts } from "@/core/social";
import { handle, json } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = handle(async (req: Request) => {
  const u = new URL(req.url);
  return json({ posts: listPosts({ accountId: u.searchParams.get("accountId") ?? undefined, linkedOnly: u.searchParams.get("linked") === "1" }) });
});
