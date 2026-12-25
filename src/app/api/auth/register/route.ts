import type { NextRequest } from "next/server";
import { clientIp } from "@/server/auth";
import { fail, guardOrigin, json, readJson } from "@/server/http";
import { hit, limited, tooMany } from "@/server/limit";
import { sendConfirm, sendLater } from "@/server/mail";
import { cleanupUnconfirmed, createSession, emailBanned, createUser, newCode, nickReserved, nickTaken, normEmail, normNick, passwordProblem, userByEmail, USER_COOKIE, userCookie } from "@/server/users";

export const dynamic = "force-dynamic";
const H = 3600000;

export async function POST(req: NextRequest) {
  const bad = guardOrigin(req);
  if (bad) return bad;
  const ip = clientIp(req);
  // попыток (с ошибками в полях) — до 30 в час, созданных аккаунтов — не больше 5 в час с одного адреса
  if (limited(`reg-try:${ip}`, 90, H)) return fail(429, "Слишком много попыток. Попробуйте через час.");
  if (tooMany(`reg:${ip}`, 25, H)) return fail(429, "Слишком много регистраций с вашего адреса. Попробуйте через час.");
  const body = await readJson(req, 4096);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  const nick = normNick(d.nick);
  const email = normEmail(d.email);
  const err: Record<string, string> = {};
  if (!nick) err.nick = "Ник — от 2 до 32 символов: буквы, цифры, пробел, точка, дефис, подчёркивание";
  else if (nickReserved(nick)) err.nick = "Этот ник занят";
  if (!email) err.email = "Проверьте адрес почты";
  else if (emailBanned(email)) err.email = "Регистрация с этой почты закрыта администратором";
  const pp = passwordProblem(d.password);
  if (pp) err.password = pp;
  if (d.agree !== true) err.agree = "Нужно согласие с правилами";
  if (Object.keys(err).length) return json({ error: "Проверьте поля", fields: err }, 400);
  cleanupUnconfirmed();
  if (nickTaken(nick!)) return json({ error: "Проверьте поля", fields: { nick: "Этот ник уже занят — придумайте другой" } }, 409);
  if (userByEmail(email!)) return json({ error: "Проверьте поля", fields: { email: "Эта почта уже зарегистрирована — войдите или восстановите пароль" } }, 409);
  let user;
  try {
    user = createUser(email!, nick!, d.password as string);
  } catch {
    return json({ error: "Проверьте поля", fields: { nick: "Этот ник или почта уже заняты" } }, 409);
  }
  hit(`reg:${ip}`);
  const { code, link } = newCode(user.id, "confirm");
  sendLater(sendConfirm(user.email, user.nick, code, link));
  const res = json({ ok: true });
  res.cookies.set(USER_COOKIE, createSession(user.id, ip, req), userCookie);
  return res;
}
