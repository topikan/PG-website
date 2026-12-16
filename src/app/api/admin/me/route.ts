import type { NextRequest } from "next/server";
import { guardAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

export function GET(req: NextRequest) {
  const g = guardAdmin(req, false);
  if (!g.ok) return g.res;
  return json({ login: g.admin.login, role: g.admin.role });
}
