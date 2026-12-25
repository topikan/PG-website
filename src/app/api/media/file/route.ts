import type { NextRequest } from "next/server";
import { clientIp } from "@/server/auth";
import { fail } from "@/server/http";
import { limitedFast } from "@/server/limit";
import { audioVideoKey, photoKeys, SLUG } from "@/server/mediaAccess";
import { openObject, s3Enabled, thumbOf } from "@/server/s3";

export const dynamic = "force-dynamic";

/*
  Запасной путь: файл через сам сайт, а не прямо из хранилища.
  Нужен тем, у кого провайдер не пропускает адрес хранилища (сайт открывается, а звук и фото — нет).
  Браузер переходит сюда сам, только если прямая ссылка не открылась (см. lib/media.ts).
  Доступ проверяется при каждом запросе — по тем же правилам, что и ссылки.
*/
const MAX_ALL = 120; // одновременных передач на весь сайт
const MAX_IP = 12; // … и на один адрес
const IDLE = 3 * 60000; // слушатель на паузе и ничего не забирает — соединение не держим
const g = globalThis as { pgStreams?: Map<string, number> };
const streams = (g.pgStreams ??= new Map());

export async function GET(req: NextRequest) {
  // только со страниц сайта: чужой сайт или прямая ссылка в адресной строке наш канал не занимают
  const site = req.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return fail(403, "Файл открывается только на сайте");
  const q = req.nextUrl.searchParams;
  const slug = q.get("work") || "";
  const ch = q.get("ch") || "";
  const f = q.get("f");
  if (!SLUG.test(slug) || !SLUG.test(ch) || (f !== "audio" && f !== "video" && f !== "photo")) return fail(400, "Неверный адрес");
  const ip = clientIp(req);
  if (limitedFast(`mfile:${ip}`, 1500, 10 * 60000)) return fail(429, "Слишком много запросов — подождите немного");
  if (!s3Enabled()) return fail(404, "Файла нет");

  let key: string;
  if (f === "photo") {
    const n = Number(q.get("n"));
    const r = photoKeys(req, slug, ch, q.get("part") === "graphic");
    if (!r.ok) return fail(r.code, r.error);
    if (!Number.isInteger(n) || n < 0 || n >= Math.min(r.keys.length, r.thumbs)) return fail(404, "Нет такого фото");
    const thumb = q.get("size") !== "full";
    if (!thumb && !r.open) return fail(403, "Эта глава вам пока закрыта");
    key = thumb ? thumbOf(r.keys[n]) : r.keys[n];
  } else {
    const r = audioVideoKey(req, slug, ch, f);
    if (!r.ok) return fail(r.code, r.error);
    key = r.key;
  }

  const range = req.headers.get("range") || undefined;
  if (range && !/^bytes=(\d{1,15}-\d{0,15}|-\d{1,15})$/.test(range)) return fail(416, "Неверный диапазон");

  let all = 0;
  for (const v of streams.values()) all += v;
  if (all >= MAX_ALL || (streams.get(ip) || 0) >= MAX_IP) return fail(503, "Сейчас слишком много слушателей — попробуйте через минуту");
  streams.set(ip, (streams.get(ip) || 0) + 1);
  let freed = false;
  const free = () => {
    if (freed) return;
    freed = true;
    const v = (streams.get(ip) || 1) - 1;
    if (v > 0) streams.set(ip, v);
    else streams.delete(ip);
  };

  let o: Awaited<ReturnType<typeof openObject>>;
  try {
    o = await openObject(key, range);
  } catch (e) {
    free();
    const code = (e as { $metadata?: { httpStatusCode?: number } })?.$metadata?.httpStatusCode;
    return code === 416 ? fail(416, "Неверный диапазон") : code === 404 ? fail(404, "Файла нет") : fail(502, "Хранилище не ответило");
  }
  const src = o.body;
  let idle: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    clearTimeout(idle);
    free();
    src.destroy();
  };
  const wait = () => {
    clearTimeout(idle);
    idle = setTimeout(stop, IDLE);
  };
  src.once("close", stop);
  src.on("error", () => {});
  if (req.signal.aborted) stop();
  else req.signal.addEventListener("abort", stop, { once: true });
  const it = src[Symbol.asyncIterator]();
  const body = new ReadableStream<Uint8Array>(
    {
      // читаем из хранилища, только когда браузер готов принять ещё — память не растёт
      async pull(c) {
        wait();
        try {
          const r = await it.next();
          if (r.done) {
            stop();
            c.close();
          } else c.enqueue(new Uint8Array(r.value as Buffer));
        } catch (e) {
          stop();
          c.error(e);
        }
      },
      cancel: stop,
    },
    { highWaterMark: 2 },
  );
  const h = new Headers({
    "Content-Type": o.type,
    "Content-Disposition": "inline",
    "Accept-Ranges": "bytes",
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": f === "photo" ? "private, max-age=900" : "private, no-store",
  });
  if (o.length !== undefined) h.set("Content-Length", String(o.length));
  if (o.range) h.set("Content-Range", o.range);
  return new Response(body, { status: o.range ? 206 : 200, headers: h });
}
