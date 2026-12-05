/**
 * Fonts are bundled locally (via @fontsource) so the editor and the export
 * renderer use byte-identical font files: no network, deterministic output.
 *
 * `cssFiles` are loaded by the exporter; `src/app/fonts.css.ts` imports the same
 * files for the editor (a unit test keeps the two lists in sync).
 */
export const FONTS = [
  { key: "inter", label: "Inter", family: "'Inter Variable'", fallback: "system-ui, sans-serif", cssFiles: ["@fontsource-variable/inter/wght.css", "@fontsource-variable/inter/wght-italic.css"] },
  { key: "tiktok-sans", label: "TikTok Sans", family: "'TikTok Sans Variable'", fallback: "system-ui, sans-serif", cssFiles: ["@fontsource-variable/tiktok-sans/wght.css"] },
  { key: "montserrat", label: "Montserrat", family: "'Montserrat Variable'", fallback: "system-ui, sans-serif", cssFiles: ["@fontsource-variable/montserrat/wght.css", "@fontsource-variable/montserrat/wght-italic.css"] },
  { key: "anton", label: "Anton (condensed caps)", family: "'Anton'", fallback: "Impact, sans-serif", cssFiles: ["@fontsource/anton/400.css"] },
  { key: "archivo-black", label: "Archivo Black", family: "'Archivo Black'", fallback: "Arial Black, sans-serif", cssFiles: ["@fontsource/archivo-black/400.css"] },
  { key: "playfair", label: "Playfair Display (serif)", family: "'Playfair Display Variable'", fallback: "Georgia, serif", cssFiles: ["@fontsource-variable/playfair-display/wght.css", "@fontsource-variable/playfair-display/wght-italic.css"] },
  { key: "caveat", label: "Caveat (handwritten)", family: "'Caveat'", fallback: "cursive", cssFiles: ["@fontsource/caveat/400.css", "@fontsource/caveat/700.css"] },
  { key: "jetbrains-mono", label: "JetBrains Mono", family: "'JetBrains Mono Variable'", fallback: "ui-monospace, monospace", cssFiles: ["@fontsource-variable/jetbrains-mono/wght.css"] },
] as const;

export type FontKey = (typeof FONTS)[number]["key"];
export const FONT_KEYS = FONTS.map((f) => f.key) as unknown as readonly [FontKey, ...FontKey[]];

export function fontStack(key: string): string {
  const f = FONTS.find((x) => x.key === key) ?? FONTS[0];
  return `${f.family}, "Apple Color Emoji", ${f.fallback}`;
}
