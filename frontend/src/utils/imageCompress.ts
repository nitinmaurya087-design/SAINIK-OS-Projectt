export interface CompressedImageResult {
  dataUrl: string;
  contentType: string;
  sizeBytes: number;
  filename: string;
}

export async function compressImageFile(
  file: File,
  maxWidth = 1280,
  quality = 0.78
): Promise<CompressedImageResult> {
  const allowed = ["image/jpeg", "image/png", "image/webp"];
  if (!allowed.includes(file.type)) {
    throw new Error("Unsupported image type. Use JPEG, PNG, or WebP.");
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error("Image exceeds 5 MB limit.");
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Failed to read image file"));
    reader.onload = () => {
      const originalDataUrl = String(reader.result || "");
      const img = new Image();
      img.onerror = () =>
        resolve({
          dataUrl: originalDataUrl,
          contentType: file.type,
          sizeBytes: file.size,
          filename: file.name,
        });
      img.onload = () => {
        try {
          const scale = img.width > maxWidth ? maxWidth / img.width : 1;
          const canvas = document.createElement("canvas");
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve({
              dataUrl: originalDataUrl,
              contentType: file.type,
              sizeBytes: file.size,
              filename: file.name,
            });
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const outUrl = canvas.toDataURL("image/jpeg", quality);
          const approxBytes = Math.round((outUrl.length * 3) / 4);
          resolve({
            dataUrl: outUrl,
            contentType: "image/jpeg",
            sizeBytes: approxBytes,
            filename: file.name.replace(/\.[^.]+$/, "") + ".jpg",
          });
        } catch {
          resolve({
            dataUrl: originalDataUrl,
            contentType: file.type,
            sizeBytes: file.size,
            filename: file.name,
          });
        }
      };
      img.src = originalDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function dataUrlToBlob(dataUrl: string, contentType: string): Blob {
  const parts = dataUrl.split(",");
  const bstr = atob(parts[1] || "");
  const arr = new Uint8Array(bstr.length);
  for (let i = 0; i < bstr.length; i += 1) {
    arr[i] = bstr.charCodeAt(i);
  }
  return new Blob([arr], { type: contentType });
}
