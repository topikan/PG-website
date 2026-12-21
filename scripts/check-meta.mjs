#!/usr/bin/env node
/*
  Проверка анонимности файлов в хранилище: нет ли в аудио/видео/фото скрытых подписей
  (теги "Исполнитель", "Автор", "Комментарий", "Кодировщик", EXIF с именем, местом съёмки и т. п.).
  Файлы на сайт попадают как есть — такие подписи видны любому, кто скачает файл и откроет свойства.
  Только читает, ничего не меняет.

  Запуск на сервере:  cd /opt/pg-site/app && node scripts/check-meta.mjs
  Дополнительно ищет слова: node scripts/check-meta.mjs Слово1 Слово2   (например, имя и фамилию — в выводе их не печатаем)
*/
import fs from "node:fs";

const env = {};
for (const l of fs.readFileSync(process.env.S3_ENV_FILE || "/etc/pg-site/s3.env", "utf8").split("\n")) {
  const m = l.match(/^\s*([A-Z0-9_]+)\s*=\s*"?([^"]*)"?\s*$/);
  if (m) env[m[1]] = m[2];
}
const { S3Client, ListObjectsV2Command, GetObjectCommand, HeadObjectCommand } = await import("@aws-sdk/client-s3");
const { parseBuffer } = await import("music-metadata");
const s3 = new S3Client({
  endpoint: env.S3_ENDPOINT,
  region: env.S3_REGION || "ru-1",
  forcePathStyle: true,
  credentials: { accessKeyId: env.S3_ACCESS_KEY, secretAccessKey: env.S3_SECRET_KEY },
  requestChecksumCalculation: "WHEN_REQUIRED",
  responseChecksumValidation: "WHEN_REQUIRED",
});
const B = env.S3_BUCKET;
const words = process.argv.slice(2).filter(Boolean);

async function list(prefix) {
  const out = [];
  let token;
  do {
    const r = await s3.send(new ListObjectsV2Command({ Bucket: B, Prefix: prefix, ContinuationToken: token }));
    for (const o of r.Contents || []) out.push({ key: o.Key, size: o.Size || 0 });
    token = r.IsTruncated ? r.NextContinuationToken : undefined;
  } while (token);
  return out;
}
async function range(key, r) {
  const res = await s3.send(new GetObjectCommand({ Bucket: B, Key: key, Range: r }));
  return Buffer.from(await res.Body.transformToByteArray());
}
const TYPE = { mp3: "audio/mpeg", m4a: "audio/mp4", aac: "audio/aac", ogg: "audio/ogg", opus: "audio/ogg", wav: "audio/wav", flac: "audio/flac", mp4: "video/mp4", m4v: "video/mp4", mov: "video/quicktime", webm: "video/webm" };
// какие теги показывать: всё, где может оказаться имя человека или место
const KEEP = ["artist", "artists", "albumartist", "composer", "lyricist", "writer", "conductor", "producer", "engineer", "encodedby", "copyright", "comment", "description", "longDescription", "author", "publisher", "label", "website", "technician", "originalartist"];
function textsOf(common, native) {
  const found = [];
  for (const k of KEEP) {
    let v = common[k];
    if (!v) continue;
    if (!Array.isArray(v)) v = [v];
    for (const x of v) {
      const t = typeof x === "string" ? x : x && typeof x === "object" ? x.text || x.description || JSON.stringify(x) : String(x);
      if (k === "encodedby" && /^(lavf|lame|handbrake|ffmpeg)/i.test(t.trim())) continue;
      if (t && t.trim()) found.push(`${k}: ${t.trim().slice(0, 120)}`);
    }
  }
  // «родные» теги (ID3, MP4, Vorbis): кодировщик, автор и т. п.
  for (const [fmt, tags] of Object.entries(native || {})) {
    for (const t of tags) {
      if (!/(TENC|TSSE|TPE|TCOM|TEXT|TOLY|TOPE|TOWN|TCOP|WXXX|COMM|USLT|©ART|©wrt|©too|©cmt|aART|cprt|ENCODED|ARTIST|AUTHOR|COMMENT|COPYRIGHT|PERFORMER|ORGANIZATION)/i.test(t.id)) continue;
      const v = typeof t.value === "string" ? t.value : t.value && typeof t.value === "object" ? t.value.text || "" : "";
      // название программы-кодировщика (Lavf, LAME, HandBrake…) — не личное, не показываем
      if (/^(lavf|lavc|lame|libav|ffmpeg|handbrake|x264|x265|apple|google|android|audacity|adobe|logic|reaper|itunes|fl studio)/i.test(v.trim())) continue;
      if (v && v.trim()) found.push(`${fmt}/${t.id}: ${v.trim().slice(0, 120)}`);
    }
  }
  return [...new Set(found)];
}
function rawWords(buf) {
  if (!words.length) return [];
  const s8 = buf.toString("utf8");
  const s16 = buf.toString("utf16le");
  return words.filter((w) => s8.toLowerCase().includes(w.toLowerCase()) || s16.toLowerCase().includes(w.toLowerCase())).map((w, i) => `найдено искомое слово №${words.indexOf(w) + 1}`);
}
function exifOf(buf) {
  // JPEG: APP1 "Exif" — у сайта фото должны быть без него (их пережимает sharp)
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return [];
  const i = buf.indexOf(Buffer.from("Exif\0\0"));
  if (i < 0 || i > 64) return [];
  const out = ["есть EXIF (данные камеры/телефона)"];
  if (buf.indexOf(Buffer.from([0x25, 0x88])) > 0 || buf.indexOf(Buffer.from([0x88, 0x25])) > 0) out.push("возможно, есть координаты места съёмки (GPS)");
  return out;
}

let bad = 0;
let total = 0;
for (const prefix of ["audio/", "video/", "photo/"]) {
  const items = await list(prefix);
  for (const it of items) {
    total++;
    const ext = it.key.split(".").pop().toLowerCase();
    let found = [];
    try {
      const head = await range(it.key, "bytes=0-1048575");
      if (prefix === "photo/") found = exifOf(head);
      else {
        let tail = Buffer.alloc(0);
        if (it.size > 2 * 1048576) tail = await range(it.key, "bytes=-1048576").catch(() => Buffer.alloc(0));
        for (const part of [head, tail]) {
          if (!part.length) continue;
          const md = await parseBuffer(part, { mimeType: TYPE[ext], size: part.length }, { skipCovers: true, duration: false }).catch(() => null);
          if (md) found.push(...textsOf(md.common, md.native));
        }
        found.push(...rawWords(Buffer.concat([head, tail])));
      }
    } catch (e) {
      found.push(`не удалось прочитать: ${e.message}`);
    }
    found = [...new Set(found)];
    if (found.length) {
      bad++;
      console.log(`\n${it.key}  (${(it.size / 1048576).toFixed(1)} МБ)`);
      for (const f of found) console.log(`   ${f}`);
    }
  }
}
console.log(`\nПроверено файлов: ${total}. С подписями внутри: ${bad}.`);
if (!bad) console.log("Скрытых подписей не найдено.");
