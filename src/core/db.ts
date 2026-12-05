/**
 * SQLite storage. The Next.js server and the MCP server are separate processes
 * sharing this file, so the database runs in WAL mode with a busy timeout and
 * every read-modify-write of a project happens inside an IMMEDIATE transaction.
 *
 * Slides and elements are stored inside the validated project document
 * (projects.doc_json) rather than as rows: the document is edited as a unit by
 * the editor, undo/redo and AI agents, and saving it atomically is what makes
 * versioning and corruption recovery simple.
 */
import Database from "better-sqlite3";
import path from "node:path";
import { dataDir } from "./paths";

type DB = Database.Database;

const MIGRATIONS: string[] = [
  `
  CREATE TABLE brands (
    id TEXT PRIMARY KEY,
    slug TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    profile_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE projects (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    brand_id TEXT REFERENCES brands(id),
    status TEXT NOT NULL DEFAULT 'draft',
    source TEXT NOT NULL DEFAULT 'blank',
    inspiration_id TEXT,
    template_id TEXT,
    doc_json TEXT NOT NULL,
    revision INTEGER NOT NULL DEFAULT 1,
    last_writer TEXT NOT NULL DEFAULT 'user',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX projects_updated ON projects(updated_at DESC);
  CREATE TABLE project_versions (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    revision INTEGER NOT NULL,
    doc_json TEXT NOT NULL,
    writer TEXT NOT NULL,
    reason TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX project_versions_project ON project_versions(project_id, created_at DESC);
  CREATE TABLE templates (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    builtin INTEGER NOT NULL DEFAULT 0,
    spec_json TEXT NOT NULL,
    source_inspiration_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE assets (
    id TEXT PRIMARY KEY,
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mime TEXT NOT NULL,
    width INTEGER NOT NULL,
    height INTEGER NOT NULL,
    bytes INTEGER NOT NULL,
    category TEXT NOT NULL DEFAULT 'photo',
    tags_json TEXT NOT NULL DEFAULT '[]',
    source_url TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE inspirations (
    id TEXT PRIMARY KEY,
    number INTEGER NOT NULL UNIQUE,
    source_url TEXT,
    platform TEXT NOT NULL DEFAULT 'upload',
    title TEXT NOT NULL DEFAULT '',
    images_json TEXT NOT NULL DEFAULT '[]',
    analysis_json TEXT,
    notes TEXT NOT NULL DEFAULT '',
    caption TEXT NOT NULL DEFAULT '',
    author TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE generations (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    hook TEXT,
    hook_type TEXT,
    template_id TEXT,
    content_angle TEXT,
    cta_type TEXT,
    slide_count INTEGER NOT NULL,
    source_inspiration_id TEXT,
    agent TEXT NOT NULL DEFAULT 'mcp',
    created_at TEXT NOT NULL
  );
  CREATE TABLE exports (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    format TEXT NOT NULL,
    dir TEXT NOT NULL,
    zip_path TEXT,
    files_json TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  -- Future analytics: one row per published post, metrics captured over time.
  CREATE TABLE social_posts (
    id TEXT PRIMARY KEY,
    project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
    export_id TEXT REFERENCES exports(id),
    platform TEXT NOT NULL,
    account TEXT NOT NULL,
    post_url TEXT,
    posted_at TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE social_post_metrics (
    id TEXT PRIMARY KEY,
    social_post_id TEXT NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
    captured_at TEXT NOT NULL,
    views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER, saves INTEGER,
    profile_visits INTEGER, downloads INTEGER, purchases INTEGER
  );
  CREATE TABLE agent_jobs (
    id TEXT PRIMARY KEY,
    kind TEXT NOT NULL,
    project_id TEXT,
    inspiration_id TEXT,
    prompt TEXT NOT NULL,
    status TEXT NOT NULL,
    log TEXT NOT NULL DEFAULT '',
    result TEXT,
    session_id TEXT,
    created_at TEXT NOT NULL,
    finished_at TEXT
  );
  `,
  // v2: connected social accounts + posts/metrics that can exist before being linked to a deck.
  `
  DROP TABLE IF EXISTS social_post_metrics;
  DROP TABLE IF EXISTS social_posts;
  CREATE TABLE social_accounts (
    id TEXT PRIMARY KEY,
    platform TEXT NOT NULL CHECK (platform IN ('instagram', 'tiktok')),
    handle TEXT NOT NULL,
    label TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'not_connected',
    status_detail TEXT NOT NULL DEFAULT '',
    last_checked_at TEXT,
    last_synced_at TEXT,
    created_at TEXT NOT NULL,
    UNIQUE (platform, handle)
  );
  CREATE TABLE social_posts (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL REFERENCES social_accounts(id) ON DELETE CASCADE,
    platform TEXT NOT NULL,
    platform_post_id TEXT NOT NULL,
    url TEXT,
    caption TEXT NOT NULL DEFAULT '',
    kind TEXT NOT NULL DEFAULT 'unknown',
    slide_count INTEGER,
    posted_at TEXT,
    project_id TEXT REFERENCES projects(id) ON DELETE SET NULL,
    link_method TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    UNIQUE (account_id, platform_post_id)
  );
  CREATE INDEX social_posts_account ON social_posts(account_id, posted_at DESC);
  CREATE INDEX social_posts_project ON social_posts(project_id);
  CREATE TABLE social_post_metrics (
    id TEXT PRIMARY KEY,
    social_post_id TEXT NOT NULL REFERENCES social_posts(id) ON DELETE CASCADE,
    captured_at TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'sync',
    views INTEGER, likes INTEGER, comments INTEGER, shares INTEGER, saves INTEGER, reposts INTEGER,
    profile_visits INTEGER, downloads INTEGER, purchases INTEGER,
    avg_slides_viewed REAL,
    slide_reach_json TEXT,
    finish_rate REAL
  );
  CREATE INDEX social_post_metrics_post ON social_post_metrics(social_post_id, captured_at DESC);
  `,
];

let db: DB | null = null;
let dbPath: string | null = null;

export function getDb(): DB {
  const wanted = path.join(dataDir(), "slideagent.db");
  if (db && dbPath === wanted) return db;
  if (db) db.close();
  db = new Database(wanted);
  dbPath = wanted;
  db.pragma("journal_mode = WAL");
  db.pragma("busy_timeout = 8000");
  db.pragma("foreign_keys = ON");
  migrate(db);
  return db;
}

function migrate(d: DB) {
  const current = d.pragma("user_version", { simple: true }) as number;
  for (let v = current; v < MIGRATIONS.length; v++) {
    d.transaction(() => {
      d.exec(MIGRATIONS[v]);
      d.pragma(`user_version = ${v + 1}`);
    }).immediate();
  }
}

/** Test helper: close the connection so a fresh data dir can be used. */
export function closeDb() {
  db?.close();
  db = null;
  dbPath = null;
}

export function nowIso() {
  return new Date().toISOString();
}

export function newId() {
  return crypto.randomUUID();
}
