"use client";

import { useEffect, useState } from "react";

export type ToastAction = { label: string; onClick: () => void };
type Toast = { id: number; message: string; tone: "info" | "ok" | "error"; actions?: ToastAction[]; sticky?: boolean };

const listeners = new Set<(t: Toast[]) => void>();
let toasts: Toast[] = [];
let seq = 1;

function emit() {
  for (const l of listeners) l(toasts);
}

export function toast(message: string, opts: { tone?: Toast["tone"]; actions?: ToastAction[]; sticky?: boolean; ms?: number } = {}) {
  const t: Toast = { id: seq++, message, tone: opts.tone ?? "info", actions: opts.actions, sticky: opts.sticky };
  toasts = [...toasts.slice(-3), t];
  emit();
  if (!opts.sticky) setTimeout(() => dismiss(t.id), opts.ms ?? (t.tone === "error" ? 7000 : 4000));
  return t.id;
}

export function dismiss(id: number) {
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function Toaster() {
  const [items, setItems] = useState<Toast[]>([]);
  useEffect(() => {
    listeners.add(setItems);
    return () => void listeners.delete(setItems);
  }, []);
  return (
    <div className="pointer-events-none fixed bottom-5 left-1/2 z-[100] flex -translate-x-1/2 flex-col items-center gap-2">
      {items.map((t) => (
        <div
          key={t.id}
          role="status"
          className={`pointer-events-auto flex max-w-[560px] items-center gap-3 rounded-xl border px-4 py-2.5 text-sm shadow-2xl backdrop-blur ${
            t.tone === "error" ? "border-danger/40 bg-[#2a1214]/95 text-[#ffd6d7]" : t.tone === "ok" ? "border-ok/30 bg-[#0f231b]/95 text-[#c9f5e1]" : "border-line-2 bg-panel-2/95 text-text"
          }`}
        >
          <span>{t.message}</span>
          {t.actions?.map((a) => (
            <button
              key={a.label}
              onClick={() => {
                a.onClick();
                dismiss(t.id);
              }}
              className="shrink-0 rounded-md bg-white/10 px-2 py-1 text-xs font-semibold hover:bg-white/20"
            >
              {a.label}
            </button>
          ))}
          <button aria-label="Dismiss" onClick={() => dismiss(t.id)} className="shrink-0 text-muted hover:text-text">
            ×
          </button>
        </div>
      ))}
    </div>
  );
}
