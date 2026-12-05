"use client";

import { useEffect, useRef, useState } from "react";
import { Loader2, Square, CheckCircle2, XCircle, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { Button } from "./ui";

export interface Job {
  id: string; kind: string; projectId: string | null; status: "running" | "succeeded" | "failed" | "cancelled"; log: string[]; result: string | null; prompt: string; createdAt: string;
}

/** Poll a running agent job and show its progress. */
export function useJob(jobId: string | null, onFinish?: (job: Job) => void) {
  const [job, setJob] = useState<Job | null>(null);
  const finished = useRef<string | null>(null);
  const onFinishRef = useRef(onFinish);
  useEffect(() => {
    onFinishRef.current = onFinish;
  });
  useEffect(() => {
    if (!jobId) return;
    let alive = true;
    const tick = async () => {
      try {
        const { job: j } = await api<{ job: Job }>(`/api/agent/jobs/${jobId}`);
        if (!alive) return;
        setJob(j);
        if (j.status !== "running") {
          if (finished.current !== j.id) {
            finished.current = j.id;
            onFinishRef.current?.(j);
          }
          return;
        }
      } catch {
        /* transient */
      }
      if (alive) setTimeout(tick, 1000);
    };
    tick();
    return () => {
      alive = false;
    };
  }, [jobId]);
  return job;
}

export function JobLog({ job, compact }: { job: Job; compact?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo({ top: ref.current.scrollHeight });
  }, [job.log.length]);
  const lines = compact ? job.log.slice(-6) : job.log;
  return (
    <div className="rounded-xl border border-line-2 bg-bg">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2 text-xs">
        {job.status === "running" ? <Loader2 className="size-3.5 animate-spin text-accent" /> : job.status === "succeeded" ? <CheckCircle2 className="size-3.5 text-ok" /> : <XCircle className="size-3.5 text-danger" />}
        <span className="font-medium">{job.status === "running" ? "Claude is working…" : job.status === "succeeded" ? "Done" : job.status === "cancelled" ? "Stopped" : "Failed"}</span>
        {job.status === "running" ? (
          <Button size="sm" variant="ghost" className="ml-auto" icon={<Square className="size-3" />} onClick={() => api(`/api/agent/jobs/${job.id}`, { method: "DELETE" })}>
            Stop
          </Button>
        ) : null}
      </div>
      <div ref={ref} className={`space-y-1 overflow-y-auto px-3 py-2 font-mono text-[11px] leading-relaxed ${compact ? "max-h-40" : "max-h-72"}`}>
        {lines.length === 0 ? <div className="text-faint">Starting Claude Code…</div> : null}
        {lines.map((l, i) => (
          <div key={i} className={l.startsWith("→") ? "text-faint" : l.startsWith("⚠") ? "text-danger" : "text-muted"}>
            {l}
          </div>
        ))}
        {job.status !== "running" && job.result ? <div className={`whitespace-pre-wrap pt-1 font-sans text-xs ${job.status === "succeeded" ? "text-text" : "text-danger"}`}>{job.result}</div> : null}
      </div>
    </div>
  );
}

export function AskClaudeBadge() {
  return (
    <span className="inline-flex items-center gap-1 text-accent">
      <Sparkles className="size-3.5" />
    </span>
  );
}
