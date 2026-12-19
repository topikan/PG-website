import type { NextRequest } from "next/server";
import { logAction } from "@/server/content";
import { LINK_RE, saveLink, start, status, stop } from "@/server/drive";
import { fail, guardAdmin, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";
const who = (role: string, login: string) => `${role === "pavel" ? "Павел" : "Супруга"} (${login})`;

// Перенос с Google Диска: ход переноса (GET) и команды (POST): ссылка, проверка, перенос, остановка
export async function GET(req: NextRequest) {
  const g = guardAdmin(req, false);
  if (!g.ok) return g.res;
  const res = json(status());
  res.headers.set("Cache-Control", "no-store");
  return res;
}

export async function POST(req: NextRequest) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  const body = await readJson(req, 4096);
  if (!body.ok) return body.res;
  const d = (body.data || {}) as Record<string, unknown>;
  const by = who(g.admin.role, g.admin.login);
  switch (d.op) {
    case "link": {
      const link = typeof d.link === "string" ? d.link.trim() : "";
      if (!LINK_RE.test(link)) return fail(400, "Нужна ссылка на папку вида https://drive.google.com/drive/folders/…");
      saveLink(link);
      logAction(by, "Сохранил(а) ссылку на папку Google Диска");
      return json({ ok: true });
    }
    case "plan":
    case "apply": {
      const r = start(d.op, by, { texts: d.texts === true, exact: d.exact === true });
      if (!r.ok) return fail(409, r.error);
      logAction(by, d.op === "plan" ? "Проверил(а) папку Google Диска" : "Запустил(а) перенос с Google Диска");
      return json({ ok: true });
    }
    case "stop":
      if (!stop()) return fail(409, "Сейчас ничего не переносится");
      logAction(by, "Остановил(а) перенос с Google Диска");
      return json({ ok: true });
  }
  return fail(400, "Неизвестная команда");
}

