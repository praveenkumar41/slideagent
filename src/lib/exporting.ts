"use client";

import { api } from "./api";
import { toast } from "@/components/toast";

export interface ExportResponse { exportId: string; dir: string; zip: boolean; files: string[]; warnings: string[] }

export async function runExport(projectId: string, opts: { format?: "png" | "jpeg"; slides?: number[] } = {}) {
  const id = toast("Rendering slides…", { sticky: true });
  try {
    const r = await api<ExportResponse>(`/api/projects/${projectId}/export`, { method: "POST", json: { format: opts.format ?? "png", slides: opts.slides } });
    const { dismiss } = await import("@/components/toast");
    dismiss(id);
    toast(`Exported ${r.files.length} slide${r.files.length === 1 ? "" : "s"}${r.warnings.length ? ` · ${r.warnings.length} layout warning(s)` : ""}`, {
      tone: "ok",
      sticky: true,
      actions: [
        { label: "Open folder", onClick: () => void api(`/api/exports/${r.exportId}/open`, { method: "POST" }).catch((e) => toast(e.message, { tone: "error" })) },
        ...(r.zip ? [{ label: "Download ZIP", onClick: () => window.open(`/api/exports/${r.exportId}/zip`, "_blank", "noopener") }] : []),
      ],
    });
    return r;
  } catch (e) {
    const { dismiss } = await import("@/components/toast");
    dismiss(id);
    toast(`Export failed: ${(e as Error).message}`, { tone: "error" });
    return null;
  }
}
