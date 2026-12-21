import type { NextRequest } from "next/server";
import { readLog } from "@/server/content";
import { guardAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

// Журнал действий в админке: кто, что и когда (общий для автора и супруги)
export function GET(req: NextRequest) {
  const g = guardAdmin(req, false);
  if (!g.ok) return g.res;
  return json(readLog(200));
}
