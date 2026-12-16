import type { NextRequest } from "next/server";
import { COOKIE, cookieOptions, logout, sameOrigin } from "@/server/auth";
import { fail, json } from "@/server/http";

export const dynamic = "force-dynamic";

export function POST(req: NextRequest) {
  if (!sameOrigin(req)) return fail(403, "Запрос отклонён");
  logout(req);
  const res = json({ ok: true });
  res.cookies.set(COOKIE, "", { ...cookieOptions, maxAge: 0 });
  return res;
}
