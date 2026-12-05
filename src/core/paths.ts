import path from "node:path";
import fs from "node:fs";

/** Project root (where node_modules lives). The MCP entrypoint sets this explicitly. */
export function projectRoot(): string {
  return process.env.SLIDEAGENT_ROOT ? path.resolve(process.env.SLIDEAGENT_ROOT) : process.cwd();
}

/** All user data lives here: database, assets, inspiration images, exports. */
export function dataDir(): string {
  const dir = process.env.SLIDEAGENT_DATA_DIR
    ? path.resolve(process.env.SLIDEAGENT_DATA_DIR)
    : path.join(projectRoot(), "data");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export type DataArea = "assets" | "inspiration" | "exports" | "tmp";

export function areaDir(area: DataArea): string {
  const dir = path.join(dataDir(), area);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

/**
 * Join untrusted path segments under a data area and refuse anything that
 * escapes it (path traversal, absolute segments, symlink tricks via "..").
 */
export function safeJoin(area: DataArea, ...segments: string[]): string {
  const root = areaDir(area);
  for (const s of segments) {
    if (!s || s.includes("\0") || path.isAbsolute(s) || s.split(/[\\/]/).includes("..")) {
      throw new Error(`Unsafe path segment: ${JSON.stringify(s)}`);
    }
  }
  const full = path.resolve(root, ...segments);
  if (full !== root && !full.startsWith(root + path.sep)) throw new Error("Path escapes data directory");
  return full;
}

/** True when `p` resolves inside the data directory. */
export function isInsideDataDir(p: string): boolean {
  const root = dataDir();
  const full = path.resolve(p);
  return full === root || full.startsWith(root + path.sep);
}
