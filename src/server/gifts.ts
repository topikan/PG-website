import "server-only";
import crypto from "node:crypto";
import { LIFETIME } from "@/data/payment";
import { logAction } from "./content";
import { getDb } from "./db";
import { letterEmail, sendMail, SITE } from "./mail";

/*
  Подарки подпиской:
  1) «Первые 10» — автор включает в админке перед запуском; первые 10 человек, которые зарегистрируются
     ПОСЛЕ этого момента и подтвердят почту, получают месяц платной подписки.
  2) «Городенская рулетка» — в последний день каждого месяца в 21:00 по Москве сайт случайно выбирает
     одного зарегистрированного (с подтверждённой почтой) и дарит ему месяц подписки.
     Кто уже выигрывал за последние 3 месяца — участвует с шансом вдвое меньше.
     Не участвуют: заблокированные, с подпиской «навсегда» и ники из настройки «Не участвуют в розыгрыше».
     Если сервер был выключен в момент розыгрыша — розыгрыш пройдёт сразу после включения.
*/
const DAY = 86400000;
const MSK = 3 * 3600000; // Москва: UTC+3 круглый год
const REDUCED_FOR = 92 * DAY; // ~3 месяца пониженного шанса
const FIRST_N = 10; // было 5; по просьбе автора 25.12.2026 — 10

function db() {
  const d = getDb();
  d.exec(`
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS gifts (
      id INTEGER PRIMARY KEY,
      kind TEXT NOT NULL,          -- first5 | roulette
      month TEXT,                  -- для рулетки: 2026-12
      user_id INTEGER,             -- null: участников не было
      nick TEXT,
      t INTEGER NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS gifts_roulette_month ON gifts(month) WHERE kind = 'roulette';
  `);
  return d;
}

export const kvGet = (k: string) => (db().prepare("SELECT value FROM kv WHERE key = ?").get(k) as { value: string } | undefined)?.value ?? null;
export const kvSet = (k: string, v: string | null) => {
  if (v === null) db().prepare("DELETE FROM kv WHERE key = ?").run(k);
  else db().prepare("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(k, v);
};

// продлить подписку на календарный месяц (как оплата за 1 месяц)
function addMonth(userId: number) {
  const d = db();
  const u = d.prepare("SELECT sub_until FROM users WHERE id = ?").get(userId) as { sub_until: number } | undefined;
  if (!u) return 0;
  const from = new Date(Math.max(Date.now(), u.sub_until || 0));
  from.setMonth(from.getMonth() + 1);
  d.prepare("UPDATE users SET sub_until = ? WHERE id = ?").run(from.getTime(), userId);
  return from.getTime();
}

const fmtDate = (t: number) => new Date(t + MSK).toISOString().slice(0, 10).split("-").reverse().join(".");

// ---------- первые 10 ----------
export function first5State() {
  const from = Number(kvGet("first5From")) || 0;
  const given = db().prepare("SELECT nick, t FROM gifts WHERE kind = 'first5' ORDER BY t").all() as { nick: string; t: number }[];
  return { from, given, left: Math.max(0, FIRST_N - given.length) };
}
export function first5Start(on: boolean) {
  kvSet("first5From", on ? String(Date.now()) : null);
}

// вызывается после подтверждения почты
export async function giftFirst5(userId: number) {
  const d = db();
  const from = Number(kvGet("first5From")) || 0;
  if (!from) return;
  const u = d.prepare("SELECT id, nick, email, created, confirmed, blocked, sub_until FROM users WHERE id = ?").get(userId) as
    | { id: number; nick: string; email: string; created: number; confirmed: number; blocked: number; sub_until: number }
    | undefined;
  if (!u || !u.confirmed || u.blocked || u.created < from || (u.sub_until || 0) >= LIFETIME) return;
  // одна транзакция: не больше FIRST_N и не дважды одному
  d.exec("BEGIN IMMEDIATE");
  let until = 0;
  try {
    const n = (d.prepare("SELECT COUNT(*) n FROM gifts WHERE kind = 'first5'").get() as { n: number }).n;
    const had = d.prepare("SELECT 1 FROM gifts WHERE kind = 'first5' AND user_id = ?").get(u.id);
    if (n >= FIRST_N || had) {
      d.exec("ROLLBACK");
      return;
    }
    until = addMonth(u.id);
    d.prepare("INSERT INTO gifts (kind, user_id, nick, t) VALUES ('first5', ?, ?, ?)").run(u.id, u.nick, Date.now());
    d.exec("COMMIT");
  } catch {
    d.exec("ROLLBACK");
    return;
  }
  logAction("Сайт (подарок)", `Месяц подписки в подарок — один из первых ${FIRST_N}: ${u.nick}`);
  const l = letterEmail({
    title: "Подарок: месяц платной подписки",
    nick: u.nick,
    text: `Вы — один из первых ${FIRST_N} зарегистрированных на сайте Паля Городенского, и в подарок получаете месяц платной подписки.\n\nВсё творчество открыто до ${fmtDate(until)}. Счётчик подписки — в вашем личном кабинете.`,
    button: "Открыть кабинет",
    url: `${SITE}/account/`,
  });
  await sendMail(u.email, "Подарок: месяц платной подписки", l.html, l.text).catch(() => false);
}

// ---------- рулетка ----------
// момент розыгрыша месяца: последний день, 21:00 по Москве
export function drawTime(y: number, m: number) {
  return Date.UTC(y, m + 1, 0, 21, 0) - MSK;
}
const monthKey = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, "0")}`;
function mskYM(t = Date.now()) {
  const d = new Date(t + MSK);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() };
}

// ники, которые не участвуют (автор, супруга, разработчик) — задаются в админке, на сайте не видны
export const getExclude = () => kvGet("rouletteExclude") || "";
function excluded(): Set<string> {
  const raw = getExclude();
  return new Set(
    raw
      .split(/[,\n]/)
      .map((x) => x.trim().toLowerCase())
      .filter(Boolean),
  );
}

export async function draw(key: string) {
  const d = db();
  if (d.prepare("SELECT 1 FROM gifts WHERE kind = 'roulette' AND month = ?").get(key)) return null;
  const ex = excluded();
  const people = (
    d.prepare("SELECT id, nick, email FROM users WHERE confirmed = 1 AND blocked = 0 AND sub_until < ?").all(LIFETIME) as { id: number; nick: string; email: string }[]
  ).filter((u) => !ex.has(u.nick.trim().toLowerCase()));
  const recent = new Set(
    (d.prepare("SELECT user_id FROM gifts WHERE kind = 'roulette' AND user_id IS NOT NULL AND t > ?").all(Date.now() - REDUCED_FOR) as { user_id: number }[]).map((r) => r.user_id),
  );
  // вес 2 у обычного участника, 1 — у недавнего победителя (шанс вдвое меньше)
  const weights = people.map((u) => (recent.has(u.id) ? 1 : 2));
  const total = weights.reduce((a, b) => a + b, 0);
  let win: (typeof people)[number] | null = null;
  if (total > 0) {
    let r = crypto.randomInt(total);
    for (let i = 0; i < people.length; i++) {
      r -= weights[i];
      if (r < 0) {
        win = people[i];
        break;
      }
    }
  }
  let until = 0;
  d.exec("BEGIN IMMEDIATE");
  try {
    if (d.prepare("SELECT 1 FROM gifts WHERE kind = 'roulette' AND month = ?").get(key)) {
      d.exec("ROLLBACK");
      return null;
    }
    if (win) until = addMonth(win.id);
    d.prepare("INSERT INTO gifts (kind, month, user_id, nick, t) VALUES ('roulette', ?, ?, ?, ?)").run(key, win?.id ?? null, win?.nick ?? null, Date.now());
    d.exec("COMMIT");
  } catch (e) {
    d.exec("ROLLBACK");
    throw e;
  }
  logAction("Розыгрыш подписок", win ? `Розыгрыш ${key}: победитель ${win.nick} (участников: ${people.length})` : `Розыгрыш ${key}: участников не было`);
  if (win) {
    const l = letterEmail({
      title: "Вы победили в розыгрыше платной подписки!",
      nick: win.nick,
      text: `Поздравляем! Вы победили в ежемесячном розыгрыше платной подписки на сайте Паля Городенского. Зайдите в свой аккаунт — счётчик до завершения платной подписки обновился.\n\nПодписка действует до ${fmtDate(until)}.`,
      button: "Открыть кабинет",
      url: `${SITE}/account/`,
    });
    await sendMail(win.email, "Вы победили в розыгрыше подписки!", l.html, l.text).catch(() => false);
  }
  return win?.nick ?? null;
}

// проверка раз в минуту: пора ли разыграть этот или (если сервер был выключен) прошлый месяц
export async function tick(now = Date.now()) {
  // рулетку включает автор в админке; разыгрываются только месяцы начиная с месяца включения
  const since = kvGet("rouletteSince");
  if (!since) return;
  const { y, m } = mskYM(now);
  const prev = m === 0 ? { y: y - 1, m: 11 } : { y, m: m - 1 };
  for (const x of [prev, { y, m }]) {
    const key = monthKey(x.y, x.m);
    if (key >= since && now >= drawTime(x.y, x.m)) await draw(key).catch((e) => console.error("Рулетка:", e));
  }
}
export function rouletteOn(on: boolean) {
  const { y, m } = mskYM();
  kvSet("rouletteSince", on ? monthKey(y, m) : null);
}

// для окошка на сайте: победитель последнего розыгрыша и когда следующий
export function rouletteInfo(now = Date.now()) {
  const d = db();
  const last = d
    .prepare("SELECT g.month, g.user_id, u.nick FROM gifts g LEFT JOIN users u ON u.id = g.user_id WHERE g.kind = 'roulette' ORDER BY g.month DESC LIMIT 1")
    .get() as { month: string; user_id: number | null; nick: string | null } | undefined;
  const { y, m } = mskYM(now);
  const next = now < drawTime(y, m) ? drawTime(y, m) : drawTime(m === 11 ? y + 1 : y, (m + 1) % 12);
  return { winner: last?.nick || null, month: last?.month || null, next, on: !!kvGet("rouletteSince") };
}

export function rouletteHistory(limit = 24) {
  return db().prepare("SELECT month, nick, t FROM gifts WHERE kind = 'roulette' ORDER BY month DESC LIMIT ?").all(limit) as { month: string; nick: string | null; t: number }[];
}

export function startTicker() {
  const g = globalThis as { __pgTickerStarted?: boolean };
  if (g.__pgTickerStarted) return; // один запуск на процесс
  g.__pgTickerStarted = true;
  const run = () => void tick().catch((e) => console.error("Рулетка:", e));
  setTimeout(run, 15000);
  setInterval(run, 60000).unref?.();
}
