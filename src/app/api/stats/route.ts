import { siteStats } from "@/server/stats";
import { json } from "@/server/http";

export const dynamic = "force-dynamic";

// Сколько на сайте зарегистрированных и платных подписчиков (для шапки)
export function GET() {
  return json(siteStats());
}
