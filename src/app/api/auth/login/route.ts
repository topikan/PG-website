import type { NextRequest } from "next/server";
import { clientIp } from "@/server/auth";
import { fail, guardOrigin, json, readJson } from "@/server/http";
import { clearHits, limited } from "@/server/limit";
import { sendLoginCode } from "@/server/mail";
import { checkLogin, createSession, newCode, normEmail, USER_COOKIE, userCookie } from "@/server/users";

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  const bad = guardOrigin(req);
  if (bad) return bad;
  const ip = clientIp(req);
  if (limited(`login:${ip}`, 60, 15 * 60000)) return fail(429, "Слишком много попыток входа. Подождите 15 минут.");
  const body = await readJson(req, 4096);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  const email = normEmail(d.email);
  if (!email || typeof d.password !== "string" || !d.password || d.password.length > 128) return fail(400, "Введите почту и пароль");
  const r = checkLogin(email, d.password);
  if (!r.user) return fail(401, r.error!);
  clearHits(`login:${ip}`);
  if (r.user.twofa && r.user.confirmed) {
    if (limited(`lcode:${r.user.id}`, 6, 3600000)) return fail(429, "Слишком много запросов кода. Попробуйте через час.");
    const { code, link } = newCode(r.user.id, "login", undefined, 15 * 60000);
    if (!(await sendLoginCode(r.user.email, r.user.nick, code))) return fail(502, "Не получилось отправить письмо с кодом. Попробуйте ещё раз через минуту.");
    return json({ ok: true, need: "code", ticket: link });
  }
  const res = json({ ok: true });
  res.cookies.set(USER_COOKIE, createSession(r.user.id, ip, req), userCookie);
  return res;
}
