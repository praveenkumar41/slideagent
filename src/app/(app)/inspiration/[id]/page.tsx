"use client";

import Link from "next/link";
import { use, useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ExternalLink, Sparkles, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { Badge, Button, Textarea } from "@/components/ui";
import { CopyBlock } from "@/components/ConnectAgent";
import { JobLog, useJob, type Job } from "@/components/AgentJob";
import { toast } from "@/components/toast";
import type { InspirationLite } from "@/lib/types";

export default function InspirationDetail({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [insp, setInsp] = useState<InspirationLite | null>(null);
  const [notes, setNotes] = useState("");
  const [instruction, setInstruction] = useState("");
  const [jobId, setJobId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number | null>(null);

  const load = useCallback(() => {
    api<{ inspiration: InspirationLite }>(`/api/inspirations/${id}`)
      .then((r) => {
        setInsp(r.inspiration);
        setNotes(r.inspiration.notes);
      })
      .catch((e) => toast(e.message, { tone: "error" }));
  }, [id]);
  useEffect(load, [load]);

  useEffect(() => {
    api<{ jobs: Job[] }>(`/api/agent/jobs?inspirationId=${id}`).then((r) => {
      const running = r.jobs.find((j) => j.status === "running");
      if (running) setJobId(running.id);
    });
  }, [id]);

  const job = useJob(jobId, (j) => {
    load();
    if (j.status === "succeeded" && j.projectId) {
      toast("Slideshow ready", { tone: "ok", actions: [{ label: "Open", onClick: () => router.push(`/projects/${j.projectId}`) }] });
      router.push(`/projects/${j.projectId}`);
    }
  });

  if (!insp) return <div className="p-8 text-sm text-muted">Loading…</div>;
  const a = insp.analysis;
  const prompt = `Use the slideagent MCP to make an original version of inspiration #${insp.number} for my brand. Keep the storytelling structure and visual format, make the content original. ${instruction.trim()}`.trim();

  return (
    <div className="mx-auto max-w-[1180px] px-8 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="text-xs text-muted">
            <Link href="/inspiration" className="hover:text-text">
              Inspiration
            </Link>{" "}
            / #{insp.number}
          </div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">{a?.formatName || insp.title || `Inspiration #${insp.number}`}</h1>
          <div className="mt-1 flex items-center gap-2 text-xs text-muted">
            <Badge>{insp.platform}</Badge>
            <span>{insp.images.length} slides</span>
            {insp.author ? <span>· @{insp.author}</span> : null}
            {insp.sourceUrl ? (
              <a href={insp.sourceUrl} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 hover:text-text">
                · source <ExternalLink className="size-3" />
              </a>
            ) : null}
          </div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          icon={<Trash2 className="size-3.5" />}
          onClick={async () => {
            if (!confirm(`Delete inspiration #${insp.number} and its images?`)) return;
            await api(`/api/inspirations/${insp.id}`, { method: "DELETE" });
            router.push("/inspiration");
          }}
        >
          Delete
        </Button>
      </div>

      <div className="mt-5 flex gap-3 overflow-x-auto pb-2">
        {insp.images.map((im, i) => (
          <button key={i} onClick={() => setZoom(i)} className="shrink-0 text-left">
            <div className="overflow-hidden rounded-lg border border-line bg-panel" style={{ height: 300, width: Math.round((300 * im.width) / im.height) }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={`/api/inspirations/${insp.id}/images/${i + 1}`} alt={`Slide ${i + 1}`} className="size-full object-cover" />
            </div>
            <div className="mt-1 text-[11px] text-muted">
              {i + 1}
              {a?.contentStructure.find((c) => c.index === i + 1) ? ` · ${a.contentStructure.find((c) => c.index === i + 1)!.purpose}` : ""}
            </div>
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1fr_380px]">
        <section className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="text-sm font-semibold">Analysis</h2>
          {!a ? (
            <p className="mt-2 text-sm text-muted">Not analysed yet. Claude analyses the slides when it makes your version (or ask it to “analyse inspiration #{insp.number}”).</p>
          ) : (
            <div className="mt-3 space-y-4 text-sm">
              <p className="text-muted">{a.summary}</p>
              <div className="flex flex-wrap gap-2">
                <Badge tone="accent">hook: {a.hook.type}</Badge>
                <Badge>{a.aspect}</Badge>
                <Badge>density: {a.design.density}</Badge>
                <Badge>CTA: {a.cta.tier}</Badge>
                {a.closestBuiltinTemplate ? <Badge>≈ {a.closestBuiltinTemplate}</Badge> : null}
              </div>
              <div>
                <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Hook mechanism</h3>
                <p>{a.hook.mechanism}</p>
              </div>
              <div>
                <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Structure</h3>
                <ol className="space-y-1">
                  {a.contentStructure.map((c) => (
                    <li key={c.index} className="flex gap-2">
                      <span className="w-5 shrink-0 text-faint">{c.index}.</span>
                      <span className="w-24 shrink-0 font-medium">{c.purpose}</span>
                      <span className="text-muted">{c.role}</span>
                    </li>
                  ))}
                </ol>
              </div>
              <div>
                <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Design</h3>
                <p className="text-muted">
                  {a.design.background}. {a.design.alignment} alignment. {a.design.imageTextBalance}.
                </p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {a.design.palette.map((c) => (
                    <span key={c} className="inline-flex items-center gap-1.5 rounded-md border border-line-2 px-1.5 py-0.5 font-mono text-[10px]">
                      <span className="size-3 rounded-sm border border-white/10" style={{ background: /^#|rgb|hsl/.test(c) ? c : undefined }} />
                      {c}
                    </span>
                  ))}
                </div>
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-muted">
                  {a.design.typography.map((t, i) => (
                    <li key={i}>
                      {t.role}: {t.style}
                      {t.approxSizePx ? ` (~${t.approxSizePx}px)` : ""}
                    </li>
                  ))}
                </ul>
              </div>
              {a.whyItWorks.length ? (
                <div>
                  <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Why it works</h3>
                  <ul className="list-disc space-y-0.5 pl-5 text-muted">
                    {a.whyItWorks.map((w, i) => (
                      <li key={i}>{w}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
          <div className="mt-5">
            <h3 className="mb-1.5 text-xs font-medium uppercase tracking-wide text-muted">Notes</h3>
            <Textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              onBlur={() => notes !== insp.notes && api(`/api/inspirations/${insp.id}`, { method: "PATCH", json: { notes } }).then(() => toast("Notes saved", { tone: "ok", ms: 1500 }))}
              placeholder="Why you saved it, what to try…"
            />
          </div>
        </section>

        <aside className="space-y-4">
          <section className="rounded-2xl border border-accent/25 bg-panel p-5">
            <h2 className="flex items-center gap-2 text-sm font-semibold">
              <Sparkles className="size-4 text-accent" /> Make my version
            </h2>
            <p className="mt-1 text-xs text-muted">Claude analyses every slide, recreates the format, writes original copy with hook and CTA options, and checks the layout.</p>
            <Textarea
              rows={3}
              className="mt-3 resize-none"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              placeholder="Optional: “curiosity hook, soft CTA, aim at students”"
            />
            <Button
              variant="primary"
              className="mt-3 w-full"
              disabled={job?.status === "running"}
              icon={<Sparkles className="size-4" />}
              onClick={async () => {
                try {
                  const r = await api<{ job: { id: string } }>("/api/agent/jobs", { method: "POST", json: { kind: "replicate", inspiration: insp.id, instruction } });
                  setJobId(r.job.id);
                } catch (e) {
                  toast((e as Error).message, { tone: "error" });
                }
              }}
            >
              Make my version with Claude
            </Button>
            {job ? <div className="mt-3">{<JobLog job={job} />}</div> : null}
          </section>
          <section className="rounded-2xl border border-line bg-panel p-5">
            <h2 className="text-sm font-semibold">Or in Claude Code</h2>
            <p className="mt-1 text-xs text-muted">With the MCP connected, paste this into any Claude Code chat:</p>
            <div className="mt-3">
              <CopyBlock text={prompt} />
            </div>
          </section>
        </aside>
      </div>

      {zoom !== null ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-8" onClick={() => setZoom(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={`/api/inspirations/${insp.id}/images/${zoom + 1}`} alt="" className="max-h-full max-w-full rounded-lg" />
        </div>
      ) : null}
    </div>
  );
}
