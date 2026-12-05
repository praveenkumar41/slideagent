/**
 * Deterministic slide renderer. Pure function of (slide, size, asset resolver):
 * no hooks, no effects, so it renders identically in the browser editor and in
 * `renderToStaticMarkup` for export. Text sizing is finished by `fitAllText`.
 */
import type { CSSProperties, ReactNode } from "react";
import {
  AlarmClock, ArrowBigDown, ArrowBigUp, ArrowDown, ArrowRight, BadgeCheck, BatteryLow, Bed, Bell, BellOff, Bookmark,
  Check, ChevronLeft, ChevronRight, CircleCheck, CircleX, Clock, Coffee, Ellipsis, Flame, Heart, MessageCircle, Moon,
  QrCode, Repeat, ScanLine, Share, Smartphone, Star, Sun, Sunrise, ThumbsUp, X, Zap, type LucideIcon,
} from "lucide-react";
import type {
  ChatElement, IconElement, ImageElement, ShapeElement, Slide, SlideElement, TextElement,
} from "@/core/schema";
import { fontStack } from "@/core/fonts";
import { parseInline } from "@/core/text";
import { boxShadowCss, fillStyle, fillToCss, textShadowCss } from "./css";

export type AssetResolver = (assetId: string) => string | null;

const ICONS: Record<IconElement["icon"], LucideIcon> = {
  "alarm-clock": AlarmClock, bell: Bell, "bell-off": BellOff, bed: Bed, moon: Moon, sun: Sun, sunrise: Sunrise,
  coffee: Coffee, check: Check, "check-circle": CircleCheck, x: X, "x-circle": CircleX, "arrow-right": ArrowRight,
  "arrow-down": ArrowDown, heart: Heart, "message-circle": MessageCircle, repeat: Repeat, share: Share,
  bookmark: Bookmark, "qr-code": QrCode, "scan-line": ScanLine, smartphone: Smartphone, clock: Clock, zap: Zap,
  star: Star, "thumbs-up": ThumbsUp, flame: Flame, "battery-low": BatteryLow, "chevron-left": ChevronLeft,
  "chevron-right": ChevronRight, "more-horizontal": Ellipsis, "badge-check": BadgeCheck,
  "arrow-big-up": ArrowBigUp, "arrow-big-down": ArrowBigDown,
};

export interface SlideViewProps {
  slide: Slide;
  width: number;
  height: number;
  resolveAsset: AssetResolver;
  /** Element currently being edited inline; rendered invisible so the editor overlay shows instead. */
  editingId?: string | null;
}

export function SlideView({ slide, width, height, resolveAsset, editingId }: SlideViewProps) {
  return (
    <div
      data-slide={slide.id}
      style={{
        position: "relative",
        width,
        height,
        overflow: "hidden",
        ...fillStyle(slide.background),
        WebkitFontSmoothing: "antialiased",
        textRendering: "geometricPrecision",
      }}
    >
      {slide.elements.map((el) =>
        el.hidden ? null : (
          <div
            key={el.id}
            data-el={el.id}
            data-type={el.type}
            data-role={el.role}
            data-below={el.below?.id}
            data-gap={el.below?.gap}
            data-y={el.y}
            data-h={el.h}
            style={{ ...frameStyle(el), visibility: editingId === el.id ? "hidden" : undefined }}
          >
            {renderElement(el, resolveAsset)}
          </div>
        ),
      )}
    </div>
  );
}

function frameStyle(el: SlideElement): CSSProperties {
  return {
    position: "absolute",
    left: el.x,
    top: el.y,
    width: el.w,
    height: el.h,
    opacity: el.opacity,
    transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined,
    transformOrigin: "center center",
  };
}

function renderElement(el: SlideElement, resolveAsset: AssetResolver): ReactNode {
  switch (el.type) {
    case "text":
      return <TextBlock el={el} />;
    case "image":
      return <ImageBlock el={el} resolveAsset={resolveAsset} />;
    case "shape":
      return <ShapeBlock el={el} />;
    case "icon":
      return <IconBlock el={el} />;
    case "chat":
      return <ChatBlock el={el} />;
  }
}

const JUSTIFY = { top: "flex-start", middle: "center", bottom: "flex-end" } as const;
const ALIGN_ITEMS = { left: "flex-start", center: "center", right: "flex-end" } as const;

export function TextRuns({ text, accentColor, highlightColor }: { text: string; accentColor?: string; highlightColor?: string }) {
  return (
    <>
      {parseInline(text).map((r, i) => {
        if (!r.bold && !r.accent && !r.highlight) return <span key={i}>{r.text}</span>;
        const style: CSSProperties = {};
        if (r.bold) style.fontWeight = 800;
        if (r.accent) style.color = accentColor ?? "#F59E0B";
        if (r.highlight) {
          style.backgroundColor = highlightColor ?? "rgba(255,214,0,0.85)";
          style.boxDecorationBreak = "clone";
          style.WebkitBoxDecorationBreak = "clone";
          style.padding = "0 0.12em";
          style.borderRadius = "0.12em";
        }
        return (
          <span key={i} style={style}>
            {r.text}
          </span>
        );
      })}
    </>
  );
}

function TextBlock({ el }: { el: TextElement }) {
  const textStyle: CSSProperties = {
    flexShrink: 0,
    maxWidth: "100%",
    boxSizing: "border-box",
    fontFamily: fontStack(el.fontFamily),
    fontSize: el.fontSize,
    fontWeight: el.fontWeight,
    fontStyle: el.italic ? "italic" : "normal",
    textTransform: el.uppercase ? "uppercase" : "none",
    lineHeight: el.lineHeight,
    letterSpacing: el.letterSpacing ? `${el.letterSpacing / 100}em` : undefined,
    textAlign: el.textAlign,
    color: el.color,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
    padding: el.padding || undefined,
    borderRadius: el.borderRadius || undefined,
    border: el.border ? `${el.border.width}px solid ${el.border.color}` : undefined,
    boxShadow: boxShadowCss(el.shadow),
    textShadow: textShadowCss(el.textShadow),
    WebkitTextStroke: el.stroke ? `${el.stroke.width}px ${el.stroke.color}` : undefined,
    paintOrder: el.stroke ? "stroke fill" : undefined,
    ...fillStyle(el.background),
  };
  if (!el.hug) textStyle.width = "100%";
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: JUSTIFY[el.verticalAlign],
        alignItems: el.hug ? ALIGN_ITEMS[el.textAlign] : "stretch",
      }}
    >
      <div
        data-text-node=""
        data-fit={el.fit}
        data-max={el.fontSize}
        data-min={el.minFontSize}
        style={textStyle}
      >
        <TextRuns text={el.text} accentColor={el.accentColor} highlightColor={el.highlightColor} />
      </div>
    </div>
  );
}

function ImageBlock({ el, resolveAsset }: { el: ImageElement; resolveAsset: AssetResolver }) {
  const src = resolveAsset(el.src.slice("asset:".length));
  const radius = el.mask === "circle" ? "50%" : el.borderRadius || undefined;
  const f = el.filters;
  const filter = f
    ? [
        f.brightness !== 100 && `brightness(${f.brightness}%)`,
        f.contrast !== 100 && `contrast(${f.contrast}%)`,
        f.saturate !== 100 && `saturate(${f.saturate}%)`,
        f.grayscale && `grayscale(${f.grayscale}%)`,
        f.sepia && `sepia(${f.sepia}%)`,
        f.blur && `blur(${f.blur}px)`,
      ]
        .filter(Boolean)
        .join(" ") || undefined
    : undefined;

  const img = src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={src}
      alt=""
      draggable={false}
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        objectFit: el.fit,
        objectPosition: `${el.focusX}% ${el.focusY}%`,
        transform: el.zoom !== 1 ? `scale(${el.zoom})` : undefined,
        transformOrigin: `${el.focusX}% ${el.focusY}%`,
        filter,
        display: "block",
      }}
    />
  ) : (
    <div
      style={{
        position: "absolute",
        inset: 0,
        background: "repeating-linear-gradient(45deg,#d4d4d8,#d4d4d8 20px,#e4e4e7 20px,#e4e4e7 40px)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "#52525b",
        fontFamily: fontStack("inter"),
        fontSize: 32,
      }}
    >
      Missing image
    </div>
  );

  const inner = (
    <div
      style={{
        position: "relative",
        width: "100%",
        height: "100%",
        overflow: "hidden",
        borderRadius: el.frame === "phone" ? 56 : radius,
        border: el.border && el.frame !== "phone" ? `${el.border.width}px solid ${el.border.color}` : undefined,
        boxShadow: el.frame === "phone" ? undefined : boxShadowCss(el.shadow),
        boxSizing: "border-box",
        backgroundColor: el.fit === "contain" ? "transparent" : undefined,
      }}
    >
      {img}
      {el.overlay ? (
        <div style={{ position: "absolute", inset: 0, opacity: el.overlay.opacity, ...fillStyle(el.overlay.fill) }} />
      ) : null}
    </div>
  );

  if (el.frame !== "phone") return inner;
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        padding: 14,
        borderRadius: 70,
        background: "#0B0B0C",
        boxShadow: boxShadowCss(el.shadow) ?? "0 30px 80px rgba(0,0,0,0.35)",
      }}
    >
      {inner}
    </div>
  );
}

function ShapeBlock({ el }: { el: ShapeElement }) {
  return (
    <div
      style={{
        width: "100%",
        height: "100%",
        boxSizing: "border-box",
        borderRadius: el.shape === "ellipse" ? "50%" : el.borderRadius || undefined,
        border: el.border ? `${el.border.width}px solid ${el.border.color}` : undefined,
        boxShadow: boxShadowCss(el.shadow),
        backdropFilter: el.backdropBlur ? `blur(${el.backdropBlur}px)` : undefined,
        WebkitBackdropFilter: el.backdropBlur ? `blur(${el.backdropBlur}px)` : undefined,
        ...fillStyle(el.fill),
      }}
    />
  );
}

function IconBlock({ el }: { el: IconElement }) {
  const Icon = ICONS[el.icon];
  return (
    <Icon
      width="100%"
      height="100%"
      color={el.color}
      strokeWidth={el.strokeWidth}
      fill={el.filled ? el.color : "none"}
      style={{ display: "block" }}
    />
  );
}

const CHAT_STYLES = {
  imessage: { me: "#0A84FF", meText: "#FFFFFF", them: "#E9E9EB", themText: "#111111" },
  "dm-dark": { me: "#3797F0", meText: "#FFFFFF", them: "#262626", themText: "#FFFFFF" },
} as const;

function ChatBlock({ el }: { el: ChatElement }) {
  const palette = CHAT_STYLES[el.style];
  const me = el.meColor ?? palette.me;
  const them = el.themColor ?? palette.them;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "flex-start" }}>
      <div
        data-text-node=""
        data-fit="shrink"
        data-max={el.fontSize}
        style={{
          flexShrink: 0,
          display: "flex",
          flexDirection: "column",
          gap: `${el.gap / el.fontSize}em`,
          fontFamily: fontStack(el.fontFamily),
          fontSize: el.fontSize,
          lineHeight: 1.28,
        }}
      >
        {el.messages.map((m, i) => (
          <div
            key={i}
            style={{
              alignSelf: m.from === "me" ? "flex-end" : "flex-start",
              maxWidth: "78%",
              padding: "0.42em 0.72em",
              borderRadius: "1.05em",
              background: m.from === "me" ? me : them,
              color: m.from === "me" ? palette.meText : palette.themText,
              whiteSpace: "pre-wrap",
              overflowWrap: "break-word",
            }}
          >
            {m.text}
          </div>
        ))}
      </div>
    </div>
  );
}

export { fillToCss };
