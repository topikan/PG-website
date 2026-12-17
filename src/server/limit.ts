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
