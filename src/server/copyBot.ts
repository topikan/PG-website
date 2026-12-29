import "server-only";
import crypto from "node:crypto";
import { buildData, buildImages, dataPass, newDataPass, today } from "./dataCopy";
import { getDb } from "./db";
import { GUIDE } from "./installGuide";
import { limited } from "./limit";
import { buildCopy } from "./siteCopy";
import { kv, tgCall, tgSendFile, TOKEN_RE } from "./telegram";

/*
  Отдельный бот для копий сайта. По кнопкам присылает рабочую копию (siteCopy.ts), данные под паролем и картинки (dataCopy.ts).
  Данные и новые картинки присылает и сам, раз в сутки ночью, — чтобы копия была, даже если сервер пропадёт.
  Подключается в админке («Уведомления»). Отвечает только привязанным чатам; учётка админки должна существовать.
*/
type Chat = { id: number; name: string; adminId: number };
type Link = { code: string; until: number; adminId: number };
const BTN = "Скачать рабочую копию";
const BTN_DATA = "База и оплаты";
const BTN_IMG = "Картинки";
const BTN_GUIDE = "Инструкция по установке";
const keyboard = { keyboard: [[{ text: BTN }], [{ text: BTN_DATA }, { text: BTN_IMG }], [{ text: BTN_GUIDE }]], resize_keyboard: true, is_persistent: true };

const token = () => {
  const t = kv.get("cpToken");
  return t && TOKEN_RE.test(t) ? t : null;
};
const chats = () => {
  const l = kv.json<Chat[]>("cpChats");
  return (Array.isArray(l) ? l : []).filter((c) => getDb().prepare("SELECT 1 FROM admins WHERE id = ?").get(c.adminId));
};
const links = () => (kv.json<Link[]>("cpLink") || []).filter((l) => l.until > Date.now());

export const cpInfo = () => ({ hasToken: !!token(), bot: kv.get("cpBotName"), chats: chats().map((c) => ({ id: c.id, name: c.name })), hasPass: !!dataPass(), last: kv.get("cpDataDay"), error: kv.get("cpDataErr") });

export async function cpNewPass(by: string): Promise<string> {
  const p = newDataPass();
  for (const c of chats()) void say(c.id, `${by}: создан новый пароль для копии данных. Новые архивы открываются им, старые — прежним паролем.`);
  return p;
}

export async function cpSetToken(raw: unknown): Promise<{ ok: boolean; error?: string }> {
  const t = typeof raw === "string" ? raw.trim() : "";
  if (!TOKEN_RE.test(t)) return { ok: false, error: "Это не похоже на токен бота. Он выглядит так: 1234567890:ABC…" };
  if (t === kv.get("tgToken") || t === (process.env.TELEGRAM_BOT_TOKEN || "").trim()) return { ok: false, error: "Это токен бота уведомлений. Для копии нужен отдельный бот" };
  const me = await tgCall<{ username?: string }>("getMe", {}, t);
  if (!me.ok) return { ok: false, error: me.code === 401 ? "Telegram не принял токен — проверьте, что скопирован целиком" : me.error };
  cpForget();
  kv.set("cpToken", t);
  kv.set("cpBotName", me.result?.username || "");
  return { ok: true };
}
export function cpForget() {
  for (const k of ["cpToken", "cpBotName", "cpChats", "cpLink", "cpOffset", "cpDataDay", "cpDataErr", "cpDataTry", "cpImgSince"]) kv.del(k);
}
export const cpUnlink = (id: unknown) => kv.set("cpChats", JSON.stringify(chats().filter((c) => c.id !== id)));
export function cpLinkCode(adminId: number): string | null {
  if (!token()) return null;
  const code = crypto.randomBytes(12).toString("hex");
  kv.set("cpLink", JSON.stringify([...links(), { code, until: Date.now() + 15 * 60000, adminId }].slice(-10)));
  return `https://t.me/${kv.get("cpBotName")}?start=${code}`;
}

const say = (chat: number, text: string) => tgCall("sendMessage", { chat_id: chat, text, reply_markup: keyboard }, token());

async function sendCopy(chat: number) {
  if (limited(`cp:${chat}`, 6, 10 * 60000)) return say(chat, "Слишком часто. Подождите несколько минут.");
  await say(chat, "Собираю, это займёт меньше минуты…");
  try {
    const c = await buildCopy();
    const r = await tgSendFile(chat, c.name, c.data, `Рабочая копия сайта, версия ${c.version}. Начните с файла START-HERE в архиве. Людей, чеков, ключей и реквизитов внутри нет: они в копии "База и оплаты".`, token());
    if (!r.ok) await say(chat, `Не получилось отправить файл: ${r.error}\n\nЭту же копию можно скачать в админке, вкладка "Уведомления".`);
  } catch (e) {
    console.error("Рабочая копия:", e);
    await say(chat, "Не получилось собрать копию. Попробуйте ещё раз позже.");
  }
}

// база, оплаты и чеки под паролем
async function sendData(ids: number[], silent: boolean): Promise<string | null> {
  const packs = await buildData();
  for (const id of ids)
    for (const [i, p] of packs.entries()) {
      const r = await tgSendFile(id, p.name, p.data, i ? "Чеки к копии данных. Пароль тот же." : "Копия данных: люди, подписки, оплаты, тексты глав. Открывается паролем из админки через 7-Zip или WinRAR. Никому не пересылайте.", token(), silent);
      if (!r.ok) return r.error || "не отправилось";
    }
  return null;
}
async function sendImages(ids: number[], since: number, silent: boolean): Promise<{ n: number; error: string | null }> {
  let n = 0;
  for await (const p of buildImages(since)) {
    n++;
    for (const id of ids) {
      const r = await tgSendFile(id, p.name, p.data, since ? "Новые картинки сайта" : `Картинки сайта, часть ${n}`, token(), silent);
      if (!r.ok) return { n, error: r.error || "не отправилось" };
    }
  }
  return { n, error: null };
}
async function onButton(id: number, what: "data" | "img") {
  if (what === "data" && !dataPass()) return say(id, 'Сначала создайте пароль для этой копии: админка, "Уведомления", "Копии сайта".');
  if (limited(`cp${what}:${id}`, 4, 10 * 60000)) return say(id, "Слишком часто. Подождите несколько минут.");
  await say(id, "Собираю…");
  try {
    if (what === "data") {
      const e = await sendData([id], false);
      if (e) await say(id, `Не получилось отправить: ${e}\n\nЭту копию можно скачать в админке, вкладка "Уведомления".`);
    } else {
      const r = await sendImages([id], 0, false);
      if (r.error) await say(id, `Не получилось отправить: ${r.error}`);
      else if (!r.n) await say(id, "Загруженных картинок пока нет.");
    }
  } catch (e) {
    console.error("Копия данных:", e);
    await say(id, "Не получилось собрать копию. Попробуйте ещё раз позже.");
  }
}

// команды — моноширинным: копируются нажатием, а "install.sh" не превращается в ссылку на чужой сайт
const codeLines = (text: string) =>
  [...text.matchAll(/^(?:scp|ssh|apt-get|cd|bash|nano|systemctl|journalctl) .+$/gm)].map((m) => ({ type: "code", offset: m.index, length: m[0].length }));

// обычными сообщениями: дойдут и через старое реле, и останутся в чате, даже если сервера не станет
async function sendGuide(id: number) {
  if (limited(`cpguide:${id}`, 4, 10 * 60000)) return say(id, "Слишком часто. Инструкция уже есть выше в чате.");
  for (const [i, text] of GUIDE.entries()) {
    const r = await tgCall<{ message_id: number }>("sendMessage", { chat_id: id, text, entities: codeLines(text), reply_markup: keyboard, link_preview_options: { is_disabled: true } }, token());
    if (!r.ok) return;
    if (!i && r.result) await tgCall("pinChatMessage", { chat_id: id, message_id: r.result.message_id, disable_notification: true }, token());
  }
}

// раз в сутки, с 04:00 по Москве; не вышло — повтор через час
async function daily() {
  const ids = chats().map((c) => c.id);
  if (!token() || !dataPass() || !ids.length) return;
  const now = Date.now();
  if (kv.get("cpDataDay") === today() || Number(kv.get("cpDataTry") || 0) > now - 3600000) return;
  // самая первая копия уходит сразу, дальше — ночью
  if (kv.get("cpDataDay") && new Date(now + 3 * 3600000).getUTCHours() < 4) return;
  kv.set("cpDataTry", String(now));
  let error: string | null;
  try {
    error = await sendData(ids, true);
    if (!error) {
      kv.set("cpDataDay", today());
      const r = await sendImages(ids, Number(kv.get("cpImgSince") || 0), true);
      error = r.error && `картинки: ${r.error}`;
      if (!error) kv.set("cpImgSince", String(now));
    }
  } catch (e) {
    console.error("Копия данных:", e);
    error = "не получилось собрать копию";
  }
  if (error) kv.set("cpDataErr", error);
  else kv.del("cpDataErr");
}

type Upd = { update_id: number; message?: { text?: string; chat?: { id: number; type?: string; first_name?: string; last_name?: string } } };
async function poll(): Promise<boolean> {
  const t = token();
  const wait = links();
  if (!t || (!chats().length && !wait.length)) return false;
  const r = await tgCall<Upd[]>("getUpdates", { offset: Number(kv.get("cpOffset") || 0), timeout: 20, allowed_updates: ["message"] }, t, 30000);
  if (!r.ok || !r.result) return false;
  for (const u of r.result) {
    kv.set("cpOffset", String(u.update_id + 1));
    const m = u.message;
    if (!m?.chat || m.chat.type !== "private" || typeof m.text !== "string") continue;
    const id = m.chat.id;
    const code = /^(?:\/start(?:@\w+)?\s+)?([a-f0-9]{24})$/i.exec(m.text.trim())?.[1].toLowerCase(); // код можно прислать и просто сообщением
    const link = code && links().find((l) => l.code === code);
    if (link) {
      const name = [m.chat.first_name, m.chat.last_name].filter(Boolean).join(" ") || String(id);
      kv.set("cpChats", JSON.stringify([...chats().filter((c) => c.id !== id), { id, name, adminId: link.adminId }].slice(-5)));
      kv.set("cpLink", JSON.stringify(links().filter((l) => l.code !== code)));
      await say(id, `Готово, чат привязан.\n\n"${BTN}" — код, тексты и настройки, чтобы править сайт.\n"${BTN_DATA}" — люди, оплаты и чеки под паролем, для восстановления. Её я присылаю и сам каждую ночь.\n"${BTN_IMG}" — картинки, загруженные в админке.\n"${BTN_GUIDE}" — как поднять сайт заново.`);
    } else if (!chats().some((c) => c.id === id)) {
      if (!limited(`cpno:${id}`, 10, 3600000))
        await tgCall(
          "sendMessage",
          {
            chat_id: id,
            text: code
              ? "Этот код не подошёл: он одноразовый и действует 15 минут. Нажмите в админке \"Привязать мой Telegram\" ещё раз и пришлите новый код."
              : "Чат пока не привязан. Откройте админку сайта под своим логином: \"Уведомления\" → \"Копии сайта\" → \"Привязать мой Telegram\". Под кнопкой появится код, скопируйте его и пришлите сюда сообщением.",
          },
          t,
        );
    } else if (m.text === BTN || m.text === "/copy") await sendCopy(id);
    else if (m.text === BTN_DATA) await onButton(id, "data");
    else if (m.text === BTN_GUIDE) await sendGuide(id);
    else if (m.text === BTN_IMG) await onButton(id, "img");
    else await say(id, "Выберите кнопку внизу.");
  }
  return true;
}

export function startCopyBot() {
  const g = globalThis as { __pgCpStarted?: boolean };
  if (g.__pgCpStarted) return;
  g.__pgCpStarted = true;
  const loop = async () => {
    const busy = await poll().catch(() => false);
    setTimeout(loop, busy ? 500 : 6000).unref?.();
  };
  void loop();
  const tick = async () => {
    await daily().catch((e) => console.error("Копия данных:", e));
    setTimeout(tick, 60000).unref?.();
  };
  setTimeout(tick, 20000).unref?.();
}
