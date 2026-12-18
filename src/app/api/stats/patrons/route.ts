import { sitePatrons } from "@/server/stats";
import { json } from "@/server/http";

export const dynamic = "force-dynamic";

// Ники действующих платных подписчиков (для «Благодарностей»)
export function GET() {
  return json({ nicks: sitePatrons() });
}
