import type { NextRequest } from "next/server";
import { adminFromRequest, clientIp } from "@/server/auth";
import { canOpenServer, catalogServer, roleOfUser } from "@/server/catalog";
import { readKey } from "@/server/content";
import { fail, json } from "@/server/http";
import { limitedFast } from "@/server/limit";
import { isPhotoKey, playUrl, s3Enabled, thumbOf } from "@/server/s3";
import { userFromRequest } from "@/server/users";

export const dynamic = "force-dynamic";
const TTL = Number(process.env.PG_MEDIA_TTL) || 15 * 60;

/*
  Фото к главе / записи — временные ссылки (15 минут).
  Миниатюры (первые 3 — для «веера» под главой) видны всем; сами фото — только тем, кому глава открыта
  (хоть в одной из её версий: аудио, видео или текст). Закрытым — только миниатюры, без полных фото.
*/
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const slug = q.get("work") || "";
  const ch = q.get("ch") || "";
  if (!/^[a-z0-9-]{1,80}$/.test(slug) || !/^[a-z0-9-]{1,80}$/.test(ch)) return fail(400, "Неверный адрес");
  if (limitedFast(`photos:${clientIp(req)}`, 3000, 10 * 60000)) return fail(429, "Слишком много запросов — подождите немного");
  if (!s3Enabled()) return fail(404, "Фото нет");
  const work = catalogServer().find((w) => w.slug === slug);
  const admin = adminFromRequest(req);
  const c = work?.chapters?.find((x) => x.slug === ch);
  if (!work || !c || (work.draft && !admin)) return fail(404, "Нет такой записи");
  const role = admin ? "subscriber" : roleOfUser(userFromRequest(req));
  // part=graphic — картинки «Графики», по её доступу; иначе — фото к главе, по доступу текста, аудио или видео
  const graphic = q.get("part") === "graphic";
  const open = graphic ? canOpenServer(role, work, c, "image") : c.formats.some((f) => f !== "image" && canOpenServer(role, work, c, f));
  // закрытый комикс: видна миниатюра только первой страницы
  // ключи фото есть только в полном каталоге (наружу не отдаются)
  const full = readKey("catalog");
  const src = Array.isArray(full) ? (full as { slug: string; chapters?: { slug: string; photos?: unknown[]; gphotos?: unknown[] }[] }[]).find((w) => w.slug === slug) : undefined;
  const sc = src?.chapters?.find((x) => x.slug === ch);
  const keys = ((graphic ? sc?.gphotos : sc?.photos) || []).filter(isPhotoKey);
  const items = [];
  if (open) for (const k of keys) items.push({ key: k, thumb: await playUrl(thumbOf(k), TTL), full: await playUrl(k, TTL) });
  else for (const k of keys.slice(0, graphic ? 1 : 3)) items.push({ thumb: await playUrl(thumbOf(k), TTL) });
  const res = json({ items, ttl: TTL, open, count: keys.length });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
