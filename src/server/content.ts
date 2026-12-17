import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDb, MEDIA_DIR } from "./db";

/*
  Данные, которые автор правит в админке. Каждое — JSON под своим ключом.
  Перед сохранением:
  - картинки из админки (data:image/…;base64) проверяются по содержимому и кладутся файлами в media/img,
    в данных остаётся только адрес /media/img/<хеш>.<расширение>;
  - запрещены опасные ссылки (javascript:, vbscript:, data: и т.п.) — в любом поле и в разметке [слова](адрес);
  - ограничены размеры, глубина и форма данных.
  Публичная выдача (/api/content) не содержит черновиков и текстов глав — текст платный и отдаётся отдельно, с проверкой доступа.
*/

export const KEYS = ["catalog", "overrides", "banners", "news", "shop", "shopContacts", "settings"] as const;
export type Key = (typeof KEYS)[number];
export const isKey = (k: string): k is Key => (KEYS as readonly string[]).includes(k);

export class BadData extends Error {}

const MAX_STRING = 1_000_000; // глава романа целиком
const MAX_DEPTH = 12;
const MAX_JSON = 20 * 1024 * 1024;
const MAX_IMAGE = 6 * 1024 * 1024;

const BAD_URL = /^\s*(javascript|vbscript|file|data|blob):/i;
const BAD_MD_LINK = /\]\(\s*(javascript|vbscript|file|data|blob):/i;
const DATA_IMG = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/;
export const MEDIA_RE = /^\/media\/img\/[a-f0-9]{32}\.(webp|jpg|png)$/;

function sniff(buf: Buffer): "webp" | "jpg" | "png" | null {
  if (buf.length > 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP") return "webp";
  if (buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  return null;
}

export function saveImage(s: string): string {
  const m = DATA_IMG.exec(s);
  if (!m) throw new BadData("Картинка повреждена");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > MAX_IMAGE) throw new BadData("Картинка слишком большая");
  const ext = sniff(buf);
  if (!ext) throw new BadData("Можно загружать только JPG, PNG или WebP");
  const name = `${crypto.createHash("sha256").update(buf).digest("hex").slice(0, 32)}.${ext}`;
  const file = path.join(MEDIA_DIR, name);
  if (!fs.existsSync(file)) {
    fs.writeFileSync(`${file}.tmp`, buf, { mode: 0o644 });
    fs.renameSync(`${file}.tmp`, file);
  }
  return `/media/img/${name}`;
}

// обход всех значений: картинки → файлы, проверка строк, глубины и ключей
function walk(v: unknown, depth: number): unknown {
  if (depth > MAX_DEPTH) throw new BadData("Слишком глубокая вложенность");
  if (v === null || typeof v === "boolean") return v;
  if (typeof v === "number") {
    if (!Number.isFinite(v)) throw new BadData("Неверное число");
    return v;
  }
  if (typeof v === "string") {
    if (v.length > MAX_STRING + 10 * 1024 * 1024) throw new BadData("Слишком длинное значение");
    if (v.startsWith("data:image/")) return saveImage(v);
    if (v.length > MAX_STRING) throw new BadData("Слишком длинный текст");
    if (BAD_URL.test(v) || BAD_MD_LINK.test(v)) throw new BadData("Недопустимая ссылка");
    return v;
  }
  if (Array.isArray(v)) {
    if (v.length > 5000) throw new BadData("Слишком длинный список");
    return v.map((x) => walk(x, depth + 1));
  }
  if (typeof v === "object") {
    const out: Record<string, unknown> = {};
    const entries = Object.entries(v as Record<string, unknown>);
    if (entries.length > 500) throw new BadData("Слишком много полей");
    for (const [k, x] of entries) {
      if (k === "__proto__" || k === "constructor" || k === "prototype" || k.length > 100) throw new BadData("Недопустимое поле");
      if (x === undefined) continue;
      out[k] = walk(x, depth + 1);
    }
    return out;
  }
  throw new BadData("Недопустимое значение");
}

const SLUG = /^[a-z0-9-]{1,80}$/;
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const SETTINGS = ["card", "yoomoney", "donateBot", "rubMonth", "rubYear"] as const;

// форма данных по ключу (подробная проверка полей — ещё и на клиенте при чтении)
// картинка в данных — только своя: встроенная обложка/фото товара или загруженная в админке
const OWN_IMG = (s: unknown) => s === undefined || (typeof s === "string" && (MEDIA_RE.test(s) || /^\/(covers|goods|brand)\/[a-z0-9-]+(\.webp)?$/.test(s)));
function imagesOwn(list: unknown[]) {
  for (const s of list) if (!OWN_IMG(s)) throw new BadData("Картинка должна быть загружена через админку");
}

function shape(key: Key, v: unknown): unknown {
  switch (key) {
    case "catalog": {
      if (!Array.isArray(v) || v.length > 500) throw new BadData("Каталог должен быть списком");
      const seen = new Set<string>();
      for (const w of v) {
        if (!isObj(w) || typeof w.slug !== "string" || !SLUG.test(w.slug) || typeof w.title !== "string") throw new BadData("Неверное произведение");
        if (seen.has(w.slug)) throw new BadData(`Адрес «${w.slug}» повторяется`);
        seen.add(w.slug);
        imagesOwn([w.cover]);
        if (w.chapters !== undefined) {
          if (!Array.isArray(w.chapters)) throw new BadData("Неверный список глав");
          for (const c of w.chapters) {
            if (!isObj(c) || typeof c.slug !== "string" || !SLUG.test(c.slug)) throw new BadData("Неверная глава");
            imagesOwn([c.cover]);
          }
        }
      }
      return v;
    }
    case "news":
    case "shop":
      if (!Array.isArray(v) || v.length > 2000) throw new BadData("Ожидался список");
      for (const x of v) {
        if (!isObj(x)) throw new BadData("Неверная запись");
        imagesOwn([x.image, ...(Array.isArray(x.images) ? x.images : [])]);
      }
      return v;
    case "banners":
      if (!isObj(v) || !Array.isArray(v.slides) || !Array.isArray(v.ads)) throw new BadData("Неверные баннеры");
      for (const x of [...v.slides, ...v.ads]) if (isObj(x)) imagesOwn([x.image, x.avatar]);
      return v;
    case "overrides":
    case "shopContacts":
      if (!isObj(v)) throw new BadData("Неверные данные");
      return v;
    case "settings": {
      if (!isObj(v)) throw new BadData("Неверные настройки");
      const out: Record<string, string> = {};
      for (const k of SETTINGS) {
        const x = v[k];
        if (x === undefined || x === null) continue;
        if (typeof x !== "string" || x.length > 200) throw new BadData("Неверная настройка");
        out[k] = x.trim();
      }
      if (out.donateBot && !/^https:\/\/t\.me\/[A-Za-z0-9_]{4,64}\/?$/.test(out.donateBot)) throw new BadData("Ссылка на донат-бота должна быть вида https://t.me/имя_бота");
      return out;
    }
  }
}

type Row = { json: string };

export function readKey(key: Key): unknown {
  const row = getDb().prepare("SELECT json FROM content WHERE key = ?").get(key) as Row | undefined;
  return row ? JSON.parse(row.json) : null;
}

// Тексты глав, которых нет в присланном каталоге (поле не прислано), сохраняем из базы — чтобы их нельзя было потерять случайно
function keepTexts(next: unknown[]): unknown[] {
  const prev = readKey("catalog");
  if (!Array.isArray(prev)) return next;
  const texts = new Map<string, unknown>();
  for (const w of prev as { slug: string; chapters?: { slug: string; text?: unknown }[] }[])
    for (const c of w.chapters || []) if (c.text !== undefined) texts.set(`${w.slug}/${c.slug}`, c.text);
  return (next as { slug: string; chapters?: Record<string, unknown>[] }[]).map((w) => ({
    ...w,
    chapters: w.chapters?.map((c) => (c.text === undefined && texts.has(`${w.slug}/${c.slug}`) ? { ...c, text: texts.get(`${w.slug}/${c.slug}`) } : c)),
  }));
}

// ---- Журнал действий: понятное описание изменения (сервер сравнивает было/стало сам) ----
export function logAction(who: string, text: string) {
  getDb().prepare("INSERT INTO admin_log (t, who, text) VALUES (?, ?, ?)").run(Date.now(), who, text.slice(0, 300));
}

export function readLog(limit = 100) {
  return getDb().prepare("SELECT t, who, text FROM admin_log ORDER BY id DESC LIMIT ?").all(limit) as { t: number; who: string; text: string }[];
}

type Named = { slug?: string; id?: string; title?: string };
const q = (s: unknown) => `«${String(s ?? "").slice(0, 80)}»`;
function diffList(prev: unknown, next: unknown, idKey: "slug" | "id", noun: { add: string; del: string; edit: string }): string[] {
  const a = Array.isArray(prev) ? (prev as Named[]) : [];
  const b = Array.isArray(next) ? (next as Named[]) : [];
  const ma = new Map(a.map((x) => [String(x[idKey]), x]));
  const mb = new Map(b.map((x) => [String(x[idKey]), x]));
  const out: string[] = [];
  for (const [k, x] of mb) if (!ma.has(k)) out.push(`${noun.add} ${q(x.title)}`);
  for (const [k, x] of ma) if (!mb.has(k)) out.push(`${noun.del} ${q(x.title)}`);
  for (const [k, x] of mb) if (ma.has(k) && JSON.stringify(ma.get(k)) !== JSON.stringify(x)) out.push(`${noun.edit} ${q(x.title)}`);
  return out;
}

function describe(key: Key, prev: unknown, next: unknown): string[] {
  switch (key) {
    case "catalog": {
      if (prev === null) return ["Изменил(а) каталог произведений"];
      const out = diffList(prev, next, "slug", { add: "Добавил(а) произведение", del: "Удалил(а) произведение", edit: "Изменил(а) произведение" });
      if (!out.length && JSON.stringify(prev) !== JSON.stringify(next)) out.push("Изменил(а) порядок произведений");
      return out;
    }
    case "news":
      return diffList(prev, next, "id", { add: "Опубликовал(а) новость", del: "Удалил(а) новость", edit: "Изменил(а) новость" });
    case "shop":
      if (prev === null) return ["Изменил(а) товары магазина"];
      return diffList(prev, next, "slug", { add: "Добавил(а) товар", del: "Удалил(а) товар", edit: "Изменил(а) товар" });
    case "banners":
      return ["Изменил(а) баннеры"];
    case "overrides":
      return ["Изменил(а) доступ к главам или порядок книг"];
    case "shopContacts":
      return ["Изменил(а) контакты магазина"];
    case "settings":
      return ["Изменил(а) реквизиты и цены подписки"];
  }
}

export function writeKey(key: Key, value: unknown, who: string): unknown {
  let v = shape(key, walk(value, 0));
  if (key === "catalog") v = keepTexts(v as unknown[]);
  const before = readKey(key);
  const json = JSON.stringify(v);
  if (json.length > MAX_JSON) throw new BadData("Слишком много данных");
  const db = getDb();
  const now = Date.now();
  db.prepare("INSERT INTO content (key, json, updated, by) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET json = excluded.json, updated = excluded.updated, by = excluded.by").run(key, json, now, who);
  db.prepare("INSERT INTO content_log (t, who, key, size) VALUES (?, ?, ?, ?)").run(now, who, key, json.length);
  const lines = describe(key, before, v);
  for (const line of lines.slice(0, 10)) logAction(who, line);
  if (lines.length > 10) logAction(who, `…и ещё ${lines.length - 10} изменений`);
  return v;
}

const KEY_NAME: Record<Key, string> = {
  catalog: "каталог произведений",
  overrides: "доступ к главам",
  banners: "баннеры",
  news: "новости",
  shop: "товары магазина",
  shopContacts: "контакты магазина",
  settings: "реквизиты",
};

export function deleteKey(key: Key, who: string) {
  const db = getDb();
  logAction(who, `Вернул(а) встроенные данные: ${KEY_NAME[key]}`);
  db.prepare("DELETE FROM content WHERE key = ?").run(key);
  db.prepare("INSERT INTO content_log (t, who, key, size) VALUES (?, ?, ?, 0)").run(Date.now(), who, key);
}

export function allContent(): Record<Key, unknown> {
  const out = Object.fromEntries(KEYS.map((k) => [k, null])) as Record<Key, unknown>;
  const rows = getDb().prepare("SELECT key, json FROM content").all() as { key: string; json: string }[];
  for (const r of rows) if (isKey(r.key)) out[r.key] = JSON.parse(r.json);
  return out;
}

// для всех посетителей: без черновиков, текстов глав и служебных имён файлов
export function publicContent(): Record<Key, unknown> {
  const all = allContent();
  if (Array.isArray(all.catalog))
    all.catalog = (all.catalog as { draft?: boolean; chapters?: Record<string, unknown>[] }[])
      .filter((w) => !w.draft)
      .map((w) => ({ ...w, chapters: w.chapters?.map(({ text, files, ...c }) => ({ ...c, ...(typeof text === "string" && text.trim() ? { hasText: true } : {}) })) }));
  return all;
}
