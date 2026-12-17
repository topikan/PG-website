import type { NextRequest } from "next/server";
import { listAllComments } from "@/server/comments";
import { guardAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

// Все комментарии (новые сверху) — для модерации
export function GET(req: NextRequest) {
  const g = guardAdmin(req, false);
  if (!g.ok) return g.res;
  return json(listAllComments(2000));
}
