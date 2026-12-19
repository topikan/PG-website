#!/usr/bin/env node
/*
  Опись папки Google Диска (шаг 1 переноса аудио/видео на сайт).
  Ничего не скачивает и ничего не меняет ни на Диске, ни на сайте — только читает названия файлов и папок.
  Папка должна быть открыта по ссылке («Все, у кого есть ссылка»).

  Запуск на сервере:  node /opt/pg-site/app/scripts/drive-list.mjs
  Ссылку на папку скрипт спросит сам (в историю команд она не попадает).
  Результат — на экран и в файл /root/drive-list.txt (в нём есть ID файлов, саму ссылку на папку он не содержит).
*/
import fs from "node:fs";
import readline from "node:readline/promises";

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const link = (process.argv[2] || (await rl.question("Ссылка на папку Google Диска: "))).trim();
rl.close();
const root = link.match(/folders\/([A-Za-z0-9_-]{10,})/)?.[1] || link.match(/[?&]id=([A-Za-z0-9_-]{10,})/)?.[1] || (/^[A-Za-z0-9_-]{10,}$/.test(link) ? link : null);
if (!root) {
  console.error("Не понял ссылку. Нужна ссылка вида https://drive.google.com/drive/folders/…");
  process.exit(1);
}

const decode = (s) =>
  s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)));

async function list(id) {
  const r = await fetch(`https://drive.google.com/embeddedfolderview?id=${id}`, { headers: { "User-Agent": "Mozilla/5.0", "Accept-Language": "ru" } });
  if (!r.ok) throw new Error(`Google ответил ${r.status} — папка закрыта или ссылка неверная`);
  const html = await r.text();
  const out = [];
  const re = /<div class="flip-entry" id="entry-([A-Za-z0-9_-]+)"[\s\S]*?<a href="([^"]+)"[\s\S]*?<div class="flip-entry-title">([\s\S]*?)<\/div>/g;
  let m;
  while ((m = re.exec(html))) out.push({ id: m[1], folder: /\/folders\//.test(m[2]), name: decode(m[3].trim()) });
  return out;
}

const lines = [];
let files = 0;
let folders = 0;
let warn = false;
async function walk(id, path, depth) {
  const items = await list(id);
  if (items.length >= 50) warn = true; // у такой выдачи бывает предел — проверим отдельно
  items.sort((a, b) => Number(b.folder) - Number(a.folder) || a.name.localeCompare(b.name, "ru", { numeric: true }));
  for (const it of items) {
    const line = `${"  ".repeat(depth)}${it.folder ? "[папка] " : ""}${it.name}${it.folder ? "" : `  {${it.id}}`}`;
    console.log(line);
    lines.push(line);
    if (it.folder) {
      folders++;
      if (depth < 6) await walk(it.id, `${path}/${it.name}`, depth + 1);
    } else files++;
  }
}

try {
  await walk(root, "", 0);
} catch (e) {
  console.error("Ошибка:", e.message);
  process.exit(1);
}
const sum = `\nИтого: папок ${folders}, файлов ${files}.${warn ? " ВНИМАНИЕ: в какой-то папке 50+ файлов — пришлите это, проверю, все ли видны." : ""}`;
console.log(sum);
fs.writeFileSync("/root/drive-list.txt", lines.join("\n") + "\n" + sum + "\n", { mode: 0o600 });
console.log("Сохранено в /root/drive-list.txt");
