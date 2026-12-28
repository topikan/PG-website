import type { NextRequest } from "next/server";
import { clientIp } from "@/server/auth";
import { fail, guardOrigin, json, readJson } from "@/server/http";
import { limited } from "@/server/limit";
import { createSession, getUser, useCode, userByTicket, USER_COOKIE, userCookie } from "@/server/users";

export const dynamic = "force-dynamic";

// второй шаг входа читателя: код из письма (если он включил это в кабинете)
export async function POST(req: NextRequest) {
  const bad = guardOrigin(req);
  if (bad) return bad;
  const ip = clientIp(req);
  if (limited(`logincode:${ip}`, 60, 15 * 60000)) return fail(429, "Слишком много попыток. Подождите 15 минут.");
  const body = await readJson(req, 2048);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  const id = userByTicket(d.ticket);
  if (!id) return fail(400, "Код устарел. Войдите ещё раз.");
  const r = useCode(id, "login", d.code);
  if (!r.ok) return fail(400, r.error);
  const u = getUser(id);
  if (!u || u.blocked) return fail(403, "Этот аккаунт заблокирован");
  const res = json({ ok: true });
  res.cookies.set(USER_COOKIE, createSession(id, ip, req), userCookie);
  return res;
}
