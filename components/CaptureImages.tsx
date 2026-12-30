import { useRef, useEffect } from "react";
export function CaptureImage({
  file,
  remove,
}: {
  file: File;
  remove: () => void;
}) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    ref.current!.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return (
    <div className="min-w-0 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        className="max-h-36 mx-auto rounded-xl"
        alt="Shared preview"
        ref={ref}
      />
      <button type="button" className="py-2 text-sm underline" onClick={remove}>
        Remove image
      </button>
    </div>
  );
}
export function validBatch(files: File[]) {
  return (
    files.length <= 5 &&
    files.reduce((n, f) => n + f.size, 0) <= 25 * 1048576 &&
    files.every(
      (f) =>
        /^image\/(jpeg|png|webp|bmp)$/.test(f.type) &&
        f.size > 0 &&
        f.size <= 10485760,
    )
  );
}
export async function validateImage(file: File) {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const sig = String.fromCharCode(...bytes);
  const valid =
    file.type === "image/jpeg"
      ? sig.startsWith("\xff\xd8\xff")
      : file.type === "image/png"
        ? sig.startsWith("\x89PNG\r\n\x1a\n")
        : file.type === "image/webp"
          ? sig.startsWith("RIFF") && sig.slice(8) === "WEBP"
          : sig.startsWith("BM");
  if (!valid) throw Error();
  const bitmap = await createImageBitmap(file);
  bitmap.close();
}
