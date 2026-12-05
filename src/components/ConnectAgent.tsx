"use client";

import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Modal } from "./ui";
import { api } from "@/lib/api";

type Status = { available: boolean; mcp: { command: string; args: string[]; env: Record<string, string> } };

function quote(s: string) {
  return /[\s"']/.test(s) ? `"${s.replace(/"/g, '\\"')}"` : s;
}

export function CopyBlock({ text, label }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="group relative">
      {label ? <div className="mb-1 text-[11px] font-medium uppercase tracking-wide text-muted">{label}</div> : null}
      <pre className="max-h-48 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-line-2 bg-bg p-3 pr-10 font-mono text-[11px] leading-relaxed text-text">{text}</pre>
      <button
        aria-label="Copy"
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
        className="absolute right-2 top-7 rounded-md p-1.5 text-muted hover:bg-white/10 hover:text-text"
        style={{ top: label ? 28 : 8 }}
      >
        {copied ? <Check className="size-3.5 text-ok" /> : <Copy className="size-3.5" />}
      </button>
    </div>
  );
}

export function ConnectAgentModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  useEffect(() => {
    if (open) api<Status>("/api/agent/status").then(setStatus).catch(() => setStatus(null));
  }, [open]);
  const cmd = status ? [status.mcp.command, ...status.mcp.args].map(quote).join(" ") : "…";
  const cursor = status ? JSON.stringify({ mcpServers: { "slideagent": { command: status.mcp.command, args: status.mcp.args } } }, null, 2) : "…";
  return (
    <Modal open={open} onClose={onClose} title="Connect your AI agent" width={680}>
      <div className="space-y-5 text-sm">
        <p className="text-muted">
          This app ships a local MCP server. Connect it once and Claude Code (or Cursor) can import posts, build slideshows, edit slides and export them, while you watch the editor update live. It runs on your machine; nothing is uploaded.
        </p>
        <div className="space-y-2">
          <h3 className="font-semibold">Claude Code</h3>
          <CopyBlock label="Run once in a terminal" text={`claude mcp add slideagent -s user -- ${cmd}`} />
          <p className="text-xs text-faint">Then in any Claude Code chat: “Use slideagent to make an original version of these slides for my product: &lt;screenshot paths&gt;”.</p>
        </div>
        <div className="space-y-2">
          <h3 className="font-semibold">Cursor / other MCP clients</h3>
          <CopyBlock label="mcp.json" text={cursor} />
        </div>
        <div className="rounded-lg border border-line-2 bg-panel-2 p-3 text-xs text-muted">
          {status?.available ? (
            <span>
              <span className="font-semibold text-ok">In-app Claude is ready.</span> The “Ask Claude” buttons in this app run Claude Code for you with only this MCP server enabled, using your existing Claude login.
            </span>
          ) : (
            <span>In-app “Ask Claude” buttons need the Claude Code CLI. Set CLAUDE_BIN in .env.local if it isn’t found automatically.</span>
          )}
        </div>
      </div>
    </Modal>
  );
}
