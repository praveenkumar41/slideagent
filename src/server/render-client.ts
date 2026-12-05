/**
 * Runs exports in a child process (scripts/render-worker.ts). Next.js route
 * handlers may not import react-dom/server, and isolating Chromium keeps a
 * renderer crash from taking the web server down.
 */
import { execFile } from "node:child_process";
import path from "node:path";
import { dataDir, projectRoot } from "@/core/paths";
import type { ExportResult } from "@/core/exporter";

export function exportInWorker(projectId: string, opts: { format?: "png" | "jpeg"; zip?: boolean; slides?: number[] }): Promise<ExportResult> {
  const root = projectRoot();
  const payload = JSON.stringify({ op: "export", projectId, ...opts });
  return new Promise((resolve, reject) => {
    execFile(
      path.join(root, "node_modules", ".bin", "tsx"),
      ["--tsconfig", path.join(root, "tsconfig.json"), path.join(root, "scripts", "render-worker.ts"), payload],
      { cwd: root, env: { ...process.env, SLIDEAGENT_DATA_DIR: dataDir(), SLIDEAGENT_ROOT: root }, timeout: 180_000, maxBuffer: 4 * 1024 * 1024 },
      (err, stdout, stderr) => {
        const line = stdout.trim().split("\n").pop() ?? "";
        try {
          const out = JSON.parse(line) as { ok: boolean; result?: ExportResult; error?: string };
          if (out.ok && out.result) return resolve(out.result);
          return reject(new Error(out.error ?? "Export failed"));
        } catch {
          reject(new Error(err?.message ?? (stderr.trim().split("\n").pop() || "Export worker failed")));
        }
      },
    );
  });
}
