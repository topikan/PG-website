import type { NextRequest } from "next/server";
import { logAction } from "@/server/content";
import { fail, guardAdmin, json, readJson } from "@/server/http";
import { pushStats } from "@/server/push";
import { whoName } from "@/server/moderation";
import { TG_LOCKED, tgChatInUse, tgInUse, tgForget, tgInfo, tgLinkCode, tgSetRelay, tgSetToken, tgSummaryNow, tgTest, tgUnlink } from "@/server/telegram";

// Telegram-бот администраторов (вкладка «Уведомления» админки)
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const g = guardAdmin(req, false);
  if (!g.ok) return g.res;
  return json({ ...tgInfo(), push: pushStats() });
}

export async function POST(req: NextRequest) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  const body = await readJson(req, 4096);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as { op?: unknown; token?: unknown; id?: unknown; url?: unknown };
  const by = whoName(g.admin.role, g.admin.login);
  switch (d.op) {
    case "token": {
      const r = await tgSetToken(d.token);
      if (!r.ok) return fail(400, r.error || "Не получилось");
      logAction(by, "Подключил(а) Telegram-бота");
      break;
    }
    case "forget":
      if (tgInUse()) return fail(409, TG_LOCKED);
      tgForget();
      logAction(by, "Отключил(а) Telegram-бота");
      break;
    case "link": {
      const r = await tgLinkCode(g.admin);
      if (!r.ok) return fail(400, r.error || "Не получилось");
      return json({ ok: true, url: r.url, ...tgInfo(), push: pushStats() });
    }
    case "unlink":
      if (tgChatInUse(d.id)) return fail(409, TG_LOCKED);
      tgUnlink(d.id);
      logAction(by, "Отвязал(а) чат Telegram");
      break;
    case "relay": {
      const r = await tgSetRelay(d.url);
      if (!r.ok) return fail(400, r.error || "Не получилось");
      logAction(by, d.url ? "Включил(а) реле Telegram через Google" : "Выключил(а) реле Telegram");
      break;
    }
    case "summary":
      tgSummaryNow();
      break;
    case "test": {
      const r = await tgTest();
      if (!r.ok) return fail(400, r.error || "Не получилось");
      break;
    }
    default:
      return fail(400, "Неизвестное действие");
  }
  return json({ ok: true, ...tgInfo(), push: pushStats() });
}
