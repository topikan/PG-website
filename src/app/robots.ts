import type { MetadataRoute } from "next";

export const dynamic = "force-dynamic";
const SITE = (process.env.SITE_URL || "https://gorodensky.net").replace(/\/$/, "");

export default function robots(): MetadataRoute.Robots {
  return { rules: [{ userAgent: "*", allow: "/", disallow: ["/api/", "/admin/"] }], sitemap: `${SITE}/sitemap.xml` };
}
