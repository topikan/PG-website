import type { NextRequest } from "next/server";
import { BadData, deleteKey, isKey, writeKey } from "@/server/content";
import { fail, guardAdmin, json, readJson } from "@/server/http";

export const dynamic = "force-dynamic";

const MAX_BODY = 40 * 1024 * 1024; // каталог с текстами глав и картинками

const who = (role: string, login: string) => `${role === "pavel" ? "Павел" : "Супруга"} (${login})`;

export async function PUT(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  const { key } = await params;
  if (!isKey(key)) return fail(404, "Нет такого раздела");
  const body = await readJson(req, MAX_BODY);
  if (!body.ok) return body.res;
  try {
    const value = writeKey(key, body.data, who(g.admin.role, g.admin.login));
    return json({ ok: true, value });
  } catch (e) {
    if (e instanceof BadData) return fail(400, e.message);
    console.error("content write failed", key, e);
    return fail(500, "Не удалось сохранить");
  }
}

// «Сбросить»: вернуть встроенные данные сайта
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  const g = guardAdmin(req, true);
  if (!g.ok) return g.res;
  const { key } = await params;
  if (!isKey(key)) return fail(404, "Нет такого раздела");
  deleteKey(key, who(g.admin.role, g.admin.login));
  return json({ ok: true });
}
