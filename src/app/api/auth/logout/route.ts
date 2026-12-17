import type { NextRequest } from "next/server";
import { guardOrigin, json } from "@/server/http";
import { dropSession, USER_COOKIE, userCookie } from "@/server/users";

export const dynamic = "force-dynamic";

export function POST(req: NextRequest) {
  const bad = guardOrigin(req);
  if (bad) return bad;
  dropSession(req);
  const res = json({ ok: true });
  res.cookies.set(USER_COOKIE, "", { ...userCookie, maxAge: 0 });
  return res;
}
