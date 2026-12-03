import type { MetadataRoute } from "next";

// Search, deal and admin pages run paid provider requests or show private data: keep crawlers out.
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: "*", allow: "/", disallow: ["/search", "/surprise", "/deals/", "/admin/", "/dev/", "/saved", "/groups"] } };
}
