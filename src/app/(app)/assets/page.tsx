"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Trash2, Upload } from "lucide-react";
import { api, assetUrl } from "@/lib/api";
import { Badge, Button, Empty, Field, Input, Modal, Select } from "@/components/ui";
import { toast } from "@/components/toast";
import { CATEGORIES, type AssetRow } from "@/lib/types";


export default function AssetsPage() {
  const [assets, setAssets] = useState<AssetRow[] | null>(null);
  const [category, setCategory] = useState("");
  const [q, setQ] = useState("");
  const [uploadCategory, setUploadCategory] = useState("photo");
  const [uploadTags, setUploadTags] = useState("");
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<AssetRow | null>(null);
  const [over, setOver] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    const p = new URLSearchParams();
    if (category) p.set("category", category);
    if (q) p.set("q", q);
    api<{ assets: AssetRow[] }>(`/api/assets?${p}`).then((r) => setAssets(r.assets));
  }, [category, q]);
  useEffect(load, [load]);

  async function upload(files: FileList | File[]) {
    const list = Array.from(files);
    if (!list.length) return;
    setUploading(true);
    const form = new FormData();
    list.forEach((f) => form.append("files", f, f.name));
    form.append("category", uploadCategory);
    form.append("tags", uploadTags);
    try {
      const r = await api<{ assets: AssetRow[] }>("/api/assets", { method: "POST", body: form });
      toast(`Added ${r.assets.length} image${r.assets.length === 1 ? "" : "s"}`, { tone: "ok" });
      load();
    } catch (e) {
      toast((e as Error).message, { tone: "error" });
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="mx-auto max-w-[1180px] px-8 py-8">
      <h1 className="text-xl font-semibold tracking-tight">Assets</h1>
      <p className="mt-1 text-sm text-muted">Images Claude and you can place on slides. Tag them so the agent can find the right one (“logo”, “hero”, “app-ui”).</p>

      <div
        onDragOver={(e) => (e.preventDefault(), setOver(true))}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          upload(e.dataTransfer.files);
        }}
        className={`mt-5 flex flex-wrap items-end gap-3 rounded-2xl border border-dashed p-4 ${over ? "border-accent bg-accent/5" : "border-line-2 bg-panel"}`}
      >
        <input ref={input} type="file" accept="image/png,image/jpeg,image/webp" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
        <Field label="Category" className="w-48">
          <Select value={uploadCategory} onChange={(e) => setUploadCategory(e.target.value)} className="h-9 text-sm">
            {CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Tags (comma separated)" className="min-w-56 flex-1">
          <Input value={uploadTags} onChange={(e) => setUploadTags(e.target.value)} placeholder="bed, morning, alarm" />
        </Field>
        <Button variant="primary" loading={uploading} icon={<Upload className="size-4" />} onClick={() => input.current?.click()}>
          Upload or drop images
        </Button>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        <button onClick={() => setCategory("")} className={`rounded-full px-3 py-1 text-xs ${!category ? "bg-white/10 text-text" : "text-muted hover:text-text"}`}>
          All
        </button>
        {CATEGORIES.map((c) => (
          <button key={c.value} onClick={() => setCategory(c.value)} className={`rounded-full px-3 py-1 text-xs ${category === c.value ? "bg-white/10 text-text" : "text-muted hover:text-text"}`}>
            {c.label}
          </button>
        ))}
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name or tag" className="ml-auto max-w-56" />
      </div>

      <div className="mt-4">
        {assets === null ? (
          <div className="h-40 animate-pulse rounded-xl bg-panel" />
        ) : assets.length === 0 ? (
          <Empty title="No images here yet">Upload your product screenshots, your logo and a few photos so slides can use them.</Empty>
        ) : (
          <div className="grid grid-cols-3 gap-4 sm:grid-cols-4 lg:grid-cols-6">
            {assets.map((a) => (
              <button key={a.id} onClick={() => setEditing(a)} className="group text-left">
                <div className="flex aspect-square items-center justify-center overflow-hidden rounded-xl border border-line bg-panel checker">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={assetUrl(a.id)} alt={a.originalName} className="max-h-full max-w-full object-contain" loading="lazy" />
                </div>
                <div className="mt-1.5 truncate text-xs">{a.originalName}</div>
                <div className="mt-0.5 flex flex-wrap gap-1">
                  <Badge>{a.category}</Badge>
                  {a.tags.slice(0, 2).map((t) => (
                    <Badge key={t}>{t}</Badge>
                  ))}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
      {editing ? <AssetEditor asset={editing} onClose={() => setEditing(null)} onSaved={load} /> : null}
    </div>
  );
}

function AssetEditor({ asset, onClose, onSaved }: { asset: AssetRow; onClose: () => void; onSaved: () => void }) {
  const [tags, setTags] = useState(asset.tags.join(", "));
  const [category, setCategory] = useState(asset.category);
  const [name, setName] = useState(asset.originalName);
  return (
    <Modal
      open
      onClose={onClose}
      title="Asset"
      width={560}
      footer={
        <>
          <Button
            variant="danger"
            className="mr-auto"
            icon={<Trash2 className="size-3.5" />}
            onClick={async () => {
              if (!confirm("Delete this image? Slides that use it will show a placeholder.")) return;
              await api(`/api/assets/${asset.id}`, { method: "DELETE" });
              onSaved();
              onClose();
            }}
          >
            Delete
          </Button>
          <Button
            variant="primary"
            onClick={async () => {
              await api(`/api/assets/${asset.id}`, { method: "PATCH", json: { tags: tags.split(",").map((t) => t.trim()).filter(Boolean), category, originalName: name } }).catch((e) => toast(e.message, { tone: "error" }));
              onSaved();
              onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="flex gap-4">
        <div className="flex h-56 w-40 shrink-0 items-center justify-center overflow-hidden rounded-lg checker">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={assetUrl(asset.id)} alt="" className="max-h-full max-w-full object-contain" />
        </div>
        <div className="flex-1 space-y-3">
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label="Category">
            <Select value={category} onChange={(e) => setCategory(e.target.value)} className="h-9 text-sm">
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tags">
            <Input value={tags} onChange={(e) => setTags(e.target.value)} />
          </Field>
          <p className="text-[11px] text-faint">
            {asset.width}×{asset.height} · {(asset.bytes / 1024).toFixed(0)} KB · id {asset.id.slice(0, 8)}
          </p>
        </div>
      </div>
    </Modal>
  );
}
