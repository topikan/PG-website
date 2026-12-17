import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

/*
  База сайта — один файл SQLite (PG_DATA_DIR/pg.db). Там же папка media/img с загруженными картинками.
  Схема создаётся сама при первом запуске; скрипт scripts/admin.mjs использует ту же таблицу admins.
*/
export const DATA_DIR = process.env.PG_DATA_DIR || path.join(process.cwd(), ".data");
// картинки — отдельно от базы: их раздаёт Caddy, а к базе у него доступа нет
export const MEDIA_DIR = process.env.PG_MEDIA_DIR || path.join(DATA_DIR, "media", "img");

let db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (db) return db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  const d = new DatabaseSync(path.join(DATA_DIR, "pg.db"));
  d.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY,
      login TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK (role IN ('pavel', 'wife')),
      pass TEXT NOT NULL,
      created INTEGER NOT NULL,
      failed INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
      created INTEGER NOT NULL,
      expires INTEGER NOT NULL,
      ip TEXT
    );
    CREATE TABLE IF NOT EXISTS content (
      key TEXT PRIMARY KEY,
      json TEXT NOT NULL,
      updated INTEGER NOT NULL,
      by TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS content_log (
      id INTEGER PRIMARY KEY,
      t INTEGER NOT NULL,
      who TEXT NOT NULL,
      key TEXT NOT NULL,
      size INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS attempts (ip TEXT NOT NULL, t INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS admin_log (id INTEGER PRIMARY KEY, t INTEGER NOT NULL, who TEXT NOT NULL, text TEXT NOT NULL);
    CREATE INDEX IF NOT EXISTS attempts_ip ON attempts(ip, t);
  `);
  db = d;
  return d;
}
