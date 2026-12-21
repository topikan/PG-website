/*
  Ставит каждой главе длительность её настоящего файла из хранилища.
  Берётся аудио, а если у главы нет аудио — видео. Названия, тексты и всё остальное не трогает.
  Каталог до правки сохраняется в content_prev (reason 'fix-durations').

  Запуск на сервере:  cd /opt/pg-site/app && node scripts/fix-durations.mjs
*/
import fs from "node:fs";
import path from "node:path";
import { pipeline } from "node:stream/promises";
import { execSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";

const DATA = process.env.PG_DATA_DIR || "/var/lib/pg-site";
const TMP = "/var/tmp/pg-durations";
const KEY_RE = /^(audio|video)\/[a-f0-9]{32}\.(mp3|m4a|aac|ogg|opus|wav|flac|mp4|webm|mov|m4v)$/;

const fmt = (sec) => {
  const s = Math.round(sec), h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), ss = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${ss}` : `${m}:${ss}`;
};

function s3env() {
  const env = {};
  for (const l of fs.readFileSync(process.env.S3_ENV_FILE || "/etc/pg-site/s3.env", "utf8").split("\n")) {
    const m = l.match(/^\s*([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  for (const k of ["S3_ENDPOINT", "S3_BUCKET", "S3_ACCESS_KEY", "S3_SECRET_KEY"]) if (!env[k]) throw new Error(`В s3.env нет ${k}`);
  return env;
}

const db = new DatabaseSync(path.join(DATA, "pg.db"));
db.exec("PRAGMA busy_timeout = 10000");
const readCatalog = () => JSON.parse(db.prepare("SELECT json FROM content WHERE key = 'catalog'").get().json);

const env = s3env();
const { S3Client, GetObjectCommand } = await import("@aws-sdk/client-s3");
const { parseFile } = await import("music-metadata");
const s3 = new S3Client({
  endpoint: env.S3_ENDPOINT,
  region: env.S3_REGION || "ru-1",
  forcePathStyle: true,
  credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

// какие файлы мерить
const todo = [];
for (const w of readCatalog()) {
  for (const c of w.chapters || []) {
    const key = KEY_RE.test(c.files?.audio || "") ? c.files.audio : !(c.formats || []).includes("audio") && KEY_RE.test(c.files?.video || "") ? c.files.video : null;
    if (key) todo.push({ work: w.slug, book: w.title, chapter: c.slug, title: c.title, key });
  }
}

fs.mkdirSync(TMP, { recursive: true, mode: 0o700 });
const real = new Map(); // key -> "1:23:45"
const failed = [];
for (let i = 0; i < todo.length; i++) {
  const t = todo[i];
  process.stdout.write(`[${i + 1}/${todo.length}] ${t.book} — ${t.title}… `);
  const tmp = path.join(TMP, path.basename(t.key));
  try {
    const r = await s3.send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: t.key }));
    await pipeline(r.Body, fs.createWriteStream(tmp));
    const d = (await parseFile(tmp, { duration: true, skipCovers: true })).format.duration;
    if (!d) throw new Error("не удалось определить длительность");
    real.set(t.key, fmt(d));
    console.log(fmt(d));
  } catch (e) {
    failed.push(`${t.book} — ${t.title}: ${e.message}`);
    console.log(`ОШИБКА: ${e.message}`);
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}
fs.rmSync(TMP, { recursive: true, force: true });

// одна запись в свежий каталог (если автор что-то правил в это время — его правки сохранятся)
const changes = [];
db.exec("BEGIN IMMEDIATE");
try {
  const before = db.prepare("SELECT json FROM content WHERE key = 'catalog'").get().json;
  const cat = JSON.parse(before);
  for (const t of todo) {
    const d = real.get(t.key);
    const c = cat.find((x) => x.slug === t.work)?.chapters?.find((x) => x.slug === t.chapter);
    if (!d || !c) continue;
    const key = c.files?.audio === t.key || c.files?.video === t.key;
    if (!key) continue; // файл за это время заменили — не трогаем
    if (c.duration !== d) {
      changes.push(`${t.book} — ${t.title}: ${c.duration || "пусто"} → ${d}`);
      c.duration = d;
    }
  }
  if (changes.length) {
    db.exec("CREATE TABLE IF NOT EXISTS content_prev (id INTEGER PRIMARY KEY, t INTEGER NOT NULL, key TEXT NOT NULL, json TEXT NOT NULL, reason TEXT NOT NULL)");
    db.prepare("INSERT INTO content_prev (t, key, json, reason) VALUES (?, 'catalog', ?, 'fix-durations')").run(Date.now(), before);
    db.prepare("UPDATE content SET json = ?, updated = ?, by = 'длительности из файлов' WHERE key = 'catalog'").run(JSON.stringify(cat), Date.now());
    db.prepare("INSERT INTO admin_log (t, who, text) VALUES (?, ?, ?)").run(Date.now(), "Длительности из файлов", `Исправлено длительностей: ${changes.length}`);
    db.prepare("INSERT INTO content_log (t, who, key, size) VALUES (?, ?, 'catalog', ?)").run(Date.now(), "длительности из файлов", 0);
  }
  db.exec("COMMIT");
} catch (e) {
  db.exec("ROLLBACK");
  throw e;
}
try {
  execSync(`chown -R pgsite:pgsite ${DATA}`, { stdio: "ignore" });
} catch {}

console.log(`\nГотово: проверено ${real.size}, исправлено ${changes.length}, ошибок ${failed.length}.`);
if (changes.length) console.log("\nИсправлено:\n" + changes.map((x) => " - " + x).join("\n"));
if (failed.length) console.log("\nНе получилось:\n" + failed.map((x) => " - " + x).join("\n"));
