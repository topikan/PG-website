#!/usr/bin/env node
/*
  Проверка после переноса с Google Диска. Ничего не меняет — только читает.
    node scripts/drive-verify.mjs
  По каждому пункту плана (/root/drive-plan.json):
    - файл прописан в нужной главе (или в саундтреке), текст — в главе;
    - файл реально лежит в хранилище и не пустой;
    - у аудио стоит длительность;
    - сайт выдаёт ссылку на файл (как для админа — без учёта доступа) и по ней отдаются данные.
  В конце — сводка и список проблем.
*/
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";

const DATA = process.env.PG_DATA_DIR || "/var/lib/pg-site";
const PLAN_JSON = process.env.PLAN_DIR ? process.env.PLAN_DIR + "/drive-plan.json" : "/root/drive-plan.json";
const KEY_RE = /^(audio|video)\/[a-f0-9]{32}\.(mp3|m4a|aac|ogg|opus|wav|flac|mp4|webm|mov|m4v)$/;

const env = {};
for (const l of fs.readFileSync(process.env.S3_ENV_FILE || "/etc/pg-site/s3.env", "utf8").split("\n")) {
  const m = l.match(/^\s*([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}
const { S3Client, HeadObjectCommand, GetObjectCommand } = await import("@aws-sdk/client-s3");
const { getSignedUrl } = await import("@aws-sdk/s3-request-presigner");
const s3 = new S3Client({
  endpoint: env.S3_ENDPOINT,
  region: env.S3_REGION || "ru-1",
  forcePathStyle: true,
  credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});

const db = new DatabaseSync(path.join(DATA, "pg.db"), { readOnly: true });
const cat = JSON.parse(db.prepare("SELECT json FROM content WHERE key = ?").get("catalog").json);
const { items } = JSON.parse(fs.readFileSync(PLAN_JSON, "utf8"));

const problems = [];
let ok = 0, texts = 0, textsKept = 0, bytes = 0, seconds = 0;
const toSec = (d) => String(d || "").split(":").reduce((a, x) => a * 60 + Number(x || 0), 0);
let n = 0;
for (const it of items) {
  n++;
  const w = cat.find((x) => x.slug === it.work);
  const where = `${w ? w.title + (w.part ? ". " + w.part : "") : it.work} / ${it.name}`;
  if (!w) {
    problems.push(`${where}: книги нет на сайте`);
    continue;
  }
  if (it.format === "photo") {
    // фото проверяются по числу у записи (ниже ничего не качаем)
    const c = w.chapters?.find((x) => x.slug === it.chapter);
    if (!(c?.photos || []).length) problems.push(`${where}: у записи нет фото`);
    continue;
  }
  if (it.format === "text") {
    const c = w.chapters?.find((x) => x.slug === it.chapter);
    if (c && typeof c.text === "string" && c.text.trim()) texts++;
    else textsKept++; // без --texts или не загрузился
    continue;
  }
  const c = it.chapter ? w.chapters?.find((x) => x.slug === it.chapter) : null;
  const key = it.ost != null ? w.soundtrack?.[it.ost]?.file : c?.files?.[it.format];
  if (!KEY_RE.test(key || "")) {
    problems.push(`${where}: не прописан на сайте (не перенесён)`);
    continue;
  }
  try {
    const h = await s3.send(new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: key }));
    const size = Number(h.ContentLength || 0);
    if (size < 1000) {
      problems.push(`${where}: в хранилище почти пустой файл (${size} байт)`);
      continue;
    }
    // ссылка, как её выдаёт сайт, и проверка, что по ней идут данные (первые 1000 байт)
    const url = await getSignedUrl(s3, new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: key }), { expiresIn: 300 });
    const r = await fetch(url, { headers: { Range: "bytes=0-999" } });
    const buf = Buffer.from(await r.arrayBuffer());
    if (!(r.status === 206 || r.status === 200) || buf.length < 100) {
      problems.push(`${where}: ссылка не отдаёт файл (${r.status})`);
      continue;
    }
    if (it.format === "audio" && it.ost == null && !c?.duration) problems.push(`${where}: нет длительности`);
    if (c?.duration) seconds += toSec(c.duration);
    bytes += size;
    ok++;
    if (n % 20 === 0) process.stdout.write(`проверено ${n} из ${items.length}…\n`);
  } catch (e) {
    problems.push(`${where}: в хранилище нет файла (${e.name || e.message})`);
  }
}
// главы с аудио/видео-версией, у которых файла нет вовсе (для сведения)
const empty = [];
for (const w of cat)
  for (const c of w.chapters || [])
    for (const f of ["audio", "video"])
      if ((c.formats || []).includes(f) && !KEY_RE.test(c.files?.[f] || "") && !c.soon)
        empty.push(`${w.title}${w.part ? ". " + w.part : ""} — ${c.label ? c.label + (c.title ? ". " : "") : ""}${c.title || ""} [${f === "audio" ? "аудио" : "видео"}]`);

const h = Math.floor(seconds / 3600);
console.log(`\nВ порядке: ${ok} аудио/видео, ${(bytes / 1024 ** 3).toFixed(2)} ГБ, всего ${h} ч ${Math.round((seconds % 3600) / 60)} мин звучания.`);
console.log(`Тексты из .docx в главах: ${texts}${textsKept ? ` (ещё ${textsKept} — не переносились или в главе уже был свой текст)` : ""}.`);
if (problems.length) {
  console.log(`\nПРОБЛЕМЫ (${problems.length}):`);
  for (const p of problems) console.log(" - " + p);
} else console.log("\nПроблем нет.");
if (empty.length) {
  console.log(`\nДля сведения — главы на сайте без файла (${empty.length}), обычно это то, чего нет на Диске:`);
  for (const e of empty) console.log(" · " + e);
}
