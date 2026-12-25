"use client";

/*
  Где человек остановился — общее для всех его устройств.
  Места, как и раньше, лежат в браузере (localStorage), а у вошедших в аккаунт ещё и на сервере (/api/me/places/):
    pg-pos:<книга>/<глава> — секунда аудио;  pg-last:<книга> — последняя включённая глава;  pg-book:<книга> — место в тексте.
  Что новее — то и правда. Время считает сервер (браузер присылает «сколько секунд назад»), чужие часы не мешают.
*/
const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
const RE = /^pg-(pos|last|book):[a-z0-9-]{1,80}(\/[a-z0-9-]{1,80})?$/;
const SYNC = "pg-sync";
export const PLACES_EVT = "pg-places"; // с другого устройства пришли новые места

type Sync = { uid: number; t: Record<string, number>; dirty: Record<string, number> };
let uid: number | null = null;
let first: Promise<void> | null = null;

function readSync(): Sync | null {
  try {
    const v = JSON.parse(localStorage.getItem(SYNC) || "null");
    if (v && typeof v.uid === "number" && v.t && typeof v.t === "object" && v.dirty && typeof v.dirty === "object") return v;
  } catch {}
  return null;
}
function writeSync(s: Sync) {
  try {
    localStorage.setItem(SYNC, JSON.stringify(s));
  } catch {}
}
function localKeys(): string[] {
  const out: string[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i) || "";
      if (RE.test(k)) out.push(k);
    }
  } catch {}
  return out;
}

/** запомнить место: в браузере — сразу, на сервер — при ближайшей отправке (flushPlaces) */
export function savePlace(key: string, val: string) {
  try {
    if (localStorage.getItem(key) === val) return;
    localStorage.setItem(key, val);
  } catch {
    return;
  }
  if (uid === null || !RE.test(key)) return;
  const s = readSync();
  if (!s || s.uid !== uid) return;
  s.dirty[key] = Date.now();
  writeSync(s);
}

let sending = false;
/** отправить накопившееся; last — страница закрывается, ответа не ждём */
export async function flushPlaces(last = false): Promise<void> {
  const s = readSync();
  if (uid === null || !s || s.uid !== uid || (sending && !last)) return;
  const sent = { ...s.dirty };
  const now = Date.now();
  const items = Object.keys(sent)
    .slice(0, 100)
    .map((k) => ({ k, v: localStorage.getItem(k) || "", ago: Math.max(0, Math.round((now - sent[k]) / 1000)) }))
    .filter((x) => x.v);
  if (!items.length) return;
  sending = true;
  try {
    const r = await fetch(`${base}/api/me/places/`, {
      method: "POST",
      credentials: "same-origin",
      keepalive: last,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ items }),
    });
    if (!r.ok) return;
    const d = (await r.json()) as { t: Record<string, number> };
    const cur = readSync();
    if (!cur || cur.uid !== uid) return;
    for (const { k } of items) {
      if (cur.dirty[k] === sent[k]) delete cur.dirty[k]; // пока отправляли, место могло сдвинуться ещё раз
      if (typeof d.t?.[k] === "number") cur.t[k] = d.t[k];
    }
    writeSync(cur);
  } catch {
  } finally {
    sending = false;
  }
}

/** забрать места с сервера; более новые заменяют те, что в браузере */
export async function pullPlaces(): Promise<void> {
  if (uid === null) return;
  await flushPlaces();
  const me = uid;
  try {
    const r = await fetch(`${base}/api/me/places/`, { cache: "no-store", credentials: "same-origin" });
    if (!r.ok) return;
    const d = (await r.json()) as { items: { k: string; v: string; t: number }[] };
    const s = readSync();
    if (!s || s.uid !== me || uid !== me || !Array.isArray(d.items)) return;
    const changed: string[] = [];
    for (const { k, v, t } of d.items) {
      if (!RE.test(k) || typeof v !== "string" || s.dirty[k] || s.t[k] === t) continue;
      s.t[k] = t;
      if (localStorage.getItem(k) !== v) {
        localStorage.setItem(k, v);
        changed.push(k);
      }
    }
    writeSync(s);
    if (changed.length) window.dispatchEvent(new CustomEvent(PLACES_EVT, { detail: changed }));
  } catch {}
}

/** вошёл / вышел: у каждого аккаунта — свои места */
export function setPlacesUser(id: number | null): Promise<void> {
  if (id === uid) return first || Promise.resolve();
  uid = id;
  if (id === null) return Promise.resolve();
  const s = readSync();
  if (!s || s.uid !== id) {
    const fresh: Sync = { uid: id, t: {}, dirty: {} };
    try {
      // в этом браузере был другой аккаунт — его места новому не достаются
      if (s) for (const k of localKeys()) localStorage.removeItem(k);
      // первый вход после появления синхронизации: то, что уже прослушано здесь, уходит на сервер (как давнее — более новое не перебьёт)
      else for (const k of localKeys()) fresh.dirty[k] = Date.now() - 30 * 86400000;
    } catch {}
    writeSync(fresh);
  }
  first = pullPlaces();
  return first;
}
