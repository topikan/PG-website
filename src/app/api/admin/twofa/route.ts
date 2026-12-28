import type { NextRequest } from "next/server";
import { clientIp, dropOtherAdminSessions } from "@/server/auth";
import { logAction } from "@/server/content";
import { fail, guardAdmin, json, readJson } from "@/server/http";
import { whoName } from "@/server/moderation";
import { tgAdminLinked } from "@/server/telegram";
import { twofaCheck, twofaDisable, twofaEnable, twofaInfo, twofaStart } from "@/server/twofa";

export const dynamic = "force-dynamic";
const info = (id: number) => ({ ...twofaInfo(id), linked: tgAdminLinked(id) });

export function GET(req: NextRequest) {
  const g = guardAdmin(req, false);
  return g.ok ? json(info(g.admin.id)) : g.res;
}

// вход с кодом — каждый включает и выключает себе сам; любое изменение подтверждается кодом
export async function POST(req: NextRequest) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  const body = await readJson(req, 2048);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as { op?: unknown; step?: unknown; ticket?: unknown; code?: unknown };
  const id = g.admin.id;
  if (d.op !== "on" && d.op !== "off" && d.op !== "codes") return fail(400, "Неизвестное действие");
  const on = twofaInfo(id).on;
  if ((d.op === "on") === on) return fail(409, on ? "Вход с кодом уже включён" : "Вход с кодом выключен");
  if (d.step === "send") {
    if (d.op === "on" && !tgAdminLinked(id)) return fail(400, "Сначала привяжите свой Telegram — кнопка выше");
    const r = await twofaStart(g.admin, d.op, clientIp(req));
    if ("error" in r) return fail(429, r.error);
    if (!r.sent && d.op === "on") return fail(502, "Бот не смог прислать код. Нажмите \"Проверить\" выше и убедитесь, что сообщения доходят.");
    return json(r);
  }
  const c = twofaCheck(d.ticket, d.code, d.op);
  if (!c.ok || c.admin.id !== id) return fail(400, c.ok ? "Код не подошёл" : c.error);
  const by = whoName(g.admin.role, g.admin.login);
  if (d.op === "off") {
    twofaDisable(id);
    logAction(by, "Выключил(а) вход с кодом");
    return json(info(id));
  }
  const codes = twofaEnable(id);
  if (d.op === "on") dropOtherAdminSessions(req, id);
  logAction(by, d.op === "on" ? "Включил(а) вход с кодом" : "Получил(а) новые запасные коды");
  return json({ ...info(id), codes });
}
