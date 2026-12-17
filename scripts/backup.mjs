#!/usr/bin/env node
// Ежедневная копия базы (целостная, без остановки сайта). Хранятся 14 последних копий.
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
const DIR = process.env.PG_DATA_DIR || "/var/lib/pg-site";
const OUT = process.env.PG_BACKUP_DIR || "/var/backups/pg-site";
fs.mkdirSync(OUT, { recursive: true });
const name = `pg-${new Date().toISOString().slice(0, 10)}.db`;
const target = path.join(OUT, name);
if (fs.existsSync(target)) fs.unlinkSync(target);
new DatabaseSync(path.join(DIR, "pg.db")).exec(`VACUUM INTO '${target.replace(/'/g, "''")}'`);
fs.chmodSync(target, 0o600);
const all = fs.readdirSync(OUT).filter((f) => /^pg-\d{4}-\d{2}-\d{2}\.db$/.test(f)).sort();
for (const f of all.slice(0, -14)) fs.unlinkSync(path.join(OUT, f));
// чеки об оплате — рядом с базой; копируем папку целиком (их немного и они маленькие)
const rsrc = path.join(DIR, "receipts");
if (fs.existsSync(rsrc)) {
  const rdst = path.join(OUT, "receipts");
  fs.mkdirSync(rdst, { recursive: true, mode: 0o700 });
  for (const f of fs.readdirSync(rsrc)) if (!fs.existsSync(path.join(rdst, f))) fs.copyFileSync(path.join(rsrc, f), path.join(rdst, f));
}
// картинки, загруженные в админке (обложки, фото товаров, аватары) — тоже копируем (только новые файлы)
const MEDIA = process.env.PG_MEDIA_DIR || "/srv/pg-media/img"; // как у сайта (pg-site.service)
let added = 0;
for (const src of [MEDIA]) {
  if (!fs.existsSync(src)) continue;
  const dst = path.join(OUT, "media", "img");
  fs.mkdirSync(dst, { recursive: true, mode: 0o700 });
  for (const f of fs.readdirSync(src)) {
    if (!/^[a-f0-9]{32}\.(webp|jpg|png)$/.test(f) || fs.existsSync(path.join(dst, f))) continue;
    fs.copyFileSync(path.join(src, f), path.join(dst, f));
    added++;
  }
}
console.log(`Копия базы: ${target}; новых картинок в копии: ${added}`);
