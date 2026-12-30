import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Thought Garden",
    short_name: "Thought Garden",
    description: "A private garden for your thoughts.",
    start_url: "/",
    scope: "/",
    shortcuts: [
      {
        name: "Quick Capture",
        url: "/capture",
        icons: [{ src: "/garden-192.png", sizes: "192x192" }],
      },
    ],
    share_target: {
      action: "/share",
      method: "POST",
      enctype: "multipart/form-data",
      params: {
        title: "title",
        text: "text",
        url: "url",
        files: [
          {
            name: "image",
            accept: ["image/jpeg", "image/png", "image/webp", "image/bmp"],
          },
        ],
      },
    },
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
