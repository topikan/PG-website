import type { NextRequest } from "next/server";
import { logAction } from "@/server/content";
import { fail, guardAdmin, json, readJson } from "@/server/http";
import { s3Enabled } from "@/server/s3";
import { clean, scan } from "@/server/storage";

// Очистка хранилища от файлов, которые сайт больше не использует (админка → «Google Диск» → «Хранилище»)
export const dynamic = "force-dynamic";
const who = (role: string, login: string) => `${role === "pavel" ? "Павел" : "Супруга"} (${login})`;
const gb = (b: number) => `${(b / 1024 ** 3).toFixed(2)} ГБ`;

export async function GET(req: NextRequest) {
  const g = guardAdmin(req, false);
  if (!g.ok) return g.res;
  if (!s3Enabled()) return fail(503, "Хранилище не подключено");
  try {
    const s = await scan();
    return json({ ...s, orphans: s.orphans.slice(0, 100), count: s.orphans.length });
  } catch (e) {
    console.error("storage:", (e as Error).message);
    return fail(502, "Хранилище не ответило — попробуйте ещё раз");
  }
}

export async function POST(req: NextRequest) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  const body = await readJson(req, 1024);
  if (!body.ok) return body.res;
  if ((body.data as { op?: unknown } | null)?.op !== "clean") return fail(400, "Неизвестное действие");
  try {
    const r = await clean();
    if (!r.ok) return fail(409, r.error);
    logAction(who(g.admin.role, g.admin.login), `Очистил(а) хранилище: удалено неиспользуемых файлов ${r.removed} (${gb(r.bytes)})`);
    return json(r);
  } catch (e) {
    console.error("storage:", (e as Error).message);
    return fail(502, "Хранилище не ответило — попробуйте ещё раз");
  }
}
