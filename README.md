# SlideAgent

A local slideshow studio that your AI agent drives. Claude Code (or Cursor, or any MCP client) builds TikTok and Instagram carousels through a 43-tool MCP server, and you watch every change land live in a visual editor. Export 1080 px PNG/JPEG slides when you're happy.

- **Learn a format, write your own.** Drop screenshots of a carousel you like. Your agent studies its structure, hook and layout, then builds an original version for your product: new words, your brand, no copied text or images.
- **A real editor, not just a prompt.** Drag, resize, restyle, undo. You and the agent can edit the same deck at once.
- **It checks its own work.** `preview_slideshow` returns a contact sheet plus layout warnings (text that overflows its box, or had to shrink a lot to fit), so the agent fixes problems before you see them.
- **Templates with slots.** 13 built-in layouts (notes app, X-style post, text thread, forum post card, listicle, before/after…). Apply any template to any deck.
- **Learns from results.** Record each post's views and slide-2 reach, link it to the deck it came from, and `get_performance_summary` shows which hook types and templates work for you.
- **Everything stays on your machine.** SQLite, local files, local headless Chromium. No cloud, no accounts, no API key.

## Run it

Needs Node.js 20+.

```bash
npm install
npm run setup      # downloads Playwright's Chromium for rendering
npm run dev        # http://localhost:3200
```

Production: `npm run build && npm start` (same port).

The app starts with **Sprig**, a fictional demo brand (a plant-watering reminder app), so the templates have something to show. Replace it with your own product under **Brand & settings**: one-liner, verified facts, audiences, voice, guardrails and CTA examples. Agents read this before writing anything and may only claim the facts you list.

## Connect your agent (MCP)

Open **Connect agent** in the app's sidebar. It shows the exact command for your machine. For Claude Code it looks like:

```bash
claude mcp add slideagent -s user -- <repo>/node_modules/.bin/tsx --tsconfig <repo>/tsconfig.json <repo>/mcp/server.ts
```

For Cursor and other clients, the same panel shows the JSON config.

Then, in a chat:

> Use slideagent to make an original version of these slides for my product: ~/Desktop/slide1.png ~/Desktop/slide2.png ~/Desktop/slide3.png. Keep the structure, curiosity hook, soft CTA.

> Use slideagent to make a 6-slide notes-app carousel about why people quit the gym in February.

The agent imports the images, analyses every slide, builds the deck, checks a rendered preview and fixes warnings. Open projects update live in the editor.

### Tools

`get_brand_context`, `get_format_reference`, `list_templates`, `get_template`, `save_template_from_project`, `apply_template`, `list_projects`, `get_project`, `create_slideshow` (template or freeform), `preview_slideshow`, `render_slide`, `export_slideshow`, `set_caption`, `rename_project`, `set_hook_options` / `apply_hook`, `set_cta_options` / `apply_cta`, slide tools (`add_slide`, `duplicate_slide`, `move_slide`, `delete_slide`, `update_slide`, `set_background`, `copy_slide_style`), element tools (`add_element`, `update_element`, `update_elements`, `set_text`, `delete_element`, `reorder_element`, `replace_image`), `import_images`, `list_inspirations`, `get_inspiration`, `save_inspiration_analysis`, `list_assets`, `import_asset`, `list_social_accounts`, `record_posts`, `get_post_performance`, `link_post_to_project`, `get_performance_summary`.

Every input is schema-validated and errors come back as readable messages.

### In-app "Ask Claude"

The editor's **Ask Claude** panel and the **Make my version** / **Generate** buttons run Claude Code headless (`claude -p`) with only this MCP server enabled. They use your own Claude Code login. If they say Claude isn't signed in, run `claude` once in a terminal and `/login`.

## What it does NOT do

SlideAgent never signs in to, scrapes or posts to Instagram or TikTok. Inspiration comes in as screenshots or image files you provide. Performance numbers come from you, or from your agent via `record_posts` when you ask it to read your own analytics. Respect the platforms' terms and other creators' work: recreate formats, never copy their words, photos or logos.

## Environment variables (all optional), `.env.local`

| Variable | Default | Purpose |
|---|---|---|
| `SLIDEAGENT_DATA_DIR` | `./data` | Database, assets, inspiration images, exports |
| `CLAUDE_BIN` | auto-detected | Path to the `claude` CLI for in-app Ask Claude |
| `SLIDEAGENT_PORT` | `3200` | Port used in editor links returned by MCP tools |

## Architecture

```
src/core/          domain: schema (zod), ops, templates engine, repo (SQLite), brand, image intake
src/render/        SlideView.tsx (the ONE renderer: editor + export), fit.ts (auto-stack + shrink-to-fit), Playwright renderer
src/editor/        editor UI: store (undo/redo, autosave, live agent sync), canvas, slide rail, inspector, panels
src/app/           Next.js pages + API routes
src/server/        agent runner (claude -p), render worker client
mcp/server.ts      MCP server (stdio), shares src/core with the app
scripts/           render-worker (exports run in a child process)
data/              everything you create (git-ignored)
```

Design choices:

- **The project document is the source of truth.** A validated JSON document holds the slides and positioned elements (text, image, shape, icon, chat). It's stored atomically in SQLite with version history. A bad AI response can't be saved, and a corrupted row falls back to the last good version.
- **Content and style are separate.** Templates hold layouts with slots (`title`, `body`, `kicker`, `image`, `messages`…). Slides keep content by role, so `apply_template` restyles any deck: structure from post A, style from post B.
- **Deterministic rendering.** The editor shows the same React component the exporter screenshots, with the same local font files (no web fonts) and the same text-fitting pass. Exports are exactly 1080×1920 (9:16), 1080×1350 (4:5) or 1080×1080.
- **Agents and you can edit at the same time.** The editor autosaves with optimistic revisions. If Claude saves first, your version goes into History and Claude's is loaded, so nothing is silently lost. Agent changes arrive as an undoable step.
- **Learning loop.** `generations` records the hook, hook type, template, angle, CTA tier, slide count and source inspiration for every generated deck. `social_accounts` / `social_posts` / `social_post_metrics` store recorded posts and metric snapshots. The Performance page and `get_performance_summary` join the two.

## Tests

```bash
npm run lint && npm run typecheck
npm test            # unit + integration (DB, conflicts, recovery, real Chromium exports, MCP over stdio)
npm run test:e2e    # production build + browser test: screenshots → analysis → adaptation → hook edit → add slide → export → file dimensions
npm run check       # all of the above
```

## Editor shortcuts

⌘Z / ⌘⇧Z undo/redo · ⌘C / ⌘X / ⌘V copy/cut/paste element · ⌘D duplicate · ⌫ delete · arrows nudge (⇧ = 10 px) · Enter or double-click to edit text · Esc deselect · paste an image from the clipboard to place it · ↑/↓ switch slides when nothing is selected. Text markup: `**bold**`, `__accent__`, `==highlight==`.

## License

MIT. See [LICENSE](LICENSE).
