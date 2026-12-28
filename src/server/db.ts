import "server-only";
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import { migrate } from "./migrate";
import path from "node:path";

/*
  База сайта — один файл SQLite (PG_DATA_DIR/pg.db). Там же папка media/img с загруженными картинками.
  Схема создаётся сама при первом запуске; скрипт scripts/admin.mjs использует ту же таблицу admins.
*/
export const DATA_DIR = process.env.PG_DATA_DIR || path.join(process.cwd(), ".data");
// картинки — отдельно от базы: их раздаёт Caddy, а к базе у него доступа нет
export const MEDIA_DIR = process.env.PG_MEDIA_DIR || path.join(DATA_DIR, "media", "img");
// чеки об оплате — личные данные: лежат рядом с базой и отдаются только администратору
export const RECEIPT_DIR = path.join(DATA_DIR, "receipts");

let db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (db) return db;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  fs.mkdirSync(RECEIPT_DIR, { recursive: true, mode: 0o700 });
  const d = new DatabaseSync(path.join(DATA_DIR, "pg.db"));
  d.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY,
      login TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK (role IN ('author', 'wife')),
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

    -- аккаунты читателей
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      nick TEXT NOT NULL,
      nick_key TEXT NOT NULL UNIQUE,
      pass TEXT NOT NULL,
      created INTEGER NOT NULL,
      confirmed INTEGER NOT NULL DEFAULT 0,
      sub_until INTEGER NOT NULL DEFAULT 0,
      blocked INTEGER NOT NULL DEFAULT 0,
      no_comments INTEGER NOT NULL DEFAULT 0,
      avatar TEXT,
      hue INTEGER NOT NULL DEFAULT 0,
      notify TEXT NOT NULL DEFAULT '{}',
      failed INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS user_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created INTEGER NOT NULL,
      expires INTEGER NOT NULL,
      ip TEXT
    );
    -- где человек остановился (аудио, текст) — общее для всех его устройств
    CREATE TABLE IF NOT EXISTS places (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      k TEXT NOT NULL,
      v TEXT NOT NULL,
      t INTEGER NOT NULL,
      PRIMARY KEY (user_id, k)
    );
    -- одноразовые коды и ссылки из писем: подтверждение почты, сброс пароля, смена почты
    CREATE TABLE IF NOT EXISTS codes (
      id INTEGER PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      link_hash TEXT NOT NULL UNIQUE,
      extra TEXT,
      created INTEGER NOT NULL,
      expires INTEGER NOT NULL,
      tries INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      months INTEGER NOT NULL,
      amount REAL NOT NULL,
      cur TEXT NOT NULL,
      method TEXT NOT NULL,
      sender TEXT NOT NULL,
      note TEXT,
      receipt TEXT,
      created INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      reason TEXT,
      decided INTEGER,
      decided_by TEXT
    );
    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      author INTEGER NOT NULL DEFAULT 0,
      parent TEXT,
      text TEXT NOT NULL,
      created INTEGER NOT NULL,
      edited INTEGER,
      deleted INTEGER NOT NULL DEFAULT 0,
      hidden INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS comments_slug ON comments(slug, created);
    -- лайки комментариев: who = u<id пользователя> или author (автор из админки)
    CREATE TABLE IF NOT EXISTS comment_likes (
      comment_id TEXT NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
      who TEXT NOT NULL,
      t INTEGER NOT NULL,
      PRIMARY KEY (comment_id, who)
    );
    CREATE TABLE IF NOT EXISTS comment_reports (
      comment_id TEXT NOT NULL REFERENCES comments(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (comment_id, user_id)
    );
    CREATE TABLE IF NOT EXISTS likes (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      slug TEXT NOT NULL,
      PRIMARY KEY (user_id, slug)
    );
    CREATE TABLE IF NOT EXISTS follows (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      slug TEXT NOT NULL,
      PRIMARY KEY (user_id, slug)
    );
    CREATE INDEX IF NOT EXISTS attempts_ip ON attempts(ip, t);
    CREATE INDEX IF NOT EXISTS attempts_t ON attempts(t);
    -- время правки — отдельно от самих данных: каталог с текстами весит мегабайты, а время спрашивают на каждый запрос
    CREATE INDEX IF NOT EXISTS content_updated ON content(key, updated);
    -- почты, удалённые навсегда (бан навсегда): хранится только хеш адреса — заново с неё не зарегистрироваться
    CREATE TABLE IF NOT EXISTS banned_emails (
      email_hash TEXT PRIMARY KEY,
      nick TEXT NOT NULL,
      created INTEGER NOT NULL,
      reason TEXT,
      by TEXT
    );
  `);
  // бан на время: до какого момента и за что (новые колонки — к уже существующей таблице)
  const ucols = new Set((d.prepare("PRAGMA table_info(users)").all() as { name: string }[]).map((r) => r.name));
  const scols = new Set((d.prepare("PRAGMA table_info(user_sessions)").all() as { name: string }[]).map((c) => c.name));
  if (!scols.has("seen")) d.exec("ALTER TABLE user_sessions ADD COLUMN seen INTEGER NOT NULL DEFAULT 0");
  if (!scols.has("dev")) d.exec("ALTER TABLE user_sessions ADD COLUMN dev TEXT");
  if (!ucols.has("ban_until")) d.exec("ALTER TABLE users ADD COLUMN ban_until INTEGER NOT NULL DEFAULT 0");
  if (!ucols.has("ban_reason")) d.exec("ALTER TABLE users ADD COLUMN ban_reason TEXT");
  // письмо-напоминание "подтвердите почту": 0 — не было, время — отправлено, меньше нуля — неудачные попытки
  if (!ucols.has("reminded")) d.exec("ALTER TABLE users ADD COLUMN reminded INTEGER NOT NULL DEFAULT 0");
  // вход с кодом из письма (включает сам пользователь)
  if (!ucols.has("twofa")) d.exec("ALTER TABLE users ADD COLUMN twofa INTEGER NOT NULL DEFAULT 0");
  // роль автора в админке называлась по его имени — переименовываем в "author" (анонимность автора).
  // У SQLite проверку (CHECK) не поменять на месте — пересобираем таблицу, входы (sessions) сохраняются
  const adm = d.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'admins'").get() as { sql: string } | undefined;
  if (adm && !adm.sql.includes("'author'")) {
    d.exec("PRAGMA foreign_keys = OFF");
    try {
      d.exec(`
        BEGIN;
        CREATE TABLE admins_new (
          id INTEGER PRIMARY KEY,
          login TEXT NOT NULL UNIQUE,
          role TEXT NOT NULL CHECK (role IN ('author', 'wife')),
          pass TEXT NOT NULL,
          created INTEGER NOT NULL,
          failed INTEGER NOT NULL DEFAULT 0,
          locked_until INTEGER NOT NULL DEFAULT 0
        );
        INSERT INTO admins_new (id, login, role, pass, created, failed, locked_until)
          SELECT id, login, CASE WHEN role = 'wife' THEN 'wife' ELSE 'author' END, pass, created, failed, locked_until FROM admins;
        DROP TABLE admins;
        ALTER TABLE admins_new RENAME TO admins;
        COMMIT;
      `);
    } catch (e) {
      try {
        d.exec("ROLLBACK");
      } catch {}
      throw e;
    } finally {
      d.exec("PRAGMA foreign_keys = ON");
    }
  }
  migrate(d);
  db = d;
  return d;
}
