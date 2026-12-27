import { useEffect, useState } from "react";
import { downloadImage } from "../services/images";

// Only authenticated requests reach Storage. Never expose a transferable signed URL.
export function PrivateImage({
  path,
  alt,
  className,
}: {
  path: string;
  alt: string;
  className: string;
}) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    let active = true,
      url = "";
    downloadImage(path)
      .then((result) => {
        if (!active) {
          URL.revokeObjectURL(result);
          return;
        }
        url = result;
        setSrc(url);
      })
      .catch(() => {
        if (active) setSrc("error");
      });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [path]);
  if (!src || src === "error")
    return (
      <span className="text-xs">
        {src ? "Image unavailable" : "Loading image…"}
      </span>
    );
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt={alt} className={className} />;
}
