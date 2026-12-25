import type { MetadataRoute } from "next";
import { catalogServer } from "@/server/catalog";
import { readKey } from "@/server/content";

export const dynamic = "force-dynamic";
const SITE = (process.env.SITE_URL || "https://gorodensky.net").replace(/\/$/, "");

// Карта сайта для поисковиков: страницы, книги и новости (без черновиков)
export default function sitemap(): MetadataRoute.Sitemap {
  const pages = ["/", "/about/", "/news/", "/shop/", "/faq/", "/thanks/", "/contacts/", "/subscribe/", "/donate/", "/terms/", "/privacy/"];
  const books = catalogServer().filter((w) => !w.draft).map((w) => `/book/${w.slug}/`);
  const n = readKey("news");
  const news = Array.isArray(n) ? (n as { id?: unknown; draft?: unknown }[]).filter((x) => typeof x?.id === "string" && !x.draft).map((x) => `/news/${x.id}/`) : [];
  return [...pages, ...books, ...news].map((u) => ({ url: `${SITE}${u}` }));
}
