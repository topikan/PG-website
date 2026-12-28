import "server-only";
import crypto from "node:crypto";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { getDb, MEDIA_DIR, RECEIPT_DIR } from "./db";
import { kv } from "./telegram";
import { zip, type File } from "./zip";

/*
  Копия данных для восстановления: вся база (люди, подписки, оплаты, комментарии, тексты глав, настройки) и чеки.
  Это личные данные, поэтому архив всегда под паролем. Пароль сайт придумывает сам и показывает один раз.
  Картинки из админки — отдельными архивами (они и так открыты на сайте, поэтому без пароля).
*/
const PART = 24 * 1024 * 1024; // чтобы часть прошла и напрямую, и через реле Google
type Pack = { name: string; data: Buffer };

export const dataPass = () => kv.get("cpPass");
export function newDataPass(): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789";
  const p = Array.from({ length: 5 }, () => Array.from({ length: 5 }, () => abc[crypto.randomInt(abc.length)]).join("")).join("-");
  kv.set("cpPass", p);
  return p;
}

const msk = (t: number, time = true) => (t ? new Date(t + 3 * 3600000).toISOString().slice(0, time ? 16 : 10).replace("T", " ") : "");
export const today = () => msk(Date.now(), false);

// таблица для Excel: точка с запятой, метка UTF-8; ячейка не должна стать формулой
function csv(rows: unknown[][]): Buffer {
  const cell = (v: unknown) => {
    let s = v === null || v === undefined ? "" : String(v);
    if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[;"\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return Buffer.from("\uFEFF" + rows.map((r) => r.map(cell).join(";")).join("\r\n") + "\r\n", "utf8");
}

const METHOD: Record<string, string> = { card: "Карта", yoomoney: "ЮMoney", tg: "Tribute" };
const STATUS: Record<string, string> = { pending: "На проверке", ok: "Подтверждена", rejected: "Отклонена" };

async function database(): Promise<File[]> {
  const dir = await fsp.mkdtemp(path.join(os.tmpdir(), "pg-copy-"));
  const file = path.join(dir, "pg.db");
  try {
    getDb().exec(`VACUUM INTO '${file.replace(/'/g, "''")}'`);
    const d = new DatabaseSync(file);
    // открытые входы и одноразовые коды для восстановления не нужны
    for (const t of ["sessions", "user_sessions", "codes", "admin_codes", "attempts"])
      if (d.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?").get(t)) d.exec(`DELETE FROM ${t}`);
    d.exec("VACUUM");
    type P = { created: number; nick: string; email: string; months: number; amount: number; cur: string; method: string; sender: string; note: string; status: string; reason: string; decided: number; decided_by: string; receipt: string };
    const pays = d.prepare("SELECT p.*, u.nick, u.email FROM payments p LEFT JOIN users u ON u.id = p.user_id ORDER BY p.created DESC").all() as unknown as P[];
    type U = { nick: string; email: string; created: number; confirmed: number; sub_until: number; blocked: number };
    const users = d.prepare("SELECT nick, email, created, confirmed, sub_until, blocked FROM users ORDER BY sub_until DESC, created DESC").all() as unknown as U[];
    d.close();
    return [
      {
        name: "Оплаты.csv",
        data: csv([
          ["Дата (Москва)", "Ник", "Почта", "Срок", "Сумма", "Валюта", "Способ", "Отправитель", "Комментарий", "Статус", "Причина", "Решено", "Кем", "Чек"],
          ...pays.map((p) => [msk(p.created), p.nick, p.email, p.months === 12 ? "год" : p.months === 1 ? "месяц" : `${p.months} мес.`, p.amount, p.cur, METHOD[p.method] || p.method, p.sender, p.note, STATUS[p.status] || p.status, p.reason, msk(p.decided), p.decided_by, p.receipt]),
        ]),
      },
      {
        name: "Подписчики.csv",
        data: csv([
          ["Ник", "Почта", "Подписка до", "Действует", "Регистрация", "Почта подтверждена", "Заблокирован"],
          ...users.map((u) => [u.nick, u.email, msk(u.sub_until, false), u.sub_until > Date.now() ? "да" : "нет", msk(u.created), u.confirmed ? "да" : "нет", u.blocked ? "да" : "нет"]),
        ]),
      },
      { name: "pg.db", data: await fsp.readFile(file) },
    ];
  } finally {
    await fsp.rm(dir, { recursive: true, force: true });
  }
}

async function readDir(dir: string, re: RegExp, sub: string, since = 0): Promise<File[]> {
  const out: File[] = [];
  for (const f of (await fsp.readdir(/* turbopackIgnore: true */ dir).catch(() => [])).sort()) {
    if (!re.test(f)) continue;
    const p = path.join(/* turbopackIgnore: true */ dir, f);
    const st = await fsp.stat(p).catch(() => null);
    if (st?.isFile() && st.mtimeMs > since) out.push({ name: `${sub}/${f}`, data: await fsp.readFile(p) });
  }
  return out;
}
function split(files: File[], limit: number): File[][] {
  const out: File[][] = [];
  let size = 0;
  for (const f of files) {
    if (!out.length || size + f.data.length > limit) {
      out.push([]);
      size = 0;
    }
    out[out.length - 1].push(f);
    size += f.data.length;
  }
  return out;
}

// whole — одним файлом (для скачивания из админки); иначе частями, которые пролезут в Telegram
export async function buildData(whole = false): Promise<Pack[]> {
  const pass = dataPass();
  if (!pass) throw new Error("нет пароля копии");
  const base = [{ name: "ПРОЧТИ.txt", data: Buffer.from("\uFEFF" + README.replace(/\n/g, "\r\n")) }, ...(await database())];
  const receipts = await readDir(RECEIPT_DIR, /^[a-f0-9]{16}\.(webp|jpg|png)$/, "receipts");
  const root = `pg-data-${today()}`;
  // чеков немного — кладём вместе с базой
  const small = [...base, ...receipts].reduce((n, f) => n + f.data.length, 0) <= PART;
  const groups = whole || small ? [[...base, ...receipts]] : [base, ...split(receipts, PART)];
  const out: Pack[] = [];
  for (const [i, g] of groups.entries()) out.push({ name: i ? `${root}-cheki-${i}.zip` : `${root}.zip`, data: await zip(g, root, pass) });
  return out;
}

// картинки, загруженные в админке; since — только новее этого времени
export async function* buildImages(since = 0): AsyncGenerator<Pack> {
  const files = await readDir(MEDIA_DIR, /^[a-f0-9]{32}\.(webp|jpg|png)$/, "img", since);
  const root = `pg-images-${today()}`;
  for (const [i, g] of split(files, PART).entries()) yield { name: `${root}-${i + 1}.zip`, data: await zip(g, root) };
}

const README = `Копия данных сайта gorodensky.net
Здесь личные данные людей. Никому не пересылайте и не загружайте в чужие сервисы.

ЧТО ВНУТРИ
Оплаты.csv - кто, когда, сколько, за какой срок и каким способом заплатил. Открывается в Excel.
Подписчики.csv - все пользователи и до какого числа у них подписка. Открывается в Excel.
pg.db - вся база сайта: люди, оплаты, комментарии, тексты глав, настройки, входы в админку.
receipts - чеки. Имя файла чека указано в последнем столбце таблицы оплат. Если чеков много, они идут отдельными архивами "cheki".

ЧЕГО ЗДЕСЬ НЕТ
Кода сайта (он на GitHub и в рабочей копии), картинок из админки (бот присылает их отдельно, архивы "pg-images"),
аудио и видео, ключей сервера от почты и хранилища (их выдают заново в личных кабинетах Resend и Timeweb).

КАК ВОССТАНОВИТЬ
1. На сервере должен быть установлен сайт. На новом сервере: код кладут в /opt/pg-site/app, запускают deploy/setup.sh
   и вписывают ключи в /etc/pg-site/mail.env и /etc/pg-site/s3.env.
2. Скопируйте архивы на сервер в /root/copy (pg-data, все cheki и все pg-images).
3. На сервере от root:
   bash /opt/pg-site/app/deploy/restore-data.sh /root/copy
   Скрипт спросит пароль копии, сохранит нынешнюю базу рядом и поставит базу из копии.
Все люди останутся со своими паролями и подписками, просто войдут заново.
`;
