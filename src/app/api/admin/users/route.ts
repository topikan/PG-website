import type { NextRequest } from "next/server";
import { getDb } from "@/server/db";
import { guardAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

// Пользователи и их оплаты — для админки
export function GET(req: NextRequest) {
  const g = guardAdmin(req, false);
  if (!g.ok) return g.res;
  const db = getDb();
  const users = (
    db.prepare("SELECT id, email, nick, created, confirmed, sub_until, blocked, no_comments, avatar, hue FROM users ORDER BY created DESC LIMIT 5000").all() as {
      id: number;
      email: string;
      nick: string;
      created: number;
      confirmed: number;
      sub_until: number;
      blocked: number;
      no_comments: number;
      avatar: string | null;
      hue: number;
    }[]
  ).map((u) => ({
    id: `u${u.id}`,
    name: u.nick,
    email: u.email,
    confirmed: !!u.confirmed,
    created: u.created,
    subUntil: u.sub_until || undefined,
    blocked: !!u.blocked,
    noComments: !!u.no_comments,
    avatar: u.avatar || undefined,
    hue: u.hue,
  }));
  const payments = (
    db
      .prepare(
        "SELECT p.*, u.nick FROM payments p JOIN users u ON u.id = p.user_id ORDER BY p.created DESC LIMIT 5000",
      )
      .all() as Record<string, unknown>[]
  ).map((p) => ({
    id: p.id,
    userId: `u${p.user_id}`,
    userName: p.nick,
    months: p.months,
    amount: p.amount,
    cur: p.cur,
    method: p.method,
    sender: p.sender,
    note: p.note || undefined,
    receipt: p.receipt ? `/api/admin/receipt/${p.id}/` : undefined,
    created: p.created,
    status: p.status,
    reason: p.reason || undefined,
    decided: p.decided || undefined,
    decidedBy: p.decided_by || undefined,
  }));
  return json({ users, payments });
}
