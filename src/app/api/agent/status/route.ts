import { findClaudeBin, mcpServerConfig } from "@/server/agent";
import { handle, json } from "@/server/http";

export const dynamic = "force-dynamic";

/** Whether in-app Claude is available, plus the exact MCP command for connecting Claude Code / Cursor manually. */
export const GET = handle(async () => {
  const cfg = mcpServerConfig().mcpServers["slideagent"];
  return json({ available: !!findClaudeBin(), mcp: { command: cfg.command, args: cfg.args, env: cfg.env } });
});
