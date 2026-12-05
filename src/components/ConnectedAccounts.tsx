"use client";

import { useCallback, useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import { Button, Input, Select } from "./ui";
import { toast } from "./toast";

export interface Account {
  id: string; platform: "instagram" | "tiktok"; handle: string; label: string; postCount: number;
}

export function useAccounts() {
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const load = useCallback(() => api<{ accounts: Account[] }>("/api/accounts").then((r) => setAccounts(r.accounts)), []);
  useEffect(() => {
    load();
  }, [load]);
  return { accounts, load };
}

/** Accounts are labels for tracking posts. The app never signs in to or reads from Instagram/TikTok. */
export function ConnectedAccounts() {
  const { accounts, load } = useAccounts();
  const [platform, setPlatform] = useState<"tiktok" | "instagram">("tiktok");
  const [handle, setHandle] = useState("");

  async function add() {
    try {
      await api("/api/accounts", { method: "POST", json: { platform, handle } });
      setHandle("");
      load();
    } catch (e) {
      toast((e as Error).message, { tone: "error" });
    }
  }

  return (
    <div className="rounded-2xl border border-line bg-panel p-5">
      <h2 className="text-sm font-semibold">Accounts</h2>
      <p className="mt-1 text-xs text-muted">
        Add the accounts you post from, so posts and their numbers can be tracked per account on the Performance page. The app never signs in to Instagram or TikTok; metrics come from you or from your agent with <code className="text-text">record_posts</code>.
      </p>

      <div className="mt-4 space-y-2">
        {accounts === null ? <div className="h-12 animate-pulse rounded-lg bg-bg" /> : null}
        {accounts?.length === 0 ? <p className="text-sm text-faint">No accounts yet.</p> : null}
        {accounts?.map((a) => (
          <div key={a.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line-2 bg-bg px-3 py-2.5">
            <span className="w-20 text-[11px] font-semibold uppercase tracking-wide text-muted">{a.platform}</span>
            <span className="min-w-36 text-sm font-medium">@{a.handle}</span>
            <span className="text-[11px] text-faint">{a.postCount} posts</span>
            <div className="ml-auto">
              <Button
                size="sm"
                variant="ghost"
                aria-label={`Remove @${a.handle}`}
                onClick={async () => {
                  if (!confirm(`Remove @${a.handle}? This deletes the posts recorded for it.`)) return;
                  await api(`/api/accounts/${a.id}`, { method: "DELETE" });
                  load();
                }}
              >
                <Trash2 className="size-3.5" />
              </Button>
            </div>
          </div>
        ))}
      </div>

      <form
        className="mt-4 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (handle.trim()) add();
        }}
      >
        <div className="w-36">
          <Select value={platform} onChange={(e) => setPlatform(e.target.value as "tiktok" | "instagram")} className="h-9 text-sm" aria-label="Platform">
            <option value="tiktok">TikTok</option>
            <option value="instagram">Instagram</option>
          </Select>
        </div>
        <Input value={handle} onChange={(e) => setHandle(e.target.value)} placeholder="@handle" aria-label="Account handle" />
        <Button type="submit" disabled={!handle.trim()}>
          Add account
        </Button>
      </form>
    </div>
  );
}
