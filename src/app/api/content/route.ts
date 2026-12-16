import { publicContent } from "@/server/content";
import { json } from "@/server/http";

export const dynamic = "force-dynamic";

// Всё, что автор настроил в админке, — для всех посетителей (без черновиков и текстов глав)
export function GET() {
  return json(publicContent());
}
