/**
 * Full happy path in a real browser:
 * screenshot upload → analysis + brand adaptation
 * (performed through the MCP server, exactly as Claude would) → edit the hook
 * in the editor → add a slide → export → verify files and dimensions.
 */
import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

const root = path.resolve(__dirname, "../..");
const fixture = (n: string) => path.join(root, "tests/fixtures", n);
const pngSize = (b: Buffer) => ({ width: b.readUInt32BE(16), height: b.readUInt32BE(20) });

async function mcp() {
  const client = new Client({ name: "e2e", version: "1" });
  await client.connect(
    new StdioClientTransport({
      command: path.join(root, "node_modules/.bin/tsx"),
      args: ["--tsconfig", path.join(root, "tsconfig.json"), path.join(root, "mcp/server.ts")],
      env: { ...(process.env as Record<string, string>), SLIDEAGENT_DATA_DIR: process.env.E2E_DATA_DIR!, SLIDEAGENT_PORT: "3210" },
    }),
  );
  const call = async (name: string, args: Record<string, unknown>) => {
    const r = (await client.callTool({ name, arguments: args })) as { content: { type: string; text?: string }[]; isError?: boolean };
    if (r.isError) throw new Error(`${name}: ${r.content[0].text}`);
    return JSON.parse(r.content.find((c) => c.type === "text")!.text!);
  };
  return { client, call };
}

test("screenshots → analyse → brand version → edit → export", async ({ page }) => {
  // 1. Home page offers screenshots plus an optional source link (no link scraping).
  await page.goto("/");
  await page.getByLabel("Source post link").fill("https://example.com/post/1");

  // 2. Upload screenshots, reorder-safe, continue to the inspiration page.
  await page.locator('input[type="file"][multiple]').first().setInputFiles([fixture("IMG_001.jpg"), fixture("IMG_002.jpg"), fixture("IMG_003.jpg")]);
  await expect(page.getByText("3 slides · drag to reorder")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.waitForURL(/\/inspiration\/[0-9a-f-]{36}/);
  await expect(page.getByRole("heading", { name: /Inspiration #1/ })).toBeVisible();

  // 3. Analysis + adaptation through MCP (what Claude does).
  const { client, call } = await mcp();
  try {
    await call("save_inspiration_analysis", {
      inspiration: 1,
      analysis: {
        summary: "Numbered habit listicle in a deep green serif style", slideCount: 3, aspect: "4:5", formatName: "serif listicle",
        hook: { type: "list", mechanism: "Number plus a promise to avoid a familiar pain" },
        contentStructure: [{ index: 1, purpose: "hook", role: "promise" }, { index: 2, purpose: "insight", role: "habit one" }, { index: 3, purpose: "insight", role: "habit two" }],
        cta: { tier: "soft", mechanism: "save" },
        design: { background: "deep green", palette: ["#0F3D2E", "#F6E7C1"], typography: [{ role: "title", style: "bold serif" }], alignment: "left", density: "low", imageTextBalance: "text only" },
      },
    });
    const created = await call("create_slideshow", {
      title: "e2e first alarm", templateId: "listicle", aspect: "4:5", sourceInspiration: 1,
      content: [
        { purpose: "hook", kicker: "save this", title: "3 things people who wake on the first alarm do" },
        { purpose: "insight", number: "01", title: "Phone across the room", body: "If you can reach it lying down, you'll turn it off lying down." },
        { purpose: "cta", number: "02", title: "Off means up", body: "Save this for tomorrow morning." },
      ],
      hookOptions: [{ text: "you don't need more alarms. you need this", type: "contrarian" }, { text: "me with 9 alarms set:", type: "me-meme" }],
      ctaOptions: [{ text: "send this to the friend with 9 alarms", tier: "soft" }],
    });

    // Analysis is visible in the UI.
    await page.reload();
    await expect(page.getByText("Numbered habit listicle in a deep green serif style")).toBeVisible();

    // 4. Open the editor and swap the hook from the Hooks panel.
    await page.goto(`/projects/${created.projectId}`);
    await expect(page.getByLabel("Project title")).toHaveValue("e2e first alarm");
    await page.getByRole("button", { name: /Hooks & CTAs/ }).click();
    await page.getByRole("button", { name: /me with 9 alarms set:/ }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-stage] [data-role=title]")).toContainText("me with 9 alarms set:");

    // 5. Add a slide (duplicate current) and wait for autosave.
    await page.getByRole("button", { name: "Add slide" }).click();
    await page.getByRole("button", { name: "Duplicate current slide" }).click();
    await expect(page.getByRole("button", { name: /^Slide \d+:/ })).toHaveCount(4);
    await expect(page.getByText("Saved", { exact: true })).toBeVisible({ timeout: 10_000 });

    // 6. Export from the editor.
    await page.getByRole("button", { name: /^Export/ }).click();
    await page.getByRole("button", { name: /All slides · PNG/ }).click();
    await expect(page.getByText(/Exported 4 slides/)).toBeVisible({ timeout: 60_000 });

    const project = await call("get_project", { projectId: created.projectId });
    expect(project.slides).toHaveLength(4);
    const exportsDir = path.join(process.env.E2E_DATA_DIR!, "exports");
    const folder = fs.readdirSync(exportsDir).find((d) => d.startsWith("sprig-e2e-first-alarm") && !d.endsWith(".zip"))!;
    const files = fs.readdirSync(path.join(exportsDir, folder)).filter((f) => f.endsWith(".png")).sort();
    expect(files).toEqual(["01-hook.png", "02-hook.png", "03-insight.png", "04-cta.png"]);
    for (const f of files) expect(pngSize(fs.readFileSync(path.join(exportsDir, folder, f)))).toEqual({ width: 1080, height: 1350 });
    expect(fs.existsSync(path.join(exportsDir, `${folder}.zip`))).toBe(true);
  } finally {
    await client.close();
  }
});
