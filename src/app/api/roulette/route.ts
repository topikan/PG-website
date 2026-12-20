import { json } from "@/server/http";
import { rouletteInfo } from "@/server/gifts";

export const dynamic = "force-dynamic";

// окошко «Городенская рулетка»: победитель последнего розыгрыша и дата следующего
export function GET() {
  const res = json(rouletteInfo());
  res.headers.set("Cache-Control", "no-store");
  return res;
}
