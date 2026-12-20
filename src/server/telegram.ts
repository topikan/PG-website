import "server-only";
import crypto from "node:crypto";
import { getDb } from "./db";
import { readKey } from "./content";
import { findWorkServer } from "./catalog";
import { SITE } from "./mail";

/*
  Telegram-бот: присылает Павлу (и всем, кто привязан в админке) сообщение о каждом новом комментарии.
  Как подключить (один раз, во вкладке «Telegram» админки):
  1) В Telegram у @BotFather: /newbot → имя → получаете токен бота.
  2) Вставляете токен в админке → «Сохранить». Токен хранится только на сервере, на страницу он не возвращается.
  3) Жмёте «Привязать мой Telegram» → открывается бот → «Старт». Через несколько секунд чат появится в списке.
  Если на сервере задан TELEGRAM_BOT_TOKEN — берётся он, поле в админке не нужно.
  Сообщения стоят в очереди: если Telegram недоступен, отправим позже (до суток).
*/
function db() {
  const d = getDb();
  d.exec(`
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS tg_out (id INTEGER PRIMARY KEY AUTOINCREMENT, text TEXT NOT NULL, created INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0, next INTEGER NOT NULL DEFAULT 0);
  `);
  return d;
}
const kvGet = (k: string) => (db().prepare("SELECT value FROM kv WHERE key = ?").get(k) as { value: string } | undefined)?.value ?? null;
const kvSet = (k: string, v: string) => db().prepare("INSERT INTO kv (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(k, v);
const kvDel = (k: string) => db().prepare("DELETE FROM kv WHERE key = ?").run(k);

const TOKEN_RE = /^\d{5,15}:[A-Za-z0-9_-]{30,60}$/;
const token = () => {
  const env = (process.env.TELEGRAM_BOT_TOKEN || "").trim();
  if (TOKEN_RE.test(env)) return env;
  const t = kvGet("tgToken");
  return t && TOKEN_RE.test(t) ? t : null;
};
const fromEnv = () => TOKEN_RE.test((process.env.TELEGRAM_BOT_TOKEN || "").trim());

async function call<T = unknown>(method: string, body: Record<string, unknown>, t = token(), timeoutMs = 15000): Promise<{ ok: boolean; result?: T; error?: string; code?: number }> {
  if (!t) return { ok: false, error: "Бот не подключён" };
  try {
    const r = await fetch(`${process.env.TELEGRAM_API || "https://api.telegram.org"}/bot${t}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const j = (await r.json().catch(() => ({}))) as { ok?: boolean; result?: T; description?: string; error_code?: number };
    return j.ok ? { ok: true, result: j.result } : { ok: false, error: j.description || `Ошибка ${r.status}`, code: j.error_code || r.status };
  } catch {
    return { ok: false, error: "Не удалось связаться с Telegram" };
  }
}

type Chat = { id: number; name: string };
export const tgChats = (): Chat[] => {
  try {
    const v = JSON.parse(kvGet("tgChats") || "[]");
    return Array.isArray(v) ? v.filter((c) => c && typeof c.id === "number") : [];
  } catch {
    return [];
  }
};
const saveChats = (l: Chat[]) => kvSet("tgChats", JSON.stringify(l.slice(0, 10)));

// ——— админка ———
export function tgInfo() {
  return { bot: kvGet("tgBotName"), fromEnv: fromEnv(), hasToken: !!token(), chats: tgChats(), queue: (db().prepare("SELECT COUNT(*) AS n FROM tg_out").get() as { n: number }).n };
}

export async function tgSetToken(raw: unknown): Promise<{ ok: boolean; error?: string }> {
  const t = typeof raw === "string" ? raw.trim() : "";
  if (!TOKEN_RE.test(t)) return { ok: false, error: "Это не похоже на токен бота. Он выглядит так: 1234567890:ABC…" };
  const me = await call<{ username?: string }>("getMe", {}, t);
  if (!me.ok) return { ok: false, error: me.code === 401 ? "Telegram не принял токен — проверьте, что скопирован целиком" : me.error };
  kvSet("tgToken", t);
  kvSet("tgBotName", me.result?.username || "");
  kvDel("tgOffset");
  if (kvGet("tgBotToken4") !== t.slice(-4)) {
    saveChats([]); // новый бот — старые чаты к нему не привязаны
    kvSet("tgBotToken4", t.slice(-4));
  }
  return { ok: true };
}

export function tgForget() {
  for (const k of ["tgToken", "tgBotName", "tgOffset", "tgLink", "tgChats", "tgBotToken4"]) kvDel(k);
  db().prepare("DELETE FROM tg_out").run();
}

// одноразовый код привязки на 15 минут: ссылка t.me/<бот>?start=<код>
export async function tgLinkCode(): Promise<{ ok: boolean; url?: string; error?: string }> {
  if (!token()) return { ok: false, error: "Сначала сохраните токен бота" };
  let bot = kvGet("tgBotName");
  if (!bot) {
    const me = await call<{ username?: string }>("getMe", {});
    if (!me.ok) return { ok: false, error: me.error };
    bot = me.result?.username || "";
    kvSet("tgBotName", bot);
  }
  const code = crypto.randomBytes(12).toString("hex");
  kvSet("tgLink", JSON.stringify({ code, until: Date.now() + 15 * 60000 }));
  return { ok: true, url: `https://t.me/${bot}?start=${code}` };
}

export function tgUnlink(id: unknown) {
  if (typeof id !== "number") return;
  saveChats(tgChats().filter((c) => c.id !== id));
}

export async function tgTest(): Promise<{ ok: boolean; error?: string }> {
  const chats = tgChats();
  if (!chats.length) return { ok: false, error: "Нет привязанных чатов" };
  for (const c of chats) {
    const r = await call("sendMessage", { chat_id: c.id, text: "Проверка: бот сайта gorodensky.net работает. Сюда будут приходить новые комментарии." });
    if (!r.ok) return { ok: false, error: r.error };
  }
  return { ok: true };
}

// ——— новые комментарии ———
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

export function tgComment(c: { slug: string; nick: string; text: string; reply: boolean }) {
  if (!token() || !tgChats().length) return;
  const p = place(c.slug);
  const text = `💬 ${c.nick} ${c.reply ? "ответил(а) в комментариях" : "оставил(а) комментарий"} к ${p.name}:\n\n${c.text.length > 700 ? c.text.slice(0, 700) + "…" : c.text}\n\n${SITE}${p.url}`;
  db().prepare("INSERT INTO tg_out (text, created) VALUES (?, ?)").run(text, Date.now());
  void flush().catch(() => {});
}

let flushing = false;
async function flush() {
  if (flushing) return;
  flushing = true;
  try {
    const d = db();
    d.prepare("DELETE FROM tg_out WHERE created < ?").run(Date.now() - 24 * 3600000);
    const rows = d.prepare("SELECT id, text, tries FROM tg_out WHERE next <= ? ORDER BY id LIMIT 20").all(Date.now()) as { id: number; text: string; tries: number }[];
    const chats = tgChats();
    if (!chats.length) return;
    for (const r of rows) {
      let ok = true;
      for (const c of chats) {
        const s = await call("sendMessage", { chat_id: c.id, text: r.text, disable_web_page_preview: true });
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

// привязка: читаем, что написали боту (команда /start <код>)
async function poll() {
  const t = token();
  if (!t) return;
  const link = (() => {
    try {
      return JSON.parse(kvGet("tgLink") || "null") as { code: string; until: number } | null;
    } catch {
      return null;
    }
  })();
  if (!link || link.until < Date.now()) return; // ждём привязку только 15 минут после нажатия кнопки
  const offset = Number(kvGet("tgOffset") || 0);
  type Upd = { update_id: number; message?: { text?: string; chat?: { id: number; type?: string; first_name?: string; last_name?: string; username?: string; title?: string } } };
  const r = await call<Upd[]>("getUpdates", { offset, timeout: 0, allowed_updates: ["message"] });
  if (!r.ok || !r.result) return;
  for (const u of r.result) {
    kvSet("tgOffset", String(u.update_id + 1));
    const m = u.message;
    const chat = m?.chat;
    if (!chat || typeof m?.text !== "string") continue;
    const code = m.text.trim().replace(/^\/start(@\w+)?\s*/, "");
    const h = (x: string) => crypto.createHash("sha256").update(x).digest();
    if (code && link.code && crypto.timingSafeEqual(h(code), h(link.code))) {
      const name = chat.title || [chat.first_name, chat.last_name].filter(Boolean).join(" ") || (chat.username ? `@${chat.username}` : String(chat.id));
      const list = tgChats().filter((c) => c.id !== chat.id);
      list.push({ id: chat.id, name });
      saveChats(list);
      kvDel("tgLink");
      await call("sendMessage", { chat_id: chat.id, text: "Готово! Сюда будут приходить новые комментарии с сайта." });
    }
  }
}

let started = false;
export function startTelegram() {
  if (started) return;
  started = true;
  const tick = () => {
    void poll().catch(() => {});
    void flush().catch(() => {});
  };
  setInterval(tick, 5000).unref?.();
}
