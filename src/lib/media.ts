"use client";

import type { Chapter, Format } from "@/data/works";

/*
  Аудио и видео глав.
  - Посетитель: ссылку на файл даёт сервер (/api/media/) — только если глава ему открыта; ссылка временная.
  - Админка: загрузка прямо в хранилище по частям (с повтором при обрыве), длительность считает браузер до загрузки.
*/
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
export const MEDIA_KEY = /^(audio|video)\/[a-f0-9]{32}\.[a-z0-9]{2,4}$/;

// загружен ли файл этой версии (у посетителей — отметка has, у админки — сам ключ файла)
export const hasMedia = (c: Chapter, f: Format) => !!c.has?.includes(f) || MEDIA_KEY.test(c.files?.[f] || "");

/*
  У части слушателей провайдер не пропускает адрес хранилища: сайт открывается, а звук, видео и фото — нет.
  Тогда берём те же файлы через сам сайт (/api/media/file/). Запоминаем это на 12 часов, потом снова пробуем напрямую.
*/
const OFF = "pg-direct-off";
export function directOff(): boolean {
  try {
    return Date.now() - Number(localStorage.getItem(OFF) || 0) < 12 * 3600000;
  } catch {
    return false;
  }
}
export function setDirectOff(on: boolean) {
  try {
    if (on) localStorage.setItem(OFF, String(Date.now()));
    else localStorage.removeItem(OFF);
  } catch {}
}
// сколько секунд ждём прямую ссылку, прежде чем перейти на запасной путь
export const DIRECT_WAIT = 9;
const viaSite = (work: string, ch: string, rest: string) => `${base}/api/media/file/?work=${encodeURIComponent(work)}&ch=${encodeURIComponent(ch)}&${rest}`;

// временная ссылка на прослушивание/просмотр; null — закрыто или файла нет. direct — прямо из хранилища
export async function mediaUrl(work: string, ch: string, f: "audio" | "video", site = directOff()): Promise<{ url: string; ttl: number; direct: boolean } | null> {
  try {
    const r = await fetch(`${base}/api/media/?work=${encodeURIComponent(work)}&ch=${encodeURIComponent(ch)}&f=${f}`, { cache: "no-store", credentials: "same-origin" });
    if (!r.ok) return null;
    const j = await r.json();
    if (typeof j?.url !== "string" || !/^https?:\/\//.test(j.url)) return null;
    return site ? { url: viaSite(work, ch, `f=${f}`), ttl: 12 * 3600, direct: false } : { url: j.url, ttl: Number(j.ttl) || 3600, direct: true };
  } catch {
    return null;
  }
}

// «1:35:31» или «42:07»
export function fmtDuration(sec: number): string {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
}

// длительность файла на компьютере — до загрузки (браузер читает только заголовок файла)
export function fileDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const el = document.createElement(file.type.startsWith("video") || /\.(mp4|webm|mov|m4v)$/i.test(file.name) ? "video" : "audio");
    const url = URL.createObjectURL(file);
    let done = false;
    const end = (v: number | null) => {
      if (done) return;
      done = true;
      URL.revokeObjectURL(url);
      el.removeAttribute("src");
      resolve(v);
    };
    el.preload = "metadata";
    el.onloadedmetadata = () => end(Number.isFinite(el.duration) && el.duration > 0 ? el.duration : null);
    el.onerror = () => end(null);
    setTimeout(() => end(null), 15000);
    el.src = url;
  });
}

async function adm<T>(body: unknown): Promise<T> {
  const r = await fetch(`${base}/api/admin/media/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(body),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || `ошибка ${r.status}`);
  return j as T;
}

export type Upload = { cancel: () => void; done: Promise<{ key: string; size: number }> };

// Загрузка в хранилище: части по 16+ МБ, по 3 одновременно, каждая — до 4 попыток.
export function uploadMedia(file: File, kind: "audio" | "video", onProgress: (sent: number, total: number) => void): Upload {
  let cancelled = false;
  const xhrs = new Set<XMLHttpRequest>();
  const cancel = () => {
    cancelled = true;
    xhrs.forEach((x) => x.abort());
  };
  const putPart = (url: string, blob: Blob, onBytes: (n: number) => void) =>
    new Promise<string>((resolve, reject) => {
      const x = new XMLHttpRequest();
      xhrs.add(x);
      x.open("PUT", url);
      x.upload.onprogress = (e) => onBytes(e.loaded);
      x.onload = () => {
        xhrs.delete(x);
        const etag = x.getResponseHeader("ETag");
        if (x.status >= 200 && x.status < 300 && etag) resolve(etag);
        else reject(new Error(x.status >= 200 && x.status < 300 ? "Хранилище не вернуло ETag (настройка CORS)" : `часть не загрузилась (${x.status})`));
      };
      x.onerror = () => (xhrs.delete(x), reject(new Error("обрыв связи")));
      x.onabort = () => (xhrs.delete(x), reject(new Error("отменено")));
      x.send(blob);
    });

  const done = (async () => {
    const s = await adm<{ key: string; uploadId: string; partSize: number; count: number }>({ op: "start", kind, name: file.name, size: file.size });
    const sent = new Array<number>(s.count).fill(0);
    const report = () => onProgress(Math.min(file.size, sent.reduce((a, b) => a + b, 0)), file.size);
    const etags: { n: number; etag: string }[] = [];
    let next = 1;
    const worker = async () => {
      while (!cancelled && next <= s.count) {
        const n = next++;
        const blob = file.slice((n - 1) * s.partSize, Math.min(file.size, n * s.partSize));
        for (let attempt = 1; ; attempt++) {
          try {
            const { urls } = await adm<{ urls: Record<string, string> }>({ op: "parts", key: s.key, uploadId: s.uploadId, numbers: [n] });
            const etag = await putPart(urls[n], blob, (b) => ((sent[n - 1] = b), report()));
            sent[n - 1] = blob.size;
            report();
            etags.push({ n, etag });
            break;
          } catch (e) {
            if (cancelled || attempt >= 4) throw e;
            sent[n - 1] = 0;
            report();
            await new Promise((r) => setTimeout(r, 1500 * attempt));
          }
        }
      }
    };
    try {
      await Promise.all([worker(), worker(), worker()]);
      if (cancelled) throw new Error("отменено");
      return await adm<{ key: string; size: number }>({ op: "complete", key: s.key, uploadId: s.uploadId, parts: etags });
    } catch (e) {
      await adm({ op: "abort", key: s.key, uploadId: s.uploadId }).catch(() => {});
      throw e;
    }
  })();
  return { cancel, done };
}

export async function previewUrl(key: string): Promise<string> {
  const j = await adm<{ url: string }>({ op: "preview", key });
  return j.url;
}

// ---------- фото к главам / записям ----------
export type PhotoItem = { thumb: string; full?: string; key?: string }; // full — только если глава открыта

// ссылки на фото главы (только если глава открыта; ссылки живут 15 минут)
export async function photoUrls(work: string, ch: string, graphic = false): Promise<PhotoItem[] | null> {
  const r = await fetch(`${base}/api/media/photos/?work=${encodeURIComponent(work)}&ch=${encodeURIComponent(ch)}${graphic ? "&part=graphic" : ""}`, { credentials: "same-origin", cache: "no-store" });
  if (!r.ok) return null;
  const j = (await r.json().catch(() => null)) as { items?: PhotoItem[] } | null;
  const items = j?.items || [];
  if (!items.length) return items;
  const url = (n: number, size: string) => viaSite(work, ch, `f=photo&n=${n}&size=${size}${graphic ? "&part=graphic" : ""}`);
  if (!directOff() && (await directWorks(items[0].thumb, url(0, "thumb")))) return items;
  return items.map((x, n) => ({ ...x, thumb: url(n, "thumb"), full: x.full ? url(n, "full") : undefined }));
}

const loads = (src: string, ms: number) =>
  new Promise<boolean>((ok) => {
    const i = new Image();
    const t = setTimeout(() => ok(false), ms);
    i.onload = () => (clearTimeout(t), ok(true));
    i.onerror = () => (clearTimeout(t), ok(false));
    i.src = src;
  });
// один раз за визит: открывается ли хранилище напрямую. Не открылось, а через сайт то же фото открылось — значит, адрес закрыт
let probe: Promise<boolean> | null = null;
function directWorks(direct: string, site: string): Promise<boolean> {
  return (probe ??= (async () => {
    if (await loads(direct, DIRECT_WAIT * 1000)) return true;
    if (!(await loads(site, 15000))) return true; // не открылось нигде — дело не в адресе хранилища
    setDirectOff(true);
    return false;
  })());
}

// уменьшить картинку в браузере и сохранить в JPEG (без лишних данных вроде геометки из EXIF)
async function toJpeg(file: File, max: number, quality: number): Promise<Blob> {
  const bmp = await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions).catch(() => null);
  let w: number, h: number, src: CanvasImageSource;
  if (bmp) {
    w = bmp.width;
    h = bmp.height;
    src = bmp;
  } else {
    const img = new Image();
    const url = URL.createObjectURL(file);
    await new Promise((res, rej) => ((img.onload = res), (img.onerror = rej), (img.src = url)));
    URL.revokeObjectURL(url);
    w = img.naturalWidth;
    h = img.naturalHeight;
    src = img;
  }
  const k = Math.min(1, max / Math.max(w, h));
  const cw = Math.max(1, Math.round(w * k));
  const chh = Math.max(1, Math.round(h * k));
  const cv = document.createElement("canvas");
  cv.width = cw;
  cv.height = chh;
  const ctx = cv.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, cw, chh);
  ctx.drawImage(src, 0, 0, cw, chh);
  return new Promise((res, rej) => cv.toBlob((b) => (b ? res(b) : rej(new Error("Не удалось обработать фото"))), "image/jpeg", quality));
}

// загрузить одно фото: само (до 2400 px) и уменьшенная копия для сетки (до 640 px)
export async function uploadPhoto(file: File): Promise<string> {
  if (!/^image\//.test(file.type)) throw new Error("Это не картинка");
  if (file.size > 60 * 1024 * 1024) throw new Error("Фото больше 60 МБ");
  const [full, thumb] = await Promise.all([toJpeg(file, 2400, 0.86), toJpeg(file, 640, 0.8)]);
  const j = await adm<{ key: string; put: string; putThumb: string }>({ op: "photo" });
  for (const [url, body] of [
    [j.put, full],
    [j.putThumb, thumb],
  ] as const) {
    const r = await fetch(url, { method: "PUT", headers: { "Content-Type": "image/jpeg" }, body });
    if (!r.ok) throw new Error(`Хранилище не приняло фото (${r.status})`);
  }
  return j.key;
}

export async function adminPhotoUrls(keys: string[]): Promise<Record<string, PhotoItem>> {
  if (!keys.length) return {};
  const j = await adm<{ items: (PhotoItem & { key: string })[] }>({ op: "photo_urls", keys });
  return Object.fromEntries(j.items.map((x) => [x.key, { thumb: x.thumb, full: x.full }]));
}

export async function logPhotos(count: number) {
  await adm({ op: "photo_log", count }).catch(() => {});
}
