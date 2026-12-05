/**
 * In-app "Ask Claude": runs Claude Code headless (`claude -p`) with ONLY this
 * app's MCP server enabled, so it can edit slideshows but nothing else on the
 * machine. Uses the user's existing Claude Code login; no API key involved.
 *
 * The prompt and arguments are built here from validated fields; nothing from
 * the request is passed to a shell (spawn, no shell).
 */
import { spawn, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDb, newId, nowIso } from "@/core/db";
import { dataDir, projectRoot } from "@/core/paths";

export type JobKind = "replicate" | "edit" | "generate";
export type JobStatus = "running" | "succeeded" | "failed" | "cancelled";

export interface JobRow {
  id: string; kind: JobKind; projectId: string | null; inspirationId: string | null; prompt: string; status: JobStatus;
  log: string[]; result: string | null; createdAt: string; finishedAt: string | null;
}

// Kept on globalThis so dev-mode hot reloads don't lose track of running jobs.
const g = globalThis as unknown as { __slideagentChildren?: Map<string, ChildProcess> };
const children = (g.__slideagentChildren ??= new Map<string, ChildProcess>());
const MAX_RUNTIME_MS = 12 * 60_000;

function versionKey(v: string) {
  return v.split(".").map((n) => n.padStart(6, "0")).join(".");
}

/** Find the Claude Code CLI: $CLAUDE_BIN, then PATH, then the desktop app's bundled copy. */
export function findClaudeBin(): string | null {
  const env = process.env.CLAUDE_BIN;
  if (env && fs.existsSync(env)) return env;
  for (const dir of (process.env.PATH ?? "").split(path.delimiter)) {
    const p = path.join(dir, "claude");
    if (dir && fs.existsSync(p)) return p;
  }
  for (const p of [path.join(os.homedir(), ".claude", "local", "claude"), "/opt/homebrew/bin/claude", "/usr/local/bin/claude"]) {
    if (fs.existsSync(p)) return p;
  }
  const base = path.join(os.homedir(), "Library", "Application Support", "Claude", "claude-code");
  if (fs.existsSync(base)) {
    const versions = fs.readdirSync(base).filter((v) => /^\d+\.\d+\.\d+$/.test(v)).sort((a, b) => versionKey(b).localeCompare(versionKey(a)));
    for (const v of versions) {
      const vdir = path.join(base, v);
      for (const sub of fs.readdirSync(vdir)) {
        const p = path.join(vdir, sub, "claude.app", "Contents", "MacOS", "claude");
        if (fs.existsSync(p)) return p;
      }
    }
  }
  return null;
}

export function mcpServerConfig() {
  const root = projectRoot();
  return {
    mcpServers: {
      "slideagent": {
        command: path.join(root, "node_modules", ".bin", "tsx"),
        args: ["--tsconfig", path.join(root, "tsconfig.json"), path.join(root, "mcp", "server.ts")],
        env: { SLIDEAGENT_DATA_DIR: dataDir(), SLIDEAGENT_ROOT: root, SLIDEAGENT_PORT: process.env.PORT ?? "3200" },
      },
    },
  };
}

function mapJob(r: Record<string, unknown>): JobRow {
  return {
    id: String(r.id), kind: r.kind as JobKind, projectId: (r.project_id as string) ?? null, inspirationId: (r.inspiration_id as string) ?? null,
    prompt: String(r.prompt), status: r.status as JobStatus, log: String(r.log || "").split("\n").filter(Boolean),
    result: (r.result as string) ?? null, createdAt: String(r.created_at), finishedAt: (r.finished_at as string) ?? null,
  };
}

type StreamBlock = { type: string; text?: string; name?: string; content?: unknown; is_error?: boolean };
type StreamEvent = { type?: string; session_id?: string; message?: { content?: StreamBlock[] }; result?: unknown; is_error?: boolean };

export function getJob(id: string): JobRow | null {
  const r = getDb().prepare("SELECT * FROM agent_jobs WHERE id = ?").get(id) as Record<string, unknown> | undefined;
  return r ? mapJob(r) : null;
}

export function listJobs(filter: { projectId?: string; inspirationId?: string }, limit = 20): JobRow[] {
  const db = getDb();
  const rows = filter.projectId
    ? db.prepare("SELECT * FROM agent_jobs WHERE project_id = ? ORDER BY created_at DESC LIMIT ?").all(filter.projectId, limit)
    : filter.inspirationId
      ? db.prepare("SELECT * FROM agent_jobs WHERE inspiration_id = ? ORDER BY created_at DESC LIMIT ?").all(filter.inspirationId, limit)
      : db.prepare("SELECT * FROM agent_jobs ORDER BY created_at DESC LIMIT ?").all(limit);
  return (rows as Record<string, unknown>[]).map(mapJob);
}

function lastSessionFor(projectId: string): string | null {
  const r = getDb()
    .prepare("SELECT session_id FROM agent_jobs WHERE project_id = ? AND session_id IS NOT NULL AND status = 'succeeded' ORDER BY created_at DESC LIMIT 1")
    .get(projectId) as { session_id: string } | undefined;
  return r?.session_id ?? null;
}

const SYSTEM_APPEND = `You are running inside the SlideAgent app on the user's Mac. Use only the slideagent MCP tools. The user is watching the editor update live, so work slide by slide, make targeted edits, and finish with one or two short sentences describing what you changed (no markdown headings).`;

export function buildPrompt(kind: JobKind, opts: { inspirationNumber?: number; projectId?: string; instruction?: string; selectedSlide?: number }): string {
  const extra = opts.instruction?.trim() ? `\n\nUser instruction: ${opts.instruction.trim()}` : "";
  if (kind === "replicate") {
    return `Make an original version of inspiration #${opts.inspirationNumber} for the brand in get_brand_context, following the server's LEARN A FORMAT workflow: view it with get_inspiration, save your analysis with save_inspiration_analysis, then create_slideshow (sourceInspiration ${opts.inspirationNumber}) recreating the format and structure with original content, include hookOptions and ctaOptions, check with preview_slideshow and fix any warnings.${extra}`;
  }
  if (kind === "generate") {
    return `Create a new slideshow for the brand in get_brand_context. Pick the best template with list_templates (or freeform), include hookOptions and ctaOptions, then check with preview_slideshow and fix any warnings.${extra}`;
  }
  const slide = opts.selectedSlide ? ` The user currently has slide ${opts.selectedSlide} selected (so "this slide" means slide ${opts.selectedSlide}).` : "";
  return `Edit project ${opts.projectId}. Call get_project first, then make only the changes needed for the instruction below; don't regenerate slides that don't need to change. Check the result with preview_slideshow.${slide}${extra}`;
}

export function startJob(input: { kind: JobKind; projectId?: string; inspirationId?: string; inspirationNumber?: number; instruction?: string; selectedSlide?: number }): JobRow {
  const bin = findClaudeBin();
  if (!bin) throw new Error("Claude Code CLI not found. Install Claude Code, or set CLAUDE_BIN in .env.local to the path of the `claude` binary.");
  if (input.projectId && [...children.keys()].some((k) => getJob(k)?.projectId === input.projectId)) {
    throw new Error("Claude is already working on this project. Wait for it to finish or stop it.");
  }
  const prompt = buildPrompt(input.kind, { inspirationNumber: input.inspirationNumber, projectId: input.projectId, instruction: input.instruction, selectedSlide: input.selectedSlide });
  const id = newId();
  getDb()
    .prepare("INSERT INTO agent_jobs (id, kind, project_id, inspiration_id, prompt, status, log, created_at) VALUES (?,?,?,?,?,?,?,?)")
    .run(id, input.kind, input.projectId ?? null, input.inspirationId ?? null, input.instruction?.trim() || prompt, "running", "", nowIso());

  const args = [
    "-p", prompt,
    "--output-format", "stream-json",
    "--verbose",
    "--mcp-config", JSON.stringify(mcpServerConfig()),
    "--strict-mcp-config",
    "--allowedTools", "mcp__slideagent",
    "--append-system-prompt", SYSTEM_APPEND,
  ];
  const resume = input.kind === "edit" && input.projectId ? lastSessionFor(input.projectId) : null;
  if (resume) args.push("--resume", resume);

  const child = spawn(bin, args, { cwd: projectRoot(), env: { ...process.env }, stdio: ["ignore", "pipe", "pipe"] });
  children.set(id, child);
  const log: string[] = [];
  let sessionId: string | null = null;
  let result: string | null = null;
  let failed = false;
  let createdProjectId: string | null = null;
  let flushTimer: NodeJS.Timeout | null = null;

  const flush = () => {
    getDb().prepare("UPDATE agent_jobs SET log = ?, session_id = COALESCE(?, session_id), project_id = COALESCE(project_id, ?) WHERE id = ?").run(log.join("\n"), sessionId, createdProjectId, id);
  };
  const push = (line: string) => {
    log.push(line.replace(/\n+/g, " ").slice(0, 600));
    if (!flushTimer) flushTimer = setTimeout(() => ((flushTimer = null), flush()), 400);
  };

  let buf = "";
  child.stdout!.on("data", (chunk: Buffer) => {
    buf += chunk.toString("utf8");
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line) continue;
      let ev: StreamEvent;
      try {
        ev = JSON.parse(line);
      } catch {
        continue;
      }
      if (ev.session_id) sessionId = ev.session_id;
      if (ev.type === "assistant") {
        for (const block of ev.message?.content ?? []) {
          if (block.type === "text" && block.text?.trim()) push(`💬 ${block.text.trim()}`);
          if (block.type === "tool_use") push(`→ ${String(block.name).replace("mcp__slideagent__", "")}`);
        }
      } else if (ev.type === "user") {
        for (const block of ev.message?.content ?? []) {
          if (block.type !== "tool_result") continue;
          const text = Array.isArray(block.content) ? (block.content as { text?: string }[]).map((c) => c.text ?? "").join(" ") : String(block.content ?? "");
          const m = text.match(/"projectId":\s*"([0-9a-f-]{36})"/);
          if (m && !input.projectId) createdProjectId = m[1];
          if (block.is_error) push(`⚠︎ ${text.slice(0, 300)}`);
        }
      } else if (ev.type === "result") {
        result = typeof ev.result === "string" ? ev.result : null;
        failed = !!ev.is_error;
      }
    }
  });
  let stderr = "";
  child.stderr!.on("data", (c: Buffer) => (stderr = (stderr + c.toString()).slice(-4000)));

  const killer = setTimeout(() => {
    push("⏱ Stopped: took longer than 12 minutes.");
    child.kill("SIGTERM");
  }, MAX_RUNTIME_MS);

  child.on("close", (code, signal) => {
    clearTimeout(killer);
    if (flushTimer) clearTimeout(flushTimer);
    children.delete(id);
    const cur = getJob(id);
    const cancelled = cur?.status === "cancelled" || signal === "SIGTERM";
    const status: JobStatus = cancelled ? "cancelled" : failed || code !== 0 ? "failed" : "succeeded";
    if (status === "failed" && !result) result = stderr.trim().split("\n").slice(-3).join(" ") || `Claude exited with code ${code}.`;
    if (status === "failed" && /authenticat|log ?in|oauth|api key/i.test(`${result} ${stderr}`)) {
      result = `Claude Code isn't signed in for command-line use on this Mac. Open Terminal, run "${bin}" once and type /login, then try again. (Or use the Claude Code prompt shown on this page.)`;
    }
    getDb()
      .prepare("UPDATE agent_jobs SET status = ?, log = ?, result = ?, session_id = COALESCE(?, session_id), project_id = COALESCE(project_id, ?), finished_at = ? WHERE id = ?")
      .run(status, log.join("\n"), result, sessionId, createdProjectId, nowIso(), id);
  });
  child.on("error", (e) => {
    push(`⚠︎ ${e.message}`);
  });

  return getJob(id)!;
}

export function cancelJob(id: string) {
  const child = children.get(id);
  getDb().prepare("UPDATE agent_jobs SET status = 'cancelled' WHERE id = ? AND status = 'running'").run(id);
  child?.kill("SIGTERM");
}

/** Jobs left "running" by a previous server process can't be finished; mark them. */
export function reapOrphanJobs() {
  getDb()
    .prepare("UPDATE agent_jobs SET status = 'failed', result = 'The app restarted while this was running.', finished_at = ? WHERE status = 'running' AND id NOT IN (" + ([...children.keys()].map(() => "?").join(",") || "''") + ")")
    .run(nowIso(), ...children.keys());
}
