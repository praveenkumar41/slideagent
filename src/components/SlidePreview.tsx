"use client";

import { useEffect, useId, useLayoutEffect, useRef, type CSSProperties } from "react";
import { canvasSize, type Aspect, type Slide } from "@/core/schema";
import { SlideView } from "@/render/SlideView";
import { fitAllText } from "@/render/fit";
import { browserAssetResolver } from "@/lib/api";

/** Run the layout-finishing pass for one rendered slide, now and whenever web fonts finish loading. */
export function useFit(selector: string, deps: unknown[]) {
  useLayoutEffect(() => {
    fitAllText(selector);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => {
    let alive = true;
    const run = () => alive && fitAllText(selector);
    document.fonts.ready.then(run);
    document.fonts.addEventListener("loadingdone", run);
    return () => {
      alive = false;
      document.fonts.removeEventListener("loadingdone", run);
    };
  }, [selector]);
}

/** A slide scaled to `width` CSS pixels, pixel-identical (modulo scale) to the export. */
export function SlidePreview({ slide, aspect, width, className = "", style, editingId }: { slide: Slide; aspect: Aspect; width: number; className?: string; style?: CSSProperties; editingId?: string | null }) {
  const id = useId();
  const ref = useRef<HTMLDivElement>(null);
  const size = canvasSize(aspect);
  const scale = width / size.width;
  const selector = `[data-preview="${id}"]`;
  useFit(selector, [slide, aspect]);
  return (
    <div ref={ref} className={`relative overflow-hidden ${className}`} style={{ width, height: Math.round(size.height * scale), ...style }}>
      <div data-preview={id} style={{ width: size.width, height: size.height, transform: `scale(${scale})`, transformOrigin: "0 0", pointerEvents: "none" }}>
        <SlideView slide={slide} width={size.width} height={size.height} resolveAsset={browserAssetResolver} editingId={editingId} />
      </div>
    </div>
  );
}
