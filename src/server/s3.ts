import "server-only";
import crypto from "node:crypto";
import type { Readable } from "node:stream";
import {
  AbortMultipartUploadCommand,
  CompleteMultipartUploadCommand,
  CreateMultipartUploadCommand,
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutBucketCorsCommand,
  PutObjectCommand,
  S3Client,
  UploadPartCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

/*
  Хранилище аудио и видео — S3 у Timeweb (бакет приватный).
  Доступ — из /etc/pg-site/s3.env (S3_ENDPOINT, S3_REGION, S3_BUCKET, S3_ACCESS_KEY, S3_SECRET_KEY), их вписывает владелец сервера.
  - Админка грузит файлы прямо в хранилище по частям (подписанные ссылки), сайт файлы через себя не гоняет.
  - Слушатели получают временную ссылку только на главу, которая им открыта (проверка — в /api/media/).
  Ключи файлов: audio/<32 hex>.<ext> и video/<32 hex>.<ext> — имя случайное, угадать нельзя.
*/

export const AUDIO_EXT = ["mp3", "m4a", "aac", "ogg", "opus", "wav", "flac"] as const;
export const VIDEO_EXT = ["mp4", "webm", "mov", "m4v"] as const;
export const KEY_RE = /^(audio|video)\/[a-f0-9]{32}\.(mp3|m4a|aac|ogg|opus|wav|flac|mp4|webm|mov|m4v)$/;
export const isMediaKey = (s: unknown): s is string => typeof s === "string" && KEY_RE.test(s);
// фото к главам/записям: photo/<32 hex>.jpg, рядом уменьшенная копия photo/<32 hex>_t.jpg (для сетки)
export const PHOTO_RE = /^photo\/[a-f0-9]{32}\.jpg$/;
export const isPhotoKey = (s: unknown): s is string => typeof s === "string" && PHOTO_RE.test(s);
export const thumbOf = (key: string) => key.replace(/\.jpg$/, "_t.jpg");
export const newPhotoKey = () => `photo/${crypto.randomBytes(16).toString("hex")}.jpg`;

const TYPES: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  ogg: "audio/ogg",
  opus: "audio/ogg",
  wav: "audio/wav",
  flac: "audio/flac",
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  m4v: "video/mp4",
  jpg: "image/jpeg",
};
export const typeOf = (ext: string) => TYPES[ext] || "application/octet-stream";

// самый большой файл: 20 ГБ (S3 позволяет до 10 000 частей; часть — от 16 МБ)
export const MAX_SIZE = 20 * 1024 ** 3;
export const PART_MIN = 16 * 1024 ** 2;
export const partSizeFor = (size: number) => Math.max(PART_MIN, Math.ceil(size / 9000 / (1024 * 1024)) * 1024 * 1024);

const env = () => ({
  endpoint: (process.env.S3_ENDPOINT || "").replace(/\/$/, ""),
  region: process.env.S3_REGION || "ru-1",
  bucket: process.env.S3_BUCKET || "",
  key: process.env.S3_ACCESS_KEY || "",
  secret: process.env.S3_SECRET_KEY || "",
});

export const s3Enabled = () => {
  const e = env();
  return !!(e.endpoint && e.bucket && e.key && e.secret);
};

let client: S3Client | null = null;
function s3(): S3Client {
  if (client) return client;
  const e = env();
  client = new S3Client({
    endpoint: e.endpoint,
    region: e.region,
    requestHandler: { httpAgent: { keepAlive: true, maxSockets: 200 }, httpsAgent: { keepAlive: true, maxSockets: 200 }, connectionTimeout: 10_000 },
    forcePathStyle: true, // https://s3.twcstorage.ru/<бакет>/<ключ>
    credentials: { accessKeyId: e.key, secretAccessKey: e.secret },
    // только по необходимости считаем контрольные суммы — так работают и не-Amazon хранилища
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  return client;
}
const bucket = () => env().bucket;

export function newKey(kind: "audio" | "video", ext: string) {
  return `${kind}/${crypto.randomBytes(16).toString("hex")}.${ext}`;
}

// Чтобы браузер админки мог класть файлы прямо в хранилище, хранилищу нужно разрешить запросы с сайта (CORS).
// Ставится один раз при первой загрузке; повторы безвредны.
let corsDone = false;
export async function ensureCors(origin: string) {
  if (corsDone) return;
  const origins = Array.from(new Set([origin, (process.env.SITE_URL || "").replace(/\/$/, "")].filter(Boolean)));
  await s3().send(
    new PutBucketCorsCommand({
      Bucket: bucket(),
      CORSConfiguration: {
        // одно общее правило: некоторые хранилища из нескольких правил выбирают не то
        CORSRules: [
          {
            AllowedOrigins: origins,
            AllowedMethods: ["GET", "HEAD", "PUT"],
            AllowedHeaders: ["*"],
            ExposeHeaders: ["ETag", "Content-Length", "Content-Range", "Accept-Ranges"],
            MaxAgeSeconds: 3600,
          },
        ],
      },
    }),
  );
  corsDone = true;
}

export async function startUpload(key: string, ext: string) {
  const r = await s3().send(new CreateMultipartUploadCommand({ Bucket: bucket(), Key: key, ContentType: typeOf(ext), CacheControl: "private, max-age=86400" }));
  if (!r.UploadId) throw new Error("Хранилище не начало загрузку");
  return r.UploadId;
}

export async function partUrls(key: string, uploadId: string, numbers: number[]) {
  const out: Record<number, string> = {};
  for (const n of numbers) out[n] = await getSignedUrl(s3(), new UploadPartCommand({ Bucket: bucket(), Key: key, UploadId: uploadId, PartNumber: n }), { expiresIn: 3600 });
  return out;
}

export async function finishUpload(key: string, uploadId: string, parts: { n: number; etag: string }[]) {
  await s3().send(
    new CompleteMultipartUploadCommand({
      Bucket: bucket(),
      Key: key,
      UploadId: uploadId,
      MultipartUpload: { Parts: parts.map((p) => ({ PartNumber: p.n, ETag: p.etag })) },
    }),
  );
  const h = await s3().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
  return { size: Number(h.ContentLength || 0) };
}

export async function abortUpload(key: string, uploadId: string) {
  await s3().send(new AbortMultipartUploadCommand({ Bucket: bucket(), Key: key, UploadId: uploadId })).catch(() => {});
}

// все файлы в папке хранилища (ключ, размер, когда загружен) — для очистки неиспользуемых
export async function listObjects(prefix: string): Promise<{ key: string; size: number; t: number }[]> {
  const out: { key: string; size: number; t: number }[] = [];
  let token: string | undefined;
  for (let page = 0; page < 200; page++) {
    const r = await s3().send(new ListObjectsV2Command({ Bucket: bucket(), Prefix: prefix, ContinuationToken: token, MaxKeys: 1000 }));
    for (const o of r.Contents || []) if (o.Key) out.push({ key: o.Key, size: o.Size || 0, t: o.LastModified ? o.LastModified.getTime() : 0 });
    if (!r.IsTruncated || !r.NextContinuationToken) break;
    token = r.NextContinuationToken;
  }
  return out;
}

export async function removeObject(key: string) {
  await s3().send(new DeleteObjectCommand({ Bucket: bucket(), Key: key })).catch(() => {});
}

// небольшой файл целиком (для резервных копий базы)
export async function putSmall(key: string, body: Buffer, type: string) {
  await s3().send(new PutObjectCommand({ Bucket: bucket(), Key: key, Body: body, ContentType: type }));
}

// ссылка, по которой браузер админки кладёт файл целиком (фото — небольшие, без частей)
export async function putUrl(key: string, type: string, seconds = 900) {
  return getSignedUrl(s3(), new PutObjectCommand({ Bucket: bucket(), Key: key, ContentType: type }), { expiresIn: seconds });
}

// сам файл (или его кусок) — для запасного пути через сайт, см. api/media/file
export async function openObject(key: string, range?: string) {
  const r = await s3().send(new GetObjectCommand({ Bucket: bucket(), Key: key, Range: range }));
  return { body: r.Body as Readable, length: r.ContentLength, range: r.ContentRange, type: typeOf(key.split(".").pop() || "") };
}

// временная ссылка на прослушивание / просмотр
export async function playUrl(key: string, seconds: number) {
  const ext = key.split(".").pop() || "";
  return getSignedUrl(
    s3(),
    new GetObjectCommand({ Bucket: bucket(), Key: key, ResponseContentType: typeOf(ext), ResponseContentDisposition: "inline" }),
    { expiresIn: seconds },
  );
}
