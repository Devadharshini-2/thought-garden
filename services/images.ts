import { supabase } from "../lib/supabase";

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
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) throw Error("Sign in to upload.");
  const path =
    session.user.id + "/" + crypto.randomUUID() + "." + file.type.split("/")[1];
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
export async function downloadImage(path: string) {
  const { data, error } = await bucket.download(path);
  if (error) throw error;
  return URL.createObjectURL(data);
}
