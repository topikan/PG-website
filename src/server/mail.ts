import "server-only";
import fs from "node:fs";
import https from "node:https";
import path from "node:path";
import nodemailer from "nodemailer";
import { getDb } from "./db";

/*
  Письма сайта — с ящика mail@gorodensky.net (SMTP Beget).
  Настройки — в /etc/pg-site/mail.env (SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS), их вписывает владелец сервера.
  Для проверки без отправки: PG_MAIL_DIR — письма складываются файлами в эту папку.
*/
export const SITE = (process.env.SITE_URL || "https://gorodensky.net").replace(/\/$/, "");

let transport: ReturnType<typeof nodemailer.createTransport> | null = null;
function smtp() {
  if (transport) return transport;
  const host = process.env.SMTP_HOST;
  if (!host || !process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  const port = Number(process.env.SMTP_PORT || 465);
  transport = nodemailer.createTransport({
    host,
    port,
    secure: port === 465, // 465 — сразу шифрованное соединение
    requireTLS: port !== 465, // 2525/587 — только с шифрованием STARTTLS, без него не отправляем
    auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    tls: { minVersion: "TLSv1.2" },
    // если почтовый сервер недоступен — не висим минутами
    connectionTimeout: 15000,
    greetingTimeout: 15000,
    socketTimeout: 30000,
  });
  return transport;
}

/*
  Отправка по HTTPS через почтовый сервис — когда хостинг закрывает почтовые порты (у Timeweb так).
  В /etc/pg-site/mail.env: MAIL_API=resend и MAIL_API_KEY=… (или MAIL_API=unisender), MAIL_FROM=mail@gorodensky.net.
  Если MAIL_API не задан — обычный SMTP (SMTP_HOST и т. д.).
  Запасной сервис — когда у основного кончился дневной лимит или сбой: MAIL_API2=mailjet (или brevo, resend, unisender)
  или свой VPS (deploy/mail-relay.sh): MAIL_API2=relay
  и MAIL_API2_KEY=… (у Mailjet — два ключа через двоеточие: ключ:секрет).
*/
const API = (process.env.MAIL_API || "").toLowerCase();
const API_KEY = process.env.MAIL_API_KEY || "";
const API2 = (process.env.MAIL_API2 || "").toLowerCase();
const API2_KEY = process.env.MAIL_API2_KEY || "";
const FROM_ADDR = process.env.MAIL_FROM || process.env.SMTP_USER || "";
const FROM_NAME = "Паль Городенский";

// свой запасной сервер (deploy/mail-relay.sh): HTTPS с его собственным сертификатом — другой сервер не подставить
function sendViaRelay(key: string, mail: Record<string, unknown>): Promise<Response> {
  const c = JSON.parse(Buffer.from(key, "base64").toString("utf8")) as { h: string; p: number; k: string; c: string };
  const ca = `-----BEGIN CERTIFICATE-----\n${c.c.match(/.{1,64}/g)!.join("\n")}\n-----END CERTIFICATE-----\n`;
  const body = Buffer.from(JSON.stringify(mail));
  return new Promise((ok, bad) => {
    const q = https.request(
      { host: c.h, port: c.p, method: "POST", path: "/", ca, checkServerIdentity: () => undefined, agent: false, headers: { Authorization: `Bearer ${c.k}`, "Content-Type": "application/json", "Content-Length": body.length } },
      (r) => {
        let t = "";
        r.on("data", (x) => (t += String(x).slice(0, 500)));
        r.on("end", () => ok(new Response(t, { status: r.statusCode || 502 })));
        r.on("error", bad);
      },
    );
    q.setTimeout(35000, () => q.destroy(new Error("таймаут")));
    q.on("error", bad);
    q.end(body);
  });
}

async function sendViaApi(api: string, key: string, to: string, subject: string, html: string, text: string, headers?: Record<string, string>): Promise<boolean> {
  const signal = AbortSignal.timeout(15000);
  let r: Response;
  if (api === "resend") {
    r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      signal,
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: `${FROM_NAME} <${FROM_ADDR}>`, to: [to], subject, html, text, ...(headers ? { headers } : {}) }),
    });
  } else if (api === "unisender") {
    r = await fetch(`https://${process.env.MAIL_API_HOST || "go1.unisender.ru"}/ru/transactional/api/v1/email/send.json`, {
      method: "POST",
      signal,
      headers: { "X-API-KEY": key, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({
        message: { recipients: [{ email: to }], subject, from_email: FROM_ADDR, from_name: FROM_NAME, body: { html, plaintext: text }, track_links: 0, track_read: 0, ...(headers ? { headers } : {}) },
      }),
    });
  } else if (api === "mailjet") {
    r = await fetch("https://api.mailjet.com/v3.1/send", {
      method: "POST",
      signal,
      headers: { Authorization: `Basic ${Buffer.from(key).toString("base64")}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        Messages: [{ From: { Email: FROM_ADDR, Name: FROM_NAME }, To: [{ Email: to }], Subject: subject, TextPart: text, HTMLPart: html, TrackOpens: "disabled", TrackClicks: "disabled", ...(headers ? { Headers: headers } : {}) }],
      }),
    });
  } else if (api === "relay") {
    r = await sendViaRelay(key, { to, subject, html, text, name: FROM_NAME, headers });
  } else if (api === "brevo") {
    r = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      signal,
      headers: { "api-key": key, "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ sender: { email: FROM_ADDR, name: FROM_NAME }, to: [{ email: to }], subject, htmlContent: html, textContent: text, ...(headers ? { headers } : {}) }),
    });
  } else {
    console.error(`Неизвестный MAIL_API: ${api}`);
    return false;
  }
  if (r.ok) return true;
  console.error(`Письмо не отправлено (${api}): ${r.status} ${(await r.text().catch(() => "")).slice(0, 300)}`);
  return false;
}

export const mailReady = () => !!process.env.PG_MAIL_DIR || (!!API && !!API_KEY && !!FROM_ADDR) || !!smtp();

// отправить, не дожидаясь: страница отвечает сразу, а письмо уходит следом (ошибка — в журнал сервера)
export function sendLater(p: Promise<boolean>) {
  p.catch((e) => console.error("Письмо не отправлено:", (e as Error).message));
}

/*
  Сколько писем ушло за сутки и за месяц (по UTC — так считает почтовый сервис).
  Нужно уведомлениям: они берут только то, что осталось сверх запаса под коды подтверждения.
*/
const dayKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 10);
const monthKey = (t = Date.now()) => new Date(t).toISOString().slice(0, 7);
function countSent() {
  try {
    const d = getDb();
    d.exec("CREATE TABLE IF NOT EXISTS mail_count (period TEXT PRIMARY KEY, n INTEGER NOT NULL)");
    const up = d.prepare("INSERT INTO mail_count (period, n) VALUES (?, 1) ON CONFLICT(period) DO UPDATE SET n = n + 1");
    up.run(dayKey());
    up.run(monthKey());
  } catch (e) {
    console.error("Счётчик писем:", (e as Error).message);
  }
}
export function sentCount(): { day: number; month: number } {
  const d = getDb();
  d.exec("CREATE TABLE IF NOT EXISTS mail_count (period TEXT PRIMARY KEY, n INTEGER NOT NULL)");
  const get = (k: string) => (d.prepare("SELECT n FROM mail_count WHERE period = ?").get(k) as { n: number } | undefined)?.n ?? 0;
  return { day: get(dayKey()), month: get(monthKey()) };
}

export async function sendMail(to: string, subject: string, html: string, text: string, headers?: Record<string, string>): Promise<boolean> {
  const ok = await sendMailRaw(to, subject, html, text, headers);
  if (ok) countSent();
  return ok;
}

async function sendMailRaw(to: string, subject: string, html: string, text: string, headers?: Record<string, string>): Promise<boolean> {
  const dir = process.env.PG_MAIL_DIR;
  if (dir) {
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.json`), JSON.stringify({ to, subject, html, text, headers }));
    return true;
  }
  if (API) {
    if (!API_KEY || !FROM_ADDR) console.error("Почта: нужны MAIL_API_KEY и MAIL_FROM в /etc/pg-site/mail.env");
    else
      try {
        if (await sendViaApi(API, API_KEY, to, subject, html, text, headers)) return true;
      } catch (e) {
        console.error("Письмо не отправлено:", (e as Error).message);
      }
    if (API2 && API2_KEY && FROM_ADDR)
      try {
        if (await sendViaApi(API2, API2_KEY, to, subject, html, text, headers)) return true;
      } catch (e) {
        console.error(`Письмо не отправлено (${API2}):`, (e as Error).message);
      }
    // сервис не принял письмо (кончился лимит, сбой) — пробуем обычную почту, если она тоже настроена
    if (!smtp()) return false;
    console.error("Отправляем через запасной SMTP");
  }
  const t = smtp();
  if (!t) {
    console.error("Почта не настроена: нет /etc/pg-site/mail.env");
    return false;
  }
  try {
    await t.sendMail({ from: `"Паль Городенский" <${process.env.SMTP_USER}>`, to, subject, html, text, ...(headers ? { headers } : {}) });
    return true;
  } catch (e) {
    console.error("Письмо не отправлено:", (e as Error).message);
    return false;
  }
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/*
  Письмо с кодом в стиле сайта: тёмный фон, красный акцент, знак ПГ, крупный код и красная кнопка.
  Только таблицы и встроенные стили — так письмо одинаково выглядит в Gmail, Яндексе, Mail.ru и Outlook.
*/
export function codeEmail(o: { title: string; nick: string; lead: string; code: string; button: string; url: string; foot: string; term?: string }) {
  const term = o.term || "30 минут";
  // код — одной строкой: если цифры стоят в отдельных клетках, при копировании между ними попадают переносы
  const digits = `<td align="center" style="padding:12px 16px 12px 28px;background:#141414;border:1px solid #d11a1a;border-radius:4px;color:#ffffff;font-family:'Courier New',Courier,monospace;font-size:34px;line-height:1.2;font-weight:bold;letter-spacing:12px;white-space:nowrap">${o.code}</td>`;
  const html = `<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>${esc(o.title)}</title></head>
<body style="margin:0;padding:0;background:#050505">
<div style="display:none;max-height:0;overflow:hidden;color:#050505">Ваш код: ${o.code}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#050505;background-image:radial-gradient(ellipse at top,#3a0a0a 0%,#050505 60%)">
<tr><td align="center" style="padding:32px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#0e0e0e;border:1px solid #2a2a2a;border-top:3px solid #d11a1a">
    <tr><td align="center" style="padding:30px 28px 8px">
      <img src="${SITE}/icons/icon-192.png" width="64" height="64" alt="ПГ" style="display:block;border:0;border-radius:8px">
      <div style="margin-top:14px;font-family:Impact,'Arial Narrow Bold','Arial Black',Arial,sans-serif;font-size:13px;letter-spacing:3px;color:#9a9a9a;text-transform:uppercase">Паль Городенский</div>
    </td></tr>
    <tr><td align="center" style="padding:10px 28px 0">
      <h1 style="margin:0;font-family:Impact,'Arial Narrow Bold','Arial Black',Arial,sans-serif;font-weight:normal;font-size:28px;line-height:1.15;letter-spacing:1px;color:#ffffff;text-transform:uppercase">${esc(o.title)}</h1>
    </td></tr>
    <tr><td style="padding:18px 32px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#d9d5d0">
      <p style="margin:0 0 10px">Здравствуйте, <b style="color:#ffffff">${esc(o.nick)}</b>!</p>
      <p style="margin:0">${esc(o.lead)}</p>
    </td></tr>
    <tr><td align="center" style="padding:24px 20px 6px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>${digits}</tr></table>
      <div style="margin-top:10px;font-family:Arial,Helvetica,sans-serif;font-size:13px;color:#8a8a8a">Код действует ${term}</div>
    </td></tr>
    <tr><td align="center" style="padding:18px 28px 6px;font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#8a8a8a">или просто нажмите кнопку</td></tr>
    <tr><td align="center" style="padding:6px 28px 30px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#d11a1a" style="border-radius:4px">
        <a href="${o.url}" target="_blank" style="display:inline-block;padding:15px 30px;font-family:Impact,'Arial Narrow Bold','Arial Black',Arial,sans-serif;font-size:17px;letter-spacing:1px;color:#ffffff;text-decoration:none;text-transform:uppercase">${esc(o.button)}</a>
      </td></tr></table>
    </td></tr>
    <tr><td style="padding:16px 32px 26px;border-top:1px solid #222;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.55;color:#777">
      ${esc(o.foot)}<br>
      Если кнопка не работает, скопируйте ссылку в браузер:<br><span style="color:#999;word-break:break-all">${o.url}</span>
    </td></tr>
  </table>
  <div style="padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#555">© Паль Городенский · <a href="${SITE}" style="color:#888;text-decoration:none">${SITE.replace(/^https?:\/\//, "")}</a></div>
</td></tr></table>
</body></html>`;
  const text = `${o.title}\n\nЗдравствуйте, ${o.nick}!\n${o.lead}\n\nКод: ${o.code} (действует ${term})\n\n${o.button}: ${o.url}\n\n${o.foot}\n\n© Паль Городенский · ${SITE}`;
  return { html, text };
}

/*
  Обычное письмо от автора в том же стиле (без кода): заголовок, абзацы, кнопка на сайт.
  Текст — из админки («Страницы» → «Подписка»), поэтому всё экранируется.
*/
export function letterEmail(o: { title: string; nick: string; text: string; button: string; url: string; foot?: string; unsub?: string }) {
  const paras = o.text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const body = paras.map((p) => `<p style="margin:0 0 12px">${esc(p).replace(/\n/g, "<br>")}</p>`).join("");
  const html = `<!DOCTYPE html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="dark light"><title>${esc(o.title)}</title></head>
<body style="margin:0;padding:0;background:#050505">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#050505;background-image:radial-gradient(ellipse at top,#3a0a0a 0%,#050505 60%)">
<tr><td align="center" style="padding:32px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#0e0e0e;border:1px solid #2a2a2a;border-top:3px solid #d11a1a">
    <tr><td align="center" style="padding:30px 28px 8px">
      <img src="${SITE}/icons/icon-192.png" width="64" height="64" alt="ПГ" style="display:block;border:0;border-radius:8px">
      <div style="margin-top:14px;font-family:Impact,'Arial Narrow Bold','Arial Black',Arial,sans-serif;font-size:13px;letter-spacing:3px;color:#9a9a9a;text-transform:uppercase">Паль Городенский</div>
    </td></tr>
    <tr><td align="center" style="padding:10px 28px 0">
      <h1 style="margin:0;font-family:Impact,'Arial Narrow Bold','Arial Black',Arial,sans-serif;font-weight:normal;font-size:28px;line-height:1.15;letter-spacing:1px;color:#ffffff;text-transform:uppercase">${esc(o.title)}</h1>
    </td></tr>
    <tr><td style="padding:18px 32px 0;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;color:#d9d5d0">
      <p style="margin:0 0 12px">Здравствуйте, <b style="color:#ffffff">${esc(o.nick)}</b>!</p>
      ${body}
    </td></tr>
    <tr><td align="center" style="padding:12px 28px 32px">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr><td align="center" bgcolor="#d11a1a" style="border-radius:4px">
        <a href="${o.url}" target="_blank" style="display:inline-block;padding:15px 30px;font-family:Impact,'Arial Narrow Bold','Arial Black',Arial,sans-serif;font-size:17px;letter-spacing:1px;color:#ffffff;text-decoration:none;text-transform:uppercase">${esc(o.button)}</a>
      </td></tr></table>
    </td></tr>${
      o.foot || o.unsub
        ? `
    <tr><td style="padding:16px 32px 24px;border-top:1px solid #222;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.55;color:#777">
      ${o.foot ? esc(o.foot) : ""}${o.foot && o.unsub ? "<br>" : ""}${o.unsub ? `<a href="${o.unsub}" target="_blank" style="color:#999">Отписаться от этих писем</a>` : ""}
    </td></tr>`
        : ""
    }
  </table>
  <div style="padding:16px;font-family:Arial,Helvetica,sans-serif;font-size:12px;color:#555">© Паль Городенский · <a href="${SITE}" style="color:#888;text-decoration:none">${SITE.replace(/^https?:\/\//, "")}</a></div>
</td></tr></table>
</body></html>`;
  const text = `${o.title}\n\nЗдравствуйте, ${o.nick}!\n\n${paras.join("\n\n")}\n\n${o.button}: ${o.url}${o.foot ? `\n\n${o.foot}` : ""}${o.unsub ? `\n\nОтписаться от этих писем: ${o.unsub}` : ""}\n\n© Паль Городенский · ${SITE}`;
  return { html, text };
}

// благодарность подписчику — когда автор подтвердил оплату
export async function sendSubThanks(to: string, nick: string, m: { subject: string; title: string; text: string }, until: number, months: number) {
  const d = new Date(until);
  const date = `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`;
  const term = months === 12 ? "год" : months === 1 ? "1 месяц" : `${months} мес.`;
  const fill = (s: string) => s.replace(/\{ник\}/g, nick).replace(/\{до\}/g, date).replace(/\{срок\}/g, term);
  const l = letterEmail({ title: fill(m.title) || "Спасибо за подписку!", nick, text: fill(m.text), button: "Перейти на сайт", url: `${SITE}/` });
  return sendMail(to, fill(m.subject) || "Спасибо за подписку!", l.html, l.text);
}

export async function sendConfirm(to: string, nick: string, code: string, link: string) {
  const m = codeEmail({
    title: "Подтверждение регистрации",
    nick,
    lead: "Вы зарегистрировались на сайте Паля Городенского. Чтобы завершить регистрацию, введите на сайте этот код:",
    code,
    button: "Подтвердить создание аккаунта",
    url: `${SITE}/confirm/?t=${link}`,
    foot: "Если вы не регистрировались на сайте — просто проигнорируйте это письмо, аккаунт без подтверждения удалится сам через 7 дней.",
  });
  return sendMail(to, `Код подтверждения: ${code}`, m.html, m.text);
}

// вход с кодом (если человек включил его в кабинете)
export async function sendLoginCode(to: string, nick: string, code: string) {
  const m = codeEmail({
    title: "Код для входа",
    nick,
    lead: "Кто-то ввёл ваш пароль на сайте Паля Городенского. Если это вы, введите на сайте этот код:",
    code,
    button: "Открыть сайт",
    url: `${SITE}/login/`,
    foot: "Если это не вы, никому не говорите код и смените пароль в личном кабинете: кто-то его знает.",
    term: "15 минут",
  });
  return sendMail(to, `Код для входа: ${code}`, m.html, m.text);
}

// напоминание через сутки после регистрации (одно): почта так и не подтверждена
export async function sendConfirmReminder(to: string, nick: string, code: string, link: string, until: string) {
  const m = codeEmail({
    title: "Подтвердите почту",
    nick,
    lead: `Вы зарегистрировались на сайте Паля Городенского, но ещё не подтвердили почту. Пока она не подтверждена, у вас доступ гостя: закрыты комментарии, лайки, подписка и произведения, которые открываются после регистрации. А ${until} аккаунт удалится. Введите на сайте этот код:`,
    code,
    button: "Подтвердить почту",
    url: `${SITE}/confirm/?t=${link}`,
    foot: "Это единственное напоминание. Если вы не регистрировались на сайте — просто проигнорируйте письмо, аккаунт удалится сам.",
    term: "3 дня",
  });
  return sendMail(to, "Подтвердите почту на сайте Паля Городенского", m.html, m.text);
}

export async function sendReset(to: string, nick: string, code: string, link: string) {
  const m = codeEmail({
    title: "Восстановление пароля",
    nick,
    lead: "Кто-то (надеемся, вы) запросил смену пароля на сайте Паля Городенского. Код для смены пароля:",
    code,
    button: "Задать новый пароль",
    url: `${SITE}/reset/?t=${link}`,
    foot: "Если вы не запрашивали смену пароля — ничего не делайте, ваш пароль останется прежним.",
  });
  return sendMail(to, `Восстановление пароля: ${code}`, m.html, m.text);
}

export async function sendEmailChange(to: string, nick: string, code: string, link: string) {
  const m = codeEmail({
    title: "Новая почта",
    nick,
    lead: "Чтобы привязать эту почту к вашему аккаунту на сайте Паля Городенского, введите код:",
    code,
    button: "Подтвердить новую почту",
    url: `${SITE}/confirm/?t=${link}&e=1`,
    foot: "Если вы ничего не меняли — просто проигнорируйте письмо.",
  });
  return sendMail(to, `Подтверждение почты: ${code}`, m.html, m.text);
}
