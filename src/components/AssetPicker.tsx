"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { api, assetUrl } from "@/lib/api";
import { Button, Input, Modal } from "./ui";
import { toast } from "./toast";
import { CATEGORIES, type AssetRow } from "@/lib/types";

/** Choose an image from the asset library, or upload a new one on the spot. */
export function AssetPicker({ open, onClose, onPick, title = "Choose an image" }: { open: boolean; onClose: () => void; onPick: (a: AssetRow) => void; title?: string }) {
  const [assets, setAssets] = useState<AssetRow[]>([]);
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (category) p.set("category", category);
    if (q) p.set("q", q);
    api<{ assets: AssetRow[] }>(`/api/assets?${p}`).then((r) => setAssets(r.assets));
  }, [category, q]);
  useEffect(() => {
    if (open) load();
  }, [open, load]);

  async function upload(files: FileList) {
    setUploading(true);
    const form = new FormData();
    Array.from(files).forEach((f) => form.append("files", f, f.name));
    form.append("category", category || "photo");
    try {
      const r = await api<{ assets: AssetRow[] }>("/api/assets", { method: "POST", body: form });
      if (r.assets.length === 1) {
        onPick(r.assets[0]);
        onClose();
      } else load();
    } catch (e) {
      toast((e as Error).message, { tone: "error" });
    } finally {
      setUploading(false);
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={title} width={820}>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button onClick={() => setCategory("")} className={`rounded-full px-3 py-1 text-xs ${!category ? "bg-white/10 text-text" : "text-muted hover:text-text"}`}>
          All
        </button>
        {CATEGORIES.map((c) => (
          <button key={c.value} onClick={() => setCategory(c.value)} className={`rounded-full px-3 py-1 text-xs ${category === c.value ? "bg-white/10 text-text" : "text-muted hover:text-text"}`}>
            {c.label}
          </button>
        ))}
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search" className="ml-auto max-w-44" />
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
        <Button size="sm" loading={uploading} icon={<Upload className="size-3.5" />} onClick={() => input.current?.click()}>
          Upload
        </Button>
      </div>
      {assets.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted">No images. Upload one to use it on this slide.</p>
      ) : (
        <div className="grid grid-cols-4 gap-3 sm:grid-cols-5">
          {assets.map((a) => (
            <button
              key={a.id}
              onClick={() => {
                onPick(a);
                onClose();
              }}
              className="group text-left"
            >
              <div className="flex aspect-square items-center justify-center overflow-hidden rounded-lg border border-line bg-bg checker group-hover:border-accent">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={assetUrl(a.id)} alt={a.originalName} className="max-h-full max-w-full object-contain" loading="lazy" />
              </div>
              <div className="mt-1 truncate text-[11px] text-muted">{a.originalName}</div>
            </button>
          ))}
        </div>
      )}
    </Modal>
  );
}
