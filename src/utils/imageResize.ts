const MAX_DIMENSION = 256;
const MAX_OUTPUT_CHARS = 280_000;

export async function compressImageAsset(
  file: File,
  maxDimension = MAX_DIMENSION,
  maxOutputChars = MAX_OUTPUT_CHARS,
): Promise<string> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Please upload a PNG, JPG, or WebP image file.');
  }
  if (file.size > 10 * 1024 * 1024) {
    throw new Error('Image file size must be under 10 MB.');
  }

  const imageUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode the selected image file.'));
      el.src = imageUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const targetWidth = Math.max(1, Math.round(img.width * scale));
    const targetHeight = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Browser canvas is unavailable for image processing.');
    }

    ctx.clearRect(0, 0, targetWidth, targetHeight);
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const pngResult = canvas.toDataURL('image/png');
    if (pngResult.length <= maxOutputChars) {
      return pngResult;
    }

    const jpegResult = canvas.toDataURL('image/jpeg', 0.85);
    if (jpegResult.length <= maxOutputChars) {
      return jpegResult;
    }

    const compactJpeg = canvas.toDataURL('image/jpeg', 0.65);
    if (compactJpeg.length <= maxOutputChars) {
      return compactJpeg;
    }

    throw new Error('Processed image is still too large. Please choose a simpler or smaller image.');
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}

export async function compressTeamLogo(file: File): Promise<string> {
  return compressImageAsset(file, MAX_DIMENSION, MAX_OUTPUT_CHARS);
}

export async function compressMatchScreenshot(file: File): Promise<string> {
  return compressImageAsset(file, 1280, 700_000);
}

