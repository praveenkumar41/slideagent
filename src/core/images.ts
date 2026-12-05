/**
 * Image intake: every image entering the app (uploads, URL imports, Instagram
 * CDN files) passes through here. Format is decided by magic bytes, never by
 * file extension or Content-Type, and only PNG / JPEG / WEBP are accepted.
 */
import { imageSize } from "image-size";
import net from "node:net";
import dns from "node:dns/promises";

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024;
export type ImageKind = { mime: "image/png" | "image/jpeg" | "image/webp"; ext: "png" | "jpg" | "webp" };

export function sniffImage(buf: Uint8Array): ImageKind | null {
  if (buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return { mime: "image/png", ext: "png" };
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) return { mime: "image/webp", ext: "webp" };
  return null;
}

export class ImageValidationError extends Error {}

export function validateImage(buf: Uint8Array): ImageKind & { width: number; height: number } {
  if (buf.length === 0) throw new ImageValidationError("The file is empty.");
  if (buf.length > MAX_IMAGE_BYTES) throw new ImageValidationError("Image is larger than 25 MB.");
  const kind = sniffImage(buf);
  if (!kind) throw new ImageValidationError("Unsupported image. Use PNG, JPEG or WEBP.");
  let dims: { width?: number; height?: number };
  try {
    dims = imageSize(buf);
  } catch {
    throw new ImageValidationError("The image could not be read (corrupt file?).");
  }
  if (!dims.width || !dims.height) throw new ImageValidationError("The image has no dimensions.");
  if (dims.width > 12000 || dims.height > 12000) throw new ImageValidationError("Image is larger than 12000px on a side.");
  return { ...kind, width: dims.width, height: dims.height };
}

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const v = ip.toLowerCase();
  return v === "::1" || v === "::" || v.startsWith("fc") || v.startsWith("fd") || v.startsWith("fe80") || v.startsWith("::ffff:127.") || v.startsWith("::ffff:10.") || v.startsWith("::ffff:192.168.");
}

/** Parse and vet a remote URL: https only, no credentials, no private/loopback hosts. */
export async function assertPublicHttpsUrl(raw: string): Promise<URL> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new ImageValidationError(`Not a valid URL: ${raw.slice(0, 120)}`);
  }
  if (url.protocol !== "https:") throw new ImageValidationError("Only https:// URLs are allowed.");
  if (url.username || url.password) throw new ImageValidationError("URLs with credentials are not allowed.");
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local")) throw new ImageValidationError("Local addresses are not allowed.");
  const addrs = net.isIP(host) ? [{ address: host }] : await dns.lookup(host, { all: true }).catch(() => []);
  if (!addrs.length) throw new ImageValidationError(`Could not resolve ${host}.`);
  if (addrs.some((a) => isPrivateIp(a.address))) throw new ImageValidationError("Private network addresses are not allowed.");
  return url;
}

/** Download an image with size and time limits; validates bytes before returning. */
export async function fetchImage(raw: string, opts: { timeoutMs?: number; headers?: Record<string, string> } = {}) {
  const url = await assertPublicHttpsUrl(raw);
  const res = await fetch(url, {
    redirect: "follow",
    signal: AbortSignal.timeout(opts.timeoutMs ?? 20000),
    headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36", ...opts.headers },
  });
  if (!res.ok) throw new ImageValidationError(`Download failed (HTTP ${res.status}).`);
  const len = Number(res.headers.get("content-length") ?? 0);
  if (len > MAX_IMAGE_BYTES) throw new ImageValidationError("Image is larger than 25 MB.");
  const reader = res.body?.getReader();
  if (!reader) throw new ImageValidationError("Empty response.");
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_IMAGE_BYTES) {
      await reader.cancel();
      throw new ImageValidationError("Image is larger than 25 MB.");
    }
    chunks.push(value);
  }
  const buf = Buffer.concat(chunks);
  const info = validateImage(buf);
  return { buf, info, finalUrl: res.url };
}
