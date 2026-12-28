import type { NextRequest } from "next/server";
import { whoName } from "@/server/moderation";
import { clientIp, COOKIE, cookieOptions, login, newSession, sameOrigin, tooManyTries } from "@/server/auth";
import { fail, json, readJson } from "@/server/http";
import { logAction } from "@/server/content";
import { twofaOn, twofaStart } from "@/server/twofa";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail(403, "Запрос отклонён");
  const ip = clientIp(req);
  if (tooManyTries(ip)) return fail(429, "Слишком много попыток. Подождите 15 минут.");
  const body = await readJson(req, 4096);
  if (!body.ok) return body.res;
  const { login: name, password } = (body.data || {}) as { login?: unknown; password?: unknown };
  if (typeof name !== "string" || typeof password !== "string" || !name || !password || name.length > 64 || password.length > 256)
    return fail(400, "Введите логин и пароль");
  const r = login(name.trim().toLowerCase(), password, ip);
  if (!r) return fail(401, "Неверный логин или пароль");
  if (twofaOn(r.id)) {
    // пароль верный — теперь код из Telegram (сессии ещё нет)
    const t = await twofaStart(r, "login", ip);
    if ("error" in t) return fail(429, t.error);
    return json({ ok: true, need: "code", ticket: t.ticket, sent: t.sent });
  }
  logAction(whoName(r.role, r.login), "Вошёл(ла) в админку");
  const res = json({ ok: true, login: r.login, role: r.role });
  res.cookies.set(COOKIE, newSession(r.id, ip), cookieOptions);
  return res;
}
