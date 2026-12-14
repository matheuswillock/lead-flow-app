export interface CropDimensions {
  width: number;
  height: number;
}

export interface CropOffset {
  x: number;
  y: number;
}

export interface SourceCropRect {
  sx: number;
  sy: number;
  sWidth: number;
  sHeight: number;
}

export interface ComputeSourceCropRectOptions {
  naturalWidth: number;
  naturalHeight: number;
  viewportSize: number;
  zoom: number;
  offset: CropOffset;
}

export interface CropImageToFileOptions {
  image: HTMLImageElement;
  fileName: string;
  mimeType: string;
  viewportSize: number;
  zoom: number;
  offset: CropOffset;
  outputSize?: number;
}

const DEFAULT_OUTPUT_SIZE = 512;
const JPEG_WEBP_QUALITY = 0.92;

/**
 * Computes base image dimensions so the image covers a square viewport of `viewportSize` at zoom = 1.
 */
export function calculateCoverDimensions(
  naturalWidth: number,
  naturalHeight: number,
  viewportSize: number
): CropDimensions {
  if (naturalWidth <= 0 || naturalHeight <= 0 || viewportSize <= 0) {
    return { width: viewportSize, height: viewportSize };
  }

  const scale = Math.max(viewportSize / naturalWidth, viewportSize / naturalHeight);
  return {
    width: naturalWidth * scale,
    height: naturalHeight * scale,
  };
}

/**
 * Clamps drag offset so the zoomed image always covers the entire square viewport without gaps.
 */
export function clampCropOffset(
  offset: CropOffset,
  baseDimensions: CropDimensions,
  viewportSize: number,
  zoom: number
): CropOffset {
  const scaledWidth = baseDimensions.width * zoom;
  const scaledHeight = baseDimensions.height * zoom;
  const maxOffsetX = Math.max(0, (scaledWidth - viewportSize) / 2);
  const maxOffsetY = Math.max(0, (scaledHeight - viewportSize) / 2);

  return {
    x: Math.min(maxOffsetX, Math.max(-maxOffsetX, offset.x)),
    y: Math.min(maxOffsetY, Math.max(-maxOffsetY, offset.y)),
  };
}

/**
 * Maps viewport coordinates, zoom, and pan offset back to source image pixel coordinates.
 */
export function computeSourceCropRect(options: ComputeSourceCropRectOptions): SourceCropRect {
  const { naturalWidth, naturalHeight, viewportSize, zoom, offset } = options;
  const base = calculateCoverDimensions(naturalWidth, naturalHeight, viewportSize);
  const clamped = clampCropOffset(offset, base, viewportSize, zoom);

  const scaledWidth = base.width * zoom;
  const scaledHeight = base.height * zoom;
  const scaleToSource = naturalWidth / scaledWidth;

  const imageLeftInViewport = (viewportSize - scaledWidth) / 2 + clamped.x;
  const imageTopInViewport = (viewportSize - scaledHeight) / 2 + clamped.y;

  const sx = Math.max(0, -imageLeftInViewport * scaleToSource);
  const sy = Math.max(0, -imageTopInViewport * scaleToSource);
  const sWidth = Math.min(naturalWidth - sx, viewportSize * scaleToSource);
  const sHeight = Math.min(naturalHeight - sy, viewportSize * scaleToSource);

  return { sx, sy, sWidth, sHeight };
}

/**
 * Resolves a canvas-compatible output MIME type (GIFs are exported as PNG).
 */
export function getOutputMimeType(inputMimeType: string): string {
  if (inputMimeType === "image/jpeg" || inputMimeType === "image/png" || inputMimeType === "image/webp") {
    return inputMimeType;
  }
  return "image/png";
}

function replaceFileExtension(fileName: string, mimeType: string): string {
  const extByMime: Record<string, string> = {
    "image/jpeg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
  };
  const ext = extByMime[mimeType] ?? "png";
  const dotIndex = fileName.lastIndexOf(".");
  const baseName = dotIndex > 0 ? fileName.slice(0, dotIndex) : fileName;
  return `${baseName}.${ext}`;
}

/**
 * Renders the cropped square region to an offscreen canvas and returns a File ready for upload.
 */
export async function cropImageToFile(options: CropImageToFileOptions): Promise<File> {
  const {
    image,
    fileName,
    mimeType,
    viewportSize,
    zoom,
    offset,
    outputSize = DEFAULT_OUTPUT_SIZE,
  } = options;

  const { sx, sy, sWidth, sHeight } = computeSourceCropRect({
    naturalWidth: image.naturalWidth,
    naturalHeight: image.naturalHeight,
    viewportSize,
    zoom,
    offset,
  });

  const canvas = document.createElement("canvas");
  canvas.width = outputSize;
  canvas.height = outputSize;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Não foi possível inicializar o contexto de edição da imagem.");
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(image, sx, sy, sWidth, sHeight, 0, 0, outputSize, outputSize);

  const outputMimeType = getOutputMimeType(mimeType);
  const quality = outputMimeType === "image/png" ? undefined : JPEG_WEBP_QUALITY;

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob(resolve, outputMimeType, quality);
  });

  if (!blob) {
    throw new Error("Não foi possível gerar a imagem recortada.");
  }

  return new File([blob], replaceFileExtension(fileName, outputMimeType), {
    type: outputMimeType,
  });
}
