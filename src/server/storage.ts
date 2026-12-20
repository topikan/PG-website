import "server-only";
import { getDb } from "./db";
import { running } from "./drive";
import { listObjects, removeObject } from "./s3";

/*
  Очистка хранилища: файлы глав, видео и фото, на которые сайт больше нигде не ссылается
  (например, старое видео после загрузки сжатого вместо него). Только по кнопке в админке и после подтверждения.
  Не трогаем: файлы моложе 2 часов (могли загрузить, но ещё не нажать «Сохранить»), всё, что вне папок
  audio/, video/, photo/ (резервные копии базы и пр.), и вообще ничего — пока идёт перенос с Google Диска.
*/
const PREFIXES = ["audio/", "video/", "photo/"];
const GRACE = process.env.PG_STORAGE_GRACE_MS && /^\d+$/.test(process.env.PG_STORAGE_GRACE_MS) ? Number(process.env.PG_STORAGE_GRACE_MS) : 2 * 3600000; // в тестах — меньше
const KEY = /(?:audio|video|photo)\/[a-f0-9]{32}(?:_t)?\.[a-z0-9]{2,5}/g;

// на что сайт ссылается сейчас: всё содержимое (каталог, новости, страницы…) — кроме старых резервных копий
function referenced(): Set<string> {
  const refs = new Set<string>();
  const rows = getDb().prepare("SELECT json FROM content").all() as { json: string }[];
  for (const r of rows) for (const m of r.json.match(KEY) || []) refs.add(m);
  // у каждого фото есть уменьшенная копия
  for (const k of [...refs]) if (k.startsWith("photo/") && !k.endsWith("_t.jpg")) refs.add(k.replace(/\.jpg$/, "_t.jpg"));
  return refs;
}

export type Orphan = { key: string; size: number; t: number };
export async function scan(): Promise<{ total: number; totalBytes: number; orphans: Orphan[]; bytes: number; young: number }> {
  const refs = referenced();
  const all = (await Promise.all(PREFIXES.map((p) => listObjects(p)))).flat();
  const now = Date.now();
  const unused = all.filter((o) => !refs.has(o.key));
  const orphans = unused.filter((o) => now - o.t > GRACE).sort((a, b) => b.size - a.size);
  return {
    total: all.length,
    totalBytes: all.reduce((s, o) => s + o.size, 0),
    orphans,
    bytes: orphans.reduce((s, o) => s + o.size, 0),
    young: unused.length - orphans.length,
  };
}

export async function clean(): Promise<{ ok: true; removed: number; bytes: number } | { ok: false; error: string }> {
  if (running()) return { ok: false, error: "Идёт перенос с Google Диска — очистить можно, когда он закончится" };
  const s = await scan(); // пересчитываем прямо перед удалением — вдруг что-то успели сохранить
  const db = getDb();
  let removed = 0;
  let bytes = 0;
  for (const o of s.orphans) {
    await removeObject(o.key);
    removed++;
    bytes += o.size;
    // перенос с Диска помнит, какое фото уже скачано — забываем, чтобы при новом переносе скачать заново
    if (o.key.startsWith("photo/")) {
      try {
        db.prepare("DELETE FROM drive_photos WHERE key = ?").run(o.key);
      } catch {
        /* таблицы может не быть */
      }
    }
  }
  return { ok: true, removed, bytes };
}
