import type { NextRequest } from "next/server";
import { verifyPassword } from "@/server/auth";
import { fail, guardUser, json, readJson } from "@/server/http";
import { limited } from "@/server/limit";
import { createSession, passwordProblem, setPassword, USER_COOKIE, userCookie } from "@/server/users";
import { clientIp } from "@/server/auth";

export const dynamic = "force-dynamic";

// Смена пароля: нужен старый пароль. Остальные устройства выходят из аккаунта.
export async function POST(req: NextRequest) {
  const g = guardUser(req, { write: true });
  if (!g.ok) return g.res;
  if (limited(`pass:${g.user.id}`, 10, 3600000)) return fail(429, "Слишком много попыток — попробуйте через час");
  const body = await readJson(req, 2048);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  if (typeof d.old !== "string" || !verifyPassword(d.old, g.user.pass)) return json({ error: "Неверный текущий пароль", fields: { old: "Неверный текущий пароль" } }, 400);
  const pp = passwordProblem(d.password);
  if (pp) return json({ error: pp, fields: { password: pp } }, 400);
  setPassword(g.user.id, d.password as string);
  const res = json({ ok: true });
  res.cookies.set(USER_COOKIE, createSession(g.user.id, clientIp(req), req), userCookie);
  return res;
}
