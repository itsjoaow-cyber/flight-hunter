import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Flight Hunter",
    short_name: "Flight Hunter",
    description: "Find unusually good flight deals and shortlist them with friends.",
    start_url: "/",
    display: "standalone",
    background_color: "#fafaf9",
    theme_color: "#ef5a2f",
    icons: [{ src: "/favicon.ico", sizes: "any", type: "image/x-icon" }],
  };
}
