const MAX_WIDTH = 1600;
const MAX_HEIGHT = 1200;
const WEBP_QUALITY = 0.85;

/**
 * Optimizes screenshots in the browser before upload:
 * - Scales down oversized images (>1600x1200) proportionally.
 * - Converts PNG/JPEG/BMP to WebP (only if smaller than original).
 * - Keeps GIFs untouched so animations are preserved.
 */
export async function compressImageForUpload(file: File): Promise<File> {
  if (file.type === "image/gif") {
    return file;
  }

  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = bitmap;

    const scale = Math.min(1, MAX_WIDTH / width, MAX_HEIGHT / height);
    const targetWidth = Math.max(1, Math.round(width * scale));
    const targetHeight = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return file;
    }

    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    bitmap.close();

    const webpBlob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((blob) => resolve(blob), "image/webp", WEBP_QUALITY);
    });

    if (!webpBlob) {
      return file;
    }

    // Keep original if already WebP/smaller and wasn't resized
    if (scale === 1 && webpBlob.size >= file.size) {
      return file;
    }

    const baseName = file.name.replace(/\.[^.]+$/, "") || "captura";
    return new File([webpBlob], `${baseName}.webp`, {
      type: "image/webp",
      lastModified: Date.now(),
    });
  } catch {
    return file;
  }
}
