import type { Fill } from "@/core/schema";
import type { CSSProperties } from "react";

type Shadow = { x: number; y: number; blur: number; spread: number; color: string };

export function fillToCss(fill: Fill | undefined): string | undefined {
  if (fill === undefined) return undefined;
  if (typeof fill === "string") return fill;
  const stops = fill.stops.map((s) => `${s.color} ${s.at}%`).join(", ");
  return fill.type === "radial" ? `radial-gradient(circle, ${stops})` : `linear-gradient(${fill.angle}deg, ${stops})`;
}

/** Background shorthand that works for both colors and gradients. */
export function fillStyle(fill: Fill | undefined): CSSProperties {
  const v = fillToCss(fill);
  if (!v) return {};
  return typeof fill === "string" ? { backgroundColor: v } : { backgroundImage: v };
}

export function boxShadowCss(s: Shadow | undefined): string | undefined {
  return s ? `${s.x}px ${s.y}px ${s.blur}px ${s.spread}px ${s.color}` : undefined;
}

export function textShadowCss(s: Shadow | undefined): string | undefined {
  return s ? `${s.x}px ${s.y}px ${s.blur}px ${s.color}` : undefined;
}
