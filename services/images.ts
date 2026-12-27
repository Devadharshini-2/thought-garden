import { supabase } from "../lib/supabase";

export class ImageSaveError extends Error {}

export function imageFailure(stage: string, error: unknown) {
  const info = error as {
    code?: string;
    statusCode?: string;
    status?: number;
    message?: string;
  };
  const code = String(info?.code || info?.statusCode || info?.status || "");
  const reason = info?.message || "";
  let hint = "Check your connection and try again.";
  if (code === "401" || /invalid jwt|expired/i.test(reason))
    hint = "Sign in again and retry.";
  else if (
    code === "42501" ||
    code === "403" ||
    /row.level security|permission denied|unauthorized/i.test(reason)
  )
    hint = "Access was denied. Check your account and the upload policies.";
  else if (code === "413" || /size|mime|content.type/i.test(reason))
    hint = "Choose a PNG, JPEG, BMP or WebP up to 10 MB.";
  else if (/bucket not found/i.test(reason))
    hint = "The private image bucket is unavailable.";
  else if (code === "23505")
    hint = "This item already exists. Reload Images before retrying.";
  else if (/^PGRST20|^42(?!501)/.test(code))
    hint = "The database setup needs to be checked.";
  else if (/^23/.test(code))
    hint =
      "The database rejected the image details. Check the upload constraints.";
  const reference = /^(?:[0-9]{3}|[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(code)
    ? " (" + code + ")"
    : "";
  return new ImageSaveError(stage + reference + ". " + hint);
}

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
  if (!session)
    throw new ImageSaveError("Sign in again before uploading an image.");
  const path =
    session.user.id + "/" + crypto.randomUUID() + "." + file.type.split("/")[1];
  const { error } = await bucket.upload(path, file);
  if (error) throw imageFailure("Private image upload failed", error);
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
