import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Thought Garden",
    short_name: "Thought Garden",
    description: "A private garden for your thoughts.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#EBF5E6",
    theme_color: "#EBF5E6",
    icons: [192, 512].map((size) => ({
      src: "/garden-" + size + ".png",
      type: "image/png",
      sizes: size + "x" + size,
    })),
  };
}
