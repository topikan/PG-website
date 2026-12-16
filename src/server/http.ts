import "server-only";
import { NextResponse, type NextRequest } from "next/server";
import { adminFromRequest, sameOrigin, type Admin } from "./auth";

export const json = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });

export const fail = (status: number, error: string) => json({ error }, status);

// тело запроса: только JSON и не больше max байт
export async function readJson(req: NextRequest, max: number): Promise<{ ok: true; data: unknown } | { ok: false; res: NextResponse }> {
  if (!(req.headers.get("content-type") || "").toLowerCase().startsWith("application/json")) return { ok: false, res: fail(415, "Нужен JSON") };
  const len = Number(req.headers.get("content-length") || "0");
  if (len > max) return { ok: false, res: fail(413, "Слишком большой запрос") };
  // читаем по частям и обрываем, как только превышен лимит (даже если размер не указан заранее)
  const reader = req.body?.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  if (reader)
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel().catch(() => {});
        return { ok: false, res: fail(413, "Слишком большой запрос") };
      }
      parts.push(value);
    }
  try {
    return { ok: true, data: JSON.parse(Buffer.concat(parts).toString("utf8")) };
  } catch {
    return { ok: false, res: fail(400, "Неверный JSON") };
  }
}

// изменения в админке: только вошедший администратор и только с нашей страницы
export function guardAdmin(req: NextRequest, write: boolean): { ok: true; admin: Admin } | { ok: false; res: NextResponse } {
  if (write && !sameOrigin(req)) return { ok: false, res: fail(403, "Запрос отклонён") };
  const admin = adminFromRequest(req);
  if (!admin) return { ok: false, res: fail(401, "Нужно войти в админку") };
  return { ok: true, admin };
}
