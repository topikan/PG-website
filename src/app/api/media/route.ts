import type { NextRequest } from "next/server";
import { adminFromRequest, clientIp } from "@/server/auth";
import { canOpenPart, catalogServer, roleOfUser } from "@/server/catalog";
import { fail, json } from "@/server/http";
import { limitedFast } from "@/server/limit";
import { isMediaKey, playUrl, s3Enabled } from "@/server/s3";
import { userFromRequest } from "@/server/users";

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
  if (!/^[a-z0-9-]{1,80}$/.test(slug) || !/^[a-z0-9-]{1,80}$/.test(ch) || (f !== "audio" && f !== "video")) return fail(400, "Неверный адрес");
  if (limitedFast(`media:${clientIp(req)}`, 900, 10 * 60000)) return fail(429, "Слишком много запросов — подождите немного");
  if (!s3Enabled()) return fail(404, "Файла нет");
  const work = catalogServer().find((w) => w.slug === slug);
  const admin = adminFromRequest(req);
  // официальный саундтрек книги — после бесплатной регистрации (просьба автора 22.12.2026)
  const ost = /^ost-(\d{1,3})$/.exec(ch);
  if (ost && f === "audio") {
    if (!admin && roleOfUser(userFromRequest(req)) === "guest") return fail(401, "Саундтрек откроется после бесплатной регистрации на сайте");
    const t = work && !(work.draft && !admin) ? work.soundtrack?.[Number(ost[1]) - 1] : undefined;
    if (!t || !isMediaKey(t.file)) return fail(404, "Файл ещё не загружен");
    const r = json({ url: await playUrl(t.file, TTL), ttl: TTL });
    r.headers.set("Cache-Control", "no-store");
    return r;
  }
  const c = work?.chapters?.find((x) => x.slug === ch);
  if (!work || !c || (work.draft && !admin)) return fail(404, "Нет такой главы");
  const role = admin ? "subscriber" : roleOfUser(userFromRequest(req));
  if (!canOpenPart(role, work, c, f)) return fail(403, "Эта глава вам пока закрыта");
  const key = c.files?.[f];
  if (!isMediaKey(key)) return fail(404, "Файл ещё не загружен");
  const res = json({ url: await playUrl(key, TTL), ttl: TTL });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
