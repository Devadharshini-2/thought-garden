import { createWorker, PSM } from "tesseract.js";

// Work on a bounded, lossless copy. Browser decoding applies EXIF orientation.
export async function prepareText(file: Blob) {
  const bitmap = await createImageBitmap(file, {
    imageOrientation: "from-image",
  });
  const canvas = document.createElement("canvas");
  try {
    const scale = Math.min(2, 2400 / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = frame.data;
    let sum = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      pixels[i] =
        pixels[i] * 0.299 + pixels[i + 1] * 0.587 + pixels[i + 2] * 0.114;
      sum += pixels[i];
    }
    const mean = sum / (pixels.length / 4);
    for (let i = 0; i < pixels.length; i += 4) {
      const value = (pixels[i] - mean) * 2 + (mean < 120 ? 0 : 255);
      pixels[i] =
        pixels[i + 1] =
        pixels[i + 2] =
          mean < 120 ? 255 - value : value;
    }
    ctx.putImageData(frame, 0, 0);
    return canvas;
  } finally {
    bitmap.close();
  }
}
export async function extract(file: Blob) {
  const worker = await createWorker("eng");
  let canvas: HTMLCanvasElement | undefined;
  try {
    canvas = await prepareText(file).catch(() => undefined);
    let best = "",
      score = 0;
    for (const [index, angle] of [0, 0, 90, -90, 180].entries()) {
      const sparse = index !== 0;
      await worker.setParameters({
        tessedit_pageseg_mode: sparse ? PSM.SPARSE_TEXT : PSM.AUTO,
      });
      const { data } = await worker.recognize(canvas ?? file, {
        rotateRadians: (angle * Math.PI) / 180,
      });
      const text = data.text.trim();
      const confidence = data.confidence ?? 100;
      if (confidence > score && /[\p{L}\p{N}]{2}/u.test(text)) {
        best = text;
        score = confidence;
      }
      if (score >= 75 || !canvas) break;
    }
    return score >= 35 ? best : "";
  } finally {
    if (canvas) canvas.width = canvas.height = 0;
    await worker.terminate();
  }
}
