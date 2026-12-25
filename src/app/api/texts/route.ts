import type { NextRequest } from "next/server";
import { canOpenServer, findWorkServer, roleOfUser } from "@/server/catalog";
import { adminFromRequest } from "@/server/auth";
import { readKey } from "@/server/content";
import { fail, json } from "@/server/http";
import { userFromRequest } from "@/server/users";

export const dynamic = "force-dynamic";

/*
  Тексты глав книги — только те, что открыты этому читателю (гость / зарегистрированный / подписчик).
  Закрытые главы сервер не отдаёт вовсе, поэтому обойти замок в браузере нельзя.
*/
export function GET(req: NextRequest) {
  const slug = req.nextUrl.searchParams.get("work") || "";
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return fail(400, "Неверный адрес");
  const only = req.nextUrl.searchParams.get("ch"); // нужен текст одной главы
  const graphic = req.nextUrl.searchParams.get("part") === "graphic"; // подпись к «Графике» — по доступу графики
  const work = findWorkServer(slug);
  if (!work) return fail(404, "Нет такой книги");
  // вошедший администратор (автор, супруга) видит всё — для проверки опубликованного
  const role = adminFromRequest(req) ? "subscriber" : roleOfUser(userFromRequest(req));
  // тексты лежат в полном каталоге из админки
  const full = readKey("catalog");
  const src = Array.isArray(full) ? (full as typeof work[]).find((w) => w.slug === slug) : undefined;
  const out: Record<string, string> = {};
  for (const c of work.chapters || []) {
    if (only && c.slug !== only) continue;
    if (!canOpenServer(role, work, c, graphic ? "image" : "text")) continue;
    const full = src?.chapters?.find((x) => x.slug === c.slug);
    const t = graphic ? full?.gtext : full?.text;
    if (typeof t === "string" && t.trim()) out[c.slug] = t;
  }
  return json({ role, texts: out });
}
