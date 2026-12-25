import "server-only";
import { getDb } from "./db";

/*
  Ограничение частоты: регистрации, входы, письма, комментарии, оплаты.
  key — что считаем (например «login:1.2.3.4» или «mail:42»), window — за сколько миллисекунд.
*/
export function tooMany(key: string, max: number, window: number): boolean {
  const db = getDb();
  const since = Date.now() - window;
  const row = db.prepare("SELECT COUNT(*) AS n FROM attempts WHERE ip = ? AND t >= ?").get(key, since) as { n: number };
  return row.n >= max;
}

export function hit(key: string) {
  const db = getDb();
  db.prepare("INSERT INTO attempts (ip, t) VALUES (?, ?)").run(key, Date.now());
  // старые записи чистим понемногу
  if (Math.random() < 0.02) db.prepare("DELETE FROM attempts WHERE t < ?").run(Date.now() - 2 * 86400000);
}

export function clearHits(key: string) {
  getDb().prepare("DELETE FROM attempts WHERE ip = ?").run(key);
}

// проверить и сразу засчитать попытку
export function limited(key: string, max: number, window: number): boolean {
  if (tooMany(key, max, window)) return true;
  hit(key);
  return false;
}

/*
  То же, но в памяти — для частых запросов (место прослушивания, ссылки на аудио и фото): запись в базу на каждый
  такой запрос при большом числе слушателей сама стала бы нагрузкой. После перезапуска сайта счёт начинается заново.
*/
const g = globalThis as { pgRate?: Map<string, { n: number; till: number }> };
export function limitedFast(key: string, max: number, window: number): boolean {
  const map = (g.pgRate ??= new Map());
  const now = Date.now();
  if (map.size > 50_000) for (const [k, v] of map) if (v.till < now) map.delete(k);
  if (map.size > 200_000) map.clear();
  const c = map.get(key);
  if (!c || c.till < now) {
    map.set(key, { n: 1, till: now + window });
    return false;
  }
  return ++c.n > max;
}
