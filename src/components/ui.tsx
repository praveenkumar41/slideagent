"use client";

import { forwardRef, useEffect, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes } from "react";
import { Loader2, X } from "lucide-react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md"; loading?: boolean; icon?: ReactNode }>(
  function Button({ variant = "secondary", size = "md", loading, icon, className = "", children, disabled, ...rest }, ref) {
    const v = {
      primary: "bg-accent text-accent-ink hover:brightness-110 font-semibold",
      secondary: "bg-panel-2 text-text border border-line-2 hover:border-faint",
      ghost: "text-muted hover:text-text hover:bg-white/5",
      danger: "bg-danger/15 text-[#ff9a9d] border border-danger/30 hover:bg-danger/25",
    }[variant];
    const s = size === "sm" ? "h-7 px-2.5 text-xs gap-1.5 rounded-md" : "h-9 px-3.5 text-sm gap-2 rounded-lg";
    return (
      <button
        ref={ref}
        disabled={disabled || loading}
        className={`inline-flex items-center justify-center whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-50 ${v} ${s} ${className}`}
        {...rest}
      >
        {loading ? <Loader2 className="size-4 animate-spin" /> : icon}
        {children}
      </button>
    );
  },
);

export function IconButton({ label, active, className = "", children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean }) {
  return (
    <button
      aria-label={label}
      title={label}
      className={`inline-flex size-8 items-center justify-center rounded-md transition disabled:opacity-40 ${active ? "bg-accent/15 text-accent" : "text-muted hover:bg-white/5 hover:text-text"} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className = "", ...rest }, ref) {
  return (
    <input
      ref={ref}
      className={`h-9 w-full rounded-lg border border-line-2 bg-bg px-3 text-sm text-text placeholder:text-faint outline-none focus:border-accent/70 ${className}`}
      {...rest}
    />
  );
});

export function Textarea({ className = "", ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`w-full rounded-lg border border-line-2 bg-bg px-3 py-2 text-sm text-text placeholder:text-faint outline-none focus:border-accent/70 ${className}`}
      {...rest}
    />
  );
}

export function Select({ className = "", children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={`h-8 w-full rounded-md border border-line-2 bg-bg px-2 text-xs text-text outline-none focus:border-accent/70 ${className}`} {...rest}>
      {children}
    </select>
  );
}

export function Field({ label, children, hint, className = "" }: { label: string; children: ReactNode; hint?: string; className?: string }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-muted">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-[11px] text-faint">{hint}</span> : null}
    </label>
  );
}

export function NumberInput({ value, onChange, min, max, step = 1, className = "", suffix }: { value: number; onChange: (v: number) => void; min?: number; max?: number; step?: number; className?: string; suffix?: string }) {
  return (
    <div className={`relative ${className}`}>
      <input
        type="number"
        value={Number.isFinite(value) ? Math.round(value * 100) / 100 : 0}
        min={min}
        max={max}
        step={step}
        onChange={(e) => {
          const v = parseFloat(e.target.value);
          if (Number.isFinite(v)) onChange(Math.min(max ?? Infinity, Math.max(min ?? -Infinity, v)));
        }}
        className="h-8 w-full rounded-md border border-line-2 bg-bg px-2 pr-6 text-xs tabular-nums text-text outline-none focus:border-accent/70"
      />
      {suffix ? <span className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-faint">{suffix}</span> : null}
    </div>
  );
}

export function Slider({ value, onChange, min, max, step = 1, label, format }: { value: number; onChange: (v: number) => void; min: number; max: number; step?: number; label: string; format?: (v: number) => string }) {
  return (
    <label className="block">
      <span className="mb-1 flex justify-between text-[11px] text-muted">
        <span>{label}</span>
        <span className="tabular-nums text-faint">{format ? format(value) : value}</span>
      </span>
      <input type="range" className="w-full" value={value} min={min} max={max} step={step} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  );
}

const HEX_RE = /^#[0-9a-fA-F]{6}$/;

export function ColorInput({ value, onChange, allowNone, label }: { value: string | undefined; onChange: (v: string | undefined) => void; allowNone?: boolean; label?: string }) {
  const hex = value && HEX_RE.test(value) ? value : value === "white" ? "#ffffff" : value === "black" ? "#000000" : "#000000";
  return (
    <div className="flex items-center gap-1.5">
      <label className="relative size-8 shrink-0 cursor-pointer overflow-hidden rounded-md border border-line-2 checker" title={label}>
        <span className="absolute inset-0" style={{ background: value ?? "transparent" }} />
        <input type="color" value={hex} onChange={(e) => onChange(e.target.value)} className="absolute inset-0 cursor-pointer opacity-0" />
      </label>
      <input
        value={value ?? ""}
        placeholder={allowNone ? "none" : ""}
        onChange={(e) => onChange(e.target.value || (allowNone ? undefined : value))}
        className="h-8 min-w-0 flex-1 rounded-md border border-line-2 bg-bg px-2 font-mono text-[11px] text-text outline-none focus:border-accent/70"
        spellCheck={false}
      />
      {allowNone && value ? (
        <IconButton label="Remove" onClick={() => onChange(undefined)}>
          <X className="size-3.5" />
        </IconButton>
      ) : null}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-md border border-line-2 bg-bg p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          title={o.title}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={`flex h-7 flex-1 items-center justify-center rounded text-xs transition ${value === o.value ? "bg-panel-2 text-text shadow" : "text-muted hover:text-text"}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-2 text-xs text-muted">
      <span>{label}</span>
      <button
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative h-5 w-9 rounded-full transition ${checked ? "bg-accent" : "bg-line-2"}`}
      >
        <span className={`absolute top-0.5 size-4 rounded-full bg-white transition ${checked ? "left-[18px]" : "left-0.5"}`} />
      </button>
    </label>
  );
}

export function Modal({ open, onClose, title, children, width = 640, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; width?: number; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-6 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div role="dialog" aria-modal="true" aria-label={title} className="flex max-h-[88vh] w-full flex-col overflow-hidden rounded-2xl border border-line-2 bg-panel shadow-2xl" style={{ maxWidth: width }}>
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <h2 className="text-sm font-semibold">{title}</h2>
          <IconButton label="Close" onClick={onClose}>
            <X className="size-4" />
          </IconButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
        {footer ? <div className="flex justify-end gap-2 border-t border-line px-5 py-3">{footer}</div> : null}
      </div>
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: ReactNode; tone?: "neutral" | "accent" | "ok" | "danger" }) {
  const t = { neutral: "bg-white/5 text-muted border-line-2", accent: "bg-accent/10 text-accent border-accent/25", ok: "bg-ok/10 text-ok border-ok/25", danger: "bg-danger/10 text-danger border-danger/25" }[tone];
  return <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium ${t}`}>{children}</span>;
}

export function Empty({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-line-2 px-6 py-12 text-center">
      <p className="text-sm font-medium">{title}</p>
      {children ? <div className="mt-1 max-w-md text-sm text-muted">{children}</div> : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
