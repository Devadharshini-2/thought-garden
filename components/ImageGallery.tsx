import { useRef } from "react";
import type { Thought } from "../types/garden";
import { PrivateImage } from "./PrivateImage";

export function ImageGallery({
  images,
  archive,
  retry,
  remove,
  edit,
  favourite,
}: {
  images: Thought[];
  archive: Thought[];
  retry: (image: Thought) => void;
  remove: (e: React.MouseEvent, id: string) => void;
  edit: (t: Thought) => void;
  favourite: (e: React.MouseEvent, t: Thought) => void;
}) {
  const preview = useRef<HTMLDialogElement>(null);
  const linked = new Map(
    archive
      .filter((t) => t.source_image_id && !t.merged_into)
      .map((t) => [t.source_image_id, t]),
  );
  return (
    <>
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {images.map((image) => (
          <div
            key={image.id}
            className="min-w-0 bg-white border-2 rounded-xl shadow-[3px_3px_0px_#000] p-2"
          >
            <button
              className="block w-full aspect-square overflow-hidden rounded-lg bg-[#F7F3E8]"
              onClick={(event) => {
                const src = event.currentTarget.querySelector("img")?.src;
                if (src && preview.current) {
                  preview.current.querySelector("img")!.src = src;
                  preview.current.showModal();
                }
              }}
            >
              <PrivateImage
                path={image.image_path!}
                alt="Uploaded image"
                className="w-full h-full object-contain"
              />
            </button>
            <div className="flex flex-wrap items-center justify-end font-mono text-xs [&_button]:min-h-10 [&_button]:min-w-10">
              {linked.has(String(image.id)) ? (
                <button
                  className="mr-auto underline"
                  onClick={() => edit(linked.get(String(image.id))!)}
                >
                  Edit text
                </button>
              ) : (
                <button
                  className="mr-auto underline"
                  onClick={() => retry(image)}
                >
                  retry OCR
                </button>
              )}
              <button
                aria-label="Favourite image"
                title="Favourite"
                onClick={(e) => favourite(e, image)}
              >
                {image.is_favourite ? "⭐" : "☆"}
              </button>
              <button
                aria-label="Delete image"
                title="Delete image"
                onClick={(e) => {
                  if (confirm("Delete this image? Its text note will be kept."))
                    remove(e, image.id);
                }}
              >
                ✕
              </button>
            </div>
          </div>
        ))}
      </div>
      <dialog
        ref={preview}
        className="m-auto bg-[#FFFDF7] rounded-xl p-3 backdrop:bg-black/40"
        onClick={() => preview.current?.close()}
      >
        <button className="block ml-auto p-2" aria-label="Close preview">
          ✕
        </button>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          alt="Original image"
          className="max-w-full max-h-[75dvh] object-contain"
        />
      </dialog>
    </>
  );
}
