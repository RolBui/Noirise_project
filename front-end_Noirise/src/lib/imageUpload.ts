export interface ConstrainedSize {
  width: number;
  height: number;
}

export function computeConstrainedSize(
  width: number,
  height: number,
  maxDimension = 1200,
): ConstrainedSize {
  if (width <= 0 || height <= 0 || maxDimension <= 0) {
    return { width: Math.max(1, width), height: Math.max(1, height) };
  }
  const longest = Math.max(width, height);
  if (longest <= maxDimension) {
    return { width: Math.round(width), height: Math.round(height) };
  }
  const scale = maxDimension / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function replaceExtension(filename: string, nextExtension: string): string {
  const dotIdx = filename.lastIndexOf(".");
  const base = dotIdx > 0 ? filename.slice(0, dotIdx) : filename || "image";
  return `${base}.${nextExtension}`;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Không thể đọc dữ liệu hình ảnh."));
    };
    img.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

/**
 * Compress and downscale a user-selected image in the browser (WebP, max 1200px, q=0.85)
 * before uploading directly to Cloudinary. Falls back cleanly to the original file if
 * the browser cannot encode WebP or the compressed output is not smaller.
 */
export async function compressImageForUpload(
  file: File,
  options?: { maxDimension?: number; quality?: number },
): Promise<File> {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return file;
  }
  if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
    return file;
  }

  const maxDimension = options?.maxDimension ?? 1200;
  const quality = options?.quality ?? 0.85;

  try {
    const img = await loadImageElement(file);
    const { width, height } = computeConstrainedSize(
      img.naturalWidth || img.width,
      img.naturalHeight || img.height,
      maxDimension,
    );

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;

    ctx.drawImage(img, 0, 0, width, height);

    const webpBlob = await canvasToBlob(canvas, "image/webp", quality);
    if (webpBlob && webpBlob.type === "image/webp" && webpBlob.size < file.size) {
      return new File([webpBlob], replaceExtension(file.name, "webp"), {
        type: "image/webp",
        lastModified: file.lastModified,
      });
    }

    const resized =
      width < (img.naturalWidth || img.width) ||
      height < (img.naturalHeight || img.height);
    if (resized && file.type === "image/jpeg") {
      const jpegBlob = await canvasToBlob(canvas, "image/jpeg", quality);
      if (jpegBlob && jpegBlob.size < file.size) {
        return new File([jpegBlob], replaceExtension(file.name, "jpg"), {
          type: "image/jpeg",
          lastModified: file.lastModified,
        });
      }
    }
  } catch {
    return file;
  }

  return file;
}
