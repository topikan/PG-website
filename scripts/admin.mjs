#!/usr/bin/env node
/*
  Управление входом в админку (запускается на сервере, пароль вводится скрыто и никуда не пересылается):
    node scripts/admin.mjs set <логин> <author|wife>   — создать или сменить пароль
    node scripts/admin.mjs list                         — кто есть
    node scripts/admin.mjs rename <старый> <новый>      — переименовать логин (пароль прежний)
    node scripts/admin.mjs remove <логин>               — удалить вход
    node scripts/admin.mjs 2fa-off <логин>              — выключить вход с кодом (если нет ни Telegram, ни запасных кодов)
    node scripts/admin.mjs logout-all                   — завершить все сессии (выкинуть всех из админки)
  База: PG_DATA_DIR/pg.db (по умолчанию ./.data).
*/
import { DatabaseSync } from "node:sqlite";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const DIR = process.env.PG_DATA_DIR || path.join(process.cwd(), ".data");
fs.mkdirSync(DIR, { recursive: true });
const db = new DatabaseSync(path.join(DIR, "pg.db"));
db.exec(`
  PRAGMA foreign_keys = ON;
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
`);
// старая база: роль автора называлась по имени — переименовываем в "author" (то же делает сайт при запуске)
{
  const t = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'admins'").get();
  if (t && !t.sql.includes("'author'")) {
    db.exec("PRAGMA foreign_keys = OFF");
    db.exec(`BEGIN;
      CREATE TABLE admins_new (id INTEGER PRIMARY KEY, login TEXT NOT NULL UNIQUE, role TEXT NOT NULL CHECK (role IN ('author', 'wife')),
        pass TEXT NOT NULL, created INTEGER NOT NULL, failed INTEGER NOT NULL DEFAULT 0, locked_until INTEGER NOT NULL DEFAULT 0);
      INSERT INTO admins_new SELECT id, login, CASE WHEN role = 'wife' THEN 'wife' ELSE 'author' END, pass, created, failed, locked_until FROM admins;
      DROP TABLE admins;
      ALTER TABLE admins_new RENAME TO admins;
      COMMIT;`);
    db.exec("PRAGMA foreign_keys = ON");
  }
}

const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const hash = (pw) => {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 32, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${h.toString("base64")}`;
};

// без терминала (ввод из файла/конвейера) — читаем строки разом
let piped = null;

function ask(q) {
  if (!process.stdin.isTTY) {
    if (!piped) piped = fs.readFileSync(0, "utf8").split(/\r?\n/);
    return Promise.resolve(piped.shift() || "");
  }
  return new Promise((resolve) => {
    process.stdout.write(q);
    const stdin = process.stdin;
    let s = "";
    const tty = stdin.isTTY;
    if (tty) stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    const on = (ch) => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") {
          if (tty) stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", on);
          process.stdout.write("\n");
          return resolve(s);
        }
        if (c === "\u0003") process.exit(1);
        if (c === "\u007f" || c === "\b") s = s.slice(0, -1);
        else s += c;
      }
    };
    stdin.on("data", on);
  });
}

const [cmd, login, role] = process.argv.slice(2);
if (cmd === "set") {
  if (!login || !/^[a-z0-9_.-]{3,64}$/.test(login) || !["author", "wife"].includes(role)) {
    console.log("Пример: node scripts/admin.mjs set author author   (логин: латиница/цифры, роль: author или wife)");
    process.exit(1);
  }
  const p1 = await ask(`Новый пароль для «${login}» (символы не видны): `);
  if (p1.length < 12) {
    console.log("Пароль слишком короткий — нужно не меньше 12 символов.");
    process.exit(1);
  }
  const p2 = await ask("Ещё раз: ");
  if (p1 !== p2) {
    console.log("Пароли не совпали.");
    process.exit(1);
  }
  const ex = db.prepare("SELECT id FROM admins WHERE login = ?").get(login);
  if (ex) {
    db.prepare("UPDATE admins SET pass = ?, role = ?, failed = 0, locked_until = 0 WHERE id = ?").run(hash(p1), role, ex.id);
    db.prepare("DELETE FROM sessions WHERE admin_id = ?").run(ex.id);
    console.log(`Пароль для «${login}» обновлён, старые входы завершены.`);
  } else {
    db.prepare("INSERT INTO admins (login, role, pass, created) VALUES (?, ?, ?, ?)").run(login, role, hash(p1), Date.now());
    console.log(`Вход «${login}» (${role}) создан.`);
  }
} else if (cmd === "list") {
  for (const r of db.prepare("SELECT login, role, created FROM admins ORDER BY id").all())
    console.log(`${r.login}\t${r.role}\tсоздан ${new Date(r.created).toLocaleString("ru-RU")}`);
} else if (cmd === "remove" && login) {
  const r = db.prepare("DELETE FROM admins WHERE login = ?").run(login);
  console.log(r.changes ? `Вход «${login}» удалён.` : "Нет такого логина.");
} else if (cmd === "rename" && login && role) {
  // переименовать вход: node scripts/admin.mjs rename <старый> <новый> (пароль и привязанный Telegram остаются)
  const to = role.toLowerCase();
  if (!/^[a-z0-9_.-]{3,64}$/.test(to)) {
    console.log("Новый логин: латиница/цифры, от 3 символов (заглавные можно вводить при входе — регистр не важен).");
    process.exit(1);
  }
  if (db.prepare("SELECT 1 FROM admins WHERE login = ?").get(to)) {
    console.log(`Логин «${to}» уже занят.`);
    process.exit(1);
  }
  const r = db.prepare("UPDATE admins SET login = ? WHERE login = ?").run(to, login.toLowerCase());
  console.log(r.changes ? `Логин «${login}» переименован в «${to}». Пароль прежний.` : "Нет такого логина.");
} else if (cmd === "2fa-off" && login) {
  const a = db.prepare("SELECT id FROM admins WHERE login = ?").get(login.toLowerCase());
  const has = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'admin_2fa'").get();
  const r = a && has ? db.prepare("DELETE FROM admin_2fa WHERE admin_id = ?").run(a.id) : { changes: 0 };
  console.log(!a ? "Нет такого логина." : r.changes ? `Вход с кодом для «${login}» выключен: хватит пароля.` : "Вход с кодом и так выключен.");
} else if (cmd === "logout-all") {
  db.prepare("DELETE FROM sessions").run();
  console.log("Все сессии завершены.");
} else {
  console.log("Команды: set <логин> <author|wife> | list | rename <старый> <новый> | remove <логин> | 2fa-off <логин> | logout-all");
}
