@AGENTS.md

# SlideAgent — project notes

- Local slideshow studio; see README.md. Dev server: `npm run dev` (port 3200). MCP server: `mcp/server.ts` (stdio, run via tsx).
- `src/core/schema.ts` is the source of truth; every write goes through zod validation. Rendering = `src/render/SlideView.tsx` + `src/render/fit.ts` for BOTH editor and export — never fork them.
- Next.js routes must not import `src/render/html.tsx` / `renderer.ts` / `src/core/render-service.ts` (react-dom/server is banned in routes). Exports from the web app go through `src/server/render-client.ts` → `scripts/render-worker.ts`.
- Checks: `npm run lint && npm run typecheck && npm test && npm run test:e2e`.
