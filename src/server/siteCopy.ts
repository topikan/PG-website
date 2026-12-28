import "server-only";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";
import zlib from "node:zlib";
import { KEYS, readKey } from "./content";

/*
  Рабочая копия сайта одним архивом — чтобы открыть код у себя и править.
  Внутри: весь код, картинки оформления, тексты и настройки из админки, пояснение, как всё устроено.
  Чего там НЕТ намеренно: людей (почты, пароли, оплаты, чеки, комментарии), ключей сервера, номеров карт и кошельков,
  полных текстов глав, аудио и видео.
*/
const deflate = promisify(zlib.deflateRaw) as (b: Buffer, o: zlib.ZlibOptions) => Promise<Buffer>;
const APP = process.env.PG_APP_DIR || "/opt/pg-site/app";
const ROOT = ["src", "public", "scripts", "deploy", "AGENTS.md", "README.md", "next.config.mjs", "package.json", "package-lock.json", "tsconfig.json", ".gitignore"];
const SKIP = /(^|\/)(node_modules|\.next|\.git|\.data|out)(\/|$)|(^|\/)\.env|\.(db|db-wal|db-shm|pem|key|log|tsbuildinfo)$/;
const RAW = /\.(png|jpe?g|webp|avif|gif|woff2?|mp3|mp4|zip)$/i; // уже сжатое не пережимаем

type File = { name: string; data: Buffer };

async function walk(dir: string, rel: string, out: File[]) {
  const p = path.join(/* turbopackIgnore: true */ dir, rel);
  const st = await fs.lstat(p).catch(() => null);
  if (!st || SKIP.test(rel) || st.isSymbolicLink()) return;
  if (st.isDirectory()) for (const f of (await fs.readdir(p)).sort()) await walk(dir, `${rel}/${f}`, out);
  else if (st.isFile()) out.push({ name: rel, data: await fs.readFile(p) });
}

async function zip(files: File[], root: string): Promise<Buffer> {
  const parts: Buffer[] = [];
  const dir: Buffer[] = [];
  let at = 0;
  const d = new Date(Date.now() + 3 * 3600000); // московское время
  const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1);
  const date = ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
  for (const f of files) {
    const name = Buffer.from(`${root}/${f.name}`, "utf8");
    const store = RAW.test(f.name) || f.data.length === 0;
    const body = store ? f.data : await deflate(f.data, { level: 6 });
    const h = Buffer.alloc(26);
    h.writeUInt16LE(20, 0);
    h.writeUInt16LE(0x0800, 2); // имена в UTF-8
    h.writeUInt16LE(store ? 0 : 8, 4);
    h.writeUInt16LE(time, 6);
    h.writeUInt16LE(date, 8);
    h.writeUInt32LE(zlib.crc32(f.data), 10);
    h.writeUInt32LE(body.length, 14);
    h.writeUInt32LE(f.data.length, 18);
    h.writeUInt16LE(name.length, 22);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(0x0314, 4);
    h.copy(c, 6, 0, 24);
    c.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    c.writeUInt32LE(at, 42);
    dir.push(c, name);
    parts.push(Buffer.from([0x50, 0x4b, 3, 4]), h, name, body);
    at += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(dir);
  const e = Buffer.alloc(22);
  e.writeUInt32LE(0x06054b50, 0);
  e.writeUInt16LE(files.length, 8);
  e.writeUInt16LE(files.length, 10);
  e.writeUInt32LE(cd.length, 12);
  e.writeUInt32LE(at, 16);
  return Buffer.concat([...parts, cd, e]);
}

// содержимое админки без закрытого: полные тексты глав, адреса файлов в хранилище, реквизиты
const HIDE = new Set(["text", "gtext", "files", "photos", "gphotos"]);
function clean(key: string, v: unknown): unknown {
  if (key === "settings" && v && typeof v === "object") return { ...v, card: "", yoomoney: "", yoomoneyLink: "" };
  if (key !== "catalog" || !Array.isArray(v)) return v;
  return v.map((w) => ({
    ...w,
    soundtrack: Array.isArray(w.soundtrack) ? w.soundtrack.map((t: Record<string, unknown>) => ({ ...t, file: undefined })) : undefined,
    chapters: Array.isArray(w.chapters) ? w.chapters.map((c: Record<string, unknown>) => Object.fromEntries(Object.entries(c).filter(([k]) => !HIDE.has(k)))) : [],
  }));
}

let busy: Promise<{ name: string; data: Buffer; version: string }> | null = null;
export function buildCopy() {
  return (busy ??= make().finally(() => (busy = null)));
}

async function make() {
  const files: File[] = [];
  const app = (await fs.stat(path.join(/* turbopackIgnore: true */ APP, "src")).catch(() => null)) ? APP : path.resolve(/* turbopackIgnore: true */ process.cwd());
  for (const r of ROOT) await walk(app, r, files);
  if (!files.some((f) => f.name === "package.json")) throw new Error(`нет кода сайта в ${app}`);
  const version = (await fs.readFile(path.join(/* turbopackIgnore: true */ process.cwd(), "VERSION"), "utf8").catch(() => "dev")).trim().split(" ")[0];
  const day = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
  for (const k of KEYS) {
    const v = readKey(k);
    if (v !== null && v !== undefined) files.push({ name: `content/${k}.json`, data: Buffer.from(JSON.stringify(clean(k, v), null, 2)) });
  }
  files.push({ name: "content/load.mjs", data: Buffer.from(LOAD) });
  files.unshift({ name: "START-HERE.md", data: Buffer.from(about(version, day)) });
  const root = `pg-site-${day}`;
  return { name: `${root}-${version}.zip`, data: await zip(files, root), version };
}

const LOAD = `// Загружает тексты и настройки из этой папки в локальную базу (.data/pg.db), чтобы сайт у вас выглядел как настоящий.
// Запуск из корня проекта: node content/load.mjs   (только для своего компьютера, не для сервера)
import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\\/([A-Za-z]:)/, "$1"));
const dir = process.env.PG_DATA_DIR || path.join(process.cwd(), ".data");
fs.mkdirSync(dir, { recursive: true });
const db = new DatabaseSync(path.join(dir, "pg.db"));
db.exec("CREATE TABLE IF NOT EXISTS content (key TEXT PRIMARY KEY, json TEXT NOT NULL, updated INTEGER NOT NULL, by TEXT NOT NULL)");
for (const f of fs.readdirSync(decodeURIComponent(here)).filter((x) => x.endsWith(".json"))) {
  const json = JSON.stringify(JSON.parse(fs.readFileSync(path.join(decodeURIComponent(here), f), "utf8")));
  db.prepare("INSERT INTO content (key, json, updated, by) VALUES (?, ?, ?, 'copy') ON CONFLICT(key) DO UPDATE SET json = excluded.json, updated = excluded.updated").run(f.slice(0, -5), json, Date.now());
  console.log("загружено:", f);
}
`;

const about = (version: string, day: string) => `# Сайт gorodensky.net: рабочая копия

Версия ${version}, собрана ${day}. Прочитайте этот файл первым.

## Что это

Официальный сайт писателя-декламатора Паля Городенского: книги, аудиофильмы, видео, подписка, магазин, комментарии, админка.
Next.js (App Router, output: standalone, trailingSlash), React, TypeScript, база SQLite через node:sqlite, хранилище S3 для аудио и видео.
Точные версии — в package.json. Нужен Node.js 24 или новее.

## Где что лежит

- \`src/app/\` — страницы; \`src/app/api/\` — серверные запросы.
- \`src/components/\` — интерфейс: \`player/\` (плеер), \`book/\` (страница книги), \`reader/\` (читалка), \`sub/\` (подписка и оплата), \`account/\` (кабинет), \`admin/\` (админка).
- \`src/server/\` — серверная логика: вход, доступ к главам, оплаты, письма, Telegram-бот, база (\`db.ts\` — все таблицы и обновления базы).
- \`src/data/\` — начальные данные и тексты по умолчанию. То, что изменили в админке, хранится в базе и важнее них.
- \`src/app/globals.css\` — все стили.
- \`content/\` — тексты и настройки из админки на момент копии.
- \`deploy/\` — установка и обновление сервера; \`scripts/\` — служебные команды.

## Как запустить у себя

\`\`\`
npm ci
node content/load.mjs
npm run dev
\`\`\`

Сайт откроется на http://localhost:3000. Вход в админку создаётся командой \`node scripts/admin.mjs set логин author\`.
Аудио, видео и картинки, загруженные через админку, в копию не входят, поэтому у себя их не будет видно.

## Чего здесь нет

Людей (почты, пароли, оплаты, чеки, комментарии), ключей сервера, номеров карт и кошельков, полных текстов глав, аудио и видео.
Поэтому это НЕ копия для восстановления: если пропадёт сервер, нужна копия базы, она делается на сервере каждую ночь в /var/backups/pg-site.

## Правила для правок

- Об авторе писать только то, что уже есть на сайте: ничего личного не добавлять ни в тексты, ни в код, ни в комментарии.
- Ключи, пароли и реквизиты в код не вписывать.
- На сайте прямые кавычки "…", тексты на русском.
- Права проверяются на сервере (\`src/server/catalog.ts\`, \`mediaAccess.ts\`): скрыть кнопку в интерфейсе недостаточно.
- Новые колонки в базе добавлять в \`src/server/db.ts\` через проверку, что их ещё нет: база на сервере живая.
- Перед выкладкой: \`npx tsc --noEmit\` и \`npm run build\`.

## Как правки попадают на сайт

Через GitHub: изменения отправляют в ветку main, сервер сам забирает их, собирает и перезапускает сайт. Отправить архив обратно боту нельзя.
`;
