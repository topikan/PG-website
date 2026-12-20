import "server-only";
import crypto from "node:crypto";
import { LIFETIME } from "@/data/payment";
import type { Work } from "@/data/works";
import { catalogServer } from "./catalog";
import { getDb } from "./db";
import { letterEmail, mailReady, sendMail, sentCount, SITE } from "./mail";
import { parseNotify } from "./users";

/*
  Уведомления на почту — на бесплатном тарифе почтового сервиса (100 писем в сутки, 3000 в месяц).
  Письма с кодами (регистрация, вход, пароль) уходят сразу и всегда. Уведомления встают в очередь
  и уходят, только пока за сутки отправлено меньше (лимит − запас под коды); остальное — на следующий день.
  Лимиты — в /etc/pg-site/mail.env: MAIL_DAY_LIMIT (по умолчанию 100), MAIL_MONTH_LIMIT (3000),
  MAIL_RESERVE (сколько писем в сутки беречь под коды, 30). На платном тарифе их просто увеличить.

  Что рассылается:
  1) Новые главы/эпизоды — тем, кто нажал «Следить за обновлениями проекта» у книги
     (и не выключил «Обновления книг, за которыми слежу» в кабинете). Одно письмо на книгу, даже если вышло несколько глав.
  2) Скоро закончится подписка — за 5 дней (если не выключено «Окончание подписки»).
  В каждом письме — «Отписаться от этих писем» (страница с кнопкой) и заголовок «отписаться в один клик» для почтовиков.
*/
const DAY = 86400000;
const REMIND_DAYS = 5;
const num = (v: string | undefined, d: number) => (v && /^\d+$/.test(v) ? Number(v) : d);
const DAY_LIMIT = () => num(process.env.MAIL_DAY_LIMIT, 100);
const MONTH_LIMIT = () => num(process.env.MAIL_MONTH_LIMIT, 3000);
const RESERVE = () => num(process.env.MAIL_RESERVE, 30);

function db() {
  const d = getDb();
  d.exec(`
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS mail_queue (
      id INTEGER PRIMARY KEY,
      dedupe TEXT NOT NULL UNIQUE,   -- одно и то же уведомление дважды не ставится
      user_id INTEGER NOT NULL,
      kind TEXT NOT NULL,            -- followed | subEnd
      subject TEXT NOT NULL,
      html TEXT NOT NULL,
      text TEXT NOT NULL,
      unsub TEXT NOT NULL,
      created INTEGER NOT NULL,
      sent INTEGER NOT NULL DEFAULT 0,
      tries INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS mail_queue_wait ON mail_queue(sent, id);
  `);
  return d;
}
const kvGet = (k: string) => (db().prepare("SELECT value FROM kv WHERE key = ?").get(k) as { value: string } | undefined)?.value ?? null;
const kvSet = (k: string, v: string) => db().prepare("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(k, v);

// ---------- отписка: подписанная ссылка (без входа в аккаунт) ----------
export type UnsubKind = "followed" | "subEnd";
function secret(): string {
  let s = kvGet("unsubSecret");
  if (!s) {
    s = crypto.randomBytes(32).toString("hex");
    kvSet("unsubSecret", s);
  }
  return s;
}
const sign = (uid: number, kind: string) => crypto.createHmac("sha256", secret()).update(`${uid}:${kind}`).digest("base64url").slice(0, 32);
export function unsubLink(uid: number, kind: UnsubKind, api = false) {
  const q = `u=${uid}&k=${kind}&t=${sign(uid, kind)}`;
  return api ? `${SITE}/api/unsubscribe/?${q}` : `${SITE}/unsubscribe/?${q}`;
}
export function checkUnsub(u: unknown, k: unknown, t: unknown): { uid: number; kind: UnsubKind } | null {
  const uid = typeof u === "string" && /^\d{1,12}$/.test(u) ? Number(u) : NaN;
  if (!Number.isFinite(uid) || (k !== "followed" && k !== "subEnd") || typeof t !== "string") return null;
  const good = sign(uid, k);
  if (t.length !== good.length || !crypto.timingSafeEqual(Buffer.from(t), Buffer.from(good))) return null;
  return { uid, kind: k };
}
export function doUnsub(uid: number, kind: UnsubKind): boolean {
  const u = getDb().prepare("SELECT notify FROM users WHERE id = ?").get(uid) as { notify: string } | undefined;
  if (!u) return false;
  const n = { ...parseNotify(u.notify), [kind]: false };
  getDb().prepare("UPDATE users SET notify = ? WHERE id = ?").run(JSON.stringify(n), uid);
  db().prepare("DELETE FROM mail_queue WHERE user_id = ? AND kind = ? AND sent = 0").run(uid, kind);
  return true;
}

// ---------- постановка в очередь ----------
type U = { id: number; email: string; nick: string; notify: string; sub_until: number };
function enqueue(u: U, kind: UnsubKind, dedupe: string, subject: string, title: string, text: string, button: string, url: string) {
  const unsub = unsubLink(u.id, kind);
  const foot =
    kind === "followed"
      ? "Вы получили это письмо, потому что следите за обновлениями этого проекта на сайте."
      : "Вы получили это письмо, потому что у вас оформлена платная подписка на сайте.";
  const l = letterEmail({ title, nick: u.nick, text, button, url, foot, unsub });
  db()
    .prepare("INSERT OR IGNORE INTO mail_queue (dedupe, user_id, kind, subject, html, text, unsub, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .run(dedupe, u.id, kind, subject, l.html, l.text, unsubLink(u.id, kind, true), Date.now());
}

// глава «вышла»: книга опубликована, глава не «Ещё не вышла» и в ней что-то есть (файл или текст)
const chapterOut = (w: Work, c: NonNullable<Work["chapters"]>[number]) => {
  if (w.draft || c.soon) return false;
  const files = (c as { files?: Record<string, unknown> }).files || {};
  return (c.formats || []).some((f) => !c.soonIn?.includes(f) && (f === "text" ? typeof c.text === "string" && c.text.trim().length > 0 : typeof files[f] === "string" && !!files[f]));
};

// раз в минуту: что вышло нового с прошлого раза — в очередь подписчикам книги
function checkChapters() {
  const now = new Set<string>();
  const byKey = new Map<string, { w: Work; title: string }>();
  for (const w of catalogServer()) {
    for (const c of w.chapters || []) {
      if (!chapterOut(w, c)) continue;
      const k = `${w.slug}/${c.slug}`;
      now.add(k);
      byKey.set(k, { w, title: [c.label, c.title].filter(Boolean).join(". ") || "Новая глава" });
    }
  }
  const prevRaw = kvGet("notifyOut");
  const nowRaw = JSON.stringify([...now].sort());
  if (prevRaw !== nowRaw) kvSet("notifyOut", nowRaw);
  if (prevRaw === null) return; // первый запуск: запоминаем, что уже вышло, никому не пишем
  let prev: Set<string>;
  try {
    prev = new Set(JSON.parse(prevRaw) as string[]);
  } catch {
    return;
  }
  const fresh = [...now].filter((k) => !prev.has(k));
  if (!fresh.length) return;
  // по книгам
  const perWork = new Map<string, { w: Work; titles: string[]; keys: string[] }>();
  for (const k of fresh) {
    const x = byKey.get(k)!;
    const g = perWork.get(x.w.slug) || { w: x.w, titles: [], keys: [] };
    g.titles.push(x.title);
    g.keys.push(k);
    perWork.set(x.w.slug, g);
  }
  const users = getDb().prepare(
    "SELECT u.id, u.email, u.nick, u.notify, u.sub_until FROM follows f JOIN users u ON u.id = f.user_id WHERE f.slug = ? AND u.confirmed = 1 AND u.blocked = 0",
  );
  for (const g of perWork.values()) {
    const name = `${g.w.title}${g.w.part ? ` (${g.w.part.toLowerCase()})` : ""}`;
    const list = g.titles.slice(0, 10).map((t) => `"${t}"`).join(", ") + (g.titles.length > 10 ? ` и ещё ${g.titles.length - 10}` : "");
    const many = g.titles.length > 1;
    for (const u of users.all(g.w.slug) as U[]) {
      if (!parseNotify(u.notify).followed) continue;
      enqueue(
        u,
        "followed",
        `ch:${u.id}:${g.keys.sort().join(",")}`,
        `Новое в "${name}"`,
        many ? "Вышли новые главы" : "Вышла новая глава",
        `В проекте "${name}" ${many ? "вышли" : "вышла"}: ${list}.\n\nСлушайте и читайте на сайте.`,
        "Открыть проект",
        `${SITE}/book/${g.w.slug}/`,
      );
    }
  }
}

// раз в минуту (по сути — раз в сутки на человека): подписка закончится через 5 дней
function checkSubEnd() {
  const now = Date.now();
  const rows = getDb()
    .prepare("SELECT id, email, nick, notify, sub_until FROM users WHERE confirmed = 1 AND blocked = 0 AND sub_until > ? AND sub_until <= ? AND sub_until < ?")
    .all(now, now + REMIND_DAYS * DAY, LIFETIME) as U[];
  for (const u of rows) {
    if (!parseNotify(u.notify).subEnd) continue;
    const d = new Date(u.sub_until + 3 * 3600000); // дата по Москве
    const date = `${String(d.getUTCDate()).padStart(2, "0")}.${String(d.getUTCMonth() + 1).padStart(2, "0")}.${String(d.getUTCFullYear()).slice(2)}`;
    enqueue(
      u,
      "subEnd",
      `sub:${u.id}:${u.sub_until}`,
      "Платная подписка скоро закончится",
      "Подписка скоро закончится",
      `Ваша платная подписка закончится ${date}.\n\nЧтобы и дальше слушать и читать всё целиком, продлите её на сайте.`,
      "Продлить подписку",
      `${SITE}/subscribe/`,
    );
  }
}

// сколько уведомлений можно отправить прямо сейчас, не трогая запас под коды
export function budget(): number {
  const c = sentCount();
  return Math.max(0, Math.min(DAY_LIMIT() - RESERVE() - c.day, MONTH_LIMIT() - RESERVE() * 10 - c.month));
}

async function sendQueued() {
  if (!mailReady()) return;
  const can = Math.min(budget(), 5); // не больше 5 писем за минуту — без всплесков
  if (!can) return;
  const rows = db().prepare("SELECT q.*, u.email, u.notify, u.confirmed, u.blocked FROM mail_queue q LEFT JOIN users u ON u.id = q.user_id WHERE q.sent = 0 AND q.tries < 5 ORDER BY q.id LIMIT ?").all(can) as {
    id: number;
    kind: UnsubKind;
    subject: string;
    html: string;
    text: string;
    unsub: string;
    email: string | null;
    notify: string | null;
    confirmed: number | null;
    blocked: number | null;
  }[];
  for (const r of rows) {
    // за время в очереди человек мог отписаться или удалить аккаунт — тогда не пишем
    if (!r.email || !r.confirmed || r.blocked || !parseNotify(r.notify || "{}")[r.kind]) {
      db().prepare("DELETE FROM mail_queue WHERE id = ?").run(r.id);
      continue;
    }
    const ok = await sendMail(r.email, r.subject, r.html, r.text, { "List-Unsubscribe": `<${r.unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" }).catch(() => false);
    db().prepare(ok ? "UPDATE mail_queue SET sent = ? WHERE id = ?" : "UPDATE mail_queue SET tries = tries + 1 WHERE id = ?").run(...(ok ? [Date.now(), r.id] : [r.id]));
  }
  // отправленные старше месяца — убираем
  db().prepare("DELETE FROM mail_queue WHERE sent > 0 AND sent < ?").run(Date.now() - 30 * DAY);
}

export function queueInfo() {
  const d = db();
  const waiting = (d.prepare("SELECT COUNT(*) AS n FROM mail_queue WHERE sent = 0 AND tries < 5").get() as { n: number }).n;
  return { waiting, ...sentCount(), dayLimit: DAY_LIMIT(), reserve: RESERVE() };
}

export async function notifyTick() {
  try {
    checkChapters();
    checkSubEnd();
  } catch (e) {
    console.error("Уведомления:", (e as Error).message);
  }
  await sendQueued().catch((e) => console.error("Уведомления (отправка):", (e as Error).message));
}

let started = false;
export function startNotify() {
  if (started) return;
  started = true;
  const run = () => void notifyTick();
  setTimeout(run, 20000);
  setInterval(run, 60000).unref?.();
}
