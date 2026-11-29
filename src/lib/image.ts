export interface CompressedImage {
  dataUrl: string;
  width: number;
  height: number;
  bytes: number;
}

function encode(bitmap: ImageBitmap, max: number, quality: number): string {
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('CANVAS_UNAVAILABLE');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(bitmap, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

/** 캔버스를 긴 변 max 이하 JPEG data URL로 만든다. PDF 쪽 렌더링에도 쓴다. */
export function canvasToJpeg(source: HTMLCanvasElement, max: number, quality: number): string {
  const scale = Math.min(1, max / Math.max(source.width, source.height));
  if (scale >= 1) return source.toDataURL('image/jpeg', quality);
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('CANVAS_UNAVAILABLE');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, width, height);
  context.drawImage(source, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', quality);
}

export function compressedFromDataUrl(dataUrl: string, width: number, height: number): CompressedImage {
  const base64 = dataUrl.split(',')[1] ?? '';
  return {
    dataUrl,
    width,
    height,
    bytes: Math.round((base64.length * 3) / 4),
  };
}

/** 교과서 사진을 긴 변 1,600px / JPEG 0.8로 압축한다. 원본은 서버로 보내지 않는다. */
export async function compressImage(file: File): Promise<CompressedImage> {
  const looksLikeImage =
    file.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|bmp)$/i.test(file.name);
  if (!looksLikeImage) throw new Error('IMAGE_TYPE');
  if (file.size > 20 * 1024 * 1024) throw new Error('IMAGE_SIZE');

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error('IMAGE_DECODE');
  }
  try {
    let dataUrl = encode(bitmap, 1600, 0.8);
    if (dataUrl.length > 3_600_000) dataUrl = encode(bitmap, 1200, 0.65);
    if (dataUrl.length > 5_200_000) throw new Error('IMAGE_TOO_LARGE');
    const base64 = dataUrl.split(',')[1] ?? '';
    return {
      dataUrl,
      width: Math.min(1600, bitmap.width),
      height: Math.min(1600, bitmap.height),
      bytes: Math.round((base64.length * 3) / 4),
    };
  } finally {
    bitmap.close();
  }
}
