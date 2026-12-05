/**
 * Layout finishing pass: resolves auto-stacked elements (`below`) and shrinks
 * text to fit its box. This exact function runs in the editor (on the live DOM)
 * and inside the export browser (Playwright serialises it with
 * `page.evaluate`), so it must stay self-contained: no imports, no closures.
 * All measurements use offset* layout values, which ignore CSS transforms, so
 * the scaled editor canvas produces the same result as the 1:1 export.
 */
export type FitReport = { slideId: string; elementId: string; fontSize: number; maxFontSize: number; overflow: boolean };

export function fitAllText(scopeSelector?: string): FitReport[] {
  const scope: ParentNode = scopeSelector ? document.querySelector(scopeSelector) ?? document : document;
  const reports: FitReport[] = [];
  const slides = Array.from(scope.querySelectorAll<HTMLElement>("[data-slide]"));
  for (const slide of slides) {
    const frames = Array.from(slide.querySelectorAll<HTMLElement>(":scope > [data-el]"));
    const byId: Record<string, HTMLElement> = {};
    for (const f of frames) byId[f.dataset.el || ""] = f;
    // `below` may name an element id or a role ("title"); ids win.
    for (const f of frames) if (f.dataset.role && !byId[f.dataset.role]) byId[f.dataset.role] = f;

    for (const frame of frames) {
      // 1. Auto-stack under another element's rendered content.
      const belowId = frame.dataset.below;
      const anchor = belowId ? byId[belowId] : undefined;
      if (anchor && anchor !== frame) {
        const y = parseFloat(frame.dataset.y || "0");
        const h = parseFloat(frame.dataset.h || "0");
        const gap = parseFloat(frame.dataset.gap || "40");
        const content = anchor.querySelector<HTMLElement>("[data-text-node]");
        let bottom = anchor.offsetTop + anchor.offsetHeight;
        if (content) {
          // offsetTop of the text node is relative to the anchor frame (its offsetParent).
          bottom = anchor.offsetTop + content.offsetTop + content.offsetHeight;
        }
        const top = Math.round(bottom + gap);
        frame.style.top = top + "px";
        if (frame.dataset.type === "text" || frame.dataset.type === "chat") {
          frame.style.height = Math.max(40, Math.round(y + h - top)) + "px";
        }
      }

      // 2. Shrink-to-fit text inside this frame.
      const nodes = Array.from(frame.querySelectorAll<HTMLElement>("[data-text-node]"));
      for (const node of nodes) {
        const box = node.parentElement as HTMLElement;
        const max = parseFloat(node.dataset.max || "40");
        const min = parseFloat(node.dataset.min || String(Math.max(12, Math.round(max * 0.45))));
        const shrink = node.dataset.fit === "shrink";
        const fits = () => node.offsetHeight <= box.clientHeight + 1 && node.scrollWidth <= box.clientWidth + 1;
        node.style.fontSize = max + "px";
        let size = max;
        let overflow = false;
        if (!fits()) {
          if (!shrink) overflow = true;
          else {
            node.style.fontSize = min + "px";
            if (!fits()) {
              size = min;
              overflow = true;
            } else {
              let lo = min;
              let hi = max;
              while (hi - lo > 0.5) {
                const mid = (lo + hi) / 2;
                node.style.fontSize = mid + "px";
                if (fits()) lo = mid;
                else hi = mid;
              }
              size = Math.floor(lo * 2) / 2;
              node.style.fontSize = size + "px";
            }
          }
        }
        reports.push({ slideId: slide.dataset.slide || "", elementId: frame.dataset.el || "", fontSize: size, maxFontSize: max, overflow });
      }
    }
  }
  return reports;
}
