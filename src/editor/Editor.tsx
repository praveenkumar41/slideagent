"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft, Check, ChevronDown, CloudOff, Download, History, Image as ImageIcon, Loader2, MessageSquare, Redo2, Smile, Sparkles, Square, Circle, Type, Undo2, Wand2,
} from "lucide-react";
import { canvasSize, ASPECTS, ICON_NAMES, type Aspect, type ProjectDoc, type SlideElement } from "@/core/schema";
import * as ops from "@/core/ops";
import { freshIds } from "@/core/ops";
import { api, assetUrl } from "@/lib/api";
import { runExport } from "@/lib/exporting";
import { Button, IconButton, Input, Modal, Select } from "@/components/ui";
import { AssetPicker } from "@/components/AssetPicker";
import { toast } from "@/components/toast";
import type { AssetRow } from "@/lib/types";
import type { BrandTokens } from "@/core/templates/engine";
import { useEditorStore } from "./store";
import { Canvas } from "./Canvas";
import { SlideRail } from "./SlideRail";
import { Inspector } from "./Inspector";
import { AgentPanel, HistoryModal, HooksModal } from "./Panels";

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t?.closest("input, textarea, select, [contenteditable='true']");
}

export function Editor({ projectId }: { projectId: string }) {
  const store = useEditorStore(projectId);
  const { doc } = store;
  const [templates, setTemplates] = useState<{ id: string; name: string }[]>([]);
  const [brand, setBrand] = useState<BrandTokens>({ displayName: "Sprig", handle: "@sprig.demo" });
  const [picker, setPicker] = useState(false);
  const [iconMenu, setIconMenu] = useState(false);
  const [exportMenu, setExportMenu] = useState(false);
  const [agentOpen, setAgentOpen] = useState(false);
  const [agentDraft, setAgentDraft] = useState("");
  const [hooksOpen, setHooksOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [saveTplOpen, setSaveTplOpen] = useState(false);
  const [tplName, setTplName] = useState("");
  const clipboard = useRef<SlideElement | null>(null);

  useEffect(() => {
    api<{ templates: { id: string; name: string }[] }>("/api/templates").then((r) => setTemplates(r.templates));
    api<{ brand: { profile: { persona: { displayName: string; handle: string; avatarAssetId?: string } } } }>("/api/brand").then((r) => setBrand(r.brand.profile.persona));
  }, []);

  useEffect(() => {
    if (store.remoteFlash) toast("Slideshow updated by Claude · ⌘Z to undo", { ms: 2500 });
  }, [store.remoteFlash]);

  const slideIndex = doc ? Math.max(0, doc.slides.findIndex((s) => s.id === store.selectedSlideId)) : 0;
  const slide = doc?.slides[slideIndex];

  const addElement = useCallback(
    (el: Record<string, unknown>) => {
      if (!slide) return;
      let id = "";
      store.change((d) => {
        const r = ops.addElement(d, slide.id, el);
        id = r.element.id;
        return r.doc;
      });
      if (id) store.setSelectedId(id);
    },
    [slide, store],
  );

  const addImageAsset = useCallback(
    (a: AssetRow) => {
      if (!doc) return;
      const { width: cw, height: ch } = canvasSize(doc.aspect);
      const screenshot = a.category === "app-ui" || a.category === "product";
      const maxW = screenshot ? cw * 0.46 : cw * 0.8;
      const maxH = ch * 0.7;
      const s = Math.min(maxW / a.width, maxH / a.height);
      const w = Math.round(a.width * s);
      const h = Math.round(a.height * s);
      addElement({ type: "image", src: `asset:${a.id}`, x: Math.round((cw - w) / 2), y: Math.round((ch - h) / 2), w, h, frame: screenshot ? "phone" : "none", fit: "cover", name: a.originalName.slice(0, 60), role: "image" });
    },
    [doc, addElement],
  );

  // ------------------------------------------------------------ keyboard
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!doc || !slide) return;
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "z") {
        if (isTyping(e)) return;
        e.preventDefault();
        if (e.shiftKey) store.redo();
        else store.undo();
        return;
      }
      if (mod && e.key.toLowerCase() === "y") {
        if (isTyping(e)) return;
        e.preventDefault();
        store.redo();
        return;
      }
      if (isTyping(e)) return;
      const sel = slide.elements.find((x) => x.id === store.selectedId);
      if (mod && e.key.toLowerCase() === "c" && sel) {
        clipboard.current = structuredClone(sel);
        return;
      }
      if (mod && e.key.toLowerCase() === "x" && sel) {
        clipboard.current = structuredClone(sel);
        store.change((d) => ops.deleteElement(d, slide.id, sel.id));
        store.setSelectedId(null);
        return;
      }
      if (mod && e.key.toLowerCase() === "v" && clipboard.current) {
        e.preventDefault();
        const copy = freshIds(clipboard.current);
        const sameSlide = slide.elements.some((x) => x.id === clipboard.current!.id);
        addElement({ ...copy, x: copy.x + (sameSlide ? 40 : 0), y: copy.y + (sameSlide ? 40 : 0), below: undefined });
        return;
      }
      if (mod && e.key.toLowerCase() === "d" && sel) {
        e.preventDefault();
        let id = "";
        store.change((d) => {
          const r = ops.duplicateElement(d, slide.id, sel.id);
          id = r.element.id;
          return r.doc;
        });
        if (id) store.setSelectedId(id);
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && sel) {
        e.preventDefault();
        store.change((d) => ops.deleteElement(d, slide.id, sel.id));
        store.setSelectedId(null);
        return;
      }
      if (e.key === "Escape") store.setSelectedId(null);
      if (sel && !sel.locked && e.key.startsWith("Arrow")) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        store.change((d) => ops.updateElement(d, slide.id, sel.id, { x: sel.x + dx, y: sel.y + dy, below: undefined }), { coalesce: `nudge-${sel.id}` });
      }
      if (!sel && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
        const next = doc.slides[slideIndex + (e.key === "ArrowDown" ? 1 : -1)];
        if (next) {
          e.preventDefault();
          store.setSelectedSlideId(next.id);
        }
      }
    };
    // Paste an image from the clipboard straight onto the slide.
    const onPaste = async (e: ClipboardEvent) => {
      if (isTyping(e as unknown as KeyboardEvent)) return;
      const file = Array.from(e.clipboardData?.files ?? []).find((f) => ["image/png", "image/jpeg", "image/webp"].includes(f.type));
      if (!file) return;
      e.preventDefault();
      const form = new FormData();
      form.append("files", file, file.name || "pasted.png");
      form.append("category", "photo");
      try {
        const r = await api<{ assets: AssetRow[] }>("/api/assets", { method: "POST", body: form });
        addImageAsset(r.assets[0]);
      } catch (err) {
        toast((err as Error).message, { tone: "error" });
      }
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("paste", onPaste);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("paste", onPaste);
    };
  }, [doc, slide, slideIndex, store, addElement, addImageAsset]);

  if (store.loadError) {
    return (
      <div className="flex h-screen flex-col items-center justify-center gap-3 text-sm">
        <p className="text-danger">{store.loadError}</p>
        <Link href="/" className="text-muted underline">Back to projects</Link>
      </div>
    );
  }
  if (!doc || !slide) {
    return (
      <div className="flex h-screen items-center justify-center text-sm text-muted">
        <Loader2 className="mr-2 size-4 animate-spin" /> Opening…
      </div>
    );
  }

  const { width: cw, height: ch } = canvasSize(doc.aspect);
  const ds = doc.designSystem;

  async function applyTemplate(templateId: string) {
    try {
      const r = await api<{ doc: ProjectDoc }>(`/api/projects/${projectId}/apply-template`, { method: "POST", json: { templateId, doc } });
      store.change(() => r.doc);
      toast("Template applied · ⌘Z to undo", { tone: "ok" });
    } catch (e) {
      toast((e as Error).message, { tone: "error" });
    }
  }

  function askClaude(text: string) {
    setAgentDraft(text);
    setAgentOpen(true);
    setHooksOpen(false);
  }

  const statusEl = {
    saved: <span className="flex items-center gap-1 text-faint"><Check className="size-3" /> Saved</span>,
    dirty: <span className="text-faint">Unsaved…</span>,
    saving: <span className="flex items-center gap-1 text-faint"><Loader2 className="size-3 animate-spin" /> Saving</span>,
    offline: <span className="flex items-center gap-1 text-accent"><CloudOff className="size-3" /> Retrying save…</span>,
    error: <span className="text-danger">Save failed</span>,
  }[store.status];

  return (
    <div className="flex h-screen flex-col overflow-hidden">
      {/* Top bar */}
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line bg-panel px-3">
        <Link href="/" aria-label="Back to projects" className="rounded-md p-1.5 text-muted hover:bg-white/5 hover:text-text">
          <ArrowLeft className="size-4" />
        </Link>
        <input
          value={doc.title}
          onChange={(e) => e.target.value.trim() && store.change((d) => ({ ...d, title: e.target.value.slice(0, 200) }), { coalesce: "title" })}
          className="w-[280px] rounded-md bg-transparent px-2 py-1 text-sm font-medium outline-none hover:bg-white/5 focus:bg-white/5"
          aria-label="Project title"
        />
        <div className="w-[132px] shrink-0">
        <Select
          value={doc.aspect}
          onChange={(e) => {
            const to = e.target.value as Aspect;
            const from = canvasSize(doc.aspect).height;
            const ratio = canvasSize(to).height / from;
            store.change((d) => ({ ...d, aspect: to, slides: d.slides.map((s) => ({ ...s, elements: s.elements.map((el) => ({ ...el, y: Math.round(el.y * ratio), h: Math.max(1, Math.round(el.h * ratio)) })) })) }));
          }}
          aria-label="Canvas size"
        >
          {Object.entries(ASPECTS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
        </Select>
        </div>
        <div className="ml-1 text-[11px]">{statusEl}</div>
        <div className="ml-auto flex items-center gap-1.5">
          <Button size="sm" variant="ghost" icon={<Wand2 className="size-3.5" />} onClick={() => setHooksOpen(true)}>
            Hooks & CTAs{doc.hookOptions.length ? ` (${doc.hookOptions.length})` : ""}
          </Button>
          <Button size="sm" variant="ghost" icon={<History className="size-3.5" />} onClick={() => setHistoryOpen(true)}>History</Button>
          <Button size="sm" variant={agentOpen ? "secondary" : "ghost"} icon={<Sparkles className="size-3.5 text-accent" />} onClick={() => setAgentOpen((o) => !o)}>Ask Claude</Button>
          <div className="relative">
            <Button size="sm" variant="primary" icon={<Download className="size-3.5" />} onClick={() => setExportMenu((m) => !m)}>
              Export <ChevronDown className="size-3" />
            </Button>
            {exportMenu ? (
              <div className="absolute right-0 top-9 z-40 w-56 overflow-hidden rounded-lg border border-line-2 bg-panel-2 py-1 text-xs shadow-2xl" onMouseLeave={() => setExportMenu(false)}>
                {[
                  { label: `All slides · PNG (${cw}×${ch})`, run: () => runExport(projectId, { format: "png" }) },
                  { label: "All slides · JPEG", run: () => runExport(projectId, { format: "jpeg" }) },
                  { label: `This slide (${slideIndex + 1}) · PNG`, run: () => runExport(projectId, { format: "png", slides: [slideIndex + 1] }) },
                  { label: `This slide (${slideIndex + 1}) · JPEG`, run: () => runExport(projectId, { format: "jpeg", slides: [slideIndex + 1] }) },
                ].map((o) => (
                  <button
                    key={o.label}
                    className="block w-full px-3 py-2 text-left hover:bg-white/5"
                    onClick={async () => {
                      setExportMenu(false);
                      await store.flush();
                      o.run();
                    }}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1">
        <SlideRail store={store} doc={doc} brand={brand} onAskClaude={(n) => askClaude(`Rewrite slide ${n}: `)} />

        <div className="flex min-w-0 flex-1 flex-col bg-bg">
          {/* Insert toolbar */}
          <div className="flex h-11 shrink-0 items-center justify-center gap-1 border-b border-line">
            <Button size="sm" variant="ghost" icon={<Type className="size-3.5" />} onClick={() => addElement({ type: "text", text: "New text", role: "body", x: ds.margin, y: Math.round(ch / 2 - 110), w: cw - ds.margin * 2, h: 220, fontFamily: ds.bodyFont, fontSize: 64, fontWeight: 600, color: ds.textColor, textAlign: "center", verticalAlign: "middle" })}>
              Text
            </Button>
            <Button size="sm" variant="ghost" icon={<ImageIcon className="size-3.5" />} onClick={() => setPicker(true)}>Image</Button>
            <Button size="sm" variant="ghost" icon={<Square className="size-3.5" />} onClick={() => addElement({ type: "shape", shape: "rect", x: Math.round(cw / 2 - 220), y: Math.round(ch / 2 - 160), w: 440, h: 320, fill: ds.accentColor, borderRadius: Math.min(ds.cornerRadius, 60) })}>
              Shape
            </Button>
            <Button size="sm" variant="ghost" icon={<Circle className="size-3.5" />} onClick={() => addElement({ type: "shape", shape: "ellipse", x: Math.round(cw / 2 - 150), y: Math.round(ch / 2 - 150), w: 300, h: 300, fill: ds.accentColor })}>
              Ellipse
            </Button>
            <div className="relative">
              <Button size="sm" variant="ghost" icon={<Smile className="size-3.5" />} onClick={() => setIconMenu((m) => !m)}>Icon</Button>
              {iconMenu ? (
                <div className="absolute left-0 top-9 z-40 grid w-72 grid-cols-6 gap-1 rounded-lg border border-line-2 bg-panel-2 p-2 shadow-2xl" onMouseLeave={() => setIconMenu(false)}>
                  {ICON_NAMES.map((n) => (
                    <button key={n} title={n} onClick={() => { setIconMenu(false); addElement({ type: "icon", icon: n, x: Math.round(cw / 2 - 70), y: Math.round(ch / 2 - 70), w: 140, h: 140, color: ds.textColor }); }} className="truncate rounded px-1 py-1.5 text-[9px] text-muted hover:bg-white/10 hover:text-text">
                      {n}
                    </button>
                  ))}
                </div>
              ) : null}
            </div>
            <Button size="sm" variant="ghost" icon={<MessageSquare className="size-3.5" />} onClick={() => addElement({ type: "chat", role: "messages", x: 56, y: Math.round(ch * 0.25), w: cw - 112, h: Math.round(ch * 0.55), messages: [{ from: "them", text: "you up?" }, { from: "me", text: "no. my alarm is" }] })}>
              Chat
            </Button>
            <span className="mx-2 h-5 w-px bg-line" />
            <IconButton label="Undo (⌘Z)" disabled={!store.historySize.past} onClick={store.undo}><Undo2 className="size-4" /></IconButton>
            <IconButton label="Redo (⌘⇧Z)" disabled={!store.historySize.future} onClick={store.redo}><Redo2 className="size-4" /></IconButton>
          </div>
          <div className="min-h-0 flex-1">
            <Canvas key={slide.id} store={store} slide={slide} doc={doc} />
          </div>
        </div>

        {agentOpen ? (
          <AgentPanel projectId={projectId} open={agentOpen} onClose={() => setAgentOpen(false)} selectedSlide={slideIndex + 1} draft={agentDraft} setDraft={setAgentDraft} store={store} />
        ) : (
          <Inspector
            store={store}
            doc={doc}
            slide={slide}
            templates={templates}
            onApplyTemplate={applyTemplate}
            onSaveTemplate={() => {
              setTplName(doc.title);
              setSaveTplOpen(true);
            }}
          />
        )}
      </div>

      <AssetPicker open={picker} onClose={() => setPicker(false)} onPick={addImageAsset} />
      <HooksModal open={hooksOpen} onClose={() => setHooksOpen(false)} doc={doc} store={store} onAsk={askClaude} />
      <HistoryModal open={historyOpen} onClose={() => setHistoryOpen(false)} projectId={projectId} store={store} />
      <Modal
        open={saveTplOpen}
        onClose={() => setSaveTplOpen(false)}
        title="Save design as template"
        width={440}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSaveTplOpen(false)}>Cancel</Button>
            <Button
              variant="primary"
              disabled={!tplName.trim()}
              onClick={async () => {
                await store.flush();
                try {
                  await api("/api/templates", { method: "POST", json: { projectId, name: tplName.trim() } });
                  toast("Template saved", { tone: "ok" });
                  setSaveTplOpen(false);
                  api<{ templates: { id: string; name: string }[] }>("/api/templates").then((r) => setTemplates(r.templates));
                } catch (e) {
                  toast((e as Error).message, { tone: "error" });
                }
              }}
            >
              Save template
            </Button>
          </>
        }
      >
        <p className="mb-3 text-xs text-muted">Each distinct slide layout becomes a template layout. Text with a role (title, body…) becomes a slot that new content fills.</p>
        <Input value={tplName} onChange={(e) => setTplName(e.target.value)} autoFocus aria-label="Template name" />
      </Modal>
      {/* Preload asset thumbnails used on this slide */}
      <div hidden>{slide.elements.filter((e) => e.type === "image").map((e) => <link key={e.id} rel="preload" as="image" href={assetUrl((e as { src: string }).src.slice(6))} />)}</div>
    </div>
  );
}
