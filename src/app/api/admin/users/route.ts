import type { NextRequest } from "next/server";
import { getDb } from "@/server/db";
import { receiptLink } from "@/server/receipts";
import { guardAdmin, json } from "@/server/http";

export const dynamic = "force-dynamic";

// Пользователи и их оплаты — для админки
export function GET(req: NextRequest) {
  const g = guardAdmin(req, false);
  if (!g.ok) return g.res;
  const db = getDb();
  const users = (
    db.prepare("SELECT id, email, nick, created, confirmed, sub_until, blocked, no_comments, avatar, hue, ban_until, ban_reason FROM users ORDER BY created DESC LIMIT 5000").all() as {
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
      ban_until: number;
      ban_reason: string | null;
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
    banUntil: u.ban_until > Date.now() ? u.ban_until : undefined,
    banReason: u.ban_until > Date.now() ? u.ban_reason || undefined : undefined,
  }));
  // удалённые навсегда (почта закрыта для регистрации)
  const gone = (db.prepare("SELECT email_hash, nick, created, reason, by FROM banned_emails ORDER BY created DESC LIMIT 2000").all() as { email_hash: string; nick: string; created: number; reason: string | null; by: string | null }[]).map((r) => ({
    hash: r.email_hash,
    name: r.nick,
    created: r.created,
    reason: r.reason || undefined,
    by: r.by || undefined,
  }));
  const payments = (
    db
      .prepare(
        "SELECT p.*, u.nick, u.email FROM payments p JOIN users u ON u.id = p.user_id ORDER BY p.created DESC LIMIT 5000",
      )
      .all() as Record<string, unknown>[]
  ).map((p) => ({
    id: p.id,
    userId: `u${p.user_id}`,
    userName: p.nick,
    email: p.email,
    months: p.months,
    amount: p.amount,
    cur: p.cur,
    method: p.method,
    sender: p.sender,
    note: p.note || undefined,
    receipt: p.receipt ? (String(p.receipt).endsWith(".pdf") ? receiptLink(String(p.id)) : `/api/admin/receipt/${p.id}/`) : undefined,
    receiptPdf: String(p.receipt || "").endsWith(".pdf"),
    created: p.created,
    status: p.status,
    reason: p.reason || undefined,
    decided: p.decided || undefined,
    decidedBy: p.decided_by || undefined,
  }));
  return json({ users, payments, gone });
}
