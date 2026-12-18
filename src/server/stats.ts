import "server-only";
import { LIFETIME } from "@/data/payment";
import { getDb } from "./db";

/*
  Счётчики в шапке: зарегистрированные пользователи и платные подписчики — по базе.
  Таблица users появится вместе с аккаунтами; пока её нет — нули.
  Подписка, у которой вышел срок, перестаёт считаться сразу (сравнение с текущим временем).
  Числа кешируются на 3 секунды — шапка спрашивает их раз в 15 секунд у каждого открытого сайта.
*/
let cache: { t: number; v: { registered: number; subscribers: number } } | null = null;

export function siteStats() {
  if (cache && Date.now() - cache.t < 3_000) return cache.v;
  const db = getDb();
  let v = { registered: 0, subscribers: 0 };
  const has = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
  if (has) {
    const r = db.prepare("SELECT COUNT(*) AS n FROM users WHERE blocked = 0 AND confirmed = 1").get() as { n: number };
    // «навсегда» — подарок от автора, не платная подписка: в счётчик платных не идёт
    const s = db.prepare("SELECT COUNT(*) AS n FROM users WHERE blocked = 0 AND confirmed = 1 AND sub_until > ? AND sub_until < ?").get(Date.now(), LIFETIME) as { n: number };
    v = { registered: r.n, subscribers: s.n };
  }
  cache = { t: Date.now(), v };
  return v;
}

/*
  Ники действующих платных подписчиков — для благодарности на странице «Благодарности».
  Список ведётся сам: оформил подписку — появился, не продлил — пропал, продлил — снова в списке.
  Только ники (без почты и прочего). «Навсегда» — подарок, не платная подписка: в список не идёт.
*/
let pcache: { t: number; v: string[] } | null = null;

export function sitePatrons(): string[] {
  if (pcache && Date.now() - pcache.t < 10_000) return pcache.v;
  const db = getDb();
  let v: string[] = [];
  const has = db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'users'").get();
  if (has) {
    const rows = db
      .prepare("SELECT nick FROM users WHERE blocked = 0 AND confirmed = 1 AND sub_until > ? AND sub_until < ? ORDER BY created ASC LIMIT 5000")
      .all(Date.now(), LIFETIME) as { nick: string }[];
    v = rows.map((r) => r.nick);
  }
  pcache = { t: Date.now(), v };
  return v;
}
