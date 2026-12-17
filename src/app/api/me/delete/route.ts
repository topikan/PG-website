import type { NextRequest } from "next/server";
import { verifyPassword } from "@/server/auth";
import { getDb } from "@/server/db";
import { guardUser, json, readJson } from "@/server/http";
import { USER_COOKIE, userCookie } from "@/server/users";

export const dynamic = "force-dynamic";

// Удалить свой аккаунт (с паролем). Комментарии остаются как «удалённый пользователь», чтобы не рвать ветки ответов.
export async function POST(req: NextRequest) {
  const g = guardUser(req, { write: true });
  if (!g.ok) return g.res;
  const body = await readJson(req, 2048);
  if (!body.ok) return body.res;
  const p = (body.data as Record<string, unknown>)?.password;
  if (typeof p !== "string" || !verifyPassword(p, g.user.pass)) return json({ error: "Неверный пароль", fields: { password: "Неверный пароль" } }, 400);
  getDb().prepare("DELETE FROM users WHERE id = ?").run(g.user.id);
  const res = json({ ok: true });
  res.cookies.set(USER_COOKIE, "", { ...userCookie, maxAge: 0 });
  return res;
}
