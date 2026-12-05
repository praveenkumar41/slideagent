import { getAccount, removeAccount } from "@/core/social";
import { handle, json } from "@/server/http";

/** Remove an account and the posts recorded for it. */
export const DELETE = handle(async (_req: Request, { params }: { params: Promise<{ id: string }> }) => {
  const a = getAccount((await params).id);
  removeAccount(a.id);
  return json({ ok: true });
});
