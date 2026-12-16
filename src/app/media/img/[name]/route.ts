import fs from "node:fs";
import path from "node:path";
import { MEDIA_DIR } from "@/server/db";

export const dynamic = "force-dynamic";

// Картинки из админки. На сервере их раздаёт Caddy напрямую; этот маршрут — запасной и для локальной проверки.
const NAME = /^[a-f0-9]{32}\.(webp|jpg|png)$/;
const TYPE: Record<string, string> = { webp: "image/webp", jpg: "image/jpeg", png: "image/png" };

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  const m = NAME.exec(name);
  if (!m) return new Response("Not found", { status: 404 });
  const file = path.join(MEDIA_DIR, name);
  if (!fs.existsSync(file)) return new Response("Not found", { status: 404 });
  return new Response(fs.readFileSync(file), {
    headers: { "Content-Type": TYPE[m[1]], "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" },
  });
}
