"use client";

import { useEffect, useState } from "react";
import { Send, Sparkles, X, RotateCcw } from "lucide-react";
import type { ProjectDoc } from "@/core/schema";
import { TextRuns } from "@/render/SlideView";
import * as ops from "@/core/ops";
import { api, timeAgo } from "@/lib/api";
import { Badge, Button, IconButton, Modal, Textarea } from "@/components/ui";
import { JobLog, useJob, type Job } from "@/components/AgentJob";
import { toast } from "@/components/toast";
import type { EditorStore, ProjectPayload } from "./store";

// ------------------------------------------------------------------ Ask Claude

export function AgentPanel({ projectId, open, onClose, selectedSlide, draft, setDraft, store }: {
  projectId: string; open: boolean; onClose: () => void; selectedSlide: number; draft: string; setDraft: (s: string) => void; store: EditorStore;
}) {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);

  const load = () => api<{ jobs: Job[] }>(`/api/agent/jobs?projectId=${projectId}`).then((r) => {
    setJobs(r.jobs);
    const running = r.jobs.find((j) => j.status === "running");
    if (running) setActiveId(running.id);
  });
  useEffect(() => {
    if (open) load();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const active = useJob(activeId, () => {
    load();
    setActiveId(null);
  });

  async function send(text = draft) {
    if (!text.trim()) return;
    await store.flush();
    try {
      const r = await api<{ job: Job }>("/api/agent/jobs", { method: "POST", json: { kind: "edit", projectId, instruction: text, selectedSlide } });
      setActiveId(r.job.id);
      setDraft("");
    } catch (e) {
      toast((e as Error).message, { tone: "error" });
    }
  }

  if (!open) return null;
  const quick = [
    `Make slide ${selectedSlide} more curiosity-driven`,
    `Shorten slide ${selectedSlide}`,
    "Make the CTA softer and less salesy",
    "Give me 5 hook options and soft/medium/hard CTA options (don't change the slides)",
    "Make all headings 10% larger",
  ];
  return (
    <aside className="flex w-[340px] shrink-0 flex-col border-l border-line bg-panel">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <h2 className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4 text-accent" /> Ask Claude</h2>
        <IconButton label="Close" onClick={onClose}><X className="size-4" /></IconButton>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4">
        {jobs.filter((j) => j.id !== activeId).slice().reverse().map((j) => (
          <div key={j.id} className="space-y-1.5">
            <div className="ml-6 rounded-xl rounded-br-sm bg-accent/15 px-3 py-2 text-xs">{j.prompt}</div>
            <div className={`mr-6 rounded-xl rounded-bl-sm border border-line-2 px-3 py-2 text-xs ${j.status === "failed" ? "text-danger" : "text-muted"}`}>
              {j.result ?? j.status}
              <div className="mt-1 text-[10px] text-faint">{timeAgo(j.createdAt)}</div>
            </div>
          </div>
        ))}
        {active ? (
          <div className="space-y-1.5">
            <div className="ml-6 rounded-xl rounded-br-sm bg-accent/15 px-3 py-2 text-xs">{active.prompt}</div>
            <JobLog job={active} />
          </div>
        ) : null}
        {jobs.length === 0 && !active ? (
          <div className="text-xs text-muted">
            <p>Tell Claude what to change. It edits this slideshow through the MCP tools and you see each change here live. Every change can be undone with ⌘Z.</p>
            <div className="mt-3 flex flex-col gap-1.5">
              {quick.map((q) => (
                <button key={q} onClick={() => send(q)} className="rounded-lg border border-line-2 px-2.5 py-1.5 text-left hover:border-faint hover:text-text">{q}</button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <div className="border-t border-line p-3">
        <Textarea
          rows={3}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          placeholder={`e.g. “Add a slide after ${selectedSlide} explaining why snoozing makes waking harder”`}
          className="resize-none text-xs"
          disabled={!!active && active.status === "running"}
        />
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[10px] text-faint">Slide {selectedSlide} selected · Enter to send</span>
          <Button size="sm" variant="primary" icon={<Send className="size-3.5" />} disabled={!draft.trim() || active?.status === "running"} onClick={() => send()}>
            Send
          </Button>
        </div>
      </div>
    </aside>
  );
}

// ------------------------------------------------------------------ Hooks & CTAs

function hookTarget(doc: ProjectDoc) {
  const s = doc.slides[0];
  return s?.elements.find((e) => e.type === "text" && e.role === "title") ?? s?.elements.find((e) => e.type === "text" && e.role === "body") ?? s?.elements.find((e) => e.type === "text");
}
function ctaTarget(doc: ProjectDoc) {
  const s = doc.slides[doc.slides.length - 1];
  return s?.elements.find((e) => e.type === "text" && e.role === "body") ?? s?.elements.find((e) => e.type === "text" && e.role === "title") ?? s?.elements.find((e) => e.type === "text");
}

export function HooksModal({ open, onClose, doc, store, onAsk }: { open: boolean; onClose: () => void; doc: ProjectDoc; store: EditorStore; onAsk: (text: string) => void }) {
  const ht = hookTarget(doc);
  const ct = ctaTarget(doc);
  const currentHook = ht?.type === "text" ? ht.text : "";
  const currentCta = ct?.type === "text" ? ct.text : "";
  return (
    <Modal open={open} onClose={onClose} title="Hooks & CTAs" width={720}>
      <div className="grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">Hook (slide 1)</h3>
          {doc.hookOptions.length === 0 ? <p className="text-sm text-muted">No hook options yet.</p> : null}
          <div className="space-y-2">
            {doc.hookOptions.map((h) => (
              <button
                key={h.id}
                disabled={!ht}
                onClick={() => {
                  store.change((d) => ({ ...ops.setText(d, 1, ht!.id, h.text), meta: { ...d.meta, hookType: h.type } }));
                  toast("Hook applied to slide 1", { tone: "ok", ms: 1500 });
                }}
                className={`block w-full rounded-lg border p-3 text-left text-sm transition hover:border-accent ${currentHook === h.text ? "border-accent bg-accent/10" : "border-line-2"}`}
              >
                <Badge tone="accent">{h.type}</Badge>
                <div className="mt-1.5"><TextRuns text={h.text} /></div>
                {h.why ? <div className="mt-1 text-[11px] text-faint">{h.why}</div> : null}
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {["Regenerate", "Stronger", "More controversial", "More relatable", "Shorter", "More curiosity"].map((mode) => (
              <Button key={mode} size="sm" onClick={() => onAsk(mode === "Regenerate" ? "Generate 5 new hook options with different hook types (set_hook_options). Don't change the slides." : `Generate 5 new hook options that are ${mode.toLowerCase()} than the current ones (set_hook_options). Don't change the slides. Stay within the brand facts.`)}>
                {mode}
              </Button>
            ))}
          </div>
        </div>
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">CTA (last slide)</h3>
          {doc.ctaOptions.length === 0 ? <p className="text-sm text-muted">No CTA options yet.</p> : null}
          {(["soft", "medium", "hard"] as const).map((tier) => {
            const opts = doc.ctaOptions.filter((c) => c.tier === tier);
            if (!opts.length) return null;
            return (
              <div key={tier} className="mb-3">
                <div className="mb-1 text-[11px] font-medium capitalize text-faint">{tier}</div>
                <div className="space-y-2">
                  {opts.map((c) => (
                    <button
                      key={c.id}
                      disabled={!ct}
                      onClick={() => {
                        store.change((d) => ({ ...ops.setText(d, d.slides.length, ct!.id, c.text), meta: { ...d.meta, ctaType: c.tier } }));
                        toast("CTA applied to the last slide", { tone: "ok", ms: 1500 });
                      }}
                      className={`block w-full rounded-lg border p-3 text-left text-sm transition hover:border-accent ${currentCta === c.text ? "border-accent bg-accent/10" : "border-line-2"}`}
                    >
                      <TextRuns text={c.text} />
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          <div className="mt-3 flex flex-wrap gap-1.5">
            {(["soft", "medium", "hard"] as const).map((tier) => (
              <Button key={tier} size="sm" onClick={() => onAsk(`Generate 3 new ${tier} CTA options (set_cta_options, keep any existing options of other tiers too). Don't change the slides.`)}>
                New {tier} CTAs
              </Button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}

// ------------------------------------------------------------------ History

type Version = { id: string; revision: number; writer: string; reason: string; created_at: string };

export function HistoryModal({ open, onClose, projectId, store }: { open: boolean; onClose: () => void; projectId: string; store: EditorStore }) {
  const [versions, setVersions] = useState<Version[]>([]);
  useEffect(() => {
    if (open) api<{ versions: Version[] }>(`/api/projects/${projectId}/versions`).then((r) => setVersions(r.versions));
  }, [open, projectId]);
  return (
    <Modal open={open} onClose={onClose} title="Version history" width={560}>
      <p className="mb-3 text-xs text-muted">Snapshots are taken as you work and whenever Claude edits. Restoring keeps the current state in history too.</p>
      <div className="space-y-1">
        {versions.map((v) => (
          <div key={v.id} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm hover:bg-white/5">
            <Badge tone={v.writer === "agent" ? "accent" : "neutral"}>{v.writer === "agent" ? "Claude" : v.writer}</Badge>
            <span className="flex-1 truncate text-muted">{v.reason}</span>
            <span className="text-[11px] text-faint" title={new Date(v.created_at).toLocaleString()}>{timeAgo(v.created_at)}</span>
            <Button
              size="sm"
              icon={<RotateCcw className="size-3" />}
              onClick={async () => {
                await store.flush();
                const { project } = await api<{ project: ProjectPayload }>(`/api/projects/${projectId}/versions`, { method: "POST", json: { versionId: v.id } });
                store.adoptRemote(project.doc, project.revision);
                toast("Version restored", { tone: "ok" });
                onClose();
              }}
            >
              Restore
            </Button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
