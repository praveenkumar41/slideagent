import { z } from "zod";
import { addAccount, listAccounts, PlatformSchema } from "@/core/social";
import { handle, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = handle(async () => json({ accounts: listAccounts() }));

export const POST = handle(async (req: Request) => {
  const body = z.object({ platform: PlatformSchema, handle: z.string().min(1).max(41), label: z.string().max(60).optional() }).parse(await readJson(req));
  return json({ account: addAccount(body) }, 201);
});
