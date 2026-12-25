import type { NextRequest } from "next/server";
import { clientIp } from "@/server/auth";
import { getDb } from "@/server/db";
import { fail, guardOrigin, json, readJson } from "@/server/http";
import { limited } from "@/server/limit";
import { createSession, getUser, normEmail, passwordProblem, setPassword, useCode, useLink, userByEmail, USER_COOKIE, userCookie } from "@/server/users";

export const dynamic = "force-dynamic";

// Новый пароль по коду (почта + код) или по ссылке из письма. После смены — выход на всех устройствах и вход здесь.
export async function POST(req: NextRequest) {
  const bad = guardOrigin(req);
  if (bad) return bad;
  const ip = clientIp(req);
  if (limited(`reset-try:${ip}`, 20, 3600000)) return fail(429, "Слишком много попыток. Попробуйте через час.");
  const body = await readJson(req, 4096);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  const pp = passwordProblem(d.password);
  if (pp) return json({ error: pp, fields: { password: pp } }, 400);
  let userId: number | null = null;
  if (typeof d.token === "string") {
    const r = useLink(d.token, "reset");
    if (!r) return fail(400, "Ссылка устарела или уже использована. Запросите новое письмо.");
    userId = r.userId;
  } else {
    const email = normEmail(d.email);
    const u = email ? userByEmail(email) : undefined;
    if (!u) return fail(400, "Неверный код");
    const r = useCode(u.id, "reset", d.code);
    if (!r.ok) return fail(400, r.error);
    userId = u.id;
  }
  const u = getUser(userId);
  if (!u || u.blocked) return fail(403, "Аккаунт недоступен");
  setPassword(u.id, d.password as string);
  // письмо со ссылкой дошло — значит, почта настоящая
  getDb().prepare("UPDATE users SET confirmed = 1 WHERE id = ?").run(u.id);
  const res = json({ ok: true });
  res.cookies.set(USER_COOKIE, createSession(u.id, ip, req), userCookie);
  return res;
}
