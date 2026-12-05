"use client";

/**
 * The editing stage. Renders the real SlideView (same component as export),
 * scaled to fit, with a screen-space overlay for selection, move, resize and
 * inline text editing. Geometry for the overlay is read from the rendered DOM
 * (offset* values ignore the CSS scale), so auto-stacked and shrunk text is
 * outlined exactly where it actually is.
 */
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { canvasSize, type ProjectDoc, type Slide, type SlideElement, type TextElement } from "@/core/schema";
import { fontStack } from "@/core/fonts";
import * as ops from "@/core/ops";
import { SlideView } from "@/render/SlideView";
import { fitAllText } from "@/render/fit";
import { useFit } from "@/components/SlidePreview";
import { browserAssetResolver } from "@/lib/api";
import type { EditorStore } from "./store";

type Rect = { x: number; y: number; w: number; h: number };
type Handle = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";
const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];
const SNAP = 10;
/** Distinguishes undo groups between separate drags of the same element. */
let gestureSeq = 0;

function measure(stage: HTMLElement | null, id: string): Rect | null {
  const el = stage?.querySelector<HTMLElement>(`[data-el="${CSS.escape(id)}"]`);
  if (!el) return null;
  return { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
}

export function Canvas({ store, slide, doc }: { store: EditorStore; slide: Slide; doc: ProjectDoc }) {
  const { width: cw, height: ch } = canvasSize(doc.aspect);
  const wrap = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.3);
  const [rect, setRect] = useState<Rect | null>(null);
  const [hoverRect, setHoverRect] = useState<Rect | null>(null);
  const [guides, setGuides] = useState<{ v: number[]; h: number[] }>({ v: [], h: [] });
  const [editingId, setEditingId] = useState<string | null>(null);
  const uid = useId();
  const selector = `[data-stage="${uid}"]`;
  const selected = slide.elements.find((e) => e.id === store.selectedId) ?? null;

  // Fit the canvas into the available space.
  useLayoutEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => {
      const pad = 56;
      setScale(Math.max(0.05, Math.min((el.clientWidth - pad) / cw, (el.clientHeight - pad) / ch)));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [cw, ch]);

  useFit(selector, [slide, scale, editingId]);

  // Re-measure the selection after every render/fit.
  const [editRect, setEditRect] = useState<Rect | null>(null);
  useLayoutEffect(() => {
    fitAllText(selector);
    setRect(store.selectedId ? measure(stage.current, store.selectedId) : null);
    setEditRect(editingId ? measure(stage.current, editingId) : null);
  }, [slide, store.selectedId, scale, selector, editingId]);
  useEffect(() => {
    const t = setTimeout(() => setRect(store.selectedId ? measure(stage.current, store.selectedId) : null), 120);
    return () => clearTimeout(t);
  }, [slide, store.selectedId]);

  const toCanvas = useCallback((e: { clientX: number; clientY: number }) => {
    const r = stage.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  }, [scale]);

  const update = (id: string, patch: Record<string, unknown>, key: string) => store.change((d) => ops.updateElement(d, slide.id, id, patch), { coalesce: key });

  // ------------------------------------------------------------ move
  function onStagePointerDown(e: RPointerEvent) {
    if (e.button !== 0 || editingId) return;
    const target = (e.target as HTMLElement).closest<HTMLElement>("[data-el]");
    const id = target?.dataset.el ?? null;
    store.setSelectedId(id);
    if (!id) return;
    const el = slide.elements.find((x) => x.id === id);
    if (!el || el.locked) return;
    const start = toCanvas(e);
    const box = measure(stage.current, id) ?? { x: el.x, y: el.y, w: el.w, h: el.h };
    const key = `move-${id}-${++gestureSeq}`;
    let moved = false;
    const onMove = (ev: PointerEvent) => {
      const p = toCanvas(ev);
      let nx = box.x + (p.x - start.x);
      let ny = box.y + (p.y - start.y);
      if (!moved && Math.hypot(p.x - start.x, p.y - start.y) < 3 / scale) return;
      moved = true;
      const v: number[] = [];
      const h: number[] = [];
      if (!ev.altKey) {
        const m = doc.designSystem.margin;
        const xs = [{ at: cw / 2, val: cw / 2 - box.w / 2, edge: nx + box.w / 2 }, { at: m, val: m, edge: nx }, { at: cw - m, val: cw - m - box.w, edge: nx + box.w }];
        for (const s of xs) if (Math.abs(s.edge - s.at) < SNAP / scale) { nx = s.val; v.push(s.at); break; }
        const ys = [{ at: ch / 2, val: ch / 2 - box.h / 2, edge: ny + box.h / 2 }];
        for (const s of ys) if (Math.abs(s.edge - s.at) < SNAP / scale) { ny = s.val; h.push(s.at); break; }
      }
      setGuides({ v, h });
      update(id, { x: Math.round(nx), y: Math.round(ny), below: undefined, ...(el.below ? { h: Math.round(box.h) } : {}) }, key);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      setGuides({ v: [], h: [] });
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  // ------------------------------------------------------------ resize
  function onHandleDown(e: RPointerEvent, handle: Handle) {
    e.stopPropagation();
    if (!selected || selected.locked) return;
    const start = toCanvas(e);
    const box = measure(stage.current, selected.id) ?? { x: selected.x, y: selected.y, w: selected.w, h: selected.h };
    const ratio = box.w / box.h;
    const key = `resize-${selected.id}-${++gestureSeq}`;
    const keepRatio = selected.type === "image" || selected.type === "icon";
    const onMove = (ev: PointerEvent) => {
      const p = toCanvas(ev);
      const dx = p.x - start.x;
      const dy = p.y - start.y;
      let { x, y, w, h } = box;
      if (handle.includes("e")) w = box.w + dx;
      if (handle.includes("w")) { w = box.w - dx; x = box.x + dx; }
      if (handle.includes("s")) h = box.h + dy;
      if (handle.includes("n")) { h = box.h - dy; y = box.y + dy; }
      if ((keepRatio ? !ev.shiftKey : ev.shiftKey) && handle.length === 2) {
        h = w / ratio;
        if (handle.includes("n")) y = box.y + box.h - h;
      }
      w = Math.max(20, w);
      h = Math.max(20, h);
      update(selected.id, { x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), below: undefined }, key);
    };
    const onUp = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
  }

  // ------------------------------------------------------------ inline text
  function onDoubleClick(e: React.MouseEvent) {
    const hit = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const id = (hit ?? (e.target as HTMLElement)).closest<HTMLElement>("[data-el]")?.dataset.el;
    const el = slide.elements.find((x) => x.id === id);
    if (el?.type === "text" && !el.locked) {
      store.setSelectedId(el.id);
      setEditingId(el.id);
    }
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Enter" && !editingId && selected?.type === "text" && !(e.target as HTMLElement).closest("input,textarea,select,[contenteditable]")) {
        e.preventDefault();
        setEditingId(selected.id);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [editingId, selected]);

  const editingEl = editingId ? (slide.elements.find((e) => e.id === editingId) as TextElement | undefined) : undefined;

  return (
    <div ref={wrap} className="relative flex h-full w-full items-center justify-center overflow-hidden" onPointerDown={(e) => e.target === e.currentTarget && store.setSelectedId(null)}>
      <div className="relative shadow-[0_20px_80px_rgba(0,0,0,0.55)]" style={{ width: cw * scale, height: ch * scale }}>
        <div
          ref={stage}
          data-stage={uid}
          onPointerDown={onStagePointerDown}
          onDoubleClick={onDoubleClick}
          onPointerMove={(e) => {
            const id = (e.target as HTMLElement).closest<HTMLElement>("[data-el]")?.dataset.el;
            setHoverRect(id && id !== store.selectedId ? measure(stage.current, id) : null);
          }}
          onPointerLeave={() => setHoverRect(null)}
          style={{ width: cw, height: ch, transform: `scale(${scale})`, transformOrigin: "0 0", cursor: "default", userSelect: editingId ? "auto" : "none", WebkitUserSelect: editingId ? "auto" : "none" }}
        >
          <SlideView slide={slide} width={cw} height={ch} resolveAsset={browserAssetResolver} editingId={editingId} />
          {editingEl && editRect ? <InlineText el={editingEl} rect={editRect} onChange={(text) => update(editingEl.id, { text }, `type-${editingEl.id}`)} onDone={() => setEditingId(null)} /> : null}
        </div>

        {/* Screen-space overlay */}
        <div className="pointer-events-none absolute inset-0">
          {hoverRect && !editingId ? <div className="absolute border border-accent/50" style={{ left: hoverRect.x * scale, top: hoverRect.y * scale, width: hoverRect.w * scale, height: hoverRect.h * scale }} /> : null}
          {guides.v.map((x) => <div key={`v${x}`} className="absolute top-0 h-full w-px bg-[#ff3ea5]" style={{ left: x * scale }} />)}
          {guides.h.map((y) => <div key={`h${y}`} className="absolute left-0 h-px w-full bg-[#ff3ea5]" style={{ top: y * scale }} />)}
          {rect && selected && !editingId ? (
            <div
              className="absolute border-[1.5px] border-accent"
              style={{ left: rect.x * scale, top: rect.y * scale, width: rect.w * scale, height: rect.h * scale, transform: selected.rotation ? `rotate(${selected.rotation}deg)` : undefined }}
            >
              <span className="absolute -top-5 left-0 whitespace-nowrap rounded bg-accent px-1 text-[10px] font-semibold text-accent-ink">
                {selected.name ?? selected.role ?? selected.type}
                {selected.locked ? " · locked" : ""}
              </span>
              {!selected.locked
                ? HANDLES.map((h) => (
                    <div
                      key={h}
                      onPointerDown={(e) => onHandleDown(e, h)}
                      className="pointer-events-auto absolute size-2.5 rounded-[2px] border border-accent bg-white"
                      style={{
                        left: h.includes("w") ? -5 : h.includes("e") ? "calc(100% - 5px)" : "calc(50% - 5px)",
                        top: h.includes("n") ? -5 : h.includes("s") ? "calc(100% - 5px)" : "calc(50% - 5px)",
                        cursor: `${h}-resize`,
                      }}
                    />
                  ))
                : null}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function InlineText({ el, rect, onChange, onDone }: { el: TextElement; rect: Rect; onChange: (t: string) => void; onDone: () => void }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [value, setValue] = useState(el.text);
  useEffect(() => {
    const t = ref.current;
    if (!t) return;
    t.focus();
    t.setSelectionRange(t.value.length, t.value.length);
  }, []);
  const rendered = typeof document !== "undefined" ? document.querySelector<HTMLElement>(`[data-el="${CSS.escape(el.id)}"] [data-text-node]`) : null;
  const fontSize = rendered ? parseFloat(rendered.style.fontSize || String(el.fontSize)) : el.fontSize;
  return (
    <textarea
      ref={ref}
      value={value}
      aria-label="Edit text"
      onPointerDown={(e) => e.stopPropagation()}
      onChange={(e) => {
        setValue(e.target.value);
        onChange(e.target.value);
      }}
      onBlur={onDone}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) onDone();
      }}
      style={{
        position: "absolute",
        left: rect.x,
        top: rect.y,
        width: rect.w,
        height: Math.max(rect.h, fontSize * el.lineHeight * 1.2),
        fontFamily: fontStack(el.fontFamily),
        fontSize,
        fontWeight: el.fontWeight,
        lineHeight: el.lineHeight,
        textAlign: el.textAlign,
        color: el.color,
        padding: el.padding,
        background: "rgba(245,165,36,0.08)",
        outline: "3px solid #f5a524",
        border: "none",
        resize: "none",
        overflow: "hidden",
        zIndex: 10,
        textTransform: el.uppercase ? "uppercase" : undefined,
        letterSpacing: el.letterSpacing ? `${el.letterSpacing / 100}em` : undefined,
      }}
    />
  );
}

export type { SlideElement };
