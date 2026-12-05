import { defineConfig } from "@playwright/test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Each run gets an empty data folder so the user's real projects are never touched.
const dataDir = process.env.E2E_DATA_DIR ?? fs.mkdtempSync(path.join(os.tmpdir(), "slideagent-e2e-"));
process.env.E2E_DATA_DIR = dataDir;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 120_000,
  workers: 1,
  use: { baseURL: "http://localhost:3210", viewport: { width: 1440, height: 900 } },
  webServer: {
    command: "npx next start -p 3210",
    url: "http://localhost:3210",
    reuseExistingServer: false,
    timeout: 60_000,
    env: { SLIDEAGENT_DATA_DIR: dataDir, SLIDEAGENT_PORT: "3210", PORT: "3210" },
  },
});
