import * as repo from "@/core/repo";
import { BrandProfileSchema } from "@/core/brand";
import { handle, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";

export const GET = handle(async () => json({ brand: repo.ensureDefaultBrand() }));

export const PUT = handle(async (req: Request) => {
  const b = repo.ensureDefaultBrand();
  const profile = BrandProfileSchema.parse(await readJson(req));
  return json({ brand: repo.updateBrandProfile(b.id, profile) });
});
