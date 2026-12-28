import "server-only";
import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { getDb } from "./db";
import { clearHits, hit, tooMany } from "./limit";

/*
  Вход в админку: логин + пароль (scrypt), сессия — случайный токен в cookie (HttpOnly, Secure, SameSite=Strict),
  в базе хранится только его хеш. Перебор паролей: не больше 10 попыток с одного IP за 15 минут,
  и аккаунт закрывается на 15 минут после 10 неудачных попыток подряд.
*/
const SCRYPT = { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const DAY = 86400000;
const SESSION_DAYS = 30;
const WINDOW = 15 * 60 * 1000;
const MAX_IP_TRIES = 10;
const MAX_FAILS = 10;

export const COOKIE = process.env.NODE_ENV === "production" ? "__Host-pg_admin" : "pg_admin";

export type AdminRole = "author" | "wife";
export type Admin = { id: number; login: string; role: AdminRole };

export function hashPassword(pw: string): string {
  const salt = crypto.randomBytes(16);
  const h = crypto.scryptSync(pw, salt, 32, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${h.toString("base64")}`;
}

export function verifyPassword(pw: string, stored: string): boolean {
  const [alg, n, r, p, salt, hash] = stored.split("$");
  if (alg !== "scrypt" || !salt || !hash) return false;
  const want = Buffer.from(hash, "base64");
  const got = crypto.scryptSync(pw, Buffer.from(salt, "base64"), want.length, { N: +n, r: +r, p: +p, maxmem: SCRYPT.maxmem });
  return got.length === want.length && crypto.timingSafeEqual(got, want);
}

// для несуществующего логина считаем такой же хеш — чтобы по времени ответа нельзя было угадать логины
const DUMMY = hashPassword(crypto.randomBytes(16).toString("hex"));

export const sha = (s: string) => crypto.createHash("sha256").update(s).digest("hex");

// IP клиента: Caddy сам пишет X-Forwarded-For (чужое значение не пропускает), берём последний адрес
export function clientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  return (xff ? xff.split(",").pop()!.trim() : "local").slice(0, 64);
}

export function tooManyTries(ip: string): boolean {
  return tooMany(`admin:${ip}`, MAX_IP_TRIES, WINDOW);
}

// только проверка пароля; сессию открывает newSession (сразу или после кода из Telegram)
export function login(loginName: string, password: string, ip: string): Admin | null {
  const db = getDb();
  const now = Date.now();
  hit(`admin:${ip}`);
  const row = db.prepare("SELECT id, login, role, pass, failed, locked_until FROM admins WHERE login = ?").get(loginName) as
    | { id: number; login: string; role: AdminRole; pass: string; failed: number; locked_until: number }
    | undefined;
  const ok = verifyPassword(password, row ? row.pass : DUMMY);
  if (!row || !ok || row.locked_until > now) {
    if (row && row.locked_until <= now) {
      const failed = row.failed + 1;
      db.prepare("UPDATE admins SET failed = ?, locked_until = ? WHERE id = ?").run(failed >= MAX_FAILS ? 0 : failed, failed >= MAX_FAILS ? now + WINDOW : 0, row.id);
    }
    return null;
  }
  db.prepare("UPDATE admins SET failed = 0, locked_until = 0 WHERE id = ?").run(row.id);
  clearHits(`admin:${ip}`);
  return { id: row.id, login: row.login, role: row.role };
}

export function newSession(adminId: number, ip: string): string {
  const db = getDb();
  const now = Date.now();
  db.prepare("DELETE FROM sessions WHERE expires < ?").run(now);
  const token = crypto.randomBytes(32).toString("base64url");
  db.prepare("INSERT INTO sessions (token_hash, admin_id, created, expires, ip) VALUES (?, ?, ?, ?, ?)").run(sha(token), adminId, now, now + SESSION_DAYS * DAY, ip);
  return token;
}

export function adminFromRequest(req: NextRequest): Admin | null {
  const token = req.cookies.get(COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const row = getDb()
    .prepare("SELECT a.id, a.login, a.role FROM sessions s JOIN admins a ON a.id = s.admin_id WHERE s.token_hash = ? AND s.expires > ?")
    .get(sha(token), Date.now()) as Admin | undefined;
  return row || null;
}

export function dropOtherAdminSessions(req: NextRequest, adminId: number) {
  getDb().prepare("DELETE FROM sessions WHERE admin_id = ? AND token_hash != ?").run(adminId, sha(req.cookies.get(COOKIE)?.value || ""));
}

export function logout(req: NextRequest) {
  const token = req.cookies.get(COOKIE)?.value;
  if (token) getDb().prepare("DELETE FROM sessions WHERE token_hash = ?").run(sha(token));
}

export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
  maxAge: SESSION_DAYS * 86400,
};

/*
  Защита от подделки запросов с чужих сайтов (CSRF): изменения принимаем только
  с нашей же страницы (заголовок Origin = наш адрес) и только JSON.
*/
export function sameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host) return false;
  try {
    if (new URL(origin).host !== host) return false;
  } catch {
    return false;
  }
  const site = req.headers.get("sec-fetch-site");
  return !site || site === "same-origin";
}
