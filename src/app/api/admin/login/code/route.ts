import type { NextRequest } from "next/server";
import { clientIp, COOKIE, cookieOptions, newSession, sameOrigin } from "@/server/auth";
import { logAction } from "@/server/content";
import { fail, json, readJson } from "@/server/http";
import { limited } from "@/server/limit";
import { whoName } from "@/server/moderation";
import { twofaCheck, twofaInfo } from "@/server/twofa";

export const dynamic = "force-dynamic";

// второй шаг входа в админку: код из Telegram или запасной
export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail(403, "Запрос отклонён");
  const ip = clientIp(req);
  if (limited(`2faip:${ip}`, 30, 15 * 60000)) return fail(429, "Слишком много попыток. Подождите 15 минут.");
  const body = await readJson(req, 2048);
  if (!body.ok) return body.res;
  const { ticket, code } = (body.data || {}) as { ticket?: unknown; code?: unknown };
  const r = twofaCheck(ticket, code, "login");
  if (!r.ok) return fail(401, r.error);
  logAction(whoName(r.admin.role, r.admin.login), r.backup ? `Вошёл(ла) в админку по запасному коду (осталось: ${twofaInfo(r.admin.id).backupLeft})` : "Вошёл(ла) в админку");
  const res = json({ ok: true, login: r.admin.login, role: r.admin.role });
  res.cookies.set(COOKIE, newSession(r.admin.id, ip), cookieOptions);
  return res;
}
