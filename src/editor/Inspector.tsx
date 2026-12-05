"use client";

import { useState, type ReactNode } from "react";
import {
  AlignCenter, AlignLeft, AlignRight, AlignVerticalJustifyCenter, AlignVerticalJustifyEnd, AlignVerticalJustifyStart,
  ArrowDownToLine, ArrowUpToLine, ChevronDown, ChevronUp, Copy, Eye, EyeOff, Lock, Unlock, Trash2, Plus, X,
} from "lucide-react";
import { FONTS } from "@/core/fonts";
import { ICON_NAMES, type Fill, type ProjectDoc, type Slide, type SlideElement, type TextElement, type ImageElement, type ShapeElement, type IconElement, type ChatElement } from "@/core/schema";
import * as ops from "@/core/ops";
import { ColorInput, Field, IconButton, NumberInput, Segmented, Select, Slider, Textarea, Toggle, Button, Input } from "@/components/ui";
import { AssetPicker } from "@/components/AssetPicker";
import { assetUrl } from "@/lib/api";
import type { EditorStore } from "./store";

function Section({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="border-b border-line px-4 py-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-[11px] font-semibold uppercase tracking-wider text-muted">{title}</h3>
        {action}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

const Row = ({ children }: { children: ReactNode }) => <div className="grid grid-cols-2 gap-2">{children}</div>;

// ------------------------------------------------------------------ fill

const GRADIENT_PRESETS: Fill[] = [
  { type: "linear", angle: 180, stops: [{ color: "#1F2937", at: 0 }, { color: "#0B0B0C", at: 100 }] },
  { type: "linear", angle: 160, stops: [{ color: "#FDE68A", at: 0 }, { color: "#F59E0B", at: 100 }] },
  { type: "linear", angle: 180, stops: [{ color: "#DBEAFE", at: 0 }, { color: "#FFFFFF", at: 100 }] },
  { type: "linear", angle: 180, stops: [{ color: "rgba(0,0,0,0)", at: 0 }, { color: "rgba(0,0,0,0.85)", at: 100 }] },
];

export function FillInput({ value, onChange, allowNone }: { value: Fill | undefined; onChange: (f: Fill | undefined) => void; allowNone?: boolean }) {
  const isGradient = typeof value === "object";
  return (
    <div className="space-y-2">
      <Segmented
        value={isGradient ? "gradient" : "solid"}
        options={[{ value: "solid", label: "Solid" }, { value: "gradient", label: "Gradient" }]}
        onChange={(m) => onChange(m === "solid" ? (isGradient ? value.stops[0].color : value ?? "#FFFFFF") : (GRADIENT_PRESETS[0] as Fill))}
      />
      {!isGradient ? (
        <ColorInput value={value as string | undefined} onChange={(v) => onChange(v as Fill | undefined)} allowNone={allowNone} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {value.stops.slice(0, 2).map((s, i) => (
              <ColorInput key={i} value={s.color} onChange={(c) => c && onChange({ ...value, stops: value.stops.map((x, j) => (j === i ? { ...x, color: c } : x)) })} />
            ))}
          </div>
          <Slider label="Angle" min={0} max={360} value={value.angle} onChange={(angle) => onChange({ ...value, angle })} format={(v) => `${v}°`} />
          <div className="flex gap-1.5">
            {GRADIENT_PRESETS.map((g, i) => (
              <button key={i} aria-label="Gradient preset" onClick={() => onChange(g)} className="h-6 flex-1 rounded border border-line-2 checker">
                <span className="block size-full rounded" style={{ backgroundImage: typeof g === "object" ? `linear-gradient(${g.angle}deg, ${g.stops.map((s) => `${s.color} ${s.at}%`).join(",")})` : undefined }} />
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ main

export function Inspector({ store, doc, slide, onSaveTemplate, onApplyTemplate, templates }: {
  store: EditorStore; doc: ProjectDoc; slide: Slide; onSaveTemplate: () => void; onApplyTemplate: (id: string) => void; templates: { id: string; name: string }[];
}) {
  const el = slide.elements.find((e) => e.id === store.selectedId) ?? null;
  return (
    <aside className="flex w-[300px] shrink-0 flex-col border-l border-line bg-panel">
      <div className="min-h-0 flex-1 overflow-y-auto">
        {el ? <ElementInspector store={store} slide={slide} el={el} /> : <SlideInspector store={store} doc={doc} slide={slide} onSaveTemplate={onSaveTemplate} onApplyTemplate={onApplyTemplate} templates={templates} />}
        <LayersPanel store={store} slide={slide} />
      </div>
    </aside>
  );
}

function useSetter(store: EditorStore, slide: Slide, el: SlideElement) {
  return (patch: Record<string, unknown>, key = Object.keys(patch).join(",")) => store.change((d) => ops.updateElement(d, slide.id, el.id, patch), { coalesce: `${el.id}:${key}` });
}

function ElementInspector({ store, slide, el }: { store: EditorStore; slide: Slide; el: SlideElement }) {
  const set = useSetter(store, slide, el);
  return (
    <>
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="min-w-0">
          <div className="truncate text-sm font-medium">{el.name ?? el.role ?? el.type}</div>
          <div className="text-[11px] text-faint">
            {el.type}
            {el.role ? ` · role: ${el.role}` : ""}
          </div>
        </div>
        <div className="flex">
          <IconButton label="Duplicate (⌘D)" onClick={() => {
            let id = "";
            store.change((d) => { const r = ops.duplicateElement(d, slide.id, el.id); id = r.element.id; return r.doc; });
            if (id) store.setSelectedId(id);
          }}>
            <Copy className="size-4" />
          </IconButton>
          <IconButton label="Delete (⌫)" onClick={() => { store.change((d) => ops.deleteElement(d, slide.id, el.id)); store.setSelectedId(null); }}>
            <Trash2 className="size-4" />
          </IconButton>
        </div>
      </div>
      {el.type === "text" ? <TextProps el={el} set={set} /> : null}
      {el.type === "image" ? <ImageProps el={el} set={set} /> : null}
      {el.type === "shape" ? <ShapeProps el={el} set={set} /> : null}
      {el.type === "icon" ? <IconProps el={el} set={set} /> : null}
      {el.type === "chat" ? <ChatProps el={el} set={set} /> : null}
      <Section title="Position & layer">
        {el.below ? (
          <div className="flex items-center justify-between rounded-md bg-white/5 px-2 py-1.5 text-[11px] text-muted">
            <span>Stacks under “{el.below.id}” (gap {el.below.gap}px)</span>
            <button className="text-text underline" onClick={() => set({ below: undefined })}>Detach</button>
          </div>
        ) : null}
        <Row>
          <Field label="X"><NumberInput value={el.x} onChange={(x) => set({ x })} /></Field>
          <Field label="Y"><NumberInput value={el.y} onChange={(y) => set({ y, below: undefined })} /></Field>
          <Field label="Width"><NumberInput value={el.w} min={1} onChange={(w) => set({ w })} /></Field>
          <Field label="Height"><NumberInput value={el.h} min={1} onChange={(h) => set({ h })} /></Field>
          <Field label="Rotation"><NumberInput value={el.rotation} min={-360} max={360} suffix="°" onChange={(rotation) => set({ rotation })} /></Field>
          <Field label="Opacity"><NumberInput value={Math.round(el.opacity * 100)} min={0} max={100} suffix="%" onChange={(o) => set({ opacity: o / 100 })} /></Field>
        </Row>
        <div className="flex gap-1">
          {([["front", ArrowUpToLine, "Bring to front"], ["forward", ChevronUp, "Bring forward"], ["backward", ChevronDown, "Send backward"], ["back", ArrowDownToLine, "Send to back"]] as const).map(([m, Icon, label]) => (
            <IconButton key={m} label={label} onClick={() => store.change((d) => ops.reorderElement(d, slide.id, el.id, m))}>
              <Icon className="size-4" />
            </IconButton>
          ))}
          <IconButton label={el.locked ? "Unlock" : "Lock"} active={el.locked} onClick={() => set({ locked: !el.locked })} className="ml-auto">
            {el.locked ? <Lock className="size-4" /> : <Unlock className="size-4" />}
          </IconButton>
        </div>
      </Section>
    </>
  );
}

type Setter = (patch: Record<string, unknown>, key?: string) => boolean;

const WEIGHTS = [300, 400, 500, 600, 700, 800, 900];

function TextProps({ el, set }: { el: TextElement; set: Setter }) {
  return (
    <>
      <Section title="Text">
        <Textarea rows={4} value={el.text} onChange={(e) => set({ text: e.target.value })} className="text-[13px]" aria-label="Text content" />
        <p className="text-[10px] text-faint">**bold** · __accent color__ · ==highlight== · double-click the slide to edit in place</p>
        <Field label="Font">
          <Select value={el.fontFamily} onChange={(e) => set({ fontFamily: e.target.value })}>
            {FONTS.map((f) => <option key={f.key} value={f.key}>{f.label}</option>)}
          </Select>
        </Field>
        <Row>
          <Field label="Max size"><NumberInput value={el.fontSize} min={8} max={400} suffix="px" onChange={(fontSize) => set({ fontSize })} /></Field>
          <Field label="Weight">
            <Select value={el.fontWeight} onChange={(e) => set({ fontWeight: Number(e.target.value) })}>
              {WEIGHTS.map((w) => <option key={w} value={w}>{w}</option>)}
            </Select>
          </Field>
          <Field label="Line height"><NumberInput value={el.lineHeight} min={0.7} max={3} step={0.05} onChange={(lineHeight) => set({ lineHeight })} /></Field>
          <Field label="Spacing"><NumberInput value={el.letterSpacing} min={-20} max={40} onChange={(letterSpacing) => set({ letterSpacing })} /></Field>
        </Row>
        <Segmented value={el.textAlign} onChange={(textAlign) => set({ textAlign })} options={[
          { value: "left", label: <AlignLeft className="size-3.5" />, title: "Left" },
          { value: "center", label: <AlignCenter className="size-3.5" />, title: "Center" },
          { value: "right", label: <AlignRight className="size-3.5" />, title: "Right" },
        ]} />
        <Segmented value={el.verticalAlign} onChange={(verticalAlign) => set({ verticalAlign })} options={[
          { value: "top", label: <AlignVerticalJustifyStart className="size-3.5" />, title: "Top" },
          { value: "middle", label: <AlignVerticalJustifyCenter className="size-3.5" />, title: "Middle" },
          { value: "bottom", label: <AlignVerticalJustifyEnd className="size-3.5" />, title: "Bottom" },
        ]} />
        <Toggle label="Shrink to fit box" checked={el.fit === "shrink"} onChange={(v) => set({ fit: v ? "shrink" : "none" })} />
        <Toggle label="UPPERCASE" checked={el.uppercase} onChange={(uppercase) => set({ uppercase })} />
        <Toggle label="Italic" checked={el.italic} onChange={(italic) => set({ italic })} />
      </Section>
      <Section title="Color & box">
        <Field label="Text color"><ColorInput value={el.color} onChange={(color) => color && set({ color })} /></Field>
        <Field label="Accent (__text__)"><ColorInput value={el.accentColor} allowNone onChange={(accentColor) => set({ accentColor })} /></Field>
        <Field label="Background"><FillInput value={el.background} allowNone onChange={(background) => set({ background })} /></Field>
        {el.background ? (
          <Row>
            <Field label="Padding"><NumberInput value={el.padding} min={0} max={300} onChange={(padding) => set({ padding })} /></Field>
            <Field label="Radius"><NumberInput value={el.borderRadius} min={0} max={1000} onChange={(borderRadius) => set({ borderRadius })} /></Field>
          </Row>
        ) : null}
        {el.background ? <Toggle label="Box hugs text" checked={el.hug} onChange={(hug) => set({ hug })} /> : null}
        <Toggle label="Outline (caption style)" checked={!!el.stroke} onChange={(v) => set({ stroke: v ? { width: 8, color: "#000000" } : undefined })} />
        {el.stroke ? (
          <Row>
            <NumberInput value={el.stroke.width} min={0} max={60} suffix="px" onChange={(width) => set({ stroke: { ...el.stroke!, width } })} />
            <ColorInput value={el.stroke.color} onChange={(color) => color && set({ stroke: { ...el.stroke!, color } })} />
          </Row>
        ) : null}
        <Toggle label="Text shadow" checked={!!el.textShadow} onChange={(v) => set({ textShadow: v ? { x: 0, y: 4, blur: 16, spread: 0, color: "rgba(0,0,0,0.5)" } : undefined })} />
      </Section>
    </>
  );
}

function ImageProps({ el, set }: { el: ImageElement; set: Setter }) {
  const [picker, setPicker] = useState(false);
  const f = el.filters ?? { brightness: 100, contrast: 100, saturate: 100, grayscale: 0, sepia: 0, blur: 0 };
  return (
    <>
      <Section title="Image">
        <div className="flex items-center gap-3">
          <div className="h-16 w-12 shrink-0 overflow-hidden rounded border border-line-2 checker">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={assetUrl(el.src.slice(6))} alt="" className="size-full object-cover" />
          </div>
          <Button size="sm" onClick={() => setPicker(true)}>Replace image</Button>
        </div>
        <Segmented value={el.fit} onChange={(fit) => set({ fit })} options={[{ value: "cover", label: "Fill (crop)" }, { value: "contain", label: "Fit" }]} />
        <Slider label="Crop zoom" min={1} max={5} step={0.05} value={el.zoom} onChange={(zoom) => set({ zoom })} format={(v) => `${v.toFixed(2)}×`} />
        <Slider label="Focus X" min={0} max={100} value={el.focusX} onChange={(focusX) => set({ focusX })} format={(v) => `${v}%`} />
        <Slider label="Focus Y" min={0} max={100} value={el.focusY} onChange={(focusY) => set({ focusY })} format={(v) => `${v}%`} />
        <Row>
          <Field label="Radius"><NumberInput value={el.borderRadius} min={0} max={1000} onChange={(borderRadius) => set({ borderRadius })} /></Field>
          <Field label="Mask">
            <Select value={el.mask} onChange={(e) => set({ mask: e.target.value })}>
              <option value="none">None</option>
              <option value="circle">Circle</option>
            </Select>
          </Field>
        </Row>
        <Toggle label="Phone frame (screenshots)" checked={el.frame === "phone"} onChange={(v) => set({ frame: v ? "phone" : "none" })} />
      </Section>
      <Section title="Adjust">
        <Slider label="Brightness" min={0} max={200} value={f.brightness} onChange={(v) => set({ filters: { ...f, brightness: v } }, "f-b")} format={(v) => `${v}%`} />
        <Slider label="Contrast" min={0} max={200} value={f.contrast} onChange={(v) => set({ filters: { ...f, contrast: v } }, "f-c")} format={(v) => `${v}%`} />
        <Slider label="Saturation" min={0} max={200} value={f.saturate} onChange={(v) => set({ filters: { ...f, saturate: v } }, "f-s")} format={(v) => `${v}%`} />
        <Slider label="Black & white" min={0} max={100} value={f.grayscale} onChange={(v) => set({ filters: { ...f, grayscale: v } }, "f-g")} format={(v) => `${v}%`} />
        <Slider label="Blur" min={0} max={40} value={f.blur} onChange={(v) => set({ filters: { ...f, blur: v } }, "f-bl")} format={(v) => `${v}px`} />
        <Toggle label="Color overlay" checked={!!el.overlay} onChange={(v) => set({ overlay: v ? { fill: "#000000", opacity: 0.35 } : undefined })} />
        {el.overlay ? (
          <>
            <ColorInput value={typeof el.overlay.fill === "string" ? el.overlay.fill : "#000000"} onChange={(c) => c && set({ overlay: { ...el.overlay!, fill: c } })} />
            <Slider label="Overlay opacity" min={0} max={1} step={0.01} value={el.overlay.opacity} onChange={(opacity) => set({ overlay: { ...el.overlay!, opacity } }, "ov-o")} format={(v) => `${Math.round(v * 100)}%`} />
          </>
        ) : null}
      </Section>
      <AssetPicker open={picker} onClose={() => setPicker(false)} onPick={(a) => set({ src: `asset:${a.id}` })} title="Replace image" />
    </>
  );
}

function ShapeProps({ el, set }: { el: ShapeElement; set: Setter }) {
  return (
    <Section title="Shape">
      <Segmented value={el.shape} onChange={(shape) => set({ shape })} options={[{ value: "rect", label: "Rectangle" }, { value: "ellipse", label: "Ellipse" }]} />
      <Field label="Fill"><FillInput value={el.fill} onChange={(fill) => fill && set({ fill })} /></Field>
      <Row>
        <Field label="Radius"><NumberInput value={el.borderRadius} min={0} max={1000} onChange={(borderRadius) => set({ borderRadius })} /></Field>
        <Field label="Backdrop blur"><NumberInput value={el.backdropBlur} min={0} max={80} suffix="px" onChange={(backdropBlur) => set({ backdropBlur })} /></Field>
      </Row>
      <Toggle label="Border" checked={!!el.border} onChange={(v) => set({ border: v ? { width: 4, color: "#111111" } : undefined })} />
      {el.border ? (
        <Row>
          <NumberInput value={el.border.width} min={0} max={60} suffix="px" onChange={(width) => set({ border: { ...el.border!, width } })} />
          <ColorInput value={el.border.color} onChange={(color) => color && set({ border: { ...el.border!, color } })} />
        </Row>
      ) : null}
      <Toggle label="Shadow" checked={!!el.shadow} onChange={(v) => set({ shadow: v ? { x: 0, y: 20, blur: 50, spread: 0, color: "rgba(0,0,0,0.18)" } : undefined })} />
    </Section>
  );
}

function IconProps({ el, set }: { el: IconElement; set: Setter }) {
  return (
    <Section title="Icon">
      <Field label="Icon">
        <Select value={el.icon} onChange={(e) => set({ icon: e.target.value })}>
          {ICON_NAMES.map((n) => <option key={n} value={n}>{n}</option>)}
        </Select>
      </Field>
      <Field label="Color"><ColorInput value={el.color} onChange={(color) => color && set({ color })} /></Field>
      <Slider label="Stroke" min={0.5} max={4} step={0.1} value={el.strokeWidth} onChange={(strokeWidth) => set({ strokeWidth })} />
      <Toggle label="Filled" checked={el.filled} onChange={(filled) => set({ filled })} />
    </Section>
  );
}

function ChatProps({ el, set }: { el: ChatElement; set: Setter }) {
  const update = (i: number, patch: Partial<ChatElement["messages"][number]>) => set({ messages: el.messages.map((m, j) => (j === i ? { ...m, ...patch } : m)) }, `msg-${i}`);
  return (
    <Section title="Messages">
      {el.messages.map((m, i) => (
        <div key={i} className="flex items-start gap-1.5">
          <button
            onClick={() => update(i, { from: m.from === "me" ? "them" : "me" })}
            className={`mt-1 w-12 shrink-0 rounded px-1 py-1 text-[10px] font-semibold ${m.from === "me" ? "bg-[#0A84FF] text-white" : "bg-white/10 text-muted"}`}
            title="Toggle sender"
          >
            {m.from}
          </button>
          <Textarea rows={2} value={m.text} onChange={(e) => update(i, { text: e.target.value })} className="text-xs" />
          <IconButton label="Remove message" disabled={el.messages.length <= 1} onClick={() => set({ messages: el.messages.filter((_, j) => j !== i) })}>
            <X className="size-3.5" />
          </IconButton>
        </div>
      ))}
      <Button size="sm" icon={<Plus className="size-3.5" />} onClick={() => set({ messages: [...el.messages, { from: el.messages.at(-1)?.from === "me" ? "them" : "me", text: "…" }] })}>
        Add message
      </Button>
      <Row>
        <Field label="Style">
          <Select value={el.style} onChange={(e) => set({ style: e.target.value })}>
            <option value="imessage">Light bubbles</option>
            <option value="dm-dark">Dark DM</option>
          </Select>
        </Field>
        <Field label="Max size"><NumberInput value={el.fontSize} min={16} max={120} onChange={(fontSize) => set({ fontSize })} /></Field>
      </Row>
    </Section>
  );
}

function SlideInspector({ store, doc, slide, onSaveTemplate, onApplyTemplate, templates }: { store: EditorStore; doc: ProjectDoc; slide: Slide; onSaveTemplate: () => void; onApplyTemplate: (id: string) => void; templates: { id: string; name: string }[] }) {
  const idx = doc.slides.findIndex((s) => s.id === slide.id);
  return (
    <>
      <Section title={`Slide ${idx + 1}`}>
        <Field label="Purpose" hint="hook, problem, insight, solution, cta… used for export file names and AI edits">
          <Input value={slide.purpose} onChange={(e) => e.target.value && store.change((d) => ops.updateSlide(d, slide.id, { purpose: e.target.value.slice(0, 40) }), { coalesce: `purpose-${slide.id}` })} />
        </Field>
        <Field label="Background"><FillInput value={slide.background} onChange={(bg) => bg && store.change((d) => ops.updateSlide(d, slide.id, { background: bg }), { coalesce: `bg-${slide.id}` })} /></Field>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={() => store.change((d) => ({ ...d, slides: d.slides.map((s) => (s.id === slide.id ? s : { ...s, background: slide.background })) }))}>
            Background → all slides
          </Button>
          <Button size="sm" onClick={() => store.change((d) => d.slides.reduce((acc, s) => (s.id === slide.id ? acc : ops.copySlideStyle(acc, slide.id, s.id)), d))}>
            Copy text style → all
          </Button>
        </div>
        <Field label="Notes (for you and Claude)">
          <Textarea rows={2} value={slide.notes ?? ""} onChange={(e) => store.change((d) => ops.updateSlide(d, slide.id, { notes: e.target.value }), { coalesce: `notes-${slide.id}` })} />
        </Field>
      </Section>
      <Section title="Slideshow">
        <Field label="Caption" hint="Exported as caption.txt">
          <Textarea rows={3} value={doc.caption} onChange={(e) => store.change((d) => ({ ...d, caption: e.target.value }), { coalesce: "caption" })} />
        </Field>
        <Field label="Restyle with template" hint="Keeps your text and images, swaps the look. Undo with ⌘Z.">
          <Select value="" onChange={(e) => e.target.value && onApplyTemplate(e.target.value)}>
            <option value="">Choose a template…</option>
            {templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
        <Button size="sm" onClick={onSaveTemplate}>Save design as template</Button>
      </Section>
    </>
  );
}

function LayersPanel({ store, slide }: { store: EditorStore; slide: Slide }) {
  const layers = [...slide.elements].reverse();
  return (
    <Section title="Layers">
      {layers.length === 0 ? <p className="text-xs text-faint">No elements. Add text, images or shapes from the toolbar.</p> : null}
      <div className="-mx-1 space-y-0.5">
        {layers.map((e) => (
          <div
            key={e.id}
            onClick={() => store.setSelectedId(e.id)}
            className={`flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-xs ${e.id === store.selectedId ? "bg-accent/15 text-text" : "text-muted hover:bg-white/5"}`}
          >
            <span className="w-9 shrink-0 text-[10px] uppercase text-faint">{e.type}</span>
            <span className="min-w-0 flex-1 truncate">{e.type === "text" ? e.text.replace(/\n/g, " ") : e.name ?? e.role ?? e.id}</span>
            <button aria-label={e.hidden ? "Show" : "Hide"} onClick={(ev) => { ev.stopPropagation(); store.change((d) => ops.updateElement(d, slide.id, e.id, { hidden: !e.hidden })); }} className="text-faint hover:text-text">
              {e.hidden ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </button>
          </div>
        ))}
      </div>
    </Section>
  );
}
