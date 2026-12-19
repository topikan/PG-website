import { contentRev } from "@/server/content";
import { json } from "@/server/http";

export const dynamic = "force-dynamic";

// Когда последний раз что-то меняли в админке (для обновления открытых вкладок)
export function GET() {
  return json({ rev: contentRev() });
}
