import "server-only";
import { getDb } from "./db";

/*
  Счётчики в шапке: зарегистрированные пользователи и платные подписчики — по базе.
  Таблица users появится вместе с аккаунтами; пока её нет — нули.
  Числа кешируются на минуту, чтобы не считать на каждый заход.
*/
let cache: { t: number; v: { registered: number; subscribers: number } } | null = null;

export function siteStats() {
  if (cache && Date.now() - cache.t < 60_000) return cache.v;
  const db = getDb();
  let v = { registered: 0, subscribers: 0 };
  const has = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
  if (has) {
    const r = db.prepare("SELECT COUNT(*) AS n FROM users WHERE blocked = 0 AND confirmed = 1").get() as { n: number };
    const s = db.prepare("SELECT COUNT(*) AS n FROM users WHERE blocked = 0 AND confirmed = 1 AND sub_until > ?").get(Date.now()) as { n: number };
    v = { registered: r.n, subscribers: s.n };
  }
  cache = { t: Date.now(), v };
  return v;
}
