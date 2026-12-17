import "server-only";
import fs from "node:fs";
import path from "node:path";
import { RECEIPT_DIR } from "./db";

// Снимки чеков: проверка по содержимому, хранятся рядом с базой (не в открытой папке картинок)
export function saveReceipt(dataUrl: string, id: string): string {
  const m = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(dataUrl);
  if (!m) throw new Error("Чек должен быть картинкой JPG, PNG или WebP");
  const buf = Buffer.from(m[2], "base64");
  if (buf.length > 3 * 1024 * 1024) throw new Error("Снимок чека слишком большой");
  const ext =
    buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP"
      ? "webp"
      : buf[0] === 0xff && buf[1] === 0xd8
        ? "jpg"
        : buf.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47]))
          ? "png"
          : null;
  if (!ext) throw new Error("Чек должен быть картинкой JPG, PNG или WebP");
  const name = `${id}.${ext}`;
  fs.writeFileSync(path.join(/* turbopackIgnore: true */ RECEIPT_DIR, name), buf, { mode: 0o600 });
  return name;
}

const TYPE: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", png: "image/png" };

export function readReceipt(name: string): { body: Buffer; type: string } | null {
  const m = /^([a-f0-9]{16})\.(webp|jpg|png)$/.exec(name);
  if (!m) return null;
  const file = path.join(/* turbopackIgnore: true */ RECEIPT_DIR, name);
  if (!fs.existsSync(file)) return null;
  return { body: fs.readFileSync(file), type: TYPE[m[2]] };
}
