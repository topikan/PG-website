#!/usr/bin/env node
/*
  Проверка анонимности текстов сайта: ищет указанные слова во всём, что сохранено в админке
  (страницы, новости, произведения, описания, благодарности, магазин, настройки) и в ответах автора в комментариях.
  Только читает, ничего не меняет.

  cd /opt/pg-site/app && PG_DATA_DIR=/var/lib/pg-site node scripts/check-names.mjs Слово1 Слово2
*/
import { DatabaseSync } from "node:sqlite";
import path from "node:path";

const db = new DatabaseSync(path.join(process.env.PG_DATA_DIR || "/var/lib/pg-site", "pg.db"), { readOnly: true });
const words = process.argv.slice(2);
if (!words.length) {
  console.error("Укажите слова для поиска: node scripts/check-names.mjs Слово1 Слово2");
  process.exit(1);
}
const re = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "i");

let hits = 0;
const walk = (v, where) => {
  if (typeof v === "string") {
    const m = v.match(re);
    if (m) {
      hits++;
      const i = m.index;
      console.log(`${where}\n   …${v.slice(Math.max(0, i - 60), i + 60).replace(/\s+/g, " ")}…\n`);
    }
  } else if (Array.isArray(v)) v.forEach((x, i) => walk(x, `${where}[${i}]`));
  else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) walk(x, `${where}.${k}`);
};
for (const r of db.prepare("SELECT key, json FROM content").all()) {
  try {
    walk(JSON.parse(r.json), r.key);
  } catch {}
}
for (const r of db.prepare("SELECT id, slug, text FROM comments WHERE author = 1 AND deleted = 0").all()) walk(r.text, `комментарий автора (${r.slug})`);
console.log(hits ? `Найдено мест: ${hits}` : "Ничего не найдено.");
