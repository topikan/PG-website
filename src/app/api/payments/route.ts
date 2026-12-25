import crypto from "node:crypto";
import type { NextRequest } from "next/server";
import { logAction, priceNum, readKey } from "@/server/content";
import { getDb } from "@/server/db";
import { saveReceipt } from "@/server/receipts";
import { fail, guardUser, json, readJson } from "@/server/http";
import { tgPayment } from "@/server/telegram";
import { limited } from "@/server/limit";

export const dynamic = "force-dynamic";

/*
  Заявка «Я оплатил». Сумму считает сервер (по цене и реквизитам из админки), а не браузер.
  Чек — личные данные: кладётся рядом с базой и показывается только администраторам.
*/
const USD: Record<number, number> = { 1: 3, 12: 30 };
const RUB: Record<number, number> = { 1: 300, 12: 3000 };

// цены из админки (если автор их не менял — встроенные)
function rubFor(months: number): number {
  const s = (readKey("settings") || {}) as Record<string, string>;
  const v = Math.round(priceNum(months === 12 ? s.rubYear : s.rubMonth));
  return v > 0 ? v : RUB[months];
}
function usdFor(months: number): number {
  const s = (readKey("settings") || {}) as Record<string, string>;
  return priceNum(months === 12 ? s.usdYear : s.usdMonth) || USD[months];
}


export async function POST(req: NextRequest) {
  const g = guardUser(req, { write: true, confirmed: true });
  if (!g.ok) return g.res;
  if (limited(`pay:${g.user.id}`, 10, 86400000)) return fail(429, "Слишком много заявок за сутки — напишите автору через \"Контакты\"");
  const body = await readJson(req, 5 * 1024 * 1024);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  // только число и строка — никаких массивов и объектов
  const months = typeof d.months === "number" ? d.months : NaN;
  const method = typeof d.method === "string" ? d.method : "";
  if (![1, 12].includes(months)) return fail(400, "Неверный срок");
  if (!["card", "yoomoney", "tg"].includes(method)) return fail(400, "Неверный способ оплаты");
  const sender = typeof d.sender === "string" ? d.sender.trim().slice(0, 100) : "";
  if (sender.length < 2) return fail(400, "Укажите, с чего платили");
  const note = typeof d.note === "string" && d.note.trim() ? d.note.trim().slice(0, 300) : null;
  const db = getDb();
  const pending = (db.prepare("SELECT COUNT(*) AS n FROM payments WHERE user_id = ? AND status = 'pending'").get(g.user.id) as { n: number }).n;
  if (pending >= 3) return fail(429, "У вас уже 3 заявки на проверке — дождитесь ответа");
  const id = crypto.randomBytes(8).toString("hex");
  // снимок оплаты обязателен (просьба автора 26.12.2026): без него перевод не найти
  if (typeof d.receipt !== "string" || !d.receipt) return fail(400, "Приложите снимок оплаты — без него перевод не найти. Если такого поля нет, обновите страницу");
  let receipt: string;
  try {
    receipt = saveReceipt(d.receipt, id);
  } catch (e) {
    return fail(400, (e as Error).message);
  }
  const cur = method === "tg" ? "USD" : "RUB";
  const amount = cur === "USD" ? usdFor(months) : rubFor(months);
  db.prepare("INSERT INTO payments (id, user_id, months, amount, cur, method, sender, note, receipt, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)").run(
    id,
    g.user.id,
    months,
    amount,
    cur,
    method,
    sender,
    note,
    receipt,
    Date.now(),
  );
  tgPayment({ id, nick: g.user.nick, amount, cur, months, method, sender, note, receipt: true });
  logAction(`Пользователь ${g.user.nick}`, `Отправил(а) заявку об оплате: ${amount}${cur === "USD" ? " $" : " ₽"} за ${months === 12 ? "год" : "месяц"}`);
  return json({ ok: true, id, amount, cur });
}
