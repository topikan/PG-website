import type { NextRequest } from "next/server";
import { fail, guardUser, json, readJson } from "@/server/http";
import { dropSub, hasSubs, pushPublicKey, pushTo, saveSub } from "@/server/push";
import { userFromRequest } from "@/server/users";
import { limited } from "@/server/limit";

/*
  Push-уведомления этого устройства (кабинет → «Настройки»).
  GET — ключ сайта для браузера и есть ли у человека устройства с push; POST {sub} — включить на этом устройстве,
  POST {test:true} — прислать проверочное уведомление; DELETE {endpoint} — выключить.
*/
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const u = userFromRequest(req);
  return json({ key: pushPublicKey(), on: u ? hasSubs(u.id) : false });
}

export async function POST(req: NextRequest) {
  const g = guardUser(req, { write: true, confirmed: true });
  if (!g.ok) return g.res;
  const body = await readJson(req, 4096);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as { sub?: unknown; test?: unknown };
  if (d.test === true) {
    if (limited(`pushtest:${g.user.id}`, 5, 10 * 60000)) return fail(429, "Слишком часто — попробуйте позже");
    const n = await pushTo([g.user.id], { title: "Паль Городенский", body: "Уведомления включены — так будут приходить новинки сайта", url: "/", tag: "test" });
    return json({ ok: n > 0, sent: n });
  }
  if (!saveSub(g.user.id, d.sub)) return fail(400, "Браузер прислал неверную подписку на уведомления");
  return json({ ok: true });
}

export async function DELETE(req: NextRequest) {
  const g = guardUser(req, { write: true });
  if (!g.ok) return g.res;
  const body = await readJson(req, 2048);
  if (!body.ok) return body.res;
  dropSub(g.user.id, (body.data as { endpoint?: unknown } | null)?.endpoint);
  return json({ ok: true });
}
