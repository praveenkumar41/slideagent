"use client";

import { useEffect, useState } from "react";
import { api, assetUrl } from "@/lib/api";
import { Button, Field, Input, Textarea } from "@/components/ui";
import { AssetPicker } from "@/components/AssetPicker";
import { ConnectAgentModal } from "@/components/ConnectAgent";
import { ConnectedAccounts } from "@/components/ConnectedAccounts";
import { toast } from "@/components/toast";
import type { BrandProfile } from "@/core/brand";

const LIST_FIELDS: { key: "facts" | "audiences" | "voice" | "guardrails" | "learnings"; label: string; hint: string }[] = [
  { key: "facts", label: "Verified product facts", hint: "One per line. Claude may only claim what's listed here." },
  { key: "audiences", label: "Audiences", hint: "One per line." },
  { key: "voice", label: "Voice", hint: "How the copy should sound. One rule per line." },
  { key: "guardrails", label: "Guardrails", hint: "Things to never say or imply." },
  { key: "learnings", label: "Learnings from your posts", hint: "What has worked or failed. Claude uses these when choosing hooks and formats." },
];

export default function SettingsPage() {
  const [profile, setProfile] = useState<BrandProfile | null>(null);
  const [saving, setSaving] = useState(false);
  const [picker, setPicker] = useState<"avatar" | "logo" | null>(null);
  const [agentOpen, setAgentOpen] = useState(false);

  useEffect(() => {
    api<{ brand: { profile: BrandProfile } }>("/api/brand").then((r) => setProfile(r.brand.profile));
  }, []);

  if (!profile) return <div className="p-8 text-sm text-muted">Loading…</div>;
  const set = (patch: Partial<BrandProfile>) => setProfile({ ...profile, ...patch });

  async function save() {
    setSaving(true);
    try {
      const r = await api<{ brand: { profile: BrandProfile } }>("/api/brand", { method: "PUT", json: profile });
      setProfile(r.brand.profile);
      toast("Brand saved", { tone: "ok" });
    } catch (e) {
      toast((e as Error).message, { tone: "error" });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-[900px] px-8 py-8">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Brand & settings</h1>
          <p className="mt-1 text-sm text-muted">Everything Claude knows about the product it is promoting.</p>
        </div>
        <Button variant="primary" loading={saving} onClick={save}>
          Save brand
        </Button>
      </div>

      <section className="mt-6 grid gap-4 rounded-2xl border border-line bg-panel p-5 sm:grid-cols-2">
        <Field label="Product name">
          <Input value={profile.name} onChange={(e) => set({ name: e.target.value })} />
        </Field>
        <Field label="One-liner">
          <Input value={profile.oneLiner} onChange={(e) => set({ oneLiner: e.target.value })} />
        </Field>
        <Field label="Display name on post templates">
          <Input value={profile.persona.displayName} onChange={(e) => set({ persona: { ...profile.persona, displayName: e.target.value } })} />
        </Field>
        <Field label="Handle">
          <Input value={profile.persona.handle} onChange={(e) => set({ persona: { ...profile.persona, handle: e.target.value } })} />
        </Field>
        <div className="flex items-center gap-3">
          <div className="size-14 overflow-hidden rounded-full border border-line-2 bg-bg">
            {profile.persona.avatarAssetId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={assetUrl(profile.persona.avatarAssetId)} alt="" className="size-full object-cover" />
            ) : null}
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setPicker("avatar")}>
              Choose avatar
            </Button>
            {profile.persona.avatarAssetId ? (
              <Button size="sm" variant="ghost" onClick={() => set({ persona: { ...profile.persona, avatarAssetId: undefined } })}>
                Remove
              </Button>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex size-14 items-center justify-center overflow-hidden rounded-xl border border-line-2 bg-bg">
            {profile.logoAssetId ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={assetUrl(profile.logoAssetId)} alt="" className="max-h-full max-w-full object-contain" />
            ) : null}
          </div>
          <Button size="sm" onClick={() => setPicker("logo")}>
            Choose logo
          </Button>
        </div>
      </section>

      <section className="mt-5 space-y-4 rounded-2xl border border-line bg-panel p-5">
        <Field label="Content objective" hint="The goal every post serves. Claude reads this before writing anything.">
          <Textarea rows={5} value={profile.contentObjective} onChange={(e) => set({ contentObjective: e.target.value })} />
        </Field>
        {LIST_FIELDS.map((f) => (
          <Field key={f.key} label={f.label} hint={f.hint}>
            <Textarea rows={Math.min(14, Math.max(3, profile[f.key].length + 1))} value={profile[f.key].join("\n")} onChange={(e) => set({ [f.key]: e.target.value.split("\n").filter((l) => l.trim()) } as Partial<BrandProfile>)} />
          </Field>
        ))}
        <div className="grid gap-4 sm:grid-cols-3">
          {(["soft", "medium", "hard"] as const).map((tier) => (
            <Field key={tier} label={`${tier} CTA examples`}>
              <Textarea rows={4} value={profile.ctaExamples[tier].join("\n")} onChange={(e) => set({ ctaExamples: { ...profile.ctaExamples, [tier]: e.target.value.split("\n").filter((l) => l.trim()) } })} />
            </Field>
          ))}
        </div>
      </section>

      <section className="mt-5">
        <ConnectedAccounts />
      </section>

      <section className="mt-5 grid gap-4">
        <div className="rounded-2xl border border-line bg-panel p-5">
          <h2 className="text-sm font-semibold">AI agent (MCP)</h2>
          <p className="mt-1 text-xs text-muted">Connect Claude Code or Cursor to this app so they can create and edit slideshows for you.</p>
          <Button size="sm" className="mt-3" onClick={() => setAgentOpen(true)}>
            Show connection steps
          </Button>
        </div>
      </section>

      <AssetPicker
        open={!!picker}
        onClose={() => setPicker(null)}
        title={picker === "avatar" ? "Choose avatar" : "Choose logo"}
        onPick={(a) => (picker === "avatar" ? set({ persona: { ...profile.persona, avatarAssetId: a.id } }) : set({ logoAssetId: a.id }))}
      />
      <ConnectAgentModal open={agentOpen} onClose={() => setAgentOpen(false)} />
    </div>
  );
}
