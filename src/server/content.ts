import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getDb, MEDIA_DIR } from "./db";
import { isMediaKey, isPhotoKey } from "./s3";

/*
  Данные, которые автор правит в админке. Каждое — JSON под своим ключом.
  Перед сохранением:
  - картинки из админки (data:image/…;base64) проверяются по содержимому и кладутся файлами в media/img,
    в данных остаётся только адрес /media/img/<хеш>.<расширение>;
  - запрещены опасные ссылки (javascript:, vbscript:, data: и т.п.) — в любом поле и в разметке [слова](адрес);
  - ограничены размеры, глубина и форма данных.
  Публичная выдача (/api/content) не содержит черновиков и текстов глав — текст платный и отдаётся отдельно, с проверкой доступа.
*/

export const KEYS = ["catalog", "overrides", "banners", "news", "shop", "shopContacts", "settings", "pages", "links", "thanks", "shopInfo"] as const;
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
    // на сайте кавычки только прямые "" (просьба автора): «ёлочки» и “лапки” из Word заменяем сами
    return v.replace(/[«»“”„]/g, '"');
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
const LINK_RE = /^(https:\/\/[^\s"'<>]{3,800}|mailto:[^\s@"'<>]{1,64}@[^\s"'<>]{3,200})$/;
const LINK_ICONS = ["telegram", "vk", "youtube", "boosty", "rutube", "dzen", "mail", "site"];
export const priceNum = (s: unknown) => {
  const n = Number(String(s ?? "").replace(/\s/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 && n < 1_000_000 ? Math.round(n * 100) / 100 : 0;
};
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const SETTINGS = ["card", "yoomoney", "donateBot", "tributeSub", "tributeSubYear", "tributeDonate", "yoomoneyLink", "remindDays", "rubMonth", "rubYear", "usdMonth", "usdYear"] as const;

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
        if (seen.has(w.slug)) throw new BadData(`Адрес "${w.slug}" повторяется`);
        seen.add(w.slug);
        imagesOwn([w.cover]);
        if (w.chapters !== undefined) {
          if (!Array.isArray(w.chapters)) throw new BadData("Неверный список глав");
          for (const c of w.chapters) {
            if (!isObj(c) || typeof c.slug !== "string" || !SLUG.test(c.slug)) throw new BadData("Неверная глава");
            imagesOwn([c.cover]);
            if (c.gphotos !== undefined && (!Array.isArray(c.gphotos) || c.gphotos.length > 200 || !c.gphotos.every(isPhotoKey))) throw new BadData("Неверный список картинок графики");
            if (c.gtitle !== undefined && (typeof c.gtitle !== "string" || c.gtitle.length > 300)) throw new BadData("Слишком длинное название графики");
            if (c.gtext !== undefined && (typeof c.gtext !== "string" || c.gtext.length > 20000)) throw new BadData("Слишком длинный текст к графике");
            if (c.photos !== undefined && (!Array.isArray(c.photos) || c.photos.length > 200 || !c.photos.every(isPhotoKey))) throw new BadData("Неверный список фото");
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
        if (key === "shop" && x.buy !== undefined && x.buy !== "" && !(typeof x.buy === "string" && /^https:\/\/[^\s"'<>]{3,800}$/.test(x.buy.trim())))
          throw new BadData("Ссылка \"Купить\" должна начинаться с https://");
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
      if (out.yoomoneyLink && !/^https:\/\/(yoomoney\.ru|yookassa\.ru|money\.yandex\.ru)\/[A-Za-z0-9_/?=&.%-]{1,300}$/.test(out.yoomoneyLink))
        throw new BadData("Ссылка ЮMoney должна быть вида https://yoomoney.ru/…");
      for (const k of ["tributeSub", "tributeSubYear", "tributeDonate"] as const)
        if (out[k] && !/^https:\/\/(web\.tribute\.tg|t\.me)\/[A-Za-z0-9_/?=&.-]{1,150}$/.test(out[k])) throw new BadData("Ссылка Tribute должна быть вида https://web.tribute.tg/…");
      if (out.remindDays && !/^([1-9]|[12][0-9]|30)$/.test(out.remindDays.trim())) throw new BadData("За сколько дней напоминать — число от 1 до 30");
      for (const k of ["usdMonth", "usdYear", "rubMonth", "rubYear"] as const)
        if (out[k] && !(priceNum(out[k]) > 0)) throw new BadData("Цена должна быть числом больше нуля");
      return out;
    }
    case "pages": {
      if (!isObj(v)) throw new BadData("Неверные тексты страниц");
      if (isObj(v.about)) imagesOwn([v.about.photo === "" ? undefined : v.about.photo]);
      for (const k of ["faq"] as const) if (v[k] !== undefined && (!Array.isArray(v[k]) || (v[k] as unknown[]).length > 200)) throw new BadData("Неверный список вопросов");
      return v;
    }
    case "links": {
      if (!isObj(v)) throw new BadData("Неверные ссылки");
      if (v.email !== undefined && v.email !== "" && (typeof v.email !== "string" || !/^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[^\s@<>"]{2,24}$/.test(v.email)))
        throw new BadData("Неверный адрес почты");
      for (const k of ["personal", "channels", "donate"] as const) {
        const list = v[k];
        if (list === undefined) continue;
        if (!Array.isArray(list) || list.length > 40) throw new BadData("Неверный список ссылок");
        for (const x of list) {
          if (!isObj(x) || typeof x.href !== "string" || !LINK_RE.test(x.href)) throw new BadData(`Ссылка "${isObj(x) ? String(x.name || "").slice(0, 40) : ""}" должна начинаться с https:// (или mailto: для почты)`);
          if (typeof x.icon !== "string" || !LINK_ICONS.includes(x.icon)) throw new BadData("Неизвестная иконка");
        }
      }
      return v;
    }
    case "thanks": {
      if (!isObj(v)) throw new BadData("Неверные благодарности");
      if (v.helpers !== undefined) {
        if (!Array.isArray(v.helpers) || v.helpers.length > 1000) throw new BadData("Неверный список благодарностей");
        for (const h of v.helpers) if (isObj(h)) imagesOwn([h.photo === "" ? undefined : h.photo]);
        // у каждой карточки — постоянный id (к нему привязаны комментарии); новым карточкам ставим сами
        const seen = new Set<string>();
        v.helpers = v.helpers.map((h) => {
          if (!isObj(h)) return h;
          let id = typeof h.id === "string" && /^[a-z0-9]{6,16}$/.test(h.id) && !seen.has(h.id) ? h.id : "";
          if (!id) id = crypto.randomBytes(5).toString("hex");
          seen.add(id);
          return { ...h, id };
        });
      }
      if (v.patrons !== undefined && (!Array.isArray(v.patrons) || v.patrons.length > 10000 || v.patrons.some((x) => typeof x !== "string" || x.length > 100)))
        throw new BadData("Неверный список подписчиков");
      return v;
    }
    case "shopInfo": {
      if (!isObj(v)) throw new BadData("Неверное описание магазина");
      const secs = v.sections, subs = v.subs;
      if (secs !== undefined && (!Array.isArray(secs) || secs.length > 30 || secs.some((x) => !isObj(x) || typeof x.id !== "string" || !SLUG.test(x.id))))
        throw new BadData("Неверные разделы магазина");
      if (subs !== undefined && (!Array.isArray(subs) || subs.length > 100 || subs.some((x) => !isObj(x) || typeof x.id !== "string" || !SLUG.test(x.id))))
        throw new BadData("Неверные подразделы магазина");
      return v;
    }
  }
}

type Row = { json: string };

/*
  Разобранные данные держим в памяти: каталог с текстами книг весит мегабайты, и разбирать его на каждый запрос — сайт
  встаёт уже от пары десятков человек. Свежесть — по времени правки в базе (его меняют и админка, и скрипты).
  Полученное НЕ МЕНЯТЬ: это общий объект для всех запросов. PG_FREEZE=1 (проверки) ловит такие места.
*/
const cache = new Map<string, { t: number; v: unknown }>();
const freeze = (v: unknown): unknown => {
  if (v && typeof v === "object" && !Object.isFrozen(v)) {
    Object.freeze(v);
    Object.values(v).forEach(freeze);
  }
  return v;
};
export function readKey(key: Key): unknown {
  const db = getDb();
  const m = db.prepare("SELECT updated AS t FROM content INDEXED BY content_updated WHERE key = ?").get(key) as { t: number } | undefined;
  if (!m) {
    cache.delete(key);
    return null;
  }
  const c = cache.get(key);
  if (c && c.t === m.t) return c.v;
  const row = db.prepare("SELECT json, updated AS t FROM content WHERE key = ?").get(key) as (Row & { t: number }) | undefined;
  if (!row) return null;
  const v = JSON.parse(row.json);
  if (process.env.PG_FREEZE) freeze(v);
  cache.set(key, { t: row.t, v });
  return v;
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

// Загруженные файлы глав не затираются устаревшей записью: если админка прислала вместо файла старое имя
// (страница была открыта до переноса с Диска) — оставляем файл из базы. Убрать файл можно — тогда поля нет вовсе.
function keepFiles(next: unknown[]): unknown[] {
  const prev = readKey("catalog");
  if (!Array.isArray(prev)) return next;
  const files = new Map<string, Record<string, unknown>>();
  const durs = new Map<string, unknown>();
  const ost = new Map<string, unknown>();
  const photos = new Map<string, unknown[]>();
  const gphotos = new Map<string, unknown[]>();
  for (const w of prev as { slug: string; chapters?: { slug: string; files?: Record<string, unknown> }[]; soundtrack?: { file?: unknown }[] }[]) {
    for (const c of (w.chapters || []) as { slug: string; files?: Record<string, unknown>; duration?: unknown }[]) {
      if (c.files) files.set(`${w.slug}/${c.slug}`, c.files);
      if (typeof c.duration === "string" && c.duration) durs.set(`${w.slug}/${c.slug}`, c.duration);
      const ph = (c as { photos?: unknown }).photos;
      if (Array.isArray(ph) && ph.length) photos.set(`${w.slug}/${c.slug}`, ph);
      const gp = (c as { gphotos?: unknown }).gphotos;
      if (Array.isArray(gp) && gp.length) gphotos.set(`${w.slug}/${c.slug}`, gp);
    }
    (w.soundtrack || []).forEach((t, i) => isMediaKey(t.file) && ost.set(`${w.slug}/${i}`, t.file));
  }
  return (next as { slug: string; chapters?: Record<string, unknown>[]; soundtrack?: Record<string, unknown>[] }[]).map((w) => ({
    ...w,
    ...(Array.isArray(w.soundtrack)
      ? { soundtrack: w.soundtrack.map((t, i) => (t.file === undefined && ost.has(`${w.slug}/${i}`) ? { ...t, file: ost.get(`${w.slug}/${i}`) } : t)) }
      : {}),
    chapters: w.chapters?.map((c0) => {
      // длительность (её ставит загрузка) не стирается устаревшей страницей админки
      const c1 = !c0.duration && durs.has(`${w.slug}/${c0.slug}`) ? { ...c0, duration: durs.get(`${w.slug}/${c0.slug}`) } : c0;
      // фото (их кладёт и перенос с Диска): нет поля вовсе — страница открыта раньше, оставляем из базы; [] — убрали все
      const c2 = c1.gphotos === undefined && gphotos.has(`${w.slug}/${c1.slug}`) ? { ...c1, gphotos: gphotos.get(`${w.slug}/${c1.slug}`) } : c1;
      const c = c2.photos === undefined && photos.has(`${w.slug}/${c1.slug}`) ? { ...c2, photos: photos.get(`${w.slug}/${c1.slug}`) } : c2;
      const old = files.get(`${w.slug}/${c.slug}`);
      const nf = c.files as Record<string, unknown> | undefined;
      if (!old) return c;
      // поля files нет вовсе — страница админки открыта ещё до переноса: оставляем файлы из базы
      // (если файл убрали кнопкой, приходит files: {} — тогда это осознанное удаление)
      if (!nf) {
        const keep = Object.fromEntries(Object.entries(old).filter(([, v]) => isMediaKey(v)));
        return Object.keys(keep).length ? { ...c, files: keep } : c;
      }
      const out = { ...nf };
      for (const f of ["audio", "video"]) if (typeof nf[f] === "string" && !isMediaKey(nf[f]) && isMediaKey(old[f])) out[f] = old[f];
      return { ...c, files: out };
    }),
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
const q = (s: unknown) => `"${String(s ?? "").slice(0, 80)}"`;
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
    case "settings": {
      const a = (prev || {}) as Record<string, string>, b = (next || {}) as Record<string, string>;
      const names: Record<string, string> = {
        usdMonth: "цену подписки за месяц ($)",
        usdYear: "цену подписки за год ($)",
        rubMonth: "цену за месяц в рублях",
        remindDays: "за сколько дней напоминать о продлении",
        rubYear: "цену за год в рублях",
        card: "номер карты",
        yoomoney: "кошелёк ЮMoney",
        donateBot: "ссылку на донат-бота",
        tributeSub: "ссылку Tribute для подписки на месяц",
        tributeSubYear: "ссылку Tribute для подписки на год",
        yoomoneyLink: "ссылку ЮMoney для оплаты картой",
        tributeDonate: "ссылку Tribute для донатов",
      };
      const out: string[] = [];
      for (const k of Object.keys(names)) {
        if ((a[k] || "") === (b[k] || "")) continue;
        out.push(k.startsWith("usd") || k.startsWith("rub") ? `Изменил(а) ${names[k]}: ${a[k] || "—"} → ${b[k] || "—"}` : `Изменил(а) ${names[k]}`);
      }
      return out.length ? out : ["Сохранил(а) настройки без изменений"];
    }
    case "pages": {
      if (prev === null) return ["Изменил(а) тексты страниц (первая правка)"];
      const a = (prev || {}) as Record<string, unknown>, b = (next || {}) as Record<string, unknown>;
      const names: Record<string, string> = { about: "страницу \"Обо мне\"", faq: "FAQ", sub: "тексты страницы \"Подписка\"", mail: "письмо-благодарность подписчику", contacts: "тексты страницы \"Контакты\"", privacy: "политику конфиденциальности", terms: "пользовательское соглашение" };
      const out = Object.keys(names).filter((k) => JSON.stringify(a[k]) !== JSON.stringify(b[k])).map((k) => `Изменил(а) ${names[k]}`);
      return out.length ? out : ["Изменил(а) тексты страниц"];
    }
    case "links":
      return ["Изменил(а) контакты, каналы или ссылки на донаты"];
    case "thanks":
      return ["Изменил(а) благодарности"];
    case "shopInfo":
      return ["Изменил(а) вступление или разделы магазина"];
  }
}

export function writeKey(key: Key, value: unknown, who: string): unknown {
  let v = shape(key, walk(value, 0));
  if (key === "catalog") v = keepFiles(keepTexts(v as unknown[]));
  const before = readKey(key);
  const json = JSON.stringify(v);
  if (json.length > MAX_JSON) throw new BadData("Слишком много данных");
  const db = getDb();
  const prevT = (db.prepare("SELECT updated AS t FROM content WHERE key = ?").get(key) as { t: number } | undefined)?.t || 0;
  const now = Math.max(Date.now(), prevT + 1); // время правки всегда растёт — по нему обновляется память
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
  settings: "реквизиты и цены",
  pages: "тексты страниц",
  links: "контакты и ссылки",
  thanks: "благодарности",
  shopInfo: "вступление и разделы магазина",
};

export function deleteKey(key: Key, who: string) {
  const db = getDb();
  logAction(who, `Вернул(а) встроенные данные: ${KEY_NAME[key]}`);
  db.prepare("DELETE FROM content WHERE key = ?").run(key);
  db.prepare("INSERT INTO content_log (t, who, key, size) VALUES (?, ?, ?, 0)").run(Date.now(), who, key);
}

export function allContent(): Record<Key, unknown> {
  const out = Object.fromEntries(KEYS.map((k) => [k, null])) as Record<Key, unknown>;
  for (const k of KEYS) out[k] = readKey(k);
  return out;
}

// для всех посетителей: без черновиков, текстов глав и служебных имён файлов
export function publicContent(): Record<Key, unknown> {
  const all = allContent();
  if (Array.isArray(all.catalog))
    all.catalog = (all.catalog as { draft?: boolean; chapters?: Record<string, unknown>[] }[])
      .filter((w) => !w.draft)
      .map((w) => ({
        ...w,
        // саундтрек: имя файла наружу не отдаём, только отметку
        ...(Array.isArray((w as { soundtrack?: unknown }).soundtrack)
          ? {
              soundtrack: ((w as { soundtrack: { file?: unknown }[] }).soundtrack).map(({ file, ...t }) => ({ ...t, ...(isMediaKey(file) ? { has: true } : {}) })),
            }
          : {}),
        chapters: w.chapters?.map(({ text, gtext, files, photos, gphotos, ...c }) => {
          // имена файлов наружу не отдаём — только отметку «аудио/видео загружено» (ссылку даёт /api/media/ тем, кому открыто)
          const has = (["audio", "video"] as const).filter((f) => isMediaKey((files as Record<string, unknown> | undefined)?.[f]));
          const pn = Array.isArray(photos) ? photos.filter(isPhotoKey).length : 0;
          const gn = Array.isArray(gphotos) ? gphotos.filter(isPhotoKey).length : 0;
          return { ...c, ...(typeof text === "string" && text.trim() ? { hasText: true } : {}), ...(typeof gtext === "string" && gtext.trim() ? { hasGtext: true } : {}), ...(has.length ? { has } : {}), ...(pn ? { photoN: pn } : {}), ...(gn ? { gphotoN: gn } : {}) };
        }),
      }));
  return all;
}

// готовый ответ для посетителей — собираем один раз на каждую правку, а не на каждый запрос
let pub: { rev: string; body: string } | null = null;
export function publicContentJson(): string {
  const rows = getDb().prepare("SELECT key, updated FROM content INDEXED BY content_updated ORDER BY key").all() as { key: string; updated: number }[];
  const rev = rows.map((r) => `${r.key}:${r.updated}`).join(",");
  if (pub?.rev !== rev) pub = { rev, body: JSON.stringify(publicContent()) };
  return pub.body;
}

// Номер «ревизии» контента — время последнего изменения из админки. Открытые вкладки спрашивают его раз в минуту
// и перезагружают данные, только если он поменялся (сам контент каждый раз не гоняется).
export function contentRev(): number {
  const r = getDb().prepare("SELECT MAX(updated) AS t FROM content INDEXED BY content_updated").get() as { t: number | null } | undefined;
  return r?.t || 0;
}
