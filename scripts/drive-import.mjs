#!/usr/bin/env node
/*
  Перенос аудио и видео (и, по желанию, текстов) с Google Диска на сайт.

  1) План — ничего не меняет, только сверяет файлы Диска с главами на сайте:
       node scripts/drive-import.mjs
     Спросит ссылку на папку. Результат: /root/drive-plan.txt (для проверки) и /root/drive-plan.json.
  2) Перенос по плану (после проверки):
       node scripts/drive-import.mjs apply            — аудио, видео, саундтрек
       node scripts/drive-import.mjs apply --texts    — плюс тексты из .docx (только в главы, где текста ещё нет)
     Файлы качаются по одному во временную папку, уходят в хранилище и сразу прописываются в главу.
     Если прервётся — запустите ту же команду ещё раз: уже перенесённое пропускается.

  То же самое умеет админка (вкладка «Google Диск»): там сайт запускает этот скрипт сам и показывает ход переноса.
  Флаг --exact-durations — длительность ставится по файлу всегда, даже если в админке вписана другая.

  Ничего не удаляет ни на Диске, ни на сайте. Тексты, обложки и прочее, что заполнено в админке, не трогает.
  Длительность ставится только там, где она пустая (то, что вписал автор, остаётся; расхождения — в отчёте).
*/
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import readline from "node:readline/promises";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { execSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const MODE = process.argv[2] === "apply" ? "apply" : "plan";
const TEXTS = process.argv.includes("--texts");
const EXACT = process.argv.includes("--exact-durations");
// ход переноса для админки (файл с цифрами, его читает сайт)
const PROGRESS = process.env.DRIVE_PROGRESS || "";
const progress = (o) => {
  if (!PROGRESS) return;
  try {
    fs.writeFileSync(PROGRESS + ".tmp", JSON.stringify({ t: Date.now(), ...o }));
    fs.renameSync(PROGRESS + ".tmp", PROGRESS);
  } catch {}
};
const DATA = process.env.PG_DATA_DIR || "/var/lib/pg-site";
const PLAN_JSON = process.env.PLAN_DIR ? process.env.PLAN_DIR + "/drive-plan.json" : "/root/drive-plan.json";
const PLAN_TXT = process.env.PLAN_DIR ? process.env.PLAN_DIR + "/drive-plan.txt" : "/root/drive-plan.txt";
const TMP = process.env.DRIVE_TMP || "/var/tmp/pg-import";

const AUDIO = ["mp3", "m4a", "aac", "ogg", "opus", "wav", "flac"];
const VIDEO = ["mp4", "webm", "mov", "m4v"];
const TYPES = { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", flac: "audio/flac", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", m4v: "video/mp4" };
const KEY_RE = /^(audio|video)\/[a-f0-9]{32}\.(mp3|m4a|aac|ogg|opus|wav|flac|mp4|webm|mov|m4v)$/;
const IMAGE = ["jpg", "jpeg", "png", "webp"];
const PHOTO_RE = /^photo\/[a-f0-9]{32}\.jpg$/;
// какие фото с Диска уже на сайте (id файла Диска → ключ в хранилище): повторный запуск их не дублирует
// (учёт — в базе, таблица drive_photos: общий для запуска с сервера и из админки)
// «Фото для Записи 9», «Фото к главе 3» → «Запись 9», «главе 3»
const PHOTO_DIR = /^\s*(фото|фотографии|фотки|картинки|изображения)\s*(для|к|ко)?\s*/i;
const caseFix = (s) =>
  s
    .replace(/^запис[иеь](?=\s|$)/i, "запись")
    .replace(/^эпизод[ауе]?(?=\s|$)/i, "эпизод")
    .replace(/^сери[июя](?=\s|$)/i, "серия")
    .replace(/^рассказ[ауе]?(?=\s|$)/i, "рассказ")
    .replace(/^выпуск[ауе]?(?=\s|$)/i, "выпуск")
    .replace(/^глав[аеыу](?=\s|$)/i, "глава");

// ---------- база ----------
const db = new DatabaseSync(path.join(DATA, "pg.db"));
db.exec("PRAGMA busy_timeout = 10000");
db.exec("CREATE TABLE IF NOT EXISTS drive_photos (id TEXT PRIMARY KEY, key TEXT NOT NULL, t INTEGER NOT NULL)");
db.exec("PRAGMA busy_timeout = 10000");
const readCatalog = () => {
  const r = db.prepare("SELECT json FROM content WHERE key = 'catalog'").get();
  return r ? JSON.parse(r.json) : null;
};

// ---------- сравнение названий ----------
const norm = (s) =>
  String(s || "")
    .toLowerCase()
    .replace(/ё/g, "е")
    .replace(/\.(mp3|m4a|aac|ogg|opus|wav|flac|mp4|webm|mov|m4v|docx|doc|txt)$/i, "")
    .replace(/#\S+/g, " ")
    .replace(/[«»"“”„'`’.,!?…:;()\[\]{}\-–—_/\\|]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
const ROMAN = { i: 1, v: 5, x: 10, l: 50, c: 100 };
const roman = (s) => {
  let n = 0;
  const a = s.toLowerCase().split("").map((c) => ROMAN[c]);
  if (a.some((x) => !x)) return null;
  for (let i = 0; i < a.length; i++) n += a[i] < (a[i + 1] || 0) ? -a[i] : a[i];
  return n;
};
const numOf = (s) => (/^\d+$/.test(s) ? Number(s) : roman(s));
// «Глава 12. Название», «Эпизод IV. Название», «Запись 9. …», «1. Название», «01 - Название (Автор)», «Глва 12» (опечатка)
function parseName(name) {
  const base = name.replace(/\.[a-z0-9]{2,4}$/i, "").trim();
  const author = base.match(/\(([^()]+)\)\s*$/)?.[1]?.trim() || "";
  const noAuthor = base.replace(/\s*\([^()]*\)\s*$/, "").trim();
  let m = noAuthor.match(/^(гл\S*|эпизод|запись|рассказ|серия|часть|выпуск)\s+([0-9]+|[ivxlc]+)\b[.\s:-]*(.*)$/i);
  if (m) return { kind: m[1].toLowerCase().startsWith("гл") ? "глава" : m[1].toLowerCase(), n: numOf(m[2]), title: m[3].trim(), author, base };
  m = noAuthor.match(/^(\d{1,3})\s*[.\-–—)]\s*(.*)$/);
  if (m) return { kind: "", n: Number(m[1]), title: m[2].trim(), author, base };
  return { kind: "", n: null, title: noAuthor, author, base };
}
const labelNum = (label) => {
  const m = String(label || "").match(/([0-9]+|\b[IVXLC]+\b)\s*$/i);
  return m ? numOf(m[1]) : null;
};
const words = (s) => new Set(norm(s).split(" ").filter((w) => w.length > 1));
const jaccard = (a, b) => {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  let i = 0;
  for (const w of A) if (B.has(w)) i++;
  return i / (A.size + B.size - i);
};
function titleScore(a, b) {
  const x = norm(a), y = norm(b);
  if (!x || !y) return 0;
  if (x === y) return 3;
  if ((x.length >= 4 && y.includes(x)) || (y.length >= 4 && x.includes(y))) return 2;
  const j = jaccard(a, b);
  return j >= 0.6 ? 1.5 : j >= 0.34 ? 0.8 : 0;
}
function chapterScore(f, c) {
  const label = String(c.label || ""), title = String(c.title || "");
  let s = 0;
  const ln = labelNum(label);
  if (f.n != null && ln != null && f.n === ln) {
    s += 2;
    if (f.kind && norm(label).startsWith(f.kind.slice(0, 4))) s += 0.5;
  } else if (f.n != null && ln != null && f.n !== ln && f.kind) s -= 2; // явно другой номер
  s += titleScore(f.title || f.base, title);
  // «Пролог», «Эпилог», «Вместо пролога» — по подписи главы
  if (!f.n && titleScore(f.base, label) >= 2) s += 3;
  // «Спи спокойно (посвящаю …)» — название до скобки
  if (s < 2 && f.author && titleScore(f.title, title) >= 2) s += 2;
  return s;
}
function workScore(folder, w) {
  const a = norm(folder);
  const b = norm(`${w.title} ${w.part || ""}`);
  if (a === b) return 3;
  let s = jaccard(folder, `${w.title} ${w.part || ""}`) * 2;
  // «Последние Времена (часть первая)» ~ «Последние времена» + «Часть первая»; «том первый» ~ «Том первый»
  if (norm(w.title) && a.startsWith(norm(w.title))) s += 0.8;
  return s;
}

// ---------- Google Диск ----------
const decode = (s) =>
  s.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));
// запрос к Google с повторами: сеть иногда рвёт соединение, а Google при частых запросах просит подождать (429/5xx)
async function gfetch(url, opts = {}, tries = 5) {
  for (let k = 1; ; k++) {
    try {
      const r = await fetch(url, { ...opts, signal: AbortSignal.timeout(opts.timeout || 60000) });
      if ((r.status === 429 || r.status >= 500) && k < tries) throw new Error(`Google ответил ${r.status}`);
      return r;
    } catch (e) {
      if (k >= tries) throw e;
      await new Promise((res) => setTimeout(res, 1500 * 2 ** (k - 1))); // 1,5 · 3 · 6 · 12 с
    }
  }
}
async function list(id) {
  const r = await gfetch(`https://drive.google.com/embeddedfolderview?id=${id}`, { headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "ru" } });
  if (!r.ok) throw new Error(`Google ответил ${r.status} — папка закрыта по ссылке или ссылка неверная`);
  const html = await r.text();
  const out = [];
  const re = /<div class="flip-entry" id="entry-([A-Za-z0-9_-]+)"[\s\S]*?<a href="([^"]+)"[\s\S]*?<div class="flip-entry-title">([\s\S]*?)<\/div>/g;
  let m;
  while ((m = re.exec(html))) out.push({ id: m[1], folder: /\/folders\//.test(m[2]), name: decode(m[3].trim()) });
  return out;
}
async function walk(id, parents, acc) {
  progress({ mode: "plan", phase: "list", folder: parents.join(" / "), found: acc.length });
  for (const it of await list(id)) {
    if (it.folder) await walk(it.id, [...parents, it.name], acc);
    else acc.push({ ...it, parents });
  }
  return acc;
}

// для проверки без Google: список из /root/drive-list.txt (отступ — 2 пробела на уровень)
function fromListFile(file) {
  const out = [];
  const stack = [];
  for (const line of fs.readFileSync(file, "utf8").split("\n")) {
    const m = line.match(/^( *)(\[папка\] )?(.+?)(?:\s+\{([A-Za-z0-9_-]+)\})?\s*$/);
    if (!m || !m[3] || line.startsWith("Итого")) continue;
    const depth = m[1].length / 2;
    stack.length = depth;
    if (m[2]) stack[depth] = m[3];
    else if (m[4]) out.push({ id: m[4], name: m[3], parents: stack.slice(0, depth) });
  }
  return out;
}

// ---------- план ----------
async function plan() {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const link = (process.argv[3] || (await rl.question("Ссылка на папку Google Диска: "))).trim();
  rl.close();
  const root = link.match(/folders\/([A-Za-z0-9_-]{10,})/)?.[1] || (/^[A-Za-z0-9_-]{10,}$/.test(link) ? link : null);
  if (!root) throw new Error("Не понял ссылку. Нужна ссылка вида https://drive.google.com/drive/folders/…");
  const catalog = readCatalog();
  if (!Array.isArray(catalog)) throw new Error("В базе нет каталога произведений");
  console.log("Читаю папку Диска…");
  progress({ mode: "plan", phase: "list" });
  const files = process.env.DRIVE_LIST_FILE ? fromListFile(process.env.DRIVE_LIST_FILE) : await walk(root, [], []);
  const items = [];
  const lines = [];
  const say = (s) => (lines.push(s), console.log(s));
  const top = [...new Set(files.map((f) => f.parents[0]).filter(Boolean))];
  const loose = files.filter((f) => !f.parents.length);
  for (const f of loose) say(`? Файл вне папок книг — пропущен: ${f.name}`);

  for (const folder of top) {
    const ranked = catalog.map((w) => [workScore(folder, w), w]).sort((a, b) => b[0] - a[0]);
    const [best, w] = ranked[0] || [0, null];
    say("");
    if (!w || best < 0.9 || (ranked[1] && ranked[1][0] === best)) {
      say(`[${folder}] — НЕ НАШЁЛ КНИГУ НА САЙТЕ, папка пропущена`);
      continue;
    }
    say(`[${folder}] → книга на сайте: ${w.title}${w.part ? `. ${w.part}` : ""}  (${w.slug})`);
    const inFolder = files.filter((f) => f.parents[0] === folder);
    const used = new Map(); // глава+формат → файл
    for (const f of inFolder) {
      const ext = (f.name.split(".").pop() || "").toLowerCase();
      const format = AUDIO.includes(ext) ? "audio" : VIDEO.includes(ext) ? "video" : ext === "docx" ? "text" : null;
      const sub = norm(f.parents.slice(1).join(" "));
      // фото — из подпапки «Фото для <запись/глава>»: прикрепляются к этой записи как галерея
      if (IMAGE.includes(ext)) {
        const own = f.parents.length > 1 ? f.parents[f.parents.length - 1] : "";
        if (!own || !PHOTO_DIR.test(own)) {
          say(`   · ${f.name} — картинка не в папке "Фото для …", пропуск`);
          continue;
        }
        const p = parseName(caseFix(own.replace(PHOTO_DIR, "").trim()));
        const sc = (w.chapters || []).map((c) => [chapterScore(p, c), c]).sort((a, b) => b[0] - a[0]);
        const [s1, c] = sc[0] || [0, null];
        if (!c || s1 < 2 || s1 - (sc[1]?.[0] ?? -9) < 0.5) {
          say(`   ? ${f.name} — папка "${own}": не понял, к какой записи фото, пропуск`);
          continue;
        }
        const name = `${c.label ? `${c.label}${c.title ? ". " : ""}` : ""}${c.title || ""}`;
        const had = db.prepare("SELECT key FROM drive_photos WHERE id = ?").get(f.id)?.key;
        const on = !!had && (c.photos || []).includes(had) && (await inStore(had));
        items.push({ id: f.id, name: f.name, work: w.slug, chapter: c.slug, format: "photo", ext, ...(on ? { on: true } : {}) });
        say(`   ✓ ${f.name} → фото к «${name}»${on ? " — уже на сайте, пропустим" : ""}`);
        continue;
      }
      if (!format) {
        say(`   · ${f.name} — не аудио/видео/текст, пропуск${/jpe?g|png|webp/.test(ext) ? " (картинка)" : ""}`);
        continue;
      }
      const p = parseName(f.name);
      // официальный саундтрек
      if (/саундтрек|soundtrack|ost/.test(sub) && format === "audio") {
        const st = w.soundtrack || [];
        let idx = p.n != null && st[p.n - 1] ? p.n - 1 : -1;
        if (idx < 0 || titleScore(p.title, st[idx].title) < 1.5) idx = st.findIndex((t) => titleScore(p.title, t.title) >= 1.5);
        if (idx < 0) {
          say(`   ? ${f.name} — нет такого трека в саундтреке на сайте`);
          continue;
        }
        const on = KEY_RE.test(st[idx].file || "") && (await inStore(st[idx].file));
        items.push({ id: f.id, name: f.name, work: w.slug, ost: idx, format: "audio", ext, ...(on ? { on: true } : {}) });
        say(`   ✓ ${f.name} → саундтрек №${idx + 1} «${st[idx].title}»${on ? " — уже загружено, пропустим" : ""}`);
        continue;
      }
      const chs = w.chapters || [];
      const sc = chs.map((c) => [chapterScore(p, c), c]).sort((a, b) => b[0] - a[0]);
      const [s1, c] = sc[0] || [0, null];
      const s2 = sc[1]?.[0] ?? -9;
      if (!c || s1 < 2) {
        say(`   ? ${f.name} — НЕ НАШЁЛ ГЛАВУ`);
        continue;
      }
      const name = `${c.label ? `${c.label}${c.title ? ". " : ""}` : ""}${c.title || ""}`;
      if (s1 - s2 < 0.5) {
        say(`   ? ${f.name} — СПОРНО: «${name}» или «${sc[1][1].label || ""} ${sc[1][1].title || ""}», пропущен`);
        continue;
      }
      if (format === "text" && !(c.formats || []).includes("text")) {
        say(`   · ${f.name} → «${name}»: у главы на сайте нет текстовой версии, пропуск`);
        continue;
      }
      if (format !== "text" && !(c.formats || []).includes(format)) {
        say(`   ! ${f.name} → «${name}»: у главы на сайте нет версии "${format === "audio" ? "аудио" : "видео"}" — включите её в админке, пока пропуск`);
        continue;
      }
      const k = `${c.slug}/${format}`;
      if (used.has(k)) {
        say(`   ? ${f.name} — ДВА ФАЙЛА на одну главу «${name}» (второй: ${used.get(k)}), пропущен`);
        continue;
      }
      used.set(k, f.name);
      const already = format === "text" ? typeof c.text === "string" && c.text.trim() : KEY_RE.test(c.files?.[format] || "") && (await inStore(c.files[format]));
      items.push({ id: f.id, name: f.name, work: w.slug, chapter: c.slug, format, ext, ...(already ? { on: true } : {}) });
      const what = format === "audio" ? "аудио" : format === "video" ? "видео" : "текст";
      say(`   ✓ ${f.name} → «${name}» [${what}]${already ? (format === "text" ? " — текст на сайте уже есть, НЕ тронем" : " — уже загружено, пропустим") : ""}`);
    }
    // главы, которым ничего не нашлось
    const miss = (w.chapters || []).filter((c) => (c.formats || []).some((f) => f !== "text") && !(c.formats || []).filter((f) => f !== "text").some((f) => used.has(`${c.slug}/${f}`) || KEY_RE.test(c.files?.[f] || "")));
    for (const c of miss) say(`   − на сайте без файла: «${c.label ? `${c.label}${c.title ? ". " : ""}` : ""}${c.title || ""}»`);
  }
  const books = new Set(catalog.map((w) => w.slug));
  const covered = new Set(items.map((i) => i.work));
  const noFolder = catalog.filter((w) => !covered.has(w.slug) && (w.chapters || []).length);
  if (noFolder.length) {
    say("");
    say(`Книги на сайте без папки на Диске: ${noFolder.map((w) => w.title + (w.part ? ` (${w.part})` : "")).join("; ")}`);
  }
  // фото — по порядку имён файлов (1, 2, … 10)
  const coll = new Intl.Collator("ru", { numeric: true });
  const at = items.map((it, i) => (it.format === "photo" ? i : -1)).filter((i) => i >= 0);
  const ph = at.map((i) => items[i]).sort((a, b) => coll.compare(`${a.work}/${a.chapter}`, `${b.work}/${b.chapter}`) || coll.compare(a.name, b.name));
  at.forEach((i, k) => (items[i] = ph[k]));
  const media = items.filter((i) => i.format === "audio" || i.format === "video").length;
  const texts = items.filter((i) => i.format === "text").length;
  const pics = items.filter((i) => i.format === "photo").length;
  say("");
  say(`Итого к переносу: ${media} аудио/видео${pics ? `, ${pics} фото` : ""}${texts ? `, ${texts} текстов (только с --texts и только в пустые главы)` : ""}. Книг на сайте: ${books.size}.`);
  const fresh = items.filter((i) => !i.on);
  say(`Из них новых (ещё нет на сайте): ${fresh.filter((i) => i.format !== "text").length} файлов${fresh.some((i) => i.format === "text") ? ` и ${fresh.filter((i) => i.format === "text").length} текстов` : ""}.`);
  fs.writeFileSync(PLAN_JSON, JSON.stringify({ created: Date.now(), items, lines }, null, 1), { mode: 0o600 });
  fs.writeFileSync(PLAN_TXT, lines.join("\n") + "\n", { mode: 0o600 });
  progress({ mode: "plan", finished: true, total: items.length, fresh: fresh.length });
  console.log(`\nПлан: ${PLAN_TXT}. Ничего не изменено.`);
}

// ---------- перенос ----------
function s3env() {
  // сайт запускает перенос сам — ключи у него в окружении (файл /etc/pg-site/s3.env читает только root)
  if (["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY", "S3_SECRET_KEY"].every((k) => process.env[k]) && !process.env.S3_ENV_FILE) return { ...process.env };
  const env = {};
  for (const l of fs.readFileSync(process.env.S3_ENV_FILE || "/etc/pg-site/s3.env", "utf8").split("\n")) {
    const m = l.match(/^\s*([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  for (const k of ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY", "S3_SECRET_KEY"]) if (!env[k]) throw new Error(`В /etc/pg-site/s3.env нет ${k}`);
  return env;
}
// Есть ли файл в хранилище на самом деле. Нужно при переезде на новый хостинг: в базе ссылка на файл есть,
// а в новом (пустом) хранилище самого файла нет — такой файл переносим заново. Нет доступа к хранилищу — считаем, что есть.
const storeCache = new Map();
let storeS3 = null;
async function inStore(key) {
  if (!key) return false;
  if (storeCache.has(key)) return storeCache.get(key);
  let ok = true;
  try {
    const env = s3env();
    if (!storeS3) {
      const { S3Client } = await import("@aws-sdk/client-s3");
      storeS3 = new S3Client({
        endpoint: env.S3_ENDPOINT,
        region: env.S3_REGION || "ru-1",
        forcePathStyle: true,
        credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
        requestChecksumCalculation: "WHEN_REQUIRED",
        responseChecksumValidation: "WHEN_REQUIRED",
      });
    }
    const { HeadObjectCommand } = await import("@aws-sdk/client-s3");
    await storeS3.send(new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
  } catch (e) {
    if (e?.$metadata?.httpStatusCode === 404 || e?.name === "NotFound" || e?.name === "NoSuchKey") ok = false;
  }
  storeCache.set(key, ok);
  return ok;
}

const fmt = (sec) => {
  const s = Math.round(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};
let cur = {}; // что сейчас переносится — для файла хода переноса
async function download(id, file) {
  if (process.env.DRIVE_FAKE_FILE) return fs.copyFileSync(process.env.DRIVE_FAKE_FILE, file), fs.statSync(file).size; // только для проверки без Google
  // timeout — только на начало ответа: сам файл может качаться долго
  const r = await gfetch(`https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`, { headers: { "User-Agent": "Mozilla/5.0" }, redirect: "follow", timeout: 24 * 3600 * 1000 }, 4);
  const type = r.headers.get("content-type") || "";
  if (!r.ok || type.includes("text/html")) throw new Error(`Google не отдал файл (${r.status}${type.includes("html") ? ", страница вместо файла — превышен лимит скачиваний или закрыт доступ" : ""})`);
  const total = Number(r.headers.get("content-length")) || 0;
  let got = 0;
  let last = 0;
  const { Transform } = await import("node:stream");
  const count = new Transform({
    transform(chunk, _e, cb) {
      got += chunk.length;
      if (Date.now() - last > 1500) {
        last = Date.now();
        progress({ ...cur, phase: "download", got, size: total });
      }
      cb(null, chunk);
    },
  });
  await pipeline(Readable.fromWeb(r.body), count, fs.createWriteStream(file));
  return fs.statSync(file).size;
}

async function apply() {
  if (!fs.existsSync(PLAN_JSON)) throw new Error("Сначала составьте план: node scripts/drive-import.mjs");
  const { items } = JSON.parse(fs.readFileSync(PLAN_JSON, "utf8"));
  const todo = items.filter((i) => i.format !== "text" || TEXTS);
  const env = s3env();
  const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
  const { Upload } = await import("@aws-sdk/lib-storage");
  const { parseFile } = await import("music-metadata");
  const mammoth = TEXTS ? (await import("mammoth")).default : null;
  const s3 = new S3Client({
    endpoint: env.S3_ENDPOINT,
    region: env.S3_REGION || "ru-1",
    forcePathStyle: true,
    credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  fs.mkdirSync(TMP, { recursive: true, mode: 0o700 });
  // каталог до переноса — на случай, если что-то нужно будет вернуть
  const start = Date.now();
  const before = db.prepare("SELECT json FROM content WHERE key = 'catalog'").get();
  db.exec("CREATE TABLE IF NOT EXISTS content_prev (id INTEGER PRIMARY KEY, t INTEGER NOT NULL, key TEXT NOT NULL, json TEXT NOT NULL, reason TEXT NOT NULL)");
  if (before) db.prepare("INSERT INTO content_prev (t, key, json, reason) VALUES (?, 'catalog', ?, 'drive-import')").run(start, before.json);

  // правка одной главы в свежем каталоге (автор может параллельно что-то менять в админке)
  const patch = (it, fn) => {
    db.exec("BEGIN IMMEDIATE");
    try {
      const cat = readCatalog();
      const w = cat.find((x) => x.slug === it.work);
      if (!w) throw new Error("книга пропала из каталога");
      const res = fn(w);
      const json = JSON.stringify(cat);
      db.prepare("UPDATE content SET json = ?, updated = ?, by = 'перенос с Диска' WHERE key = 'catalog'").run(json, Date.now());
      db.exec("COMMIT");
      return res;
    } catch (e) {
      db.exec("ROLLBACK");
      throw e;
    }
  };
  const report = [];
  let done = 0, skipped = 0, failed = 0, bytes = 0;
  // фото: само (до 2400 px) и уменьшенная копия для сетки (до 640 px), JPEG, поворот по EXIF, без геометок
  let sharp = null;
  const makePhoto = async (file, ext) => {
    if (sharp === null) sharp = await import("sharp").then((m) => m.default).catch(() => false);
    if (!sharp) {
      if (ext !== "jpg" && ext !== "jpeg") throw new Error("для PNG/WEBP нужен модуль sharp — загрузите это фото через админку");
      const b = fs.readFileSync(file);
      return { full: b, thumb: b };
    }
    const full = await sharp(file).rotate().resize({ width: 2400, height: 2400, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
    const thumb = await sharp(file).rotate().resize({ width: 640, height: 640, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 80, mozjpeg: true }).toBuffer();
    return { full, thumb };
  };
  for (let n = 0; n < todo.length; n++) {
    const it = todo[n];
    const tag = `[${n + 1}/${todo.length}] ${it.name}`;
    cur = { mode: "apply", n: n + 1, total: todo.length, name: it.name, done, skipped, failed, bytes };
    progress({ ...cur, phase: "start" });
    const cat = readCatalog();
    const w = cat.find((x) => x.slug === it.work);
    const c = it.chapter ? w?.chapters?.find((x) => x.slug === it.chapter) : null;
    if (it.format === "photo") {
      const had = db.prepare("SELECT key FROM drive_photos WHERE id = ?").get(it.id)?.key;
      if (!w || !c || (had && (c.photos || []).includes(had) && (await inStore(had)))) {
        skipped++;
        console.log(`${tag} — пропуск (${w && c ? "уже на сайте" : "записи больше нет"})`);
        continue;
      }
      const tmp = path.join(TMP, `${it.id}.${it.ext}`);
      try {
        process.stdout.write(`${tag} — качаю с Диска… `);
        const size = await download(it.id, tmp);
        const { full, thumb } = await makePhoto(tmp, it.ext).catch((e) => {
          throw new Error(/unsupported|corrupt|Input/i.test(e.message) ? "картинка не читается (повреждена или неподдерживаемый формат) — загрузите её через админку" : e.message);
        });
        const key = `photo/${crypto.randomBytes(16).toString("hex")}.jpg`;
        for (const [k, body] of [
          [key, full],
          [key.replace(/\.jpg$/, "_t.jpg"), thumb],
        ])
          await s3.send(new PutObjectCommand({ Bucket: env.S3_BUCKET, Key: k, Body: body, ContentType: "image/jpeg", CacheControl: "private, max-age=86400" }));
        patch(it, (w2) => {
          const c2 = w2.chapters.find((x) => x.slug === it.chapter);
          // прежний ключ этого фото (если файла в хранилище не оказалось) — заменяем новым, а не добавляем второй
          c2.photos = [...(c2.photos || []).filter((k) => PHOTO_RE.test(k) && k !== had), key];
        });
        db.prepare("INSERT OR REPLACE INTO drive_photos (id, key, t) VALUES (?, ?, ?)").run(it.id, key, Date.now());
        bytes += size;
        done++;
        console.log(`фото ✓`);
      } catch (e) {
        failed++;
        console.log(`ОШИБКА: ${e.message}`);
        report.push(`${it.name}: не перенесено — ${e.message}`);
      } finally {
        fs.rmSync(tmp, { force: true });
      }
      continue;
    }
    const already =
      it.ost != null
        ? KEY_RE.test(w?.soundtrack?.[it.ost]?.file || "") && (await inStore(w.soundtrack[it.ost].file))
        : it.format === "text"
          ? !!(c?.text && String(c.text).trim())
          : KEY_RE.test(c?.files?.[it.format] || "") && (await inStore(c.files[it.format]));
    if (!w || (it.chapter && !c) || already) {
      skipped++;
      console.log(`${tag} — пропуск (${already ? "уже на сайте" : "главы больше нет"})`);
      continue;
    }
    const tmp = path.join(TMP, `${it.id}.${it.ext}`);
    try {
      process.stdout.write(`${tag} — качаю с Диска… `);
      const size = await download(it.id, tmp);
      if (it.format === "text") {
        const { value } = await mammoth.extractRawText({ path: tmp });
        const text = value
          .replace(/[«»“”„]/g, '"') // прямые кавычки, как везде на сайте
          .replace(/\r/g, "").replace(/\n{3,}/g, "\n\n").replace(/([^\n])\n(?!\n)/g, "$1\n\n").trim();
        if (!text) throw new Error("пустой документ");
        patch(it, (w2) => {
          const c2 = w2.chapters.find((x) => x.slug === it.chapter);
          if (c2.text && String(c2.text).trim()) return;
          c2.text = text.slice(0, 200000);
        });
        console.log(`текст ${Math.round(text.length / 1000)} тыс. знаков ✓`);
        done++;
        continue;
      }
      let dur = null;
      try {
        dur = (await parseFile(tmp, { duration: true, skipCovers: true })).format.duration || null;
      } catch {}
      process.stdout.write(`${(size / 1024 / 1024).toFixed(1)} МБ, в хранилище… `);
      const key = `${it.format}/${crypto.randomBytes(16).toString("hex")}.${it.ext}`;
      await new Upload({
        client: s3,
        params: { Bucket: env.S3_BUCKET, Key: key, Body: fs.createReadStream(tmp), ContentType: TYPES[it.ext] || "application/octet-stream", CacheControl: "private, max-age=86400" },
        partSize: 16 * 1024 * 1024,
        queueSize: 3,
      }).done();
      const note = patch(it, (w2) => {
        if (it.ost != null) {
          w2.soundtrack[it.ost].file = key;
          return "";
        }
        const c2 = w2.chapters.find((x) => x.slug === it.chapter);
        c2.files = { ...(c2.files || {}), [it.format]: key };
        if (dur && (it.format === "audio" || !(c2.formats || []).includes("audio"))) {
          if (!c2.duration) c2.duration = fmt(dur);
          else if (c2.duration !== fmt(dur)) {
            if (EXACT) {
              const was = c2.duration;
              c2.duration = fmt(dur);
              return ` (длительность ${was} → ${fmt(dur)}, по файлу)`;
            }
            return ` (длительность в админке ${c2.duration}, у файла ${fmt(dur)} — оставил как было)`;
          }
        }
        return "";
      });
      if (note) report.push(`${it.name}:${note}`);
      bytes += size;
      done++;
      console.log(`✓${dur ? ` ${fmt(dur)}` : ""}`);
    } catch (e) {
      failed++;
      console.log(`ОШИБКА: ${e.message}`);
      report.push(`${it.name}: не перенесён — ${e.message}`);
    } finally {
      fs.rmSync(tmp, { force: true });
    }
  }
  db.prepare("INSERT INTO admin_log (t, who, text) VALUES (?, ?, ?)").run(
    Date.now(),
    "Перенос с Google Диска",
    `Перенесено файлов: ${done}${skipped ? `, пропущено (уже были): ${skipped}` : ""}${failed ? `, ошибок: ${failed}` : ""}`,
  );
  db.prepare("INSERT INTO content_log (t, who, key, size) VALUES (?, ?, 'catalog', ?)").run(Date.now(), "перенос с Диска", 0);
  try {
    execSync(`chown -R pgsite:pgsite ${DATA}`);
  } catch {}
  progress({ mode: "apply", finished: true, n: todo.length, total: todo.length, done, skipped, failed, bytes, notes: report });
  console.log(`\nГотово: перенесено ${done}, пропущено ${skipped}, ошибок ${failed}. Объём: ${(bytes / 1024 / 1024 / 1024).toFixed(2)} ГБ.`);
  if (report.length) {
    console.log("\nЗаметки:");
    for (const r of report) console.log(" - " + r);
  }
  if (failed) console.log("\nЕсли были ошибки — запустите ту же команду ещё раз: перенесённое пропустится, остальное попробует снова.");
}

try {
  await (MODE === "apply" ? apply() : plan());
} catch (e) {
  // у сетевых ошибок суть — в cause (нет DNS, таймаут, сброс соединения)
  const c = e.cause;
  const msg = e.message + (c ? ` (${[c.code, c.message].filter(Boolean).join(": ")})` : "");
  console.error("\nОшибка:", msg);
  progress({ mode: MODE, finished: true, error: msg });
  process.exit(1);
}
