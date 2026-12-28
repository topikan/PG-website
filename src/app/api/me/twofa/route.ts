import type { NextRequest } from "next/server";
import { verifyPassword } from "@/server/auth";
import { getDb } from "@/server/db";
import { fail, guardUser, json, readJson } from "@/server/http";
import { limited } from "@/server/limit";

export const dynamic = "force-dynamic";

// вход с кодом из письма: включить или выключить (нужен пароль)
export async function POST(req: NextRequest) {
  const g = guardUser(req, { write: true, confirmed: true });
  if (!g.ok) return g.res;
  if (limited(`pass:${g.user.id}`, 10, 3600000)) return fail(429, "Слишком много попыток — попробуйте через час");
  const body = await readJson(req, 2048);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as { on?: unknown; password?: unknown };
  if (typeof d.on !== "boolean") return fail(400, "Неверный запрос");
  if (typeof d.password !== "string" || d.password.length > 128 || !verifyPassword(d.password, g.user.pass)) return fail(400, "Неверный пароль");
  getDb().prepare("UPDATE users SET twofa = ? WHERE id = ?").run(d.on ? 1 : 0, g.user.id);
  getDb().prepare("DELETE FROM codes WHERE user_id = ? AND kind = 'login'").run(g.user.id);
  return json({ ok: true, on: d.on });
}
