"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { api, timeAgo } from "@/lib/api";
import { Badge, Empty } from "@/components/ui";
import type { InspirationLite } from "@/lib/types";


export default function InspirationPage() {
  const [items, setItems] = useState<InspirationLite[] | null>(null);
  useEffect(() => {
    api<{ inspirations: InspirationLite[] }>("/api/inspirations").then((r) => setItems(r.inspirations));
  }, []);
  return (
    <div className="mx-auto max-w-[1180px] px-8 py-8">
      <h1 className="text-xl font-semibold tracking-tight">Inspiration</h1>
      <p className="mt-1 text-sm text-muted">Every post you import is kept here with its analysis. Ask Claude for “something like inspiration #N” any time.</p>
      <div className="mt-6">
        {items === null ? (
          <div className="h-40 animate-pulse rounded-xl bg-panel" />
        ) : items.length === 0 ? (
          <Empty title="Nothing imported yet">Drop screenshots on the Home page, or give your agent image files.</Empty>
        ) : (
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-5">
            {items.map((i) => (
              <Link key={i.id} href={`/inspiration/${i.id}`} className="group">
                <div className="aspect-[4/5] overflow-hidden rounded-xl border border-line bg-panel">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/api/inspirations/${i.id}/images/1`} alt="" className="size-full object-cover transition group-hover:scale-[1.02]" />
                </div>
                <div className="mt-2 flex items-center gap-2 text-sm font-medium">
                  #{i.number}
                  <span className="truncate font-normal text-muted">{i.analysis?.formatName ?? i.title ?? ""}</span>
                </div>
                <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                  {i.images.length} slides · {i.platform} · {timeAgo(i.createdAt)}
                  <span className="ml-auto">{i.analysis ? <Badge tone="ok">analysed</Badge> : <Badge>new</Badge>}</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
