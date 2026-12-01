import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NIP Hunter",
    short_name: "NIP Hunter",
    description: "Travel without limits. Hunt smarter, fly cheaper, live more.",
    start_url: "/",
    display: "standalone",
    background_color: "#020b19",
    theme_color: "#020b19",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
