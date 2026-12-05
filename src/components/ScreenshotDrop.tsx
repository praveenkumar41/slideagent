"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, RefreshCw, X } from "lucide-react";
import { toast } from "./toast";

export type PendingImage = { id: string; file: File; url: string };
const ACCEPT = ["image/png", "image/jpeg", "image/webp"];

/** Drag-and-drop screenshot tray: add, reorder (drag), replace and remove before importing. */
export function ScreenshotDrop({ images, onChange, highlight }: { images: PendingImage[]; onChange: (next: PendingImage[]) => void; highlight?: boolean }) {
  const input = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const [replaceId, setReplaceId] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const [dragId, setDragId] = useState<string | null>(null);

  useEffect(() => () => images.forEach((i) => URL.revokeObjectURL(i.url)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const add = (files: FileList | File[]) => {
    const list = Array.from(files);
    const ok = list.filter((f) => ACCEPT.includes(f.type));
    if (ok.length < list.length) toast("Only PNG, JPEG and WEBP images are accepted.", { tone: "error" });
    const next = [...images, ...ok.map((file) => ({ id: crypto.randomUUID(), file, url: URL.createObjectURL(file) }))].slice(0, 20);
    if (images.length + ok.length > 20) toast("At most 20 slides.", { tone: "error" });
    onChange(next);
  };

  const move = (fromId: string, toId: string) => {
    const from = images.findIndex((i) => i.id === fromId);
    const to = images.findIndex((i) => i.id === toId);
    if (from < 0 || to < 0 || from === to) return;
    const next = images.slice();
    const [m] = next.splice(from, 1);
    next.splice(to, 0, m);
    onChange(next);
  };

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
          setOver(true);
        }
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setOver(false);
        add(e.dataTransfer.files);
      }}
      className={`rounded-xl border border-dashed p-3 transition ${over ? "border-accent bg-accent/5" : highlight ? "border-accent/60 bg-accent/[0.03]" : "border-line-2"}`}
    >
      <input ref={input} type="file" accept={ACCEPT.join(",")} multiple hidden onChange={(e) => e.target.files && add(e.target.files)} />
      <input
        ref={replaceInput}
        type="file"
        accept={ACCEPT.join(",")}
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (!f || !replaceId) return;
          if (!ACCEPT.includes(f.type)) return toast("Only PNG, JPEG and WEBP images are accepted.", { tone: "error" });
          onChange(images.map((i) => (i.id === replaceId ? (URL.revokeObjectURL(i.url), { ...i, file: f, url: URL.createObjectURL(f) }) : i)));
          e.target.value = "";
        }}
      />
      {images.length === 0 ? (
        <button onClick={() => input.current?.click()} className="flex w-full flex-col items-center justify-center gap-2 py-6 text-sm text-muted hover:text-text">
          <ImagePlus className="size-6 text-accent" />
          <span>
            Drop screenshots of each slide here, or <span className="text-text underline underline-offset-2">browse</span>
          </span>
          <span className="text-xs text-faint">PNG, JPEG or WEBP · in slide order · up to 20</span>
        </button>
      ) : (
        <div className="flex flex-wrap gap-2">
          {images.map((im, i) => (
            <div
              key={im.id}
              draggable
              onDragStart={() => setDragId(im.id)}
              onDragOver={(e) => {
                e.preventDefault();
                if (dragId) move(dragId, im.id);
              }}
              onDragEnd={() => setDragId(null)}
              className={`group relative h-[132px] w-[76px] cursor-grab overflow-hidden rounded-lg border border-line-2 bg-bg ${dragId === im.id ? "opacity-40" : ""}`}
              title="Drag to reorder"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={im.url} alt={`Slide ${i + 1}`} className="size-full object-cover" />
              <span className="absolute left-1 top-1 rounded bg-black/70 px-1 text-[10px] font-semibold">{i + 1}</span>
              <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/80 p-1 opacity-0 transition group-hover:opacity-100">
                <button
                  aria-label={`Replace slide ${i + 1}`}
                  onClick={() => {
                    setReplaceId(im.id);
                    replaceInput.current?.click();
                  }}
                  className="rounded p-0.5 hover:bg-white/20"
                >
                  <RefreshCw className="size-3" />
                </button>
                <button aria-label={`Remove slide ${i + 1}`} onClick={() => (URL.revokeObjectURL(im.url), onChange(images.filter((x) => x.id !== im.id)))} className="rounded p-0.5 hover:bg-white/20">
                  <X className="size-3" />
                </button>
              </div>
            </div>
          ))}
          <button onClick={() => input.current?.click()} className="flex h-[132px] w-[76px] flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line-2 text-[11px] text-muted hover:text-text">
            <ImagePlus className="size-4" />
            Add
          </button>
        </div>
      )}
    </div>
  );
}
