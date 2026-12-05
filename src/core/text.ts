/**
 * Minimal inline markup for slide text. Kept deliberately tiny so AI agents can
 * write it reliably:
 *   **bold**   __accent color__   ==highlight==
 * Everything else is literal text (rendered as text nodes, never HTML).
 */
export type TextRun = { text: string; bold?: boolean; accent?: boolean; highlight?: boolean };

const TOKEN_RE = /(\*\*[^*\n]+?\*\*|__[^_\n]+?__|==[^=\n]+?==)/g;

export function parseInline(src: string): TextRun[] {
  const runs: TextRun[] = [];
  for (const part of src.split(TOKEN_RE)) {
    if (!part) continue;
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) runs.push({ text: part.slice(2, -2), bold: true });
    else if (part.startsWith("__") && part.endsWith("__") && part.length > 4) runs.push({ text: part.slice(2, -2), accent: true });
    else if (part.startsWith("==") && part.endsWith("==") && part.length > 4) runs.push({ text: part.slice(2, -2), highlight: true });
    else runs.push({ text: part });
  }
  return runs;
}

/** Text with markup removed, used for word counts, layer names and search. */
export function plainText(src: string): string {
  return parseInline(src)
    .map((r) => r.text)
    .join("");
}

export function slugify(s: string, max = 48): string {
  const slug = plainText(s)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, max)
    .replace(/-+$/g, "");
  return slug || "untitled";
}
