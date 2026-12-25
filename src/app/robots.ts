import type { MetadataRoute } from "next";
import { BUSINESS_INFO } from "@/lib/constants";

export default function robots(): MetadataRoute.Robots {
  const base = BUSINESS_INFO.url.replace(/\/$/, "");
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/admin", "/api/admin", "/account"],
      },
    ],
    sitemap: `${base}/sitemap.xml`,
  };
}
