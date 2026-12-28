import "server-only";
import crypto from "node:crypto";
import { getDb } from "./db";
import { readKey } from "./content";
import { findWorkServer } from "./catalog";
import { cleanText, getComment } from "./comments";
import { SITE, sentCount } from "./mail";
import { banUser, commentAct, commentEdit, decidePayment, whoName } from "./moderation";
import { getUser } from "./users";
import { LIFETIME } from "@/data/payment";

/*
  Telegram-бот администраторов (автор и Алиса).
  Присылает: новые комментарии и жалобы (с кнопками «Скрыть / Изменить / Удалить / Бан»), новые оплаты
  (с кнопками «Подтвердить / Отклонить»), новые регистрации и сводку за сутки в 21:00 по Москве.
  Каждый привязывает свой Telegram из своей учётки админки — действия из бота записываются в журнал от его имени,
  а под сообщением у обоих появляется, кто и что сделал.

  Подключение (вкладка «Уведомления» админки): токен от @BotFather → «Сохранить» → «Привязать мой Telegram» → «Старт».
  Реле: если с сервера Telegram недоступен, запросы идут через Google Apps Script (бесплатно), адрес вставляется в админке.
  Если на сервере задан TELEGRAM_BOT_TOKEN — берётся он.
*/
function db() {
  const d = getDb();
  d.exec(`
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS tg_out (id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL, created INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, next INTEGER NOT NULL DEFAULT 0);
    CREATE TABLE IF NOT EXISTS tg_msgs (ref TEXT NOT NULL, chat_id INTEGER NOT NULL, message_id INTEGER NOT NULL, text TEXT NOT NULL, notes TEXT NOT NULL DEFAULT '', created INTEGER NOT NULL, PRIMARY KEY (ref, chat_id));
  `);
  const cols = (d.prepare("PRAGMA table_info(tg_out)").all() as { name: string }[]).map((c) => c.name);
  if (!cols.includes("ref")) d.exec("ALTER TABLE tg_out ADD COLUMN ref TEXT");
  return d;
}
const kvGet = (k: string) => (db().prepare("SELECT value FROM kv WHERE key = ?").get(k) as { value: string } | undefined)?.value ?? null;
const kvSet = (k: string, v: string) => db().prepare("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(k, v);
const kvDel = (k: string) => db().prepare("DELETE FROM kv WHERE key = ?").run(k);
const kvJson = <T,>(k: string): T | null => {
  try {
    return JSON.parse(kvGet(k) || "null") as T;
  } catch {
    return null;
  }
};

export const kv = { get: kvGet, set: kvSet, del: kvDel, json: kvJson };

export const TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/;
const RELAY_RE = /^https:\/\/script\.google\.com\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/;
const token = () => {
  const env = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  if (TOKEN_RE.test(env)) return env;
  const t = kvGet("tgToken");
  return t && TOKEN_RE.test(t) ? t : null;
};
const fromEnv = () => TOKEN_RE.test((process.env.TELEGRAM_BOT_TOKEN || "").trim());
const relay = () => {
  const test = process.env.TELEGRAM_RELAY_TEST; // только для проверок на машине разработчика
  if (test) return kvGet("tgRelay") ? test : null;
  const u = kvGet("tgRelay");
  return u && RELAY_RE.test(u) ? u : null;
};
function relaySecret() {
  let s = kvGet("tgRelaySecret");
  if (!s) {
    s = crypto.randomBytes(24).toString("hex");
    kvSet("tgRelaySecret", s);
  }
  return s;
}

export type TgRes<T> = { ok: boolean; result?: T; error?: string; code?: number };
async function call<T = unknown>(method: string, body: Record<string, unknown>, t = token(), timeoutMs = 20000): Promise<TgRes<T>> {
  if (!t) return { ok: false, error: "Бот не подключён" };
  const via = relay();
  try {
    const r = via
      ? await fetch(via, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ secret: relaySecret(), token: t, method, params: body }),
          redirect: "follow",
          signal: AbortSignal.timeout(timeoutMs + 15000),
        })
      : await fetch(`${process.env.TELEGRAM_API || "https://api.telegram.org"}/bot${t}/${method}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(timeoutMs),
        });
    const j = (await r.json().catch(() => null)) as { ok?: boolean; result?: T; description?: string; error_code?: number } | null;
    if (!j) return { ok: false, error: via ? "Реле ответило не JSON — проверьте, что скрипт опубликован с доступом \"Все\"" : `Ошибка ${r.status}` };
    return j.ok ? { ok: true, result: j.result } : { ok: false, error: j.description || `Ошибка ${r.status}`, code: j.error_code || r.status };
  } catch {
    return { ok: false, error: via ? "Не удалось связаться с реле Google" : "Не удалось связаться с Telegram (возможно, нужен обход через реле Google)" };
  }
}

export const tgCall = call;

// отправить файл. Через реле он идёт в base64 — нужен скрипт реле второй версии
export async function tgSendFile(chatId: number, name: string, data: Buffer, caption: string, t = token(), silent = false): Promise<{ ok: boolean; error?: string }> {
  if (!t) return { ok: false, error: "Бот не подключён" };
  const via = relay();
  if (data.length > (via ? 30 : 48) * 1024 * 1024) return { ok: false, error: "Файл слишком большой для Telegram" };
  try {
    let r: Response;
    if (via)
      r = await fetch(via, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ secret: relaySecret(), token: t, method: "sendDocument", params: { chat_id: chatId, caption, disable_notification: silent }, file: { name, b64: data.toString("base64") } }),
        redirect: "follow",
        signal: AbortSignal.timeout(300000),
      });
    else {
      const fd = new FormData();
      fd.append("chat_id", String(chatId));
      fd.append("caption", caption);
      fd.append("disable_notification", String(silent));
      fd.append("document", new Blob([new Uint8Array(data)], { type: "application/zip" }), name);
      r = await fetch(`${process.env.TELEGRAM_API || "https://api.telegram.org"}/bot${t}/sendDocument`, { method: "POST", body: fd, signal: AbortSignal.timeout(300000) });
    }
    const j = (await r.json().catch(() => null)) as { ok?: boolean; description?: string } | null;
    if (j?.ok) return { ok: true };
    if (via) return { ok: false, error: "реле Google не умеет передавать файлы — обновите его скрипт (админка, \"Уведомления\", \"Обход блокировок\")" };
    return { ok: false, error: j?.description || `Telegram не принял файл (${r.status})` };
  } catch {
    return { ok: false, error: via ? "нет связи с реле Google" : "нет связи с Telegram" };
  }
}

// ——— привязанные чаты: каждый — к учётке администратора ———
type Chat = { id: number; name: string; adminId?: number; role?: string; login?: string };
export const tgChats = (): Chat[] => {
  const v = kvJson<Chat[]>("tgChats");
  return Array.isArray(v) ? v.filter((c) => c && typeof c.id === "number") : [];
};
const saveChats = (l: Chat[]) => kvSet("tgChats", JSON.stringify(l.slice(0, 10)));
// подпись того, кто нажал кнопку: учётка админки должна существовать и сейчас
function chatAdmin(chatId: number): { by: string } | null {
  const c = tgChats().find((x) => x.id === chatId);
  if (!c?.adminId) return null;
  const a = getDb().prepare("SELECT login, role FROM admins WHERE id = ?").get(c.adminId) as { login: string; role: string } | undefined;
  return a ? { by: whoName(a.role, a.login) } : null;
}

// личное сообщение администратору (код для входа) — мимо очереди и только в его собственные чаты
export const tgAdminLinked = (adminId: number) => !!token() && tgChats().some((c) => c.adminId === adminId);
export async function tgAdminSend(adminId: number, text: string): Promise<boolean> {
  const l = tgChats().filter((c) => c.adminId === adminId);
  const r = await Promise.all(l.map((c) => call("sendMessage", { chat_id: c.id, text })));
  return r.some((x) => x.ok);
}
// у кого включён вход с кодом — их чаты нельзя отвязать случайно, иначе код будет некуда прислать
function needsChat(ids: number[]): boolean {
  const d = getDb();
  if (!d.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'admin_2fa'").get()) return false;
  return ids.some((id) => !!d.prepare("SELECT 1 FROM admin_2fa WHERE admin_id = ?").get(id));
}
export const TG_LOCKED = "Сначала выключите вход с кодом: иначе код будет некуда прислать";
export const tgInUse = () => needsChat(tgChats().flatMap((c) => c.adminId ?? []));
export function tgChatInUse(id: unknown) {
  const l = tgChats();
  const a = l.find((c) => c.id === id)?.adminId;
  return !!a && l.filter((c) => c.adminId === a).length === 1 && needsChat([a]);
}

// ——— админка ———
export function tgInfo() {
  return {
    bot: kvGet("tgBotName"),
    fromEnv: fromEnv(),
    hasToken: !!token(),
    chats: tgChats().map((c) => ({ id: c.id, name: c.name, who: c.adminId ? (chatAdmin(c.id)?.by ?? null) : null })),
    queue: (db().prepare("SELECT COUNT(*) AS n FROM tg_out").get() as { n: number }).n,
    relay: kvGet("tgRelay"),
    relayScript: relayScript(),
  };
}

export async function tgSetToken(raw: unknown): Promise<{ ok: boolean; error?: string }> {
  const t = typeof raw === "string" ? raw.trim() : "";
  if (!TOKEN_RE.test(t)) return { ok: false, error: "Это не похоже на токен бота. Он выглядит так: 1234567890:ABC…" };
  const me = await call<{ username?: string }>("getMe", {}, t);
  if (!me.ok) return { ok: false, error: me.code === 401 ? "Telegram не принял токен — проверьте, что скопирован целиком" : me.error };
  if (kvGet("tgBotToken4") !== t.slice(-4) && tgInUse()) return { ok: false, error: TG_LOCKED };
  kvSet("tgToken", t);
  kvSet("tgBotName", me.result?.username || "");
  kvDel("tgOffset");
  if (kvGet("tgBotToken4") !== t.slice(-4)) {
    saveChats([]); // новый бот — старые чаты к нему не привязаны
    kvSet("tgBotToken4", t.slice(-4));
  }
  void call("deleteWebhook", {}).catch(() => {});
  return { ok: true };
}

export function tgForget() {
  for (const k of ["tgToken", "tgBotName", "tgOffset", "tgLink", "tgChats", "tgBotToken4"]) kvDel(k);
  db().exec("DELETE FROM tg_out; DELETE FROM tg_msgs;");
}

export async function tgSetRelay(raw: unknown): Promise<{ ok: boolean; error?: string }> {
  const u = typeof raw === "string" ? raw.trim() : "";
  if (!u) {
    kvDel("tgRelay");
    return { ok: true };
  }
  if (!RELAY_RE.test(u)) return { ok: false, error: "Адрес должен быть вида https://script.google.com/macros/s/…/exec" };
  const prev = kvGet("tgRelay");
  kvSet("tgRelay", u);
  if (token()) {
    const me = await call<{ username?: string }>("getMe", {});
    if (!me.ok) {
      if (prev) kvSet("tgRelay", prev);
      else kvDel("tgRelay");
      return { ok: false, error: `Реле не работает: ${me.error}` };
    }
  }
  return { ok: true };
}

type Link = { code: string; until: number; adminId: number; role: string; login: string };
function links(): Link[] {
  const v = kvJson<Link[] | Link>("tgLink");
  const l = Array.isArray(v) ? v : v ? [v] : [];
  return l.filter((x) => x && typeof x.code === "string" && x.until > Date.now());
}

// одноразовый код привязки на 15 минут: ссылка t.me/<бот>?start=<код>; запоминаем, чья это учётка
export async function tgLinkCode(admin: { id: number; role: string; login: string }): Promise<{ ok: boolean; url?: string; error?: string }> {
  if (!token()) return { ok: false, error: "Сначала сохраните токен бота" };
  let bot = kvGet("tgBotName");
  if (!bot) {
    const me = await call<{ username?: string }>("getMe", {});
    if (!me.ok) return { ok: false, error: me.error };
    bot = me.result?.username || "";
    kvSet("tgBotName", bot);
  }
  const code = crypto.randomBytes(12).toString("hex");
  // несколько ссылок могут ждать одновременно (автор и Алиса привязывают в одно время) — каждая 15 минут
  const list = links();
  list.push({ code, until: Date.now() + 15 * 60000, adminId: admin.id, role: admin.role, login: admin.login });
  kvSet("tgLink", JSON.stringify(list.slice(-10)));
  return { ok: true, url: `https://t.me/${bot}?start=${code}` };
}

export function tgUnlink(id: unknown) {
  if (typeof id !== "number") return;
  saveChats(tgChats().filter((c) => c.id !== id));
  db().prepare("DELETE FROM tg_msgs WHERE chat_id = ?").run(id);
}

export async function tgTest(): Promise<{ ok: boolean; error?: string }> {
  const chats = tgChats();
  if (!chats.length) return { ok: false, error: "Нет привязанных чатов" };
  for (const c of chats) {
    const r = await call("sendMessage", { chat_id: c.id, text: "Проверка: бот сайта gorodensky.net работает. Сюда будут приходить комментарии, жалобы, оплаты и регистрации." });
    if (!r.ok) return { ok: false, error: r.error };
  }
  return { ok: true };
}

// ——— исходящие сообщения: очередь, чтобы ничего не потерять при сбоях связи ———
type Btn = { text: string; callback_data?: string; url?: string };
function enqueue(text: string, ref: string | null) {
  if (!token() || !tgChats().length) return;
  db().prepare("INSERT INTO tg_out (text, created, ref) VALUES (?, ?, ?)").run(text, Date.now(), ref);
  void flush().catch(() => {});
}

function place(slug: string): { name: string; url: string } {
  if (slug === "thanks-patrons") return { name: "благодарностям (платные подписчики)", url: "/thanks/" };
  if (slug.startsWith("thanks-")) {
    const t = readKey("thanks") as { helpers?: { id?: string; name?: string }[] } | null;
    const h = t?.helpers?.find((x) => x && `thanks-${x.id}` === slug);
    return { name: `благодарности "${h?.name || "…"}"`, url: `/thanks/${slug.slice(7)}/` };
  }
  if (slug.startsWith("news-")) {
    const n = readKey("news");
    const p = Array.isArray(n) ? (n as { id?: string; title?: string }[]).find((x) => `news-${x.id}` === slug) : undefined;
    return { name: `новости "${p?.title || "…"}"`, url: `/news/${slug.slice(5)}/` };
  }
  const w = findWorkServer(slug);
  return { name: w ? `"${w.title}${w.part ? ` (${w.part.toLowerCase()})` : ""}"` : slug, url: `/book/${slug}/#comments` };
}
const cut = (t: string, n: number) => (t.length > n ? t.slice(0, n) + "…" : t);

export function tgComment(c: { id: string; slug: string; nick: string; text: string; reply: boolean }) {
  const p = place(c.slug);
  enqueue(`💬 ${c.nick} ${c.reply ? "ответил(а) в комментариях" : "оставил(а) комментарий"} к ${p.name}:\n\n${cut(c.text, 1500)}\n\n${SITE}${p.url}`, `c:${c.id}`);
}

export function tgReport(commentId: string, reporter: string) {
  const c = getComment(commentId);
  if (!c) return;
  const n = (getDb().prepare("SELECT COUNT(*) AS n FROM comment_reports WHERE comment_id = ?").get(commentId) as { n: number }).n;
  const author = c.user_id ? getUser(c.user_id)?.nick || "Удалённый пользователь" : "Паль Городенский";
  const p = place(c.slug);
  // ref с префиксом r: — отдельное сообщение, кнопки те же, что у комментария
  enqueue(`⚠️ Жалоба от ${reporter} (всего жалоб: ${n}) на комментарий ${author} к ${p.name}:\n\n${cut(c.text, 1500)}\n\n${SITE}${p.url}`, `r:${commentId}:${n}`);
}

const METHOD: Record<string, string> = { card: "карта Альфа-Банка", yoomoney: "ЮMoney", tg: "Tribute" };
export function tgPayment(p: { id: string; nick: string; amount: number; cur: string; months: number; method: string; sender: string; note: string | null; receipt: boolean }) {
  enqueue(
    `💳 Новая оплата на проверку: ${p.amount}${p.cur === "USD" ? " $" : " ₽"} за ${p.months === 12 ? "год" : "месяц"}\nОт: ${p.nick}\nСпособ: ${METHOD[p.method] || p.method}\nОткуда платили: ${p.sender}${p.note ? `\nКомментарий: ${p.note}` : ""}\n${p.receipt ? "Чек приложен — посмотреть в админке" : "Без чека"}: ${SITE}/admin/#payments`,
    `p:${p.id}`,
  );
}

export function tgRegistered(nick: string) {
  enqueue(`👤 Новый пользователь: ${nick}`, null);
}

// ——— кнопки ———
function keyboard(ref: string): Btn[][] {
  const [kind, id] = ref.split(":");
  if (kind === "c" || kind === "r") {
    const c = getComment(id);
    if (!c || c.deleted) return [];
    const reports = (getDb().prepare("SELECT COUNT(*) AS n FROM comment_reports WHERE comment_id = ?").get(id) as { n: number }).n;
    const rows: Btn[][] = [
      [
        c.hidden ? { text: "👁 Опубликовать", callback_data: `c|${id}|show` } : { text: "🙈 Скрыть", callback_data: `c|${id}|hide` },
        { text: "✏️ Изменить", callback_data: `c|${id}|edit` },
        { text: "🗑 Удалить", callback_data: `c|${id}|del` },
      ],
    ];
    const row2: Btn[] = [];
    if (c.user_id && getUser(c.user_id)) row2.push({ text: "⛔ Бан…", callback_data: `c|${id}|ban` });
    if (reports > 0) row2.push({ text: `✔ Снять жалобы (${reports})`, callback_data: `c|${id}|dismiss` });
    if (row2.length) rows.push(row2);
    return rows;
  }
  if (kind === "p") {
    const p = getDb().prepare("SELECT status FROM payments WHERE id = ?").get(id) as { status: string } | undefined;
    if (!p || p.status !== "pending") return [];
    return [[{ text: "✅ Подтвердить", callback_data: `p|${id}|ok` }, { text: "❌ Отклонить", callback_data: `p|${id}|no` }]];
  }
  return [];
}
const banKeyboard = (id: string): Btn[][] => [
  [
    { text: "Неделя", callback_data: `c|${id}|b:week` },
    { text: "Месяц", callback_data: `c|${id}|b:month` },
    { text: "Год", callback_data: `c|${id}|b:year` },
  ],
  [
    { text: "До даты…", callback_data: `c|${id}|b:date` },
    { text: "Пожизненно", callback_data: `c|${id}|b:life` },
  ],
  [{ text: "← Назад", callback_data: `c|${id}|back` }],
];
const delKeyboard = (id: string): Btn[][] => [[{ text: "Да, удалить", callback_data: `c|${id}|del!` }, { text: "Нет, не удалять", callback_data: `c|${id}|back` }]];

let flushing = false;
async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    const d = db();
    d.prepare("DELETE FROM tg_out WHERE created < ?").run(Date.now() - 24 * 3600000);
    d.prepare("DELETE FROM tg_msgs WHERE created < ?").run(Date.now() - 60 * 86400000);
    const rows = d.prepare("SELECT id, text, tries, ref FROM tg_out WHERE next <= ? ORDER BY id LIMIT 20").all(Date.now()) as { id: number; text: string; tries: number; ref: string | null }[];
    const chats = tgChats();
    if (!chats.length) return;
    for (const r of rows) {
      // забираем сообщение себе: сайт может отправлять из нескольких мест сразу — без этого оно уходило дважды
      const claim = d.prepare("UPDATE tg_out SET next = ? WHERE id = ? AND next <= ?").run(Date.now() + 2 * 60000, r.id, Date.now());
      if (!claim.changes) continue;
      let ok = true;
      for (const c of chats) {
        if (r.ref && d.prepare("SELECT 1 FROM tg_msgs WHERE ref = ? AND chat_id = ?").get(r.ref, c.id)) continue; // уже ушло в этот чат
        const kb = r.ref ? keyboard(r.ref) : [];
        const s = await call<{ message_id: number }>("sendMessage", { chat_id: c.id, text: r.text, disable_web_page_preview: true, ...(kb.length ? { reply_markup: { inline_keyboard: kb } } : {}) });
        if (s.ok && r.ref && s.result) d.prepare("INSERT OR REPLACE INTO tg_msgs (ref, chat_id, message_id, text, created) VALUES (?, ?, ?, ?, ?)").run(r.ref, c.id, s.result.message_id, r.text, Date.now());
        if (!s.ok) {
          // бота заблокировали / чат удалён — отвязываем этот чат
          if (s.code === 403 || (s.code === 400 && /chat not found/i.test(s.error || ""))) tgUnlink(c.id);
          else ok = false;
        }
      }
      if (ok) d.prepare("DELETE FROM tg_out WHERE id = ?").run(r.id);
      else {
        d.prepare("UPDATE tg_out SET tries = tries + 1, next = ? WHERE id = ?").run(Date.now() + Math.min(60, 2 ** r.tries) * 60000, r.id);
        break;
      }
    }
  } finally {
    flushing = false;
  }
}

// обновить сообщение во всех чатах: добавить строку «кто что сделал» и новые кнопки
const time = () => new Date().toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Moscow" });
async function refresh(ref: string, note: string | null) {
  const d = db();
  const msgs = d.prepare("SELECT ref, chat_id, message_id, text, notes FROM tg_msgs WHERE ref = ? OR ref LIKE ?").all(ref, `${ref}:%`) as {
    ref: string;
    chat_id: number;
    message_id: number;
    text: string;
    notes: string;
  }[];
  for (const m of msgs) {
    const notes = note ? (m.notes ? `${m.notes}\n${note}` : note) : m.notes;
    if (note) d.prepare("UPDATE tg_msgs SET notes = ? WHERE ref = ? AND chat_id = ?").run(notes, m.ref, m.chat_id);
    await call("editMessageText", {
      chat_id: m.chat_id,
      message_id: m.message_id,
      text: cut(notes ? `${m.text}\n\n${notes}` : m.text, 4000),
      disable_web_page_preview: true,
      reply_markup: { inline_keyboard: keyboard(m.ref) },
    });
  }
}
function refreshLater(ref: string, note: string | null) {
  if (!token()) return;
  void refresh(ref, note).catch(() => {});
}

// действия, сделанные на сайте, тоже видны в Telegram
const ACT_NOTE: Record<string, string> = { hide: "🙈 Скрыт", unhide: "👁 Опубликован", dismiss: "✔ Жалобы сняты", delete: "🗑 Удалён", edit: "✏️ Изменён и опубликован" };
export function tgCommentStatus(id: string, action: string, by: string, where = "") {
  const note = `${ACT_NOTE[action] || action} — ${by}${where ? ` (${where})` : ""}, ${time()}`;
  refreshLater(`c:${id}`, note);
  refreshLater(`r:${id}`, note);
}
export function tgResolved(ref: string, note: string) {
  refreshLater(ref, `${note}, ${time()}`);
}
function banNote(userId: number, what: string, by: string) {
  return `⛔ ${getUser(userId)?.nick || ""} забанен(а) ${what} — ${by}, ${time()}`;
}

// ——— ответы администратора: кнопки и текст ———
type Wait = { kind: "edit" | "bandate" | "reject"; id: string; until: number };
const waits = new Map<number, Wait>();

type Cb = { id: string; data?: string; message?: { chat: { id: number }; message_id: number } };
async function onCallback(q: Cb) {
  const chatId = q.message?.chat.id;
  const answer = (text: string, alert = false) => call("answerCallbackQuery", { callback_query_id: q.id, text, show_alert: alert });
  if (!chatId || !q.data) return answer("");
  const adm = chatAdmin(chatId);
  if (!adm) return answer("Этот чат не привязан к учётке админки. Привяжите его заново во вкладке \"Уведомления\".", true);
  const [kind, id, op] = q.data.split("|");
  if (kind === "c" && id) {
    const show = async (kb: Btn[][]) => {
      if (q.message) await call("editMessageReplyMarkup", { chat_id: chatId, message_id: q.message.message_id, reply_markup: { inline_keyboard: kb } });
    };
    const msgRef = q.message ? ((db().prepare("SELECT ref FROM tg_msgs WHERE chat_id = ? AND message_id = ?").get(chatId, q.message.message_id) as { ref: string } | undefined)?.ref ?? `c:${id}`) : `c:${id}`;
    if (op === "back") {
      await show(keyboard(msgRef));
      return answer("");
    }
    if (op === "del") {
      await show(delKeyboard(id));
      return answer("Точно удалить?");
    }
    if (op === "ban") {
      await show(banKeyboard(id));
      return answer("На какой срок?");
    }
    if (op === "edit") {
      const c = getComment(id);
      if (!c || c.deleted) return answer("Комментарий уже удалён", true);
      waits.set(chatId, { kind: "edit", id, until: Date.now() + 10 * 60000 });
      await call("sendMessage", { chat_id: chatId, text: `Пришлите исправленный текст ответом на это сообщение (в течение 10 минут). Сейчас:\n\n${c.text}`, reply_markup: { force_reply: true } });
      return answer("Жду новый текст");
    }
    const act = op === "hide" ? "hide" : op === "show" ? "unhide" : op === "dismiss" ? "dismiss" : op === "del!" ? "delete" : null;
    if (act) {
      const r = commentAct(id, act, adm.by);
      if (!r.ok) {
        await refresh(`c:${id}`, null);
        await refresh(`r:${id}`, null);
        return answer(r.error, true);
      }
      tgCommentStatus(id, act, adm.by);
      return answer("Готово");
    }
    if (op?.startsWith("b:")) {
      const term = op.slice(2);
      const c = getComment(id);
      if (!c || !c.user_id) return answer("Автор комментария не найден", true);
      if (term === "date") {
        waits.set(chatId, { kind: "bandate", id, until: Date.now() + 10 * 60000 });
        await call("sendMessage", { chat_id: chatId, text: "До какого дня бан? Пришлите дату ответом, например 31.01.2027 (снимется в 00:00 по Москве в этот день).", reply_markup: { force_reply: true } });
        return answer("Жду дату");
      }
      const r = banUser(c.user_id, term, null, `Комментарий: "${cut(c.text, 200)}"`, adm.by);
      if (!r.ok) return answer(r.error, true);
      const note = banNote(c.user_id, r.what || "", adm.by);
      refreshLater(`c:${id}`, note);
      refreshLater(`r:${id}`, note);
      return answer("Забанен(а)");
    }
    return answer("");
  }
  if (kind === "p" && id) {
    if (op === "ok") {
      const r = decidePayment(id, true, null, adm.by);
      if (!r.ok) {
        await refresh(`p:${id}`, null);
        return answer(r.error, true);
      }
      tgResolved(`p:${id}`, `✅ Подтверждено — ${adm.by}`);
      return answer("Подписка продлена");
    }
    if (op === "no") {
      waits.set(chatId, { kind: "reject", id, until: Date.now() + 10 * 60000 });
      await call("sendMessage", {
        chat_id: chatId,
        text: "Почему отклоняете? Пришлите причину ответом на это сообщение — человек увидит её в кабинете. Или нажмите кнопку.",
        reply_markup: { inline_keyboard: [[{ text: "Отклонить без причины", callback_data: `p|${id}|no!` }]] },
      });
      return answer("Жду причину");
    }
    if (op === "no!") {
      waits.delete(chatId);
      const r = decidePayment(id, false, "", adm.by);
      if (!r.ok) return answer(r.error, true);
      tgResolved(`p:${id}`, `❌ Отклонено — ${adm.by}`);
      return answer("Отклонено");
    }
  }
  return answer("");
}

async function onText(chatId: number, text: string) {
  const w = waits.get(chatId);
  if (!w || w.until < Date.now()) {
    waits.delete(chatId);
    return;
  }
  const adm = chatAdmin(chatId);
  if (!adm) return;
  const say = (t: string) => call("sendMessage", { chat_id: chatId, text: t });
  if (w.kind === "edit") {
    const t = cleanText(text);
    if (!t) return say("Текст пустой или длиннее 2000 символов — пришлите ещё раз.");
    waits.delete(chatId);
    const r = commentEdit(w.id, t, adm.by);
    if (!r.ok) return say(r.error);
    tgCommentStatus(w.id, "edit", adm.by);
    return say("Готово: комментарий изменён и опубликован.");
  }
  if (w.kind === "bandate") {
    const m = text.trim().match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
    if (!m) return say("Не понял дату. Пришлите в виде 31.01.2027.");
    const iso = `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
    const c = getComment(w.id);
    if (!c?.user_id) {
      waits.delete(chatId);
      return say("Автор комментария не найден.");
    }
    const r = banUser(c.user_id, "date", iso, `Комментарий: "${cut(c.text, 200)}"`, adm.by);
    if (!r.ok) return say(r.error);
    waits.delete(chatId);
    const note = banNote(c.user_id, r.what || "", adm.by);
    refreshLater(`c:${w.id}`, note);
    refreshLater(`r:${w.id}`, note);
    return say(`Готово: бан ${r.what}.`);
  }
  if (w.kind === "reject") {
    waits.delete(chatId);
    const reason = text.trim().slice(0, 300);
    const r = decidePayment(w.id, false, reason, adm.by);
    if (!r.ok) return say(r.error);
    tgResolved(`p:${w.id}`, `❌ Отклонено — ${adm.by}: "${reason}"`);
    return say("Готово: оплата отклонена.");
  }
}

// ——— входящие: долгий опрос getUpdates (вебхук не нужен — сайт сам спрашивает Telegram) ———
type Upd = {
  update_id: number;
  message?: { text?: string; chat?: { id: number; type?: string; first_name?: string; last_name?: string; username?: string } };
  callback_query?: Cb;
};
async function poll() {
  const pending = links();
  const linking = pending.length > 0;
  if (!tgChats().length && !linking) return false; // слушать некого
  const offset = Number(kvGet("tgOffset") || 0);
  const r = await call<Upd[]>("getUpdates", { offset, timeout: 20, allowed_updates: ["message", "callback_query"] }, token(), 30000);
  if (!r.ok || !r.result) return false;
  for (const u of r.result) {
    kvSet("tgOffset", String(u.update_id + 1));
    try {
      if (u.callback_query) {
        await onCallback(u.callback_query);
        continue;
      }
      const m = u.message;
      const chat = m?.chat;
      if (!chat || typeof m?.text !== "string" || chat.type !== "private") continue;
      if (m.text.startsWith("/start")) {
        const code = m.text.trim().replace(/^\/start(@\w+)?\s*/, "");
        const h = (x: string) => crypto.createHash("sha256").update(x).digest();
        const link = code ? pending.find((l) => crypto.timingSafeEqual(h(code), h(l.code))) : undefined;
        if (link) {
          const name = [chat.first_name, chat.last_name].filter(Boolean).join(" ") || (chat.username ? `@${chat.username}` : String(chat.id));
          const list = tgChats().filter((c) => c.id !== chat.id);
          list.push({ id: chat.id, name, adminId: link.adminId, role: link.role, login: link.login });
          saveChats(list);
          kvSet("tgLink", JSON.stringify(pending.filter((l) => l.code !== link.code)));
          await call("sendMessage", {
            chat_id: chat.id,
            text: `Готово! Чат привязан к учётке ${whoName(link.role, link.login)}. Сюда будут приходить комментарии, жалобы, оплаты, регистрации и сводка за день.`,
          });
        } else if (!tgChats().some((c) => c.id === chat.id)) {
          await call("sendMessage", {
            chat_id: chat.id,
            text: "Этот бот — для администраторов сайта gorodensky.net. Чтобы привязать Telegram: войдите в админку под своей учёткой → вкладка \"Уведомления\" → \"Привязать мой Telegram\" и откройте ссылку оттуда (она действует 15 минут). Если открыли бота не по ссылке — нажмите кнопку в админке ещё раз.",
          });
        }
        continue;
      }
      if (tgChats().some((c) => c.id === chat.id)) await onText(chat.id, m.text);
    } catch {
      // одно сломанное обновление не должно останавливать бота
    }
  }
  return true;
}

// ——— сводка за сутки (21:00 по Москве) ———
export function summaryText() {
  const since = Date.now() - 24 * 3600000;
  const d = getDb();
  const n = (sql: string, ...a: number[]) => (d.prepare(sql).get(...a) as { n: number }).n;
  const friends = n("SELECT COUNT(*) AS n FROM users WHERE confirmed = 1 AND blocked = 0 AND sub_until >= ?", LIFETIME);
  const regs = n("SELECT COUNT(*) AS n FROM users WHERE created >= ? AND confirmed = 1", since);
  const users = n("SELECT COUNT(*) AS n FROM users WHERE confirmed = 1 AND blocked = 0");
  // платные — без подписки "навсегда" (подарок, не оплата), как в счётчике на сайте
  const subs = n("SELECT COUNT(*) AS n FROM users WHERE confirmed = 1 AND blocked = 0 AND sub_until > ? AND sub_until < ?", Date.now(), LIFETIME);
  const pays = n("SELECT COUNT(*) AS n FROM payments WHERE created >= ?", since);
  const payOk = n("SELECT COUNT(*) AS n FROM payments WHERE decided >= ? AND status = 'ok'", since);
  const pending = n("SELECT COUNT(*) AS n FROM payments WHERE status = 'pending'");
  const cmts = n("SELECT COUNT(*) AS n FROM comments WHERE created >= ? AND author = 0", since);
  const reports = n("SELECT COUNT(DISTINCT r.comment_id) AS n FROM comment_reports r JOIN comments c ON c.id = r.comment_id WHERE c.hidden = 0 AND c.deleted = 0");
  const mail = sentCount();
  return [
    `📊 Сводка за сутки (${new Date().toLocaleDateString("ru-RU", { timeZone: "Europe/Moscow" })})`,
    `Зарегистрированных пользователей: ${users}, платных подписчиков: ${subs}, друзей (бессрочная платная подписка): ${friends}`,
    `Новых за сутки: ${regs}`,
    `Заявок на оплату: ${pays}, подтверждено: ${payOk}${pending ? `, ждут проверки: ${pending}` : ""}`,
    `Комментариев: ${cmts}${reports ? `, с жалобами: ${reports}` : ""}`,
    `Писем отправлено сегодня: ${mail.day}, за месяц: ${mail.month}`,
    `${SITE}/admin/`,
  ].join("\n");
}
function checkSummary() {
  const now = new Date(Date.now() + 3 * 3600000); // московское время
  if (now.getUTCHours() < 21) return;
  const day = now.toISOString().slice(0, 10);
  // атомарно: сводка за день — одна, даже если проверка идёт из двух мест
  const r = db().prepare("INSERT INTO kv (key, value) VALUES ('tgSummaryDay', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value WHERE kv.value != excluded.value").run(day);
  if (!r.changes) return;
  enqueue(summaryText(), null);
}
export function tgSummaryNow() {
  enqueue(summaryText(), null);
}

export function startTelegram() {
  // один запуск на весь процесс (модуль может загружаться дважды — общий флаг в globalThis)
  const g = globalThis as { __pgTgStarted?: boolean };
  if (g.__pgTgStarted) return;
  g.__pgTgStarted = true;
  setInterval(() => {
    void flush().catch(() => {});
    try {
      if (token()) checkSummary();
    } catch {}
  }, 5000).unref?.();
  // опрос входящих: долгий запрос (до 20 с), после пустого/неудачного — пауза
  const loop = async () => {
    let busy = false;
    try {
      busy = !!token() && (await poll());
    } catch {}
    setTimeout(loop, busy ? 300 : 5000).unref?.();
  };
  void loop();
}

// ——— реле: скрипт для Google Apps Script ———
function relayScript() {
  return `// Реле Telegram для сайта gorodensky.net (версия 2: умеет передавать файлы)
const SECRET = "${relaySecret()}";

function doPost(e) {
  var d;
  try {
    d = JSON.parse(e.postData.contents);
  } catch (x) {
    return out({ ok: false, description: "bad json" });
  }
  if (!d || d.secret !== SECRET) return out({ ok: false, description: "forbidden" });
  if (!/^[A-Za-z]{3,40}$/.test(d.method) || !/^\\d{5,15}:[A-Za-z0-9_-]{30,60}$/.test(d.token)) return out({ ok: false, description: "bad request" });
  var req = { method: "post", muteHttpExceptions: true };
  if (d.file && d.file.b64) {
    // файл: отправляем как форму с вложением
    var form = {};
    for (var k in d.params || {}) form[k] = String(d.params[k]);
    form.document = Utilities.newBlob(Utilities.base64Decode(d.file.b64), "application/zip", d.file.name || "file.zip");
    req.payload = form;
  } else {
    req.contentType = "application/json";
    req.payload = JSON.stringify(d.params || {});
  }
  var r = UrlFetchApp.fetch("https://api.telegram.org/bot" + d.token + "/" + d.method, req);
  return ContentService.createTextOutput(r.getContentText()).setMimeType(ContentService.MimeType.JSON);
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

// Запустите один раз вручную (кнопка "Выполнить"), чтобы Google спросил разрешение на внешние запросы
function test() {
  Logger.log(UrlFetchApp.fetch("https://api.telegram.org").getResponseCode());
}
`;
}
