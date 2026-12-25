import type { MetadataRoute } from "next";
import { BUSINESS_INFO } from "@/lib/constants";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = BUSINESS_INFO.url.replace(/\/$/, "");
  const routes = [
    "",
    "/meeting-rooms",
    "/rooms/executive-meeting-room",
    "/book",
    "/gallery",
    "/about",
    "/contact",
    "/privacy-policy",
    "/terms",
    "/refund-policy",
  ];

  return routes.map((route) => ({
    url: `${base}${route}`,
    lastModified: new Date(),
    changeFrequency: route === "" || route === "/book" ? "daily" : "weekly",
    priority: route === "" ? 1 : route === "/meeting-rooms" ? 0.9 : 0.7,
  }));
}
