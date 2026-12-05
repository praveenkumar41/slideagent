"use client";

import Link from "next/link";
import { useState } from "react";
import { MoreHorizontal } from "lucide-react";
import type { Aspect, Slide } from "@/core/schema";
import { SlidePreview } from "./SlidePreview";
import { Badge } from "./ui";
import { timeAgo } from "@/lib/api";

export interface ProjectSummary {
  id: string; title: string; status: string; source: string; slideCount: number; aspect: Aspect; createdAt: string; updatedAt: string; firstSlide: Slide | null;
}

export function ProjectCard({ p, onAction }: { p: ProjectSummary; onAction: (action: "duplicate" | "rename" | "delete" | "export", p: ProjectSummary) => void }) {
  const [menu, setMenu] = useState(false);
  return (
    <div className="group relative">
      <Link href={`/projects/${p.id}`} className="block">
        <div className="flex h-[260px] items-center justify-center overflow-hidden rounded-xl border border-line bg-panel transition group-hover:border-line-2">
          {p.firstSlide ? (
            <SlidePreview slide={p.firstSlide} aspect={p.aspect} width={p.aspect === "9:16" ? 136 : 168} className="rounded-md shadow-lg" />
          ) : (
            <span className="text-xs text-faint">Empty</span>
          )}
        </div>
        <div className="mt-2 px-0.5">
          <div className="truncate text-sm font-medium">{p.title}</div>
          <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
            <span>{p.slideCount} slides</span>
            <span>·</span>
            <span title={new Date(p.createdAt).toLocaleString()}>{timeAgo(p.updatedAt)}</span>
            <span className="ml-auto">
              <Badge tone={p.status === "exported" ? "ok" : "neutral"}>{p.status}</Badge>
            </span>
          </div>
          <div className="mt-0.5 truncate text-[11px] text-faint">{p.source}</div>
        </div>
      </Link>
      <button
        aria-label="Project actions"
        onClick={() => setMenu((m) => !m)}
        className="absolute right-2 top-2 rounded-md bg-black/50 p-1 text-muted opacity-0 backdrop-blur transition hover:text-text group-hover:opacity-100 focus:opacity-100"
      >
        <MoreHorizontal className="size-4" />
      </button>
      {menu ? (
        <div className="absolute right-2 top-10 z-20 w-36 overflow-hidden rounded-lg border border-line-2 bg-panel-2 py-1 text-sm shadow-xl" onMouseLeave={() => setMenu(false)}>
          {(["duplicate", "rename", "export", "delete"] as const).map((a) => (
            <button
              key={a}
              onClick={() => {
                setMenu(false);
                onAction(a, p);
              }}
              className={`block w-full px-3 py-1.5 text-left capitalize hover:bg-white/5 ${a === "delete" ? "text-danger" : ""}`}
            >
              {a}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
