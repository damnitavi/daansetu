/**
 * Client-side photo quality gate. Runs before anything is uploaded, so a
 * blurry or glared photo never leaves the phone and never costs a request.
 * The image is read into a canvas, measured, and (when good) downscaled to
 * 1280px. Nothing is stored.
 */

export type PhotoIssue = 'blurry' | 'dark' | 'bright' | 'glare' | 'cropped';

export interface PhotoQuality {
  ok: boolean;
  issues: PhotoIssue[];
  sharpness: number;
  brightness: number;
}

export const QUALITY = {
  analysisSize: 480,
  uploadSize: 1280,
  /** Small copy kept on the phone when the person saves the paper. */
  thumbSize: 640,
  /** Laplacian variance below this reads as camera shake or missed focus. */
  minSharpness: 55,
  minBrightness: 55,
  maxBrightness: 228,
  /** Fraction of blown-out pixels that means a reflection on the paper. */
  maxGlare: 0.1,
  /** Page-edge contrast below this means the paper fills the frame. */
  minEdgeContrast: 3.5,
};

export function measurePixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): { sharpness: number; brightness: number; glare: number; edgeContrast: number } {
  const count = width * height;
  const gray = new Float32Array(count);
  let sum = 0;
  let blown = 0;

  for (let i = 0; i < count; i += 1) {
    const offset = i * 4;
    const value = 0.299 * data[offset] + 0.587 * data[offset + 1] + 0.114 * data[offset + 2];
    gray[i] = value;
    sum += value;
    if (value > 244) blown += 1;
  }

  let lapSum = 0;
  let lapSquare = 0;
  let lapCount = 0;
  let centreSum = 0;
  let centreCount = 0;
  let borderSum = 0;
  let borderCount = 0;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const index = y * width + x;
      const edge = x === 0 || y === 0 || x === width - 1 || y === height - 1;
      if (edge) {
        borderSum += gray[index];
        borderCount += 1;
      } else if (x > width * 0.25 && x < width * 0.75 && y > height * 0.25 && y < height * 0.75) {
        centreSum += gray[index];
        centreCount += 1;
      }
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) continue;
      const value =
        4 * gray[index] -
        gray[index - 1] -
        gray[index + 1] -
        gray[index - width] -
        gray[index + width];
      lapSum += value;
      lapSquare += value * value;
      lapCount += 1;
    }
  }

  const mean = lapCount ? lapSum / lapCount : 0;
  const sharpness = lapCount ? lapSquare / lapCount - mean * mean : 0;
  const border = borderCount ? borderSum / borderCount : 0;
  const centre = centreCount ? centreSum / centreCount : 0;

  return {
    sharpness,
    brightness: count ? sum / count : 0,
    glare: count ? blown / count : 0,
    edgeContrast: Math.abs(border - centre),
  };
}

export function judgeQuality(measured: {
  sharpness: number;
  brightness: number;
  glare: number;
  edgeContrast: number;
}): PhotoQuality {
  const issues: PhotoIssue[] = [];
  if (measured.sharpness < QUALITY.minSharpness) issues.push('blurry');
  if (measured.brightness < QUALITY.minBrightness) issues.push('dark');
  if (measured.brightness > QUALITY.maxBrightness) issues.push('bright');
  if (measured.glare > QUALITY.maxGlare) issues.push('glare');
  // A page normally shows an edge against its background. If the border and
  // the middle look identical, the document probably runs off the frame.
  if (measured.edgeContrast < QUALITY.minEdgeContrast) issues.push('cropped');
  return {
    ok: issues.length === 0,
    issues,
    sharpness: Math.round(measured.sharpness),
    brightness: Math.round(measured.brightness),
  };
}

async function canvasFrom(bitmap: ImageBitmap, limit: number) {
  const scale = Math.min(1, limit / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no_canvas');
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

export interface PreparedPhoto {
  quality: PhotoQuality;
  base64: string;
  mimeType: string;
  /** Small JPEG data URL, only used if the person chooses to save the paper. */
  thumb: string;
}

/** Measure the photo, then downscale it for a single one-time upload. */
export async function preparePhoto(file: File): Promise<PreparedPhoto> {
  const bitmap = await createImageBitmap(file);
  try {
    const analysis = await canvasFrom(bitmap, QUALITY.analysisSize);
    const pixels = analysis.context.getImageData(
      0,
      0,
      analysis.canvas.width,
      analysis.canvas.height,
    );
    const quality = judgeQuality(measurePixels(pixels.data, pixels.width, pixels.height));

    const upload = await canvasFrom(bitmap, QUALITY.uploadSize);
    const dataUrl = upload.canvas.toDataURL('image/jpeg', 0.8);
    const thumb = (await canvasFrom(bitmap, QUALITY.thumbSize)).canvas.toDataURL(
      'image/jpeg',
      0.7,
    );
    return { quality, base64: dataUrl.split(',')[1] ?? '', mimeType: 'image/jpeg', thumb };
  } finally {
    bitmap.close();
  }
}

export const RETRY_KEY: Record<PhotoIssue, string> = {
  blurry: 'photo_retake_blurry',
  dark: 'photo_retake_dark',
  bright: 'photo_retake_bright',
  glare: 'photo_retake_glare',
  cropped: 'photo_retake_cropped',
};
