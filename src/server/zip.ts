import "server-only";
import crypto from "node:crypto";
import { promisify } from "node:util";
import zlib from "node:zlib";

/*
  Архив ZIP без сторонних библиотек. С паролем — стандартное шифрование AES-256 (WinZip AE-2):
  такой архив открывают 7-Zip, WinRAR и команда 7z; встроенный в Windows просмотр архивов — нет.
*/
const deflate = promisify(zlib.deflateRaw) as (b: Buffer, o: zlib.ZlibOptions) => Promise<Buffer>;
const pbkdf2 = promisify(crypto.pbkdf2);
const RAW = /\.(png|jpe?g|webp|avif|gif|woff2?|mp3|mp4|zip)$/i; // уже сжатое не пережимаем

export type File = { name: string; data: Buffer };

// AES-CTR со счётчиком младшим байтом вперёд, как требует формат (в Node счётчик наоборот — собираем поток сами)
function ctr(key: Buffer, data: Buffer): Buffer {
  const out = Buffer.allocUnsafe(data.length);
  const STEP = 1 << 20;
  const c = crypto.createCipheriv("aes-256-ecb", key, null).setAutoPadding(false);
  for (let at = 0, n = 1; at < data.length; at += STEP) {
    const len = Math.min(STEP, data.length - at);
    const blocks = Buffer.alloc(Math.ceil(len / 16) * 16);
    for (let i = 0; i < blocks.length; i += 16) blocks.writeUInt32LE(n++, i);
    const ks = c.update(blocks);
    for (let i = 0; i < len; i++) out[at + i] = data[at + i] ^ ks[i];
  }
  return out;
}

async function seal(body: Buffer, pass: string): Promise<Buffer> {
  const salt = crypto.randomBytes(16);
  const k = await pbkdf2(pass, salt, 1000, 66, "sha1");
  const enc = ctr(k.subarray(0, 32), body);
  const mac = crypto.createHmac("sha1", k.subarray(32, 64)).update(enc).digest().subarray(0, 10);
  return Buffer.concat([salt, k.subarray(64, 66), enc, mac]);
}

export async function zip(files: File[], root: string, pass?: string): Promise<Buffer> {
  const parts: Buffer[] = [];
  const dir: Buffer[] = [];
  let at = 0;
  const d = new Date(Date.now() + 3 * 3600000); // московское время
  const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | (d.getUTCSeconds() >> 1);
  const date = ((d.getUTCFullYear() - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
  for (const f of files) {
    const name = Buffer.from(`${root}/${f.name}`, "utf8");
    const store = RAW.test(f.name) || f.data.length === 0;
    const method = store ? 0 : 8;
    const packed = store ? f.data : await deflate(f.data, { level: 6 });
    const body = pass ? await seal(packed, pass) : packed;
    const extra = pass ? Buffer.from([0x01, 0x99, 7, 0, 2, 0, 0x41, 0x45, 3, method, 0]) : Buffer.alloc(0);
    const h = Buffer.alloc(26);
    h.writeUInt16LE(pass ? 51 : 20, 0);
    h.writeUInt16LE(0x0800 | (pass ? 1 : 0), 2); // имена в UTF-8
    h.writeUInt16LE(pass ? 99 : method, 4);
    h.writeUInt16LE(time, 6);
    h.writeUInt16LE(date, 8);
    h.writeUInt32LE(pass ? 0 : zlib.crc32(f.data), 10);
    h.writeUInt32LE(body.length, 14);
    h.writeUInt32LE(f.data.length, 18);
    h.writeUInt16LE(name.length, 22);
    h.writeUInt16LE(extra.length, 24);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0);
    c.writeUInt16LE(0x0314, 4);
    h.copy(c, 6, 0, 26);
    c.writeUInt32LE((0o100644 << 16) >>> 0, 38);
    c.writeUInt32LE(at, 42);
    dir.push(c, name, extra);
    parts.push(Buffer.from([0x50, 0x4b, 3, 4]), h, name, extra, body);
    at += 30 + name.length + extra.length + body.length;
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
