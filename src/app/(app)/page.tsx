"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ArrowRight, Link2, Sparkles, Plus, Wand2 } from "lucide-react";
import { api, timeAgo } from "@/lib/api";
import { runExport } from "@/lib/exporting";
import { Button, Empty, Input, Textarea, Modal } from "@/components/ui";
import { ScreenshotDrop, type PendingImage } from "@/components/ScreenshotDrop";
import { ProjectCard, type ProjectSummary } from "@/components/ProjectCard";
import { JobLog, useJob } from "@/components/AgentJob";
import { toast } from "@/components/toast";
import type { InspirationLite } from "@/lib/types";

export default function HomePage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummary[] | null>(null);
  const [inspirations, setInspirations] = useState<InspirationLite[]>([]);
  const [url, setUrl] = useState("");
  const [shots, setShots] = useState<PendingImage[]>([]);
  const [uploading, setUploading] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);
  const [rename, setRename] = useState<ProjectSummary | null>(null);
  const [newTitle, setNewTitle] = useState("");

  const load = useCallback(() => {
    api<{ projects: ProjectSummary[] }>("/api/projects").then((r) => setProjects(r.projects)).catch((e) => toast(e.message, { tone: "error" }));
    api<{ inspirations: InspirationLite[] }>("/api/inspirations").then((r) => setInspirations(r.inspirations)).catch(() => {});
  }, []);
  useEffect(load, [load]);

  const job = useJob(jobId, (j) => {
    if (j.status === "succeeded" && j.projectId) router.push(`/projects/${j.projectId}`);
    load();
  });

  async function importShots() {
    if (!shots.length) return;
    setUploading(true);
    try {
      const form = new FormData();
      shots.forEach((s) => form.append("files", s.file, s.file.name));
      if (url.trim()) form.append("sourceUrl", url.trim());
      const r = await api<{ inspiration: { id: string } }>("/api/inspirations", { method: "POST", body: form });
      router.push(`/inspiration/${r.inspiration.id}?new=1`);
    } catch (e) {
      toast((e as Error).message, { tone: "error" });
      setUploading(false);
    }
  }

  async function startPrompt() {
    try {
      const r = await api<{ job: { id: string } }>("/api/agent/jobs", { method: "POST", json: { kind: "generate", instruction: prompt } });
      setJobId(r.job.id);
    } catch (e) {
      toast((e as Error).message, { tone: "error" });
    }
  }

  async function onAction(action: "duplicate" | "rename" | "delete" | "export", p: ProjectSummary) {
    try {
      if (action === "duplicate") await api(`/api/projects/${p.id}/duplicate`, { method: "POST" });
      if (action === "delete") {
        if (!confirm(`Delete “${p.title}”? This can't be undone.`)) return;
        await api(`/api/projects/${p.id}`, { method: "DELETE" });
      }
      if (action === "rename") {
        setRename(p);
        setNewTitle(p.title);
        return;
      }
      if (action === "export") await runExport(p.id);
      load();
    } catch (e) {
      toast((e as Error).message, { tone: "error" });
    }
  }

  return (
    <div className="mx-auto max-w-[1180px] px-8 py-8">
      <div className="grid gap-5 lg:grid-cols-[1.35fr_1fr]">
        <section className="rounded-2xl border border-line bg-panel p-5">
          <div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-accent">
            <Wand2 className="size-3.5" /> Learn from a post
          </div>
          <h1 className="text-xl font-semibold tracking-tight">Drop a slideshow. Get your own version.</h1>
          <p className="mt-1 text-sm text-muted">The format and storytelling are recreated with original copy; their words, logos and photos are never reused.</p>
          <div className="relative mt-4">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-faint" />
            <Input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Source post link (optional, saved for reference)" className="pl-9" aria-label="Source post link" />
          </div>
          <div className="mt-3" />
          <ScreenshotDrop images={shots} onChange={setShots} />
          {shots.length ? (
            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs text-muted">{shots.length} slide{shots.length === 1 ? "" : "s"} · drag to reorder{url.trim() ? " · source link saved with them" : ""}</span>
              <Button variant="primary" loading={uploading} onClick={importShots} icon={<ArrowRight className="size-4" />}>
                Continue
              </Button>
            </div>
          ) : null}
        </section>

        <section className="flex flex-col rounded-2xl border border-line bg-panel p-5">
          <div className="mb-1 flex items-center gap-2 text-xs font-medium uppercase tracking-wider text-accent">
            <Sparkles className="size-3.5" /> Create from a prompt
          </div>
          <h2 className="text-xl font-semibold tracking-tight">Describe it, Claude builds it.</h2>
          <Textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={4}
            className="mt-4 resize-none"
            placeholder="A 6-slide notes-app slideshow about why people quit the gym in February. Curiosity hook, soft CTA."
          />
          <div className="mt-3 flex items-center justify-between gap-2">
            <Link href="/templates" className="text-xs text-muted hover:text-text">
              or start from a template →
            </Link>
            <Button variant="primary" disabled={!prompt.trim() || job?.status === "running"} onClick={startPrompt} icon={<Sparkles className="size-4" />}>
              Generate
            </Button>
          </div>
          {job ? <div className="mt-3">{<JobLog job={job} compact />}</div> : null}
        </section>
      </div>

      <section className="mt-10">
        <div className="mb-4 flex items-end justify-between">
          <h2 className="text-base font-semibold">Recent projects</h2>
          <Button
            size="sm"
            icon={<Plus className="size-3.5" />}
            onClick={async () => {
              const r = await api<{ project: { id: string } }>("/api/projects", { method: "POST", json: { title: "Untitled slideshow" } });
              router.push(`/projects/${r.project.id}`);
            }}
          >
            Blank project
          </Button>
        </div>
        {projects === null ? (
          <div className="h-40 animate-pulse rounded-xl bg-panel" />
        ) : projects.length === 0 ? (
          <Empty title="No slideshows yet">Drop a post above, generate one from a prompt, or start from a template.</Empty>
        ) : (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
            {projects.map((p) => (
              <ProjectCard key={p.id} p={p} onAction={onAction} />
            ))}
          </div>
        )}
      </section>

      {inspirations.length ? (
        <section className="mt-10">
          <div className="mb-4 flex items-end justify-between">
            <h2 className="text-base font-semibold">Inspiration</h2>
            <Link href="/inspiration" className="text-xs text-muted hover:text-text">
              All inspiration →
            </Link>
          </div>
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {inspirations.slice(0, 6).map((i) => (
              <Link key={i.id} href={`/inspiration/${i.id}`} className="group">
                <div className="aspect-[4/5] overflow-hidden rounded-xl border border-line bg-panel">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/inspirations/${i.id}/images/1`} alt="" className="size-full object-cover transition group-hover:scale-[1.02]" />
                </div>
                <div className="mt-1.5 text-xs text-muted">
                  #{i.number} · {i.images.length} slides · {timeAgo(i.createdAt)}
                </div>
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <Modal
        open={!!rename}
        onClose={() => setRename(null)}
        title="Rename project"
        width={420}
        footer={
          <>
            <Button variant="ghost" onClick={() => setRename(null)}>
              Cancel
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                await api(`/api/projects/${rename!.id}`, { method: "PATCH", json: { title: newTitle } }).catch((e) => toast(e.message, { tone: "error" }));
                setRename(null);
                load();
              }}
            >
              Save
            </Button>
          </>
        }
      >
        <Input value={newTitle} onChange={(e) => setNewTitle(e.target.value)} autoFocus aria-label="Project title" />
      </Modal>
    </div>
  );
}
