import "server-only";
import crypto from "node:crypto";
import { sha, type Admin } from "./auth";
import { getDb } from "./db";
import { limited } from "./limit";
import { tgAdminSend } from "./telegram";

/*
  Вход в админку в два шага: после пароля — код из Telegram-бота администраторов.
  Каждый администратор включает его себе сам (вкладка «Уведомления»); без привязанного Telegram включить нельзя.
  На случай, если Telegram недоступен, — запасные коды (каждый работает один раз, в базе только их хеши).
  Совсем нечем войти — на сервере: node scripts/admin.mjs 2fa-off <логин>
*/
const TTL = 5 * 60000;
const TRIES = 5;
type Purpose = "login" | "on" | "off" | "codes";

function db() {
  const d = getDb();
  d.exec(`
    CREATE TABLE IF NOT EXISTS admin_2fa (admin_id INTEGER PRIMARY KEY REFERENCES admins(id) ON DELETE CASCADE, created INTEGER NOT NULL, backup TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS admin_codes (ticket_hash TEXT PRIMARY KEY, admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE, purpose TEXT NOT NULL, code_hash TEXT NOT NULL, expires INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0);
  `);
  return d;
}
const row = (id: number) => db().prepare("SELECT backup FROM admin_2fa WHERE admin_id = ?").get(id) as { backup: string } | undefined;
export const twofaOn = (id: number) => !!row(id);
export function twofaInfo(id: number) {
  const r = row(id);
  return { on: !!r, backupLeft: r ? (JSON.parse(r.backup) as string[]).length : 0 };
}

const codeHash = (id: number, code: string) => sha(`2fa:${id}:${code}`);

// новый код в Telegram; ticket держит браузер — без него код ни к чему не подходит
export async function twofaStart(a: Admin, purpose: Purpose, ip: string): Promise<{ ticket: string; sent: boolean } | { error: string }> {
  if (limited(`2fa:${a.id}`, 10, 30 * 60000)) return { error: "Слишком много запросов кода. Подождите полчаса." };
  const ticket = crypto.randomBytes(24).toString("base64url");
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  const now = Date.now();
  db().prepare("DELETE FROM admin_codes WHERE expires < ? OR admin_id = ?").run(now, a.id);
  db().prepare("INSERT INTO admin_codes (ticket_hash, admin_id, purpose, code_hash, expires) VALUES (?, ?, ?, ?, ?)").run(sha(ticket), a.id, purpose, codeHash(a.id, code), now + TTL);
  const what = { login: "Вход в админку", on: "Включение входа с кодом", off: "Выключение входа с кодом", codes: "Новые запасные коды" }[purpose];
  const sent = await tgAdminSend(
    a.id,
    `🔐 ${what}. Код: ${code}\nДействует 5 минут.${purpose === "login" ? `\nАдрес: ${ip}\n\nЕсли это не вы — кто-то знает ваш пароль. Код никому не говорите и смените пароль.` : ""}`,
  );
  return { ticket, sent };
}

export function twofaCheck(ticket: unknown, input: unknown, purpose: Purpose): { ok: true; admin: Admin; backup: boolean } | { ok: false; error: string } {
  const old = { ok: false as const, error: "Код устарел. Начните заново." };
  if (typeof ticket !== "string" || ticket.length < 20 || ticket.length > 60 || typeof input !== "string" || input.length > 30) return old;
  const d = db();
  const h = sha(ticket);
  const t = d.prepare("SELECT * FROM admin_codes WHERE ticket_hash = ? AND purpose = ?").get(h, purpose) as { admin_id: number; code_hash: string; expires: number; tries: number } | undefined;
  if (!t || t.expires < Date.now() || t.tries >= TRIES) return old;
  // попытку считаем до проверки
  d.prepare("UPDATE admin_codes SET tries = tries + 1 WHERE ticket_hash = ?").run(h);
  const admin = d.prepare("SELECT id, login, role FROM admins WHERE id = ?").get(t.admin_id) as Admin | undefined;
  if (!admin) return old;
  const c = input.toLowerCase().replace(/[^a-z0-9]/g, "");
  let backup = false;
  let good = /^\d{6}$/.test(c) && crypto.timingSafeEqual(Buffer.from(codeHash(admin.id, c)), Buffer.from(t.code_hash));
  // запасной код — десять знаков; включить вход с кодом им нельзя: сначала надо убедиться, что бот присылает
  if (!good && purpose !== "on" && c.length === 10) {
    const r = row(admin.id);
    const list = r ? (JSON.parse(r.backup) as string[]) : [];
    const x = codeHash(admin.id, c);
    if (list.includes(x)) {
      d.prepare("UPDATE admin_2fa SET backup = ? WHERE admin_id = ?").run(JSON.stringify(list.filter((y) => y !== x)), admin.id);
      good = backup = true;
    }
  }
  if (!good) return { ok: false, error: t.tries + 1 >= TRIES ? "Слишком много попыток. Начните заново." : "Неверный код" };
  d.prepare("DELETE FROM admin_codes WHERE ticket_hash = ?").run(h);
  return { ok: true, admin, backup };
}

// включить (или выдать новые запасные коды); сами коды показываются один раз
export function twofaEnable(id: number): string[] {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const codes = Array.from({ length: 8 }, () => Array.from({ length: 10 }, () => abc[crypto.randomInt(abc.length)]).join(""));
  db()
    .prepare("INSERT INTO admin_2fa (admin_id, created, backup) VALUES (?, ?, ?) ON CONFLICT(admin_id) DO UPDATE SET backup = excluded.backup")
    .run(id, Date.now(), JSON.stringify(codes.map((c) => codeHash(id, c))));
  return codes.map((c) => `${c.slice(0, 5)}-${c.slice(5)}`);
}
export const twofaDisable = (id: number) => db().prepare("DELETE FROM admin_2fa WHERE admin_id = ?").run(id);
