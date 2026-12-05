"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { Badge, Button } from "@/components/ui";
import { SlidePreview } from "@/components/SlidePreview";
import { toast } from "@/components/toast";
import { buildDoc, type TemplateSpec } from "@/core/templates/engine";

interface TemplateRow { id: string; name: string; description: string; builtin: boolean; spec: TemplateSpec }

export default function TemplatesPage() {
  const router = useRouter();
  const [templates, setTemplates] = useState<TemplateRow[] | null>(null);
  const [persona, setPersona] = useState({ displayName: "Sprig", handle: "@sprig.demo" });
  const [busy, setBusy] = useState<string | null>(null);

  const load = () => api<{ templates: TemplateRow[] }>("/api/templates").then((r) => setTemplates(r.templates));
  useEffect(() => {
    load();
    api<{ brand: { profile: { persona: { displayName: string; handle: string } } } }>("/api/brand").then((r) => setPersona(r.brand.profile.persona));
  }, []);

  const previews = useMemo(
    () =>
      (templates ?? []).map((t) => {
        try {
          return buildDoc({ template: t.spec, title: t.name, slides: t.spec.sample.slice(0, 3), brand: persona });
        } catch {
          return null;
        }
      }),
    [templates, persona],
  );

  async function use(t: TemplateRow) {
    setBusy(t.id);
    try {
      const r = await api<{ project: { id: string } }>("/api/projects", { method: "POST", json: { templateId: t.id, title: `${t.name} draft` } });
      router.push(`/projects/${r.project.id}`);
    } catch (e) {
      toast((e as Error).message, { tone: "error" });
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-[1180px] px-8 py-8">
      <h1 className="text-xl font-semibold tracking-tight">Templates</h1>
      <p className="mt-1 text-sm text-muted">Visual formats. Content is separate, so any slideshow can be restyled with any template from the editor.</p>
      <div className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
        {templates?.map((t, i) => (
          <div key={t.id} className="flex flex-col rounded-2xl border border-line bg-panel p-4">
            <div className="flex h-[230px] items-center justify-center gap-2 rounded-xl bg-bg">
              {previews[i]?.slides.map((s) => (
                <SlidePreview key={s.id} slide={s} aspect={previews[i]!.aspect} width={previews[i]!.aspect === "9:16" ? 110 : 140} className="rounded shadow-lg" />
              ))}
            </div>
            <div className="mt-3 flex items-center gap-2">
              <h2 className="text-sm font-semibold">{t.name}</h2>
              {!t.builtin ? <Badge tone="accent">yours</Badge> : null}
              <span className="ml-auto text-[11px] text-faint">{t.spec.aspect}</span>
            </div>
            <p className="mt-1 flex-1 text-xs text-muted">{t.description}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {t.spec.tags.map((tag) => (
                <Badge key={tag}>{tag}</Badge>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <Button variant="primary" size="sm" className="flex-1" loading={busy === t.id} onClick={() => use(t)}>
                Use template
              </Button>
              {!t.builtin ? (
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label="Delete template"
                  onClick={async () => {
                    if (!confirm(`Delete template “${t.name}”?`)) return;
                    await api(`/api/templates/${t.id}`, { method: "DELETE" }).catch((e) => toast(e.message, { tone: "error" }));
                    load();
                  }}
                >
                  <Trash2 className="size-3.5" />
                </Button>
              ) : null}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
