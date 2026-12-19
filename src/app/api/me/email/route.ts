import type { NextRequest } from "next/server";
import { verifyPassword } from "@/server/auth";
import { fail, guardUser, json, readJson } from "@/server/http";
import { limited } from "@/server/limit";
import { sendEmailChange } from "@/server/mail";
import { emailBanned, newCode, normEmail, userByEmail } from "@/server/users";

export const dynamic = "force-dynamic";

// Смена почты: нужен пароль; код уходит на НОВУЮ почту, старая остаётся, пока новую не подтвердят
export async function POST(req: NextRequest) {
  const g = guardUser(req, { write: true });
  if (!g.ok) return g.res;
  const body = await readJson(req, 2048);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  const email = normEmail(d.email);
  if (!email) return json({ error: "Проверьте адрес почты", fields: { email: "Проверьте адрес почты" } }, 400);
  if (typeof d.password !== "string" || !verifyPassword(d.password, g.user.pass)) return json({ error: "Неверный пароль", fields: { password: "Неверный пароль" } }, 400);
  if (email === g.user.email.toLowerCase()) return fail(400, "Это ваша текущая почта");
  if (emailBanned(email)) return json({ error: "Эта почта закрыта администратором", fields: { email: "Эта почта закрыта администратором" } }, 403);
  if (userByEmail(email)) return json({ error: "Эта почта уже занята", fields: { email: "Эта почта уже занята" } }, 409);
  if (limited(`email:${g.user.id}`, 5, 3600000)) return fail(429, "Слишком много писем — попробуйте через час");
  const { code, link } = newCode(g.user.id, "email", email);
  const sent = await sendEmailChange(email, g.user.nick, code, link);
  return sent ? json({ ok: true }) : fail(503, "Не удалось отправить письмо. Попробуйте позже.");
}
