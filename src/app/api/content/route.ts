import { publicContentJson } from "@/server/content";

export const dynamic = "force-dynamic";

// Всё, что автор настроил в админке, — для всех посетителей (без черновиков и текстов глав)
export function GET() {
  return new Response(publicContentJson(), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" } });
}
