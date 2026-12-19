import { mkdirSync } from "node:fs";
import { join } from "node:path";
import pg from "pg";

const { Pool } = pg;

const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS days (
    date TEXT PRIMARY KEY,
    screen_status TEXT,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS checklist (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    slot TEXT,
    title TEXT NOT NULL,
    done INTEGER NOT NULL DEFAULT 0,
    sort INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS logs (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    kind TEXT NOT NULL,
    note TEXT,
    parent TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS bins (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    contents TEXT NOT NULL DEFAULT '',
    section TEXT NOT NULL,
    kind TEXT,
    meeting_status TEXT,
    last_rotated TEXT,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS ideas (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    detail TEXT,
    category TEXT NOT NULL,
    custom INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS daily_logs (
    date TEXT PRIMARY KEY,
    parent TEXT,
    screen_held TEXT,
    roman_lesson TEXT,
    worked TEXT,
    friction TEXT,
    rhys_note TEXT,
    bin_swap_needed INTEGER NOT NULL DEFAULT 0,
    bin_swap_note TEXT,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS day_picks (
    date TEXT NOT NULL,
    slot TEXT NOT NULL,
    idea_id TEXT,
    bin_id TEXT,
    updated_at TEXT NOT NULL,
    PRIMARY KEY (date, slot)
  )`,
];

export function storageBackend() {
  return process.env.DATABASE_URL ? "postgres" : "sqlite";
}

export function postgresSslConfig(databaseUrl) {
  let parsed;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    return undefined;
  }

  const host = (parsed.hostname || "").toLowerCase();
  const sslmode = (parsed.searchParams.get("sslmode") || "").toLowerCase();
  const externalRender = host.endsWith(".render.com");
  const internalRender = host.startsWith("dpg-") && !host.includes(".render.com");

  if (sslmode === "require" || externalRender) {
    return { rejectUnauthorized: false };
  }
  if (internalRender || sslmode === "disable") {
    return false;
  }
  return false;
}

function toPostgresSql(sql) {
  let index = 0;
  return sql.replace(/\?/g, () => {
    index += 1;
    return `$${index}`;
  });
}

async function createSqliteStore(dataDir) {
  const { DatabaseSync } = await import("node:sqlite");
  mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(join(dataDir, "boys-day.db"));
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");

  return {
    backend: "sqlite",
    async exec(sql) {
      db.exec(sql);
    },
    async run(sql, params = []) {
      db.prepare(sql).run(...params);
    },
    async get(sql, params = []) {
      return db.prepare(sql).get(...params) || null;
    },
    async all(sql, params = []) {
      return db.prepare(sql).all(...params);
    },
    async columnNames(table) {
      return db.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name);
    },
    async close() {
      db.close();
    },
  };
}

function createPostgresStore(databaseUrl) {
  const pool = new Pool({
    connectionString: databaseUrl,
    ssl: postgresSslConfig(databaseUrl),
  });

  return {
    backend: "postgres",
    async exec(sql) {
      await pool.query(sql);
    },
    async run(sql, params = []) {
      await pool.query(toPostgresSql(sql), params);
    },
    async get(sql, params = []) {
      const result = await pool.query(toPostgresSql(sql), params);
      return result.rows[0] || null;
    },
    async all(sql, params = []) {
      const result = await pool.query(toPostgresSql(sql), params);
      return result.rows;
    },
    async columnNames(table) {
      const result = await pool.query(
        `SELECT column_name
         FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = $1`,
        [table]
      );
      return result.rows.map((row) => row.column_name);
    },
    async close() {
      await pool.end();
    },
  };
}

export async function createStore(dataDir) {
  const store = process.env.DATABASE_URL
    ? createPostgresStore(process.env.DATABASE_URL)
    : await createSqliteStore(dataDir);

  for (const statement of SCHEMA_STATEMENTS) {
    await store.exec(statement);
  }

  const checklistColumns = await store.columnNames("checklist");
  if (!checklistColumns.includes("slot")) {
    await store.exec("ALTER TABLE checklist ADD COLUMN slot TEXT");
  }
  if (!checklistColumns.includes("checked_by")) {
    await store.exec("ALTER TABLE checklist ADD COLUMN checked_by TEXT");
  }

  const binColumns = await store.columnNames("bins");
  if (!binColumns.includes("kind")) {
    await store.exec("ALTER TABLE bins ADD COLUMN kind TEXT");
  }

  return store;
}
