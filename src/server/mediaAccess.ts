import "server-only";
import type { NextRequest } from "next/server";
import { adminFromRequest } from "./auth";
import { canOpenPart, canOpenServer, catalogServer, roleOfUser } from "./catalog";
import { readKey } from "./content";
import { isMediaKey, isPhotoKey } from "./s3";
import { userFromRequest } from "./users";

/*
  Кому какой файл открыт — одни правила и для временных ссылок на хранилище (/api/media/, /api/media/photos/),
  и для запасного пути через сам сайт (/api/media/file/).
*/
type Bad = { ok: false; code: number; error: string };
export const SLUG = /^[a-z0-9-]{1,80}$/;

export function audioVideoKey(req: NextRequest, slug: string, ch: string, f: "audio" | "video"): { ok: true; key: string } | Bad {
  const bad = (code: number, error: string): Bad => ({ ok: false, code, error });
  const work = catalogServer().find((w) => w.slug === slug);
  const admin = adminFromRequest(req);
  // официальный саундтрек книги — после бесплатной регистрации (просьба автора 22.12.2026)
  const ost = /^ost-(\d{1,3})$/.exec(ch);
  if (ost && f === "audio") {
    if (!admin && roleOfUser(userFromRequest(req)) === "guest") return bad(401, "Саундтрек откроется после бесплатной регистрации на сайте и подтверждения почты");
    const t = work && !(work.draft && !admin) ? work.soundtrack?.[Number(ost[1]) - 1] : undefined;
    return t && isMediaKey(t.file) ? { ok: true, key: t.file } : bad(404, "Файл ещё не загружен");
  }
  const c = work?.chapters?.find((x) => x.slug === ch);
  if (!work || !c || (work.draft && !admin)) return bad(404, "Нет такой главы");
  const role = admin ? "subscriber" : roleOfUser(userFromRequest(req));
  if (!canOpenPart(role, work, c, f)) return bad(403, "Эта глава вам пока закрыта");
  const key = c.files?.[f];
  return isMediaKey(key) ? { ok: true, key } : bad(404, "Файл ещё не загружен");
}

// фото главы: keys — все, open — открыты ли полные; закрытым видны только первые миниатюры (thumbs)
export function photoKeys(req: NextRequest, slug: string, ch: string, graphic: boolean): { ok: true; keys: string[]; open: boolean; thumbs: number } | Bad {
  const work = catalogServer().find((w) => w.slug === slug);
  const admin = adminFromRequest(req);
  const c = work?.chapters?.find((x) => x.slug === ch);
  if (!work || !c || (work.draft && !admin)) return { ok: false, code: 404, error: "Нет такой записи" };
  const role = admin ? "subscriber" : roleOfUser(userFromRequest(req));
  // graphic — картинки «Графики», по её доступу; иначе — фото к главе, по доступу текста, аудио или видео
  const open = graphic ? canOpenServer(role, work, c, "image") : c.formats.some((f) => f !== "image" && canOpenServer(role, work, c, f));
  // ключи фото есть только в полном каталоге (наружу не отдаются)
  const full = readKey("catalog");
  const src = Array.isArray(full) ? (full as { slug: string; chapters?: { slug: string; photos?: unknown[]; gphotos?: unknown[] }[] }[]).find((w) => w.slug === slug) : undefined;
  const sc = src?.chapters?.find((x) => x.slug === ch);
  const keys = ((graphic ? sc?.gphotos : sc?.photos) || []).filter(isPhotoKey);
  // закрытый комикс: видна миниатюра только первой страницы
  return { ok: true, keys, open, thumbs: open ? keys.length : graphic ? 1 : 3 };
}
