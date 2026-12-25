import type { NextRequest } from "next/server";
import { guardUser, json } from "@/server/http";
import { dropOtherSessions, MAX_DEVICES, sessionsOf } from "@/server/users";

export const dynamic = "force-dynamic";

// Устройства, на которых открыт аккаунт (не больше MAX_DEVICES)
export function GET(req: NextRequest) {
  const g = guardUser(req);
  if (!g.ok) return g.res;
  const res = json({ max: MAX_DEVICES, list: sessionsOf(req, g.user.id) });
  res.headers.set("Cache-Control", "no-store");
  return res;
}

// Выйти на всех остальных устройствах
export function DELETE(req: NextRequest) {
  const g = guardUser(req, { write: true });
  if (!g.ok) return g.res;
  dropOtherSessions(req, g.user.id);
  return json({ max: MAX_DEVICES, list: sessionsOf(req, g.user.id) });
}
