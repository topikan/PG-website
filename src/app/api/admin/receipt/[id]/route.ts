import type { NextRequest } from "next/server";
import { getDb } from "@/server/db";
import { guardAdmin } from "@/server/http";
import { readReceipt, receiptLinkOk } from "@/server/receipts";

export const dynamic = "force-dynamic";

// Чек — только администраторам: по входу в админку или по временной ссылке из списка оплат
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[a-f0-9]{16}$/.test(id)) return new Response("Not found", { status: 404 });
  if (!receiptLinkOk(id, req.nextUrl.searchParams.get("t"))) {
    const g = guardAdmin(req, false);
    if (!g.ok) return g.res;
  }
  const row = getDb().prepare("SELECT receipt FROM payments WHERE id = ?").get(id) as { receipt: string | null } | undefined;
  const r = row?.receipt ? readReceipt(row.receipt) : null;
  if (!r) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(r.body), {
    headers: { "Content-Type": r.type, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Content-Type-Options": "nosniff" },
  });
}
