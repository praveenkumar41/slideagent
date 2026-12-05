/**
 * Render worker: `tsx scripts/render-worker.ts '<json>'`. Runs one export in
 * its own process and prints a single JSON line. Used by the web app.
 */
import { exportById } from "@/core/render-service";
import { closeRenderer } from "@/render/renderer";

async function main() {
  const input = JSON.parse(process.argv[2] ?? "{}") as { op: "export"; projectId: string; format?: "png" | "jpeg"; zip?: boolean; slides?: number[] };
  if (input.op !== "export") throw new Error(`Unknown op ${String(input.op)}`);
  const r = await exportById(input.projectId, { format: input.format, zip: input.zip, slides: input.slides });
  process.stdout.write(JSON.stringify({ ok: true, result: r }) + "\n");
}

main()
  .catch((e) => process.stdout.write(JSON.stringify({ ok: false, error: (e as Error).message }) + "\n"))
  .finally(() => closeRenderer().then(() => process.exit(0)));
