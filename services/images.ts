import { supabase } from "../lib/supabase";
import type { Thought } from "../types/garden";

const bucket = supabase.storage.from("thought-images");
export async function extract(file: File) {
  const { createWorker, PSM } = await import("tesseract.js");
  const worker = await createWorker("eng");
  try {
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
    return (await worker.recognize(file)).data.text.trim();
  } finally {
    await worker.terminate();
  }
}
export async function upload(file: File) {
  const path = crypto.randomUUID() + "." + file.type.split("/")[1];
  const { error } = await bucket.upload(path, file);
  if (error) throw error;
  return path;
}
export async function removeImage(path: string) {
  // A lost insert response does not mean the database rolled back.
  const check = await supabase
    .from("thoughts")
    .select("id")
    .eq("image_url", path)
    .limit(1);
  if (check.error || check.data?.length) return;
  const { error } = await bucket.remove([path]);
  if (error) alert("Image cleanup failed. Check thought-images storage.");
}
export async function signImages(notes: Thought[]) {
  const images = notes.filter((t) => t.image_url);
  if (!images.length) return;
  const paths = images.map((t) =>
    t.image_url!.split("/thought-images/").pop()!,
  );
  const { data } = await bucket.createSignedUrls(paths, 86400);
  if (!data || data.some((item) => item.error))
    alert("Some private images could not be loaded. Reload to retry.");
  images.forEach((t, i) => {
    t.image_path = paths[i];
    t.image_url = data?.[i]?.signedUrl || "/missing-image";
  });
}
