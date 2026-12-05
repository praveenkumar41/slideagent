import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { fixture, pngSize, setupTempDataDir } from "../helpers";

const dataDir = setupTempDataDir("mcp");
const root = path.resolve(__dirname, "../..");
let client: Client;

type Res = { content: { type: string; text?: string; data?: string }[]; isError?: boolean };
async function call(name: string, args: Record<string, unknown> = {}) {
  const r = (await client.callTool({ name, arguments: args })) as Res;
  const text = r.content.find((c) => c.type === "text")?.text ?? "";
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- test reads arbitrary tool JSON
  let json: Record<string, any> | null = null;
  try { json = JSON.parse(text); } catch { /* error text */ }
  return { r, text, json, images: r.content.filter((c) => c.type === "image") };
}

beforeAll(async () => {
  client = new Client({ name: "test", version: "1" });
  await client.connect(new StdioClientTransport({
    command: path.join(root, "node_modules/.bin/tsx"),
    args: ["--tsconfig", path.join(root, "tsconfig.json"), path.join(root, "mcp/server.ts")],
    cwd: "/",
    env: { ...(process.env as Record<string, string>), SLIDEAGENT_DATA_DIR: dataDir },
  }));
});
afterAll(async () => client?.close());

describe("MCP server", () => {
  it("exposes the slideshow tools with schemas", async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    for (const n of ["create_slideshow", "import_images", "get_inspiration", "save_inspiration_analysis", "add_slide", "update_element", "apply_template", "export_slideshow", "list_assets"]) expect(names).toContain(n);
    expect(tools.find((t) => t.name === "create_slideshow")?.inputSchema.properties).toHaveProperty("content");
  });

  it("returns readable errors for invalid input instead of crashing", async () => {
    const a = await call("set_text", { projectId: "00000000-0000-0000-0000-000000000000", slide: 1, element: "title", text: "x" });
    expect(a.r.isError).toBe(true);
    expect(a.text).toMatch(/not found/);
    const b = await call("create_slideshow", { title: "x", content: [{ purpose: "hook", title: "a" }] });
    expect(b.r.isError).toBe(true);
    expect(b.text).toMatch(/templateId/);
    const c = await call("import_images", { paths: ["/etc/passwd"] });
    expect(c.r.isError).toBe(true);
  });

  it("runs the replicate workflow: import screenshots → view → analyse → create → edit → export", async () => {
    const imp = await call("import_images", { paths: [fixture("IMG_001.jpg"), fixture("IMG_002.jpg"), fixture("IMG_003.jpg")] });
    expect(imp.json?.slides).toBe(3);
    const view = await call("get_inspiration", { inspiration: imp.json!.inspiration });
    expect(view.images).toHaveLength(3);

    const saved = await call("save_inspiration_analysis", {
      inspiration: imp.json!.inspiration,
      analysis: {
        summary: "Numbered habit listicle", slideCount: 3, aspect: "4:5", formatName: "serif listicle",
        hook: { type: "list", mechanism: "number + promise" },
        contentStructure: [{ index: 1, purpose: "hook", role: "promise" }, { index: 2, purpose: "insight", role: "habit" }, { index: 3, purpose: "insight", role: "habit" }],
        cta: { tier: "soft", mechanism: "save" },
        design: { background: "deep green", palette: ["#0F3D2E"], typography: [], alignment: "left", density: "low", imageTextBalance: "text only" },
      },
    });
    expect(saved.json?.ok).toBe(true);

    const created = await call("create_slideshow", {
      title: "first alarm", templateId: "listicle", aspect: "4:5", sourceInspiration: imp.json!.inspiration, hookType: "list", ctaType: "soft",
      content: [
        { purpose: "hook", kicker: "save this", title: "3 things people who wake on the first alarm do" },
        { purpose: "insight", number: "01", title: "Phone across the room", body: "If you can reach it lying down, you'll turn it off lying down." },
        { purpose: "cta", number: "02", title: "Off means up", body: "Save this for tomorrow morning." },
      ],
      hookOptions: [{ text: "you don't need more alarms", type: "contrarian" }],
      ctaOptions: [{ text: "save this", tier: "soft" }],
    });
    expect(created.r.isError).toBeFalsy();
    expect(created.images).toHaveLength(1);
    const pid = created.json!.projectId as string;

    expect((await call("apply_hook", { projectId: pid, text: "my alarm and i need to talk" })).json?.ok).toBe(true);
    const added = await call("add_slide", { projectId: pid, position: 3, purpose: "insight", content: { number: "02", title: "Snooze is a trap", body: "Every snooze restarts the fog." } });
    expect(added.json?.position).toBe(3);
    expect((await call("update_elements", { projectId: pid, where: { role: "title" }, fontScale: 1.1 })).json?.updated).toBeGreaterThan(0);
    expect((await call("apply_template", { projectId: pid, templateId: "notes-app" })).json?.ok).toBe(true);

    const project = await call("get_project", { projectId: pid });
    expect(project.json?.slides).toHaveLength(4);
    expect(project.json?.meta.sourceInspirationId).toBe(imp.json!.inspirationId);
    expect(project.json?.slides[0].elements.find((e: { role?: string }) => e.role === "title").text).toBe("my alarm and i need to talk");

    const exp = await call("export_slideshow", { projectId: pid });
    expect(exp.json?.files).toEqual(["01-hook.png", "02-insight.png", "03-insight.png", "04-cta.png"]);
    for (const f of exp.json!.files) expect(pngSize(fs.readFileSync(path.join(exp.json!.folder, f)))).toEqual({ width: 1080, height: 1350 });
  });

  it("stores agent-read metrics and summarises them per hook type", async () => {
    const created = await call("create_slideshow", { title: "metrics deck", templateId: "minimal-text", hookType: "pov", content: [{ purpose: "hook", title: "pov: 6am shift" }] });
    const pid = created.json!.projectId as string;
    const accounts = await call("list_social_accounts");
    expect(Array.isArray(accounts.json)).toBe(true);
    const bad = await call("record_posts", { account: "nobody", posts: [{ platformPostId: "1" }] });
    expect(bad.r.isError).toBe(true);
    // accounts are added from the app UI; the test adds one directly in the same data dir
    const social = await import("@/core/social");
    social.addAccount({ platform: "tiktok", handle: "demo_brand" });
    const rec = await call("record_posts", { account: "demo_brand", posts: [{ platformPostId: "7000000000000000001", caption: "x", metrics: { views: 300, slideReach: [1, 0.62] } }] });
    expect(rec.json).toMatchObject({ ok: true, created: 1 });
    expect((await call("link_post_to_project", { post: "7000000000000000001", projectId: pid })).json?.ok).toBe(true);
    const sum = await call("get_performance_summary", {});
    expect(sum.json?.byHookType[0]).toMatchObject({ key: "pov", medianViews: 300, medianSlide2Reach: 62 });
  });

  it("does not expose any link-scraping or account-sync tools", async () => {
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    for (const n of ["import_post_from_url", "import_instagram_post", "sync_account_metrics"]) expect(names).not.toContain(n);
  });
});
