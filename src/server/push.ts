import "server-only";
import webpush from "web-push";
import { getDb } from "./db";
import { SITE } from "./mail";

/*
  Push-уведомления на телефон и компьютер (бесплатно, не тратят почтовый лимит).
  Человек включает их в кабинете («Настройки» → «Push-уведомления на этом устройстве») — браузер спрашивает разрешение,
  устройство запоминается здесь. На iPhone push работает только из значка сайта на экране «Домой».
  Ключи (VAPID) сайт создаёт сам при первом запуске и хранит в базе — ничего настраивать не нужно.
*/
function db() {
  const d = getDb();
  d.exec(`
    CREATE TABLE IF NOT EXISTS kv (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS push_subs (
      endpoint TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      p256dh TEXT NOT NULL,
      auth TEXT NOT NULL,
      created INTEGER NOT NULL,
      fails INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX IF NOT EXISTS push_subs_user ON push_subs(user_id);
  `);
  return d;
}

let keys: { publicKey: string; privateKey: string } | null = null;
function vapid() {
  if (keys) return keys;
  const d = db();
  const row = d.prepare("SELECT value FROM kv WHERE key = 'vapid'").get() as { value: string } | undefined;
  if (row) keys = JSON.parse(row.value);
  else {
    keys = webpush.generateVAPIDKeys();
    d.prepare("INSERT INTO kv (key, value) VALUES ('vapid', ?)").run(JSON.stringify(keys));
  }
  webpush.setVapidDetails(`mailto:${process.env.MAIL_FROM || "mail@gorodensky.net"}`, keys!.publicKey, keys!.privateKey);
  return keys!;
}
export const pushPublicKey = () => vapid().publicKey;

// адрес push-службы браузера: только https и только известные службы (Google, Mozilla, Apple, Microsoft)
const PUSH_HOST = /^https:\/\/([a-z0-9-]+\.)*(googleapis\.com|mozilla\.com|mozaws\.net|push\.apple\.com|notify\.windows\.com)\//i;
export function saveSub(userId: number, sub: unknown): boolean {
  const s = sub as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const testHost = process.env.PG_PUSH_TEST_HOST; // только для проверок на машине разработчика
  if (!s || typeof s.endpoint !== "string" || s.endpoint.length > 1000 || !(PUSH_HOST.test(s.endpoint) || (testHost && s.endpoint.startsWith(testHost)))) return false;
  const p = s.keys?.p256dh;
  const a = s.keys?.auth;
  if (typeof p !== "string" || typeof a !== "string" || !/^[A-Za-z0-9_-]{20,200}={0,2}$/.test(p) || !/^[A-Za-z0-9_-]{10,100}={0,2}$/.test(a)) return false;
  db()
    .prepare("INSERT INTO push_subs (endpoint, user_id, p256dh, auth, created) VALUES (?, ?, ?, ?, ?) ON CONFLICT(endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, fails = 0")
    .run(s.endpoint, userId, p, a, Date.now());
  // не больше 10 устройств на человека
  db().prepare("DELETE FROM push_subs WHERE user_id = ? AND endpoint NOT IN (SELECT endpoint FROM push_subs WHERE user_id = ? ORDER BY created DESC LIMIT 10)").run(userId, userId);
  return true;
}
export function dropSub(userId: number, endpoint: unknown) {
  if (typeof endpoint === "string") db().prepare("DELETE FROM push_subs WHERE user_id = ? AND endpoint = ?").run(userId, endpoint);
}
export const hasSubs = (userId: number) => !!db().prepare("SELECT 1 FROM push_subs WHERE user_id = ? LIMIT 1").get(userId);

type Sub = { endpoint: string; user_id: number; p256dh: string; auth: string };
export type PushMsg = { title: string; body: string; url: string; tag?: string };

// отправить уведомление на все устройства этих людей; мёртвые подписки (устройство отписалось) — удаляются
export async function pushTo(userIds: number[], msg: PushMsg): Promise<number> {
  if (!userIds.length) return 0;
  vapid();
  const d = db();
  const subs: Sub[] = [];
  const q = d.prepare("SELECT endpoint, user_id, p256dh, auth FROM push_subs WHERE user_id = ?");
  for (const id of new Set(userIds)) subs.push(...(q.all(id) as Sub[]));
  const payload = JSON.stringify({ title: msg.title, body: msg.body, url: msg.url.startsWith(SITE) ? msg.url.slice(SITE.length) || "/" : msg.url });
  let sent = 0;
  // по 20 за раз, чтобы не держать сотни соединений
  for (let i = 0; i < subs.length; i += 20) {
    await Promise.all(
      subs.slice(i, i + 20).map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 24 * 3600, topic: msg.tag ? msg.tag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 32) || undefined : undefined, timeout: 15000 });
          sent++;
          d.prepare("UPDATE push_subs SET fails = 0 WHERE endpoint = ?").run(s.endpoint);
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) d.prepare("DELETE FROM push_subs WHERE endpoint = ?").run(s.endpoint);
          else d.prepare("UPDATE push_subs SET fails = fails + 1 WHERE endpoint = ?").run(s.endpoint);
        }
      }),
    );
  }
  d.prepare("DELETE FROM push_subs WHERE fails >= 20").run();
  return sent;
}

export function pushStats() {
  const d = db();
  return {
    devices: (d.prepare("SELECT COUNT(*) AS n FROM push_subs").get() as { n: number }).n,
    people: (d.prepare("SELECT COUNT(DISTINCT user_id) AS n FROM push_subs").get() as { n: number }).n,
  };
}
