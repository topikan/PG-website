import type { NextRequest } from "next/server";
import { clientIp } from "@/server/auth";
import { fail, json } from "@/server/http";
import { limitedFast } from "@/server/limit";
import { photoKeys, SLUG } from "@/server/mediaAccess";
import { playUrl, s3Enabled, thumbOf } from "@/server/s3";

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
  if (!SLUG.test(slug) || !SLUG.test(ch)) return fail(400, "Неверный адрес");
  if (limitedFast(`photos:${clientIp(req)}`, 3000, 10 * 60000)) return fail(429, "Слишком много запросов — подождите немного");
  if (!s3Enabled()) return fail(404, "Фото нет");
  const r = photoKeys(req, slug, ch, q.get("part") === "graphic");
  if (!r.ok) return fail(r.code, r.error);
  const items = [];
  if (r.open) for (const k of r.keys) items.push({ key: k, thumb: await playUrl(thumbOf(k), TTL), full: await playUrl(k, TTL) });
  else for (const k of r.keys.slice(0, r.thumbs)) items.push({ thumb: await playUrl(thumbOf(k), TTL) });
  const res = json({ items, ttl: TTL, open: r.open, count: r.keys.length });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
