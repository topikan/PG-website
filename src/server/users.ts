import "server-only";
import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { getDb } from "./db";
import { hashPassword, sha, verifyPassword } from "./auth";

/*
  Аккаунты читателей: почта + пароль, уникальный ник.
  Сессия — случайный токен в cookie (HttpOnly, Secure, SameSite=Lax), в базе — только хеш.
  Коды из писем (6 цифр) и ссылки — одноразовые, живут 30 минут, на код не больше 5 попыток.
*/
const DAY = 86400000;
export const USER_COOKIE = process.env.NODE_ENV === "production" ? "__Host-pg_user" : "pg_user";
export const userCookie = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 86400,
};

export type UserRow = {
  twofa: number;
  id: number;
  email: string;
  nick: string;
  nick_key: string;
  pass: string;
  created: number;
  confirmed: number;
  sub_until: number;
  blocked: number;
  no_comments: number;
  avatar: string | null;
  hue: number;
  notify: string;
  failed: number;
  locked_until: number;
  ban_until: number; // бан до (0 — нет): нельзя читать и писать комментарии, ставить лайки
  ban_reason: string | null;
};

// ---- баны ----
export const isBanned = (u: { ban_until?: number } | null | undefined) => !!u && (u.ban_until || 0) > Date.now();
export const BAN_COMMENTS = "Во время бана комментарии недоступны";
export const BAN_LIKES = "Во время бана лайки недоступны";
export const emailHash = (email: string) => sha(`ban:${email.trim().toLowerCase()}`);
export const emailBanned = (email: string) => !!getDb().prepare("SELECT 1 FROM banned_emails WHERE email_hash = ?").get(emailHash(email));

// ---- проверки ввода ----
export const EMAIL_RE = /^[^\s@<>"'()[\]\\,;:]+@[^\s@<>"'()[\]\\,;:]+\.[a-z\u0430-\u044f]{2,}$/i;
export function normEmail(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const e = v.trim().toLowerCase();
  return e.length <= 120 && EMAIL_RE.test(e) ? e : null;
}

const NICK_RE = /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u;
export function normNick(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const n = v.normalize("NFKC").trim().replace(/\s+/g, " ");
  return n.length >= 2 && n.length <= 32 && NICK_RE.test(n) ? n : null;
}
// ключ уникальности: без регистра, ё = е, без пробелов/точек/дефисов — «author», «au.thor» и «AUTHOR» считаются одним ником
// одинаковые на вид буквы кириллицы и латиницы считаем одной буквой: «Gоrodensky» с русской «о» = «Gorodensky»
const CYR2LAT: Record<string, string> = { а: "a", в: "b", е: "e", к: "k", м: "m", н: "h", о: "o", р: "p", с: "c", т: "t", у: "y", х: "x", і: "i", ј: "j", ѕ: "s", ԁ: "d", ӏ: "l", ь: "b", з: "3", ч: "4", б: "6" };
const LAT2CYR: Record<string, string> = { a: "а", b: "в", e: "е", k: "к", m: "м", h: "н", o: "о", p: "р", c: "с", t: "т", y: "у", x: "х", i: "і" };
const base = (n: string) => n.normalize("NFKC").toLowerCase().replace(/ё/g, "е").replace(/[ ._-]/g, "");
const toLat = (s: string) => s.replace(/./gu, (ch) => CYR2LAT[ch] ?? ch);
const toCyr = (s: string) => s.replace(/./gu, (ch) => LAT2CYR[ch] ?? ch);
export const nickKey = (n: string) => toLat(base(n));
// под автора и администрацию выдавать себя нельзя (проверяем и «латинское», и «русское» прочтение)
const RESERVED = /(городенск|gorodensk|gopodehck|автор|author|abtop|админ|admin|модератор|moderator|поддержк|support|алиса|alisa|alica)/;
export const nickReserved = (n: string) => {
  const b = base(n);
  const forms = [b, toLat(b), toCyr(b)];
  return forms.some((f) => RESERVED.test(f) || /^(паль|pal|naль|nal)$/.test(f));
};

export function passwordProblem(p: unknown): string | null {
  if (typeof p !== "string" || p.length < 8) return "Пароль — не короче 8 символов";
  if (p.length > 128) return "Пароль слишком длинный";
  if (!/\d/.test(p) || !/\p{L}/u.test(p)) return "Добавьте в пароль и буквы, и цифры";
  return null;
}

// ---- пользователи ----
export const getUser = (id: number) => getDb().prepare("SELECT * FROM users WHERE id = ?").get(id) as UserRow | undefined;
export const userByEmail = (email: string) => getDb().prepare("SELECT * FROM users WHERE email = ?").get(email) as UserRow | undefined;
export const nickTaken = (n: string, exceptId = 0) => !!getDb().prepare("SELECT 1 FROM users WHERE nick_key = ? AND id != ?").get(nickKey(n), exceptId);

// неподтверждённые аккаунты старше 7 дней удаляются — почта и ник освобождаются
export function cleanupUnconfirmed() {
  getDb().prepare("DELETE FROM users WHERE confirmed = 0 AND created < ?").run(Date.now() - 7 * DAY);
}

export function createUser(email: string, nick: string, password: string): UserRow {
  const db = getDb();
  const r = db
    .prepare("INSERT INTO users (email, nick, nick_key, pass, created, hue) VALUES (?, ?, ?, ?, ?, ?)")
    .run(email, nick, nickKey(nick), hashPassword(password), Date.now(), crypto.randomInt(360));
  return getUser(Number(r.lastInsertRowid))!;
}

const DUMMY = hashPassword(crypto.randomBytes(12).toString("hex"));

// вход: 10 неверных паролей подряд — аккаунт закрыт на 15 минут
export function checkLogin(email: string, password: string): { user?: UserRow; error?: string } {
  const db = getDb();
  const u = userByEmail(email);
  const ok = verifyPassword(password, u ? u.pass : DUMMY);
  const now = Date.now();
  if (u && u.locked_until > now) return { error: "Слишком много попыток. Попробуйте через 15 минут или восстановите пароль." };
  if (!u || !ok) {
    if (u) {
      const failed = u.failed + 1;
      db.prepare("UPDATE users SET failed = ?, locked_until = ? WHERE id = ?").run(failed >= 10 ? 0 : failed, failed >= 10 ? now + 15 * 60000 : 0, u.id);
    }
    return { error: "Неверная почта или пароль" };
  }
  if (u.blocked) return { error: "Этот аккаунт заблокирован. Если это ошибка — напишите автору через \"Контакты\"." };
  if (u.failed) db.prepare("UPDATE users SET failed = 0 WHERE id = ?").run(u.id);
  return { user: u };
}

export function setPassword(id: number, password: string) {
  const db = getDb();
  db.prepare("UPDATE users SET pass = ?, failed = 0, locked_until = 0 WHERE id = ?").run(hashPassword(password), id);
  db.prepare("DELETE FROM user_sessions WHERE user_id = ?").run(id); // смена пароля — выход на всех устройствах
}

// ---- сессии ----
// Один аккаунт — не больше пяти устройств: вход на шестом закрывает то, которым не пользовались дольше всех.
// Считаем устройства (входы), а не адреса: VPN и смена сети ни на что не влияют.
export const MAX_DEVICES = 5;

// «Chrome, Windows» — чтобы человек узнал своё устройство в кабинете
function deviceName(ua: string): string {
  const os = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Linux|CrOS/.test(ua) ? "Linux" : "";
  const br = /YaBrowser/.test(ua) ? "Яндекс Браузер" : /Edg/.test(ua) ? "Edge" : /OPR|Opera/.test(ua) ? "Opera" : /SamsungBrowser/.test(ua) ? "Samsung Internet" : /Firefox|FxiOS/.test(ua) ? "Firefox" : /Chrome|CriOS/.test(ua) ? "Chrome" : /Safari/.test(ua) ? "Safari" : "";
  return [br, os].filter(Boolean).join(", ") || "Неизвестное устройство";
}

export function createSession(userId: number, ip: string, req: NextRequest): string {
  const db = getDb();
  dropSession(req); // вошли заново в том же браузере — это то же устройство, а не новое
  const token = crypto.randomBytes(32).toString("base64url");
  const now = Date.now();
  db.prepare("DELETE FROM user_sessions WHERE expires < ?").run(now);
  db.prepare("INSERT INTO user_sessions (token_hash, user_id, created, expires, ip, seen, dev) VALUES (?, ?, ?, ?, ?, ?, ?)").run(sha(token), userId, now, now + 60 * DAY, ip, now, deviceName(req.headers.get("user-agent") || ""));
  db.prepare("DELETE FROM user_sessions WHERE user_id = ? AND token_hash != ? AND token_hash NOT IN (SELECT token_hash FROM user_sessions WHERE user_id = ? AND token_hash != ? ORDER BY MAX(seen, created) DESC LIMIT ?)").run(userId, sha(token), userId, sha(token), MAX_DEVICES - 1);
  return token;
}

export function userFromRequest(req: NextRequest): UserRow | null {
  const token = req.cookies.get(USER_COOKIE)?.value;
  if (!token || token.length > 100) return null;
  const db = getDb();
  const u = db
    .prepare("SELECT u.* FROM user_sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires > ?")
    .get(sha(token), Date.now()) as UserRow | undefined;
  if (!u || u.blocked) return null;
  // когда устройством пользовались последний раз (пишем не чаще раза в 10 минут)
  const now = Date.now();
  db.prepare("UPDATE user_sessions SET seen = ? WHERE token_hash = ? AND seen < ?").run(now, sha(token), now - 10 * 60000);
  return u;
}

export function sessionsOf(req: NextRequest, userId: number): { name: string; seen: number; me: boolean }[] {
  const mine = sha(req.cookies.get(USER_COOKIE)?.value || "");
  const rows = getDb()
    .prepare("SELECT token_hash, dev, MAX(seen, created) AS at FROM user_sessions WHERE user_id = ? AND expires > ? ORDER BY at DESC")
    .all(userId, Date.now()) as { token_hash: string; dev: string | null; at: number }[];
  return rows.map((r) => ({ name: r.dev || deviceName(r.token_hash === mine ? req.headers.get("user-agent") || "" : ""), seen: r.at, me: r.token_hash === mine }));
}
export function dropOtherSessions(req: NextRequest, userId: number) {
  getDb().prepare("DELETE FROM user_sessions WHERE user_id = ? AND token_hash != ?").run(userId, sha(req.cookies.get(USER_COOKIE)?.value || ""));
}

export function dropSession(req: NextRequest) {
  const token = req.cookies.get(USER_COOKIE)?.value;
  if (token) getDb().prepare("DELETE FROM user_sessions WHERE token_hash = ?").run(sha(token));
}

// ---- коды из писем ----
export type CodeKind = "confirm" | "reset" | "email" | "login";
const CODE_TTL = 30 * 60000;

export function newCode(userId: number, kind: CodeKind, extra?: string, ttl = CODE_TTL): { code: string; link: string } {
  const db = getDb();
  db.prepare("DELETE FROM codes WHERE user_id = ? AND kind = ?").run(userId, kind); // старые коды этого вида больше не действуют
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, "0");
  const link = crypto.randomBytes(24).toString("base64url");
  const now = Date.now();
  db.prepare("INSERT INTO codes (user_id, kind, code_hash, link_hash, extra, created, expires) VALUES (?, ?, ?, ?, ?, ?, ?)").run(
    userId,
    kind,
    sha(`${userId}:${kind}:${code}`),
    sha(link),
    extra ?? null,
    now,
    now + ttl,
  );
  return { code, link };
}

type CodeRow = { id: number; user_id: number; kind: CodeKind; code_hash: string; extra: string | null; expires: number; tries: number };

// проверить код (6 цифр) — не больше 5 попыток на один код
export function useCode(userId: number, kind: CodeKind, code: unknown): { ok: true; extra: string | null } | { ok: false; error: string } {
  const db = getDb();
  const row = db.prepare("SELECT * FROM codes WHERE user_id = ? AND kind = ?").get(userId, kind) as CodeRow | undefined;
  if (!row || row.expires < Date.now()) return { ok: false, error: "Код устарел — запросите новый" };
  if (row.tries >= 5) return { ok: false, error: "Слишком много попыток — запросите новый код" };
  const c = typeof code === "string" ? code.replace(/\D/g, "") : "";
  const good = c.length === 6 && crypto.timingSafeEqual(Buffer.from(sha(`${userId}:${kind}:${c}`)), Buffer.from(row.code_hash));
  if (!good) {
    db.prepare("UPDATE codes SET tries = tries + 1 WHERE id = ?").run(row.id);
    return { ok: false, error: "Неверный код" };
  }
  db.prepare("DELETE FROM codes WHERE id = ?").run(row.id);
  return { ok: true, extra: row.extra };
}

// второй шаг входа: браузер держит ticket, в письме — только код
export function userByTicket(t: unknown): number | null {
  if (typeof t !== "string" || t.length < 20 || t.length > 100) return null;
  const r = getDb().prepare("SELECT user_id FROM codes WHERE link_hash = ? AND kind = 'login' AND expires > ?").get(sha(t), Date.now()) as { user_id: number } | undefined;
  return r?.user_id ?? null;
}

// ссылка из письма (одноразовая)
export function useLink(token: unknown, kind: CodeKind): { userId: number; extra: string | null } | null {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;
  const db = getDb();
  const row = db.prepare("SELECT * FROM codes WHERE link_hash = ? AND kind = ?").get(sha(token), kind) as CodeRow | undefined;
  if (!row || row.expires < Date.now()) return null;
  db.prepare("DELETE FROM codes WHERE id = ?").run(row.id);
  return { userId: row.user_id, extra: row.extra };
}

// ---- что видит сам пользователь ----
export type Notify = { newBooks: boolean; followed: boolean; subEnd: boolean; news: boolean; shop: boolean; thanks: boolean };
export const notifyDefault: Notify = { newBooks: true, followed: true, subEnd: true, news: false, shop: false, thanks: false };
export function parseNotify(s: string): Notify {
  try {
    const v = JSON.parse(s);
    return {
      newBooks: v.newBooks !== false,
      followed: v.followed !== false,
      subEnd: v.subEnd !== false,
      news: v.news === true,
      shop: v.shop === true,
      thanks: v.thanks === true,
    };
  } catch {
    return notifyDefault;
  }
}

export function accountView(u: UserRow) {
  const db = getDb();
  const follows = (db.prepare("SELECT slug FROM follows WHERE user_id = ?").all(u.id) as { slug: string }[]).map((r) => r.slug);
  const likes = (db.prepare("SELECT slug FROM likes WHERE user_id = ?").all(u.id) as { slug: string }[]).map((r) => r.slug);
  const payments = db
    .prepare("SELECT id, months, amount, cur, method, sender, note, created, status, reason, decided, receipt IS NOT NULL AS hasReceipt FROM payments WHERE user_id = ? ORDER BY created DESC LIMIT 50")
    .all(u.id);
  return {
    account: {
      id: u.id,
      name: u.nick,
      email: u.email,
      emailConfirmed: !!u.confirmed,
      twofa: !!u.twofa,
      via: "email" as const,
      created: u.created,
      subUntil: u.sub_until || undefined,
      hue: u.hue,
      avatar: u.avatar || undefined,
      noComments: !!u.no_comments,
      ban: isBanned(u) ? { until: u.ban_until, reason: u.ban_reason || undefined } : undefined,
    },
    notify: parseNotify(u.notify),
    follows,
    likes,
    payments,
  };
}
