import fs from "node:fs";
import path from "node:path";

export const dynamic = "force-dynamic";

// Какая версия сайта сейчас работает (номер сборки из GitHub и время). Ничего секретного — доступно без пароля.
export function GET() {
  let v = "dev";
  try {
    v = fs.readFileSync(path.join(process.cwd(), "VERSION"), "utf8").trim();
  } catch {}
  const [commit, built] = v.split(" ");
  return Response.json({ commit, built: built || null }, { headers: { "Cache-Control": "no-store" } });
}
