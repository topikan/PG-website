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

// временная ссылка на прослушивание/просмотр; null — закрыто или файла нет
export async function mediaUrl(work: string, ch: string, f: "audio" | "video"): Promise<{ url: string; ttl: number } | null> {
  try {
    const r = await fetch(`${base}/api/media/?work=${encodeURIComponent(work)}&ch=${encodeURIComponent(ch)}&f=${f}`, { cache: "no-store", credentials: "same-origin" });
    if (!r.ok) return null;
    const j = await r.json();
    return typeof j?.url === "string" && /^https?:\/\//.test(j.url) ? { url: j.url, ttl: Number(j.ttl) || 3600 } : null;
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
