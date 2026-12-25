import type { NextRequest } from "next/server";
import { clientIp } from "@/server/auth";
import { fail, json } from "@/server/http";
import { limitedFast } from "@/server/limit";
import { audioVideoKey, SLUG } from "@/server/mediaAccess";
import { playUrl, s3Enabled } from "@/server/s3";

export const dynamic = "force-dynamic";

// ссылка живёт 15 минут: из «F12 → Сеть» её не перешлёшь — через 15 минут она мертва.
// Плеер сам берёт новую, когда старая истекла (на паузе или при перемотке), и продолжает с того же места.
const TTL = Number(process.env.PG_MEDIA_TTL) || 15 * 60;

/*
  Временная ссылка на аудио или видео главы — только если глава открыта этому слушателю
  (гость / зарегистрированный / подписчик — те же правила, что у текстов). Закрытым — 403, ссылки нет вовсе.
*/
export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams;
  const slug = q.get("work") || "";
  const ch = q.get("ch") || "";
  const f = q.get("f");
  if (!SLUG.test(slug) || !SLUG.test(ch) || (f !== "audio" && f !== "video")) return fail(400, "Неверный адрес");
  if (limitedFast(`media:${clientIp(req)}`, 900, 10 * 60000)) return fail(429, "Слишком много запросов — подождите немного");
  if (!s3Enabled()) return fail(404, "Файла нет");
  const r = audioVideoKey(req, slug, ch, f);
  if (!r.ok) return fail(r.code, r.error);
  const res = json({ url: await playUrl(r.key, TTL), ttl: TTL });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
