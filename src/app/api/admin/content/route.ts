import type { NextRequest } from "next/server";
import { allContent } from "@/server/content";
import { guardAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

// Полные данные для админки (с черновиками и текстами глав)
export function GET(req: NextRequest) {
  const g = guardAdmin(req, false);
  if (!g.ok) return g.res;
  return json(allContent());
}
