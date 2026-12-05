const ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789";

/** Short, URL-safe ids for slides and elements (unique within a document). */
export function shortId(prefix: string): string {
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  let s = "";
  for (const b of bytes) s += ALPHABET[b % ALPHABET.length];
  return `${prefix}_${s}`;
}
