import type { NextRequest } from "next/server";
import { logAction } from "@/server/content";
import { fail, guardAdmin, json, readJson } from "@/server/http";
import {
  abortUpload,
  AUDIO_EXT,
  ensureCors,
  finishUpload,
  isMediaKey,
  isPhotoKey,
  MAX_SIZE,
  newPhotoKey,
  putUrl,
  thumbOf,
  newKey,
  partSizeFor,
  partUrls,
  playUrl,
  s3Enabled,
  startUpload,
  VIDEO_EXT,
} from "@/server/s3";

export const dynamic = "force-dynamic";
const who = (role: string, login: string) => `${role === "pavel" ? "Павел" : "Супруга"} (${login})`;
const UPLOAD_ID = /^[A-Za-z0-9._~+/=-]{1,1024}$/;

/*
  Загрузка аудио и видео из админки прямо в хранилище (по частям, с продолжением при обрыве).
  op: start — завести загрузку (сервер сам придумывает имя файла), parts — ссылки на части,
      complete — собрать файл, abort — отменить, preview — послушать загруженное (только админам).
  Только вошедшие администраторы. Сам файл через сайт не идёт.
*/
export async function POST(req: NextRequest) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  if (!s3Enabled()) return fail(503, "Хранилище ещё не подключено на сервере");
  const body = await readJson(req, 256 * 1024);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  try {
    switch (d.op) {
      case "start": {
        const kind = d.kind === "audio" || d.kind === "video" ? d.kind : null;
        if (!kind) return fail(400, "Неверный вид файла");
        const name = typeof d.name === "string" ? d.name : "";
        const ext = (name.split(".").pop() || "").toLowerCase();
        const allowed: readonly string[] = kind === "audio" ? AUDIO_EXT : VIDEO_EXT;
        if (!allowed.includes(ext))
          return fail(400, kind === "audio" ? `Аудио: ${AUDIO_EXT.join(", ")}` : `Видео: ${VIDEO_EXT.join(", ")}`);
        const size = typeof d.size === "number" && Number.isFinite(d.size) ? Math.floor(d.size) : 0;
        if (size <= 0) return fail(400, "Пустой файл");
        if (size > MAX_SIZE) return fail(400, "Файл больше 20 ГБ");
        await ensureCors(req.headers.get("origin") || "");
        const key = newKey(kind, ext);
        const uploadId = await startUpload(key, ext);
        const partSize = partSizeFor(size);
        return json({ key, uploadId, partSize, count: Math.ceil(size / partSize) });
      }
      case "parts": {
        if (!isMediaKey(d.key) || typeof d.uploadId !== "string" || !UPLOAD_ID.test(d.uploadId)) return fail(400, "Неверная загрузка");
        const nums = Array.isArray(d.numbers) ? d.numbers.filter((n): n is number => Number.isInteger(n) && (n as number) >= 1 && (n as number) <= 10000) : [];
        if (!nums.length || nums.length > 50) return fail(400, "Неверные части");
        return json({ urls: await partUrls(d.key, d.uploadId, nums) });
      }
      case "complete": {
        if (!isMediaKey(d.key) || typeof d.uploadId !== "string" || !UPLOAD_ID.test(d.uploadId)) return fail(400, "Неверная загрузка");
        const parts = Array.isArray(d.parts)
          ? d.parts
              .map((p) => p as { n?: unknown; etag?: unknown })
              .filter((p) => Number.isInteger(p.n) && typeof p.etag === "string" && /^"?[A-Za-z0-9-]{1,80}"?$/.test(p.etag))
              .map((p) => ({ n: p.n as number, etag: p.etag as string }))
          : [];
        if (!parts.length || parts.length > 10000) return fail(400, "Нет частей файла");
        parts.sort((a, b) => a.n - b.n);
        const r = await finishUpload(d.key, d.uploadId, parts);
        const mb = Math.round(r.size / 1024 / 1024);
        logAction(who(g.admin.role, g.admin.login), `Загрузил(а) ${d.key.startsWith("video/") ? "видео" : "аудио"} (${mb} МБ)`);
        return json({ ok: true, key: d.key, size: r.size });
      }
      case "abort": {
        if (isMediaKey(d.key) && typeof d.uploadId === "string" && UPLOAD_ID.test(d.uploadId)) await abortUpload(d.key, d.uploadId);
        return json({ ok: true });
      }
      case "photo": {
        // новое фото: две ссылки — на само фото и на уменьшенную копию (обе браузер готовит сам, в JPEG)
        await ensureCors(req.headers.get("origin") || "");
        const key = newPhotoKey();
        return json({ key, put: await putUrl(key, "image/jpeg"), putThumb: await putUrl(thumbOf(key), "image/jpeg") });
      }
      case "photo_urls": {
        // показать загруженные фото в админке
        const keys = Array.isArray(d.keys) ? d.keys.filter(isPhotoKey).slice(0, 200) : [];
        const out = [];
        for (const k of keys) out.push({ key: k, thumb: await playUrl(thumbOf(k), 3600), full: await playUrl(k, 3600) });
        return json({ items: out });
      }
      case "photo_log": {
        const n = typeof d.count === "number" && d.count > 0 && d.count < 1000 ? Math.floor(d.count) : 1;
        logAction(who(g.admin.role, g.admin.login), `Загрузил(а) фото: ${n} шт.`);
        return json({ ok: true });
      }
      case "preview": {
        if (!isMediaKey(d.key)) return fail(400, "Неверный файл");
        return json({ url: await playUrl(d.key, 3600) });
      }
      default:
        return fail(400, "Неизвестное действие");
    }
  } catch (e) {
    console.error("s3:", (e as Error).name, (e as Error).message);
    return fail(502, "Хранилище не ответило — попробуйте ещё раз");
  }
}
