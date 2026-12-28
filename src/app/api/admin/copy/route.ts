import type { NextRequest } from "next/server";
import { logAction } from "@/server/content";
import { cpForget, cpInfo, cpLinkCode, cpSetToken, cpUnlink } from "@/server/copyBot";
import { fail, guardAdmin, json, readJson } from "@/server/http";
import { limited } from "@/server/limit";
import { whoName } from "@/server/moderation";
import { buildCopy } from "@/server/siteCopy";

export const dynamic = "force-dynamic";

// рабочая копия сайта: ?file=1 — скачать архив, без него — состояние бота
export async function GET(req: NextRequest) {
  const g = guardAdmin(req, false);
  if (!g.ok) return g.res;
  if (req.nextUrl.searchParams.get("file") !== "1") return json(cpInfo());
  if (limited(`copy:${g.admin.id}`, 10, 10 * 60000)) return fail(429, "Слишком часто — подождите несколько минут");
  try {
    const c = await buildCopy();
    logAction(whoName(g.admin.role, g.admin.login), "Скачал(а) рабочую копию сайта");
    return new Response(new Uint8Array(c.data), {
      headers: { "Content-Type": "application/zip", "Content-Disposition": `attachment; filename="${c.name}"`, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
    });
  } catch (e) {
    console.error("Рабочая копия:", e);
    return fail(500, "Не получилось собрать копию");
  }
}

export async function POST(req: NextRequest) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  const body = await readJson(req, 2048);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as { op?: unknown; token?: unknown; id?: unknown };
  const by = whoName(g.admin.role, g.admin.login);
  if (d.op === "token") {
    const r = await cpSetToken(d.token);
    if (!r.ok) return fail(400, r.error || "Не получилось");
    logAction(by, "Подключил(а) бота для копии сайта");
  } else if (d.op === "forget") {
    cpForget();
    logAction(by, "Отключил(а) бота для копии сайта");
  } else if (d.op === "unlink") {
    cpUnlink(d.id);
    logAction(by, "Отвязал(а) чат от бота для копии сайта");
  } else if (d.op === "link") {
    const r = cpLinkCode(g.admin.id);
    if (!r) return fail(400, "Сначала сохраните токен бота");
    return json({ ...cpInfo(), url: r });
  } else return fail(400, "Неизвестное действие");
  return json(cpInfo());
}
