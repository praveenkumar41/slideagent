import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/** Point the app at a fresh, empty data directory for this test file. */
export function setupTempDataDir(label: string) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `slideagent-${label}-`));
  process.env.SLIDEAGENT_DATA_DIR = dir;
  process.env.SLIDEAGENT_ROOT = path.resolve(__dirname, "..");
  return dir;
}

export const fixture = (name: string) => path.join(__dirname, "fixtures", name);

/** Width/height from a PNG header. */
export function pngSize(buf: Buffer) {
  return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
}
