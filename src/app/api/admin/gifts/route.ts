import { queueInfo } from "@/server/notify";
import type { NextRequest } from "next/server";
import { logAction } from "@/server/content";
import { first5Start, first5State, getExclude, kvSet, rouletteHistory, rouletteInfo, rouletteOn } from "@/server/gifts";
import { fail, guardAdmin, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";
const who = (role: string, login: string) => `${role === "pavel" ? "Павел" : "Супруга"} (${login})`;

// Подарки подпиской: «первые 5» и «Городенская рулетка» — состояние и включение
export async function GET(req: NextRequest) {
  const g = guardAdmin(req, false);
  if (!g.ok) return g.res;
  return json({ first5: first5State(), roulette: { ...rouletteInfo(), history: rouletteHistory(), exclude: getExclude() }, mail: queueInfo() });
}

export async function POST(req: NextRequest) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  const body = await readJson(req, 4096);
  if (!body.ok) return body.res;
  const op = (body.data as { op?: unknown } | null)?.op;
  if (op === "exclude") {
    const t = (body.data as { text?: unknown }).text;
    if (typeof t !== "string" || t.length > 2000) return fail(400, "Слишком длинный список");
    kvSet("rouletteExclude", t.trim());
    logAction(who(g.admin.role, g.admin.login), "Изменил(а), кто не участвует в розыгрыше");
    return json({ ok: true });
  }
  const by = who(g.admin.role, g.admin.login);
  switch (op) {
    case "first5-on":
      first5Start(true);
      logAction(by, "Включил(а) подарок первым 5 зарегистрированным");
      break;
    case "first5-off":
      first5Start(false);
      logAction(by, "Выключил(а) подарок первым 5 зарегистрированным");
      break;
    case "roulette-on":
      rouletteOn(true);
      logAction(by, "Включил(а) розыгрыш платных подписок");
      break;
    case "roulette-off":
      rouletteOn(false);
      logAction(by, "Выключил(а) розыгрыш платных подписок");
      break;
    default:
      return fail(400, "Неизвестная команда");
  }
  return json({ ok: true });
}
