/**
 * Connected social accounts, their posts and post metrics. Posts can exist
 * before they are linked to the deck that produced them; once linked, the
 * deck's generation metadata (hook type, template, CTA tier…) lets agents
 * learn what works.
 */
import { z } from "zod";
import { getDb, newId, nowIso } from "./db";
import { NotFoundError } from "./repo";

export const PlatformSchema = z.enum(["instagram", "tiktok"]);
export type Platform = z.infer<typeof PlatformSchema>;

export type AccountStatus = "not_connected" | "connected" | "expired" | "blocked" | "error";

export interface SocialAccount {
  id: string; platform: Platform; handle: string; label: string; status: AccountStatus; statusDetail: string;
  lastCheckedAt: string | null; lastSyncedAt: string | null; createdAt: string; postCount: number;
}

export function normalizeHandle(h: string): string {
  return h.trim().replace(/^@+/, "").toLowerCase();
}

function mapAccount(r: Record<string, unknown>): SocialAccount {
  return {
    id: String(r.id), platform: r.platform as Platform, handle: String(r.handle), label: String(r.label), status: r.status as AccountStatus,
    statusDetail: String(r.status_detail), lastCheckedAt: (r.last_checked_at as string) ?? null, lastSyncedAt: (r.last_synced_at as string) ?? null,
    createdAt: String(r.created_at), postCount: Number(r.post_count ?? 0),
  };
}

const ACCOUNT_SELECT = "SELECT a.*, (SELECT COUNT(*) FROM social_posts p WHERE p.account_id = a.id) AS post_count FROM social_accounts a";

export function listAccounts(platform?: Platform): SocialAccount[] {
  const rows = platform
    ? getDb().prepare(`${ACCOUNT_SELECT} WHERE a.platform = ? ORDER BY a.created_at`).all(platform)
    : getDb().prepare(`${ACCOUNT_SELECT} ORDER BY a.platform, a.created_at`).all();
  return (rows as Record<string, unknown>[]).map(mapAccount);
}

export function getAccount(idOrHandle: string): SocialAccount {
  const db = getDb();
  const r = (db.prepare(`${ACCOUNT_SELECT} WHERE a.id = ?`).get(idOrHandle) ??
    db.prepare(`${ACCOUNT_SELECT} WHERE a.handle = ?`).get(normalizeHandle(idOrHandle))) as Record<string, unknown> | undefined;
  if (!r) throw new NotFoundError("Account", idOrHandle);
  return mapAccount(r);
}

export function addAccount(input: { platform: Platform; handle: string; label?: string }): SocialAccount {
  const handle = normalizeHandle(input.handle);
  if (!/^[a-z0-9._]{1,40}$/.test(handle)) throw new Error("Handles may only contain letters, numbers, dots and underscores.");
  const existing = getDb().prepare("SELECT id FROM social_accounts WHERE platform = ? AND handle = ?").get(input.platform, handle) as { id: string } | undefined;
  if (existing) return getAccount(existing.id);
  const id = newId();
  getDb().prepare("INSERT INTO social_accounts (id, platform, handle, label, created_at) VALUES (?,?,?,?,?)").run(id, input.platform, handle, (input.label ?? "").slice(0, 60), nowIso());
  return getAccount(id);
}

export function setAccountStatus(id: string, status: AccountStatus, detail = "") {
  getDb().prepare("UPDATE social_accounts SET status = ?, status_detail = ?, last_checked_at = ? WHERE id = ?").run(status, detail.slice(0, 500), nowIso(), id);
}

export function markSynced(id: string) {
  getDb().prepare("UPDATE social_accounts SET last_synced_at = ? WHERE id = ?").run(nowIso(), id);
}

export function removeAccount(id: string) {
  const r = getDb().prepare("DELETE FROM social_accounts WHERE id = ?").run(id);
  if (!r.changes) throw new NotFoundError("Account", id);
}

// ------------------------------------------------------------------ posts + metrics

export const MetricsSchema = z.object({
  views: z.number().int().min(0).nullish(),
  likes: z.number().int().min(0).nullish(),
  comments: z.number().int().min(0).nullish(),
  shares: z.number().int().min(0).nullish(),
  saves: z.number().int().min(0).nullish(),
  reposts: z.number().int().min(0).nullish(),
  profileVisits: z.number().int().min(0).nullish(),
  downloads: z.number().int().min(0).nullish(),
  purchases: z.number().int().min(0).nullish(),
  avgSlidesViewed: z.number().min(0).max(40).nullish(),
  /** Share of viewers reaching each slide, 0–1, slide 1 first. */
  slideReach: z.array(z.number().min(0).max(1)).max(40).nullish(),
  finishRate: z.number().min(0).max(1).nullish(),
});
export type Metrics = z.infer<typeof MetricsSchema>;

export const PostInputSchema = z.object({
  platformPostId: z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/),
  url: z.string().url().max(500).nullish(),
  caption: z.string().max(4000).nullish(),
  kind: z.enum(["photo", "carousel", "video", "unknown"]).default("unknown"),
  slideCount: z.number().int().min(0).max(40).nullish(),
  postedAt: z.string().datetime({ offset: true }).nullish(),
  metrics: MetricsSchema.nullish(),
});
export type PostInput = z.input<typeof PostInputSchema>;

export interface SocialPost {
  id: string; accountId: string; handle: string; platform: Platform; platformPostId: string; url: string | null; caption: string; kind: string;
  slideCount: number | null; postedAt: string | null; projectId: string | null; projectTitle: string | null; linkMethod: string | null;
  metrics: (Metrics & { capturedAt: string; source: string }) | null;
}

const normCaption = (s: string) => s.toLowerCase().replace(/#[\p{L}\p{N}_]+/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** Upsert posts and append a metrics snapshot for each. Returns counts. Auto-links posts whose caption matches a deck's caption. */
export function recordPosts(accountId: string, posts: PostInput[], source: "sync" | "agent" | "manual" = "sync") {
  const account = getAccount(accountId);
  const parsed = posts.map((p) => PostInputSchema.parse(p));
  const db = getDb();
  const projectCaptions = (db.prepare("SELECT id, doc_json FROM projects").all() as { id: string; doc_json: string }[])
    .map((r) => {
      try {
        return { id: r.id, caption: normCaption(String(JSON.parse(r.doc_json).caption ?? "")) };
      } catch {
        return { id: r.id, caption: "" };
      }
    })
    .filter((x) => x.caption.length >= 12);
  let created = 0;
  let linked = 0;
  const t = nowIso();
  db.transaction(() => {
    for (const p of parsed) {
      const existing = db.prepare("SELECT id, project_id FROM social_posts WHERE account_id = ? AND platform_post_id = ?").get(account.id, p.platformPostId) as
        | { id: string; project_id: string | null } | undefined;
      let postId = existing?.id;
      if (!postId) {
        postId = newId();
        created++;
        db.prepare(
          `INSERT INTO social_posts (id, account_id, platform, platform_post_id, url, caption, kind, slide_count, posted_at, created_at, updated_at)
           VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
        ).run(postId, account.id, account.platform, p.platformPostId, p.url ?? null, p.caption ?? "", p.kind, p.slideCount ?? null, p.postedAt ?? null, t, t);
      } else {
        db.prepare(
          `UPDATE social_posts SET url = COALESCE(?, url), caption = CASE WHEN ? <> '' THEN ? ELSE caption END, kind = CASE WHEN ? <> 'unknown' THEN ? ELSE kind END,
           slide_count = COALESCE(?, slide_count), posted_at = COALESCE(?, posted_at), updated_at = ? WHERE id = ?`,
        ).run(p.url ?? null, p.caption ?? "", p.caption ?? "", p.kind, p.kind, p.slideCount ?? null, p.postedAt ?? null, t, postId);
      }
      if (!existing?.project_id && p.caption) {
        const c = normCaption(p.caption);
        const match = projectCaptions.find((x) => x.caption === c);
        if (match) {
          db.prepare("UPDATE social_posts SET project_id = ?, link_method = 'caption' WHERE id = ?").run(match.id, postId);
          linked++;
        }
      }
      const m = p.metrics;
      if (m && Object.values(m).some((v) => v !== null && v !== undefined)) {
        db.prepare(
          `INSERT INTO social_post_metrics (id, social_post_id, captured_at, source, views, likes, comments, shares, saves, reposts, profile_visits, downloads, purchases, avg_slides_viewed, slide_reach_json, finish_rate)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        ).run(newId(), postId, t, source, m.views ?? null, m.likes ?? null, m.comments ?? null, m.shares ?? null, m.saves ?? null, m.reposts ?? null,
          m.profileVisits ?? null, m.downloads ?? null, m.purchases ?? null, m.avgSlidesViewed ?? null, m.slideReach ? JSON.stringify(m.slideReach) : null, m.finishRate ?? null);
      }
    }
  }).immediate();
  markSynced(account.id);
  return { received: parsed.length, created, autoLinked: linked };
}

function mapPost(r: Record<string, unknown>): SocialPost {
  const hasMetrics = r.captured_at !== null && r.captured_at !== undefined;
  const num = (v: unknown) => (v === null || v === undefined ? null : Number(v));
  return {
    id: String(r.id), accountId: String(r.account_id), handle: String(r.handle), platform: r.platform as Platform, platformPostId: String(r.platform_post_id),
    url: (r.url as string) ?? null, caption: String(r.caption), kind: String(r.kind), slideCount: num(r.slide_count), postedAt: (r.posted_at as string) ?? null,
    projectId: (r.project_id as string) ?? null, projectTitle: (r.project_title as string) ?? null, linkMethod: (r.link_method as string) ?? null,
    metrics: hasMetrics
      ? {
          capturedAt: String(r.captured_at), source: String(r.source), views: num(r.views), likes: num(r.likes), comments: num(r.comments), shares: num(r.shares),
          saves: num(r.saves), reposts: num(r.reposts), profileVisits: num(r.profile_visits), downloads: num(r.downloads), purchases: num(r.purchases),
          avgSlidesViewed: num(r.avg_slides_viewed), slideReach: r.slide_reach_json ? (JSON.parse(String(r.slide_reach_json)) as number[]) : null, finishRate: num(r.finish_rate),
        }
      : null,
  };
}

export function listPosts(filter: { accountId?: string; projectId?: string; linkedOnly?: boolean; limit?: number } = {}): SocialPost[] {
  const where: string[] = [];
  const args: unknown[] = [];
  if (filter.accountId) {
    where.push("p.account_id = ?");
    args.push(filter.accountId);
  }
  if (filter.projectId) {
    where.push("p.project_id = ?");
    args.push(filter.projectId);
  }
  if (filter.linkedOnly) where.push("p.project_id IS NOT NULL");
  const sql = `
    SELECT p.*, a.handle, pr.title AS project_title, m.captured_at, m.source, m.views, m.likes, m.comments, m.shares, m.saves, m.reposts, m.profile_visits,
           m.downloads, m.purchases, m.avg_slides_viewed, m.slide_reach_json, m.finish_rate
    FROM social_posts p
    JOIN social_accounts a ON a.id = p.account_id
    LEFT JOIN projects pr ON pr.id = p.project_id
    LEFT JOIN social_post_metrics m ON m.id = (SELECT id FROM social_post_metrics WHERE social_post_id = p.id ORDER BY captured_at DESC LIMIT 1)
    ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
    ORDER BY COALESCE(p.posted_at, p.created_at) DESC
    LIMIT ?`;
  return (getDb().prepare(sql).all(...args, filter.limit ?? 500) as Record<string, unknown>[]).map(mapPost);
}

export function linkPost(postId: string, projectId: string | null, method: "manual" | "agent" = "manual") {
  const db = getDb();
  if (projectId && !db.prepare("SELECT 1 FROM projects WHERE id = ?").get(projectId)) throw new NotFoundError("Project", projectId);
  const r = db.prepare("UPDATE social_posts SET project_id = ?, link_method = ?, updated_at = ? WHERE id = ? OR platform_post_id = ?").run(projectId, projectId ? method : null, nowIso(), postId, postId);
  if (!r.changes) throw new NotFoundError("Post", postId);
}

export function setManualMetrics(postId: string, m: Pick<Metrics, "downloads" | "purchases" | "profileVisits">) {
  const post = getDb().prepare("SELECT id FROM social_posts WHERE id = ?").get(postId) as { id: string } | undefined;
  if (!post) throw new NotFoundError("Post", postId);
  const last = listPosts({ limit: 5000 }).find((p) => p.id === postId)?.metrics;
  getDb()
    .prepare(
      `INSERT INTO social_post_metrics (id, social_post_id, captured_at, source, views, likes, comments, shares, saves, reposts, profile_visits, downloads, purchases, avg_slides_viewed, slide_reach_json, finish_rate)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    )
    .run(newId(), postId, nowIso(), "manual", last?.views ?? null, last?.likes ?? null, last?.comments ?? null, last?.shares ?? null, last?.saves ?? null, last?.reposts ?? null,
      m.profileVisits ?? last?.profileVisits ?? null, m.downloads ?? last?.downloads ?? null, m.purchases ?? last?.purchases ?? null, last?.avgSlidesViewed ?? null,
      last?.slideReach ? JSON.stringify(last.slideReach) : null, last?.finishRate ?? null);
}

// ------------------------------------------------------------------ learning summary

function median(xs: number[]): number | null {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

type Group = { key: string; posts: number; medianViews: number | null; medianSlide2Reach: number | null; totalShares: number; totalSaves: number };

/** Medians by hook type, template, CTA tier and content angle across linked posts. Small samples are flagged, not hidden. */
export function performanceSummary(filter: { accountId?: string } = {}) {
  const posts = listPosts({ accountId: filter.accountId, linkedOnly: true, limit: 5000 }).filter((p) => p.metrics);
  const gen = getDb().prepare("SELECT hook, hook_type, template_id, cta_type, content_angle FROM generations WHERE project_id = ? ORDER BY created_at DESC LIMIT 1");
  const enriched = posts.map((p) => ({ p, g: gen.get(p.projectId) as { hook: string | null; hook_type: string | null; template_id: string | null; cta_type: string | null; content_angle: string | null } | undefined }));
  const groupBy = (keyOf: (e: (typeof enriched)[number]) => string | null | undefined): Group[] => {
    const map = new Map<string, typeof enriched>();
    for (const e of enriched) {
      const k = keyOf(e) || "(unknown)";
      map.set(k, [...(map.get(k) ?? []), e]);
    }
    return [...map.entries()]
      .map(([key, es]) => ({
        key,
        posts: es.length,
        medianViews: median(es.map((e) => e.p.metrics!.views).filter((v): v is number => v !== null && v !== undefined)),
        medianSlide2Reach: median(es.map((e) => e.p.metrics!.slideReach?.[1]).filter((v): v is number => typeof v === "number").map((v) => Math.round(v * 100))),
        totalShares: es.reduce((a, e) => a + (e.p.metrics!.shares ?? 0), 0),
        totalSaves: es.reduce((a, e) => a + (e.p.metrics!.saves ?? 0), 0),
      }))
      .sort((a, b) => (b.medianViews ?? -1) - (a.medianViews ?? -1));
  };
  const allPosts = listPosts({ accountId: filter.accountId, limit: 5000 }).filter((p) => p.metrics);
  return {
    linkedPostsWithMetrics: posts.length,
    allPostsWithMetrics: allPosts.length,
    unlinkedPosts: allPosts.length - posts.length,
    note: posts.length < 10 ? "Fewer than 10 linked posts with metrics: treat differences as anecdotes, not findings." : undefined,
    byHookType: groupBy((e) => e.g?.hook_type),
    byTemplate: groupBy((e) => e.g?.template_id),
    byCtaTier: groupBy((e) => e.g?.cta_type),
    byContentAngle: groupBy((e) => e.g?.content_angle),
    topPosts: [...posts].sort((a, b) => (b.metrics!.views ?? 0) - (a.metrics!.views ?? 0)).slice(0, 5).map((p) => ({ handle: p.handle, url: p.url, views: p.metrics!.views, project: p.projectTitle, caption: p.caption.slice(0, 120) })),
  };
}
