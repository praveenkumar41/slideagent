"use client";

import { useState } from "react";
import { Copy, Plus, Trash2, Sparkles } from "lucide-react";
import type { ProjectDoc } from "@/core/schema";
import * as ops from "@/core/ops";
import { buildSlide, type BrandTokens, type TemplateSpec } from "@/core/templates/engine";
import { SlidePreview } from "@/components/SlidePreview";
import { api } from "@/lib/api";
import type { EditorStore } from "./store";

export function SlideRail({ store, doc, brand, onAskClaude }: { store: EditorStore; doc: ProjectDoc; brand: BrandTokens; onAskClaude: (slideNumber: number) => void }) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const [layouts, setLayouts] = useState<{ template: TemplateSpec; names: string[] } | null>(null);
  const thumbW = doc.aspect === "9:16" ? 104 : 132;
  const currentIndex = doc.slides.findIndex((s) => s.id === store.selectedSlideId);

  async function openMenu() {
    setMenu((m) => !m);
    if (!layouts && doc.meta.templateId) {
      try {
        const { template } = await api<{ template: { spec: TemplateSpec } }>(`/api/templates/${doc.meta.templateId}`);
        setLayouts({ template: template.spec, names: Object.keys(template.spec.layouts) });
      } catch {
        /* template deleted: blank/duplicate still work */
      }
    }
  }

  function add(kind: "blank" | "duplicate" | { layout: string }) {
    const at = currentIndex + 1;
    let newId = "";
    store.change((d) => {
      if (kind === "duplicate") {
        const r = ops.duplicateSlide(d, d.slides[currentIndex].id);
        newId = r.slide.id;
        return r.doc;
      }
      if (kind === "blank") {
        const r = ops.addSlide(d, { purpose: "body", background: d.designSystem.background, elements: [] }, at);
        newId = r.slide.id;
        return r.doc;
      }
      const t = layouts!.template;
      const s = buildSlide(t, { purpose: kind.layout === "cta" ? "cta" : "body", layout: kind.layout, title: "New slide title", body: "Write the slide text here.", kicker: "label", number: String(at + 1).padStart(2, "0") }, at, d.slides.length + 1, brand, d.aspect);
      const r = ops.addSlide(d, s, at);
      newId = r.slide.id;
      return r.doc;
    });
    if (newId) {
      store.setSelectedSlideId(newId);
      store.setSelectedId(null);
    }
    setMenu(false);
  }

  return (
    <aside className="flex w-[156px] shrink-0 flex-col border-r border-line bg-panel">
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-3">
        {doc.slides.map((s, i) => (
          <div
            key={s.id}
            draggable
            onDragStart={(e) => {
              setDragId(s.id);
              e.dataTransfer.effectAllowed = "move";
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setOverIdx(i);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (dragId && dragId !== s.id) store.change((d) => ops.moveSlide(d, dragId, i + 1));
              setDragId(null);
              setOverIdx(null);
            }}
            onDragEnd={() => {
              setDragId(null);
              setOverIdx(null);
            }}
            className={`group relative mb-3 ${dragId === s.id ? "opacity-40" : ""}`}
          >
            {overIdx === i && dragId && dragId !== s.id ? <div className="absolute -top-2 left-0 right-0 h-0.5 rounded bg-accent" /> : null}
            <button
              onClick={() => {
                store.setSelectedSlideId(s.id);
                store.setSelectedId(null);
              }}
              className={`block w-full rounded-lg p-1 text-left transition ${s.id === store.selectedSlideId ? "bg-accent/15 ring-2 ring-accent" : "hover:bg-white/5"}`}
              aria-label={`Slide ${i + 1}: ${s.purpose}`}
            >
              <SlidePreview slide={s} aspect={doc.aspect} width={thumbW} className="mx-auto rounded" />
              <div className="mt-1 flex items-center gap-1 px-0.5 text-[10px] text-muted">
                <span className="font-semibold text-text">{i + 1}</span>
                <span className="truncate">{s.purpose}</span>
              </div>
            </button>
            <div className="absolute right-2 top-2 flex flex-col gap-1 opacity-0 transition group-hover:opacity-100">
              <RailBtn label="Ask Claude about this slide" onClick={() => onAskClaude(i + 1)}>
                <Sparkles className="size-3" />
              </RailBtn>
              <RailBtn
                label="Duplicate slide"
                onClick={() => {
                  let id = "";
                  store.change((d) => {
                    const r = ops.duplicateSlide(d, s.id);
                    id = r.slide.id;
                    return r.doc;
                  });
                  if (id) store.setSelectedSlideId(id);
                }}
              >
                <Copy className="size-3" />
              </RailBtn>
              <RailBtn label="Delete slide" disabled={doc.slides.length <= 1} onClick={() => store.change((d) => ops.deleteSlide(d, s.id))}>
                <Trash2 className="size-3" />
              </RailBtn>
            </div>
          </div>
        ))}
      </div>
      <div className="relative border-t border-line p-3">
        <button onClick={openMenu} className="flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line-2 text-xs text-muted hover:border-faint hover:text-text">
          <Plus className="size-3.5" /> Add slide
        </button>
        {menu ? (
          <div className="absolute bottom-14 left-3 z-30 w-52 overflow-hidden rounded-lg border border-line-2 bg-panel-2 py-1 text-xs shadow-2xl" onMouseLeave={() => setMenu(false)}>
            <MenuItem onClick={() => add("duplicate")}>Duplicate current slide</MenuItem>
            <MenuItem onClick={() => add("blank")}>Blank slide</MenuItem>
            {layouts?.names.map((n) => (
              <MenuItem key={n} onClick={() => add({ layout: n })}>
                Template layout: {n}
              </MenuItem>
            ))}
          </div>
        ) : null}
      </div>
    </aside>
  );
}

function RailBtn({ label, children, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button aria-label={label} title={label} className="rounded bg-black/70 p-1 text-white/80 backdrop-blur hover:text-white disabled:opacity-30" {...rest}>
      {children}
    </button>
  );
}

function MenuItem({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="block w-full px-3 py-2 text-left hover:bg-white/5">
      {children}
    </button>
  );
}
