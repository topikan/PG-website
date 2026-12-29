import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { RECEIPT_DIR } from "./db";

// Снимки чеков (или PDF из банка): проверка по содержимому, хранятся рядом с базой (не в открытой папке картинок)
export function saveReceipt(dataUrl: string, id: string): string {
  const m = /^data:(?:image\/(?:webp|jpeg|png)|application\/pdf);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!m) throw new Error("Чек должен быть картинкой (JPG, PNG, WebP) или файлом PDF");
  const buf = Buffer.from(m[1], "base64");
  if (buf.length > 3 * 1024 * 1024) throw new Error("Снимок чека слишком большой");
  const ext =
    buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP"
      ? "webp"
      : buf[0] === 0xff && buf[1] === 0xd8
        ? "jpg"
        : buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
          ? "png"
          : buf.toString("latin1", 0, 5) === "%PDF-"
            ? "pdf"
            : null;
  if (!ext) throw new Error("Чек должен быть картинкой (JPG, PNG, WebP) или файлом PDF");
  const name = `${id}.${ext}`;
  fs.writeFileSync(path.join(/* turbopackIgnore: true */ RECEIPT_DIR, name), buf, { mode: 0o600 });
  return name;
}

const TYPE: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", png: "image/png", pdf: "application/pdf" };

export function readReceipt(name: string): { body: Buffer; type: string } | null {
  const m = /^([a-f0-9]{16})\.(webp|jpg|png|pdf)$/.exec(name);
  if (!m) return null;
  const file = path.join(/* turbopackIgnore: true */ RECEIPT_DIR, name);
  if (!fs.existsSync(file)) return null;
  return { body: fs.readFileSync(file), type: TYPE[m[2]] };
}

/*
  Временная ссылка на чек, 6 часов. Нужна для PDF: если админка открыта как приложение (значком с экрана),
  телефон показывает файл в отдельном браузере, где входа в админку нет. Выдаётся только вместе со списком оплат.
  Ключ живёт в памяти: после перезапуска сайта старые ссылки не действуют, страница выдаст новые.
*/
const g = globalThis as { __pgReceiptKey?: Buffer };
const key = () => (g.__pgReceiptKey ??= crypto.randomBytes(32));
const sign = (id: string, until: number) => crypto.createHmac("sha256", key()).update(`${id}:${until}`).digest("base64url");
export function receiptLink(id: string): string {
  const until = Date.now() + 6 * 3600000;
  return `/api/admin/receipt/${id}/?t=${until}.${sign(id, until)}`;
}
export function receiptLinkOk(id: string, t: string | null): boolean {
  const m = /^(\d{13})\.([\w-]{43})$/.exec(t || "");
  if (!m || Number(m[1]) < Date.now()) return false;
  return crypto.timingSafeEqual(Buffer.from(m[2]), Buffer.from(sign(id, Number(m[1]))));
}
