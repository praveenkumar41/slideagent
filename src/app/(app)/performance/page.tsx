"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ExternalLink } from "lucide-react";
import { api, timeAgo } from "@/lib/api";
import { Badge, Empty, Select } from "@/components/ui";
import { toast } from "@/components/toast";
import { useAccounts } from "@/components/ConnectedAccounts";

interface Post {
  id: string; handle: string; platform: string; url: string | null; caption: string; kind: string; slideCount: number | null; postedAt: string | null;
  projectId: string | null; projectTitle: string | null; linkMethod: string | null;
  metrics: { views: number | null; likes: number | null; comments: number | null; shares: number | null; saves: number | null; reposts: number | null; downloads: number | null; purchases: number | null; avgSlidesViewed: number | null; slideReach: number[] | null; capturedAt: string } | null;
}
type Group = { key: string; posts: number; medianViews: number | null; medianSlide2Reach: number | null; totalShares: number; totalSaves: number };
interface Summary { linkedPostsWithMetrics: number; allPostsWithMetrics: number; unlinkedPosts: number; note?: string; byHookType: Group[]; byTemplate: Group[]; byCtaTier: Group[] }

const n = (v: number | null | undefined) => (v === null || v === undefined ? "–" : v >= 10000 ? `${(v / 1000).toFixed(1)}k` : String(v));

export default function PerformancePage() {
  const { accounts } = useAccounts();
  const [accountId, setAccountId] = useState("");
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [projects, setProjects] = useState<{ id: string; title: string }[]>([]);

  const load = useCallback(() => {
    const q = accountId ? `?accountId=${accountId}` : "";
    api<{ posts: Post[] }>(`/api/posts${q}`).then((r) => setPosts(r.posts));
    api<{ summary: Summary }>(`/api/performance${q}`).then((r) => setSummary(r.summary));
  }, [accountId]);
  useEffect(load, [load]);
  useEffect(() => {
    api<{ projects: { id: string; title: string }[] }>("/api/projects").then((r) => setProjects(r.projects));
  }, []);

  async function patch(post: Post, body: Record<string, unknown>) {
    try {
      await api(`/api/posts/${post.id}`, { method: "PATCH", json: body });
      load();
    } catch (e) {
      toast((e as Error).message, { tone: "error" });
    }
  }

  return (
    <div className="mx-auto max-w-[1280px] px-8 py-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Performance</h1>
          <p className="mt-1 text-sm text-muted">Posts recorded for your accounts. Link each one to the deck it came from, so Claude can see which hooks and formats keep people swiping.</p>
        </div>
        <Link href="/settings" className="text-xs text-muted hover:text-text">
          Manage accounts →
        </Link>
      </div>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <button onClick={() => setAccountId("")} className={`rounded-full px-3 py-1 text-xs ${!accountId ? "bg-white/10 text-text" : "text-muted hover:text-text"}`}>
          All accounts
        </button>
        {accounts?.map((a) => (
          <button key={a.id} onClick={() => setAccountId(a.id)} className={`rounded-full px-3 py-1 text-xs ${accountId === a.id ? "bg-white/10 text-text" : "text-muted hover:text-text"}`}>
            {a.platform === "tiktok" ? "TikTok" : "IG"} @{a.handle}
          </button>
        ))}
      </div>

      {summary && summary.linkedPostsWithMetrics > 0 ? (
        <section className="mt-6 grid gap-4 lg:grid-cols-3">
          {([["Hook type", summary.byHookType], ["Template", summary.byTemplate], ["CTA tier", summary.byCtaTier]] as const).map(([title, groups]) => (
            <div key={title} className="rounded-2xl border border-line bg-panel p-4">
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">By {title.toLowerCase()}</h3>
              <table className="w-full text-xs">
                <thead className="text-faint">
                  <tr>
                    <th className="pb-1 text-left font-medium">{title}</th>
                    <th className="pb-1 text-right font-medium">posts</th>
                    <th className="pb-1 text-right font-medium">median views</th>
                    <th className="pb-1 text-right font-medium">slide 2</th>
                  </tr>
                </thead>
                <tbody>
                  {groups.map((g) => (
                    <tr key={g.key} className="border-t border-line">
                      <td className="py-1.5">{g.key}</td>
                      <td className="py-1.5 text-right tabular-nums text-muted">{g.posts}</td>
                      <td className="py-1.5 text-right tabular-nums">{n(g.medianViews)}</td>
                      <td className="py-1.5 text-right tabular-nums text-muted">{g.medianSlide2Reach === null ? "–" : `${g.medianSlide2Reach}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
          {summary.note ? <p className="text-xs text-accent lg:col-span-3">{summary.note}</p> : null}
        </section>
      ) : null}

      <section className="mt-6">
        {posts === null ? (
          <div className="h-40 animate-pulse rounded-xl bg-panel" />
        ) : posts.length === 0 ? (
          <Empty title="No posts yet">
            Add your accounts under Brand &amp; settings, then ask your agent to store each post&apos;s numbers with the slideagent <code>record_posts</code> tool (from numbers you give it, or that it reads from TikTok Studio / Instagram Insights with your permission).
          </Empty>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-line">
            <table className="w-full min-w-[1100px] text-xs">
              <thead className="bg-panel text-left text-faint">
                <tr>
                  {["Posted", "Account", "Caption", "Views", "Likes", "Comments", "Shares", "Saves", "Slide 2", "Avg slides", "Deck", "Downloads", "Purchases"].map((h) => (
                    <th key={h} className={`px-3 py-2 font-medium ${["Views", "Likes", "Comments", "Shares", "Saves", "Slide 2", "Avg slides"].includes(h) ? "text-right" : ""}`}>
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {posts.map((p) => (
                  <tr key={p.id} className="border-t border-line align-top hover:bg-white/[0.02]">
                    <td className="whitespace-nowrap px-3 py-2 text-muted">{p.postedAt ? new Date(p.postedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) : "–"}</td>
                    <td className="whitespace-nowrap px-3 py-2">
                      <Badge>{p.platform === "tiktok" ? "TT" : "IG"}</Badge> <span className="text-muted">@{p.handle}</span>
                    </td>
                    <td className="max-w-[260px] px-3 py-2">
                      <div className="line-clamp-2">{p.caption || <span className="text-faint">(no caption)</span>}</div>
                      <div className="mt-0.5 flex items-center gap-1 text-[10px] text-faint">
                        {p.kind}
                        {p.slideCount ? ` · ${p.slideCount} slides` : ""}
                        {p.url ? (
                          <a href={p.url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center hover:text-text" aria-label="Open post">
                            <ExternalLink className="ml-1 size-3" />
                          </a>
                        ) : null}
                      </div>
                    </td>
                    {(["views", "likes", "comments", "shares", "saves"] as const).map((k) => (
                      <td key={k} className="px-3 py-2 text-right tabular-nums">{n(p.metrics?.[k])}</td>
                    ))}
                    <td className="px-3 py-2 text-right tabular-nums text-muted">{p.metrics?.slideReach?.[1] !== undefined ? `${Math.round(p.metrics.slideReach[1] * 100)}%` : "–"}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-muted">{p.metrics?.avgSlidesViewed?.toFixed(1) ?? "–"}</td>
                    <td className="px-3 py-2">
                      <div className="w-44">
                        <Select value={p.projectId ?? ""} onChange={(e) => patch(p, { projectId: e.target.value || null })} aria-label="Linked deck">
                          <option value="">Not linked</option>
                          {projects.map((pr) => (
                            <option key={pr.id} value={pr.id}>
                              {pr.title}
                            </option>
                          ))}
                        </Select>
                      </div>
                      {p.linkMethod && p.linkMethod !== "manual" ? <div className="mt-0.5 text-[10px] text-faint">linked by {p.linkMethod}</div> : null}
                    </td>
                    {(["downloads", "purchases"] as const).map((k) => (
                      <td key={k} className="px-3 py-2">
                        <input
                          type="number"
                          min={0}
                          defaultValue={p.metrics?.[k] ?? ""}
                          aria-label={k}
                          onBlur={(e) => {
                            const v = e.target.value === "" ? null : Math.max(0, Math.round(Number(e.target.value)));
                            if (v !== (p.metrics?.[k] ?? null)) patch(p, { [k]: v });
                          }}
                          className="h-7 w-16 rounded-md border border-line-2 bg-bg px-1.5 text-right text-xs tabular-nums outline-none focus:border-accent/70"
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {posts?.length ? <p className="mt-2 text-[11px] text-faint">Metrics are the latest recorded snapshot{posts[0]?.metrics ? ` (latest ${timeAgo(posts[0].metrics.capturedAt)})` : ""}. Downloads and purchases are entered by you (from your own analytics).</p> : null}
      </section>
    </div>
  );
}
