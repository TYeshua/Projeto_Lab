import imageCompression from 'browser-image-compression';

export interface CompressionOptions {
  maxSizeMB: number;
  maxWidthOrHeight: number;
  fileType: string;
  initialQuality: number;
  useWebWorker: boolean;
}

export type CompressFn = (file: File, options: CompressionOptions) => Promise<Blob | File>;
export type HeicConvertFn = (options: {
  blob: Blob;
  toType?: string;
  quality?: number;
}) => Promise<Blob | Blob[]>;

export interface CompressDependencies {
  compress?: CompressFn;
  convertHeic?: HeicConvertFn;
}

const EXTENSOES_IMAGEM = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i;
const EXTENSOES_HEIC = /\.(heic|heif)$/i;

export const IMAGE_COMPRESSION_DEFAULTS: CompressionOptions = {
  maxSizeMB: 0.3,
  maxWidthOrHeight: 1600,
  fileType: 'image/webp',
  initialQuality: 0.8,
  useWebWorker: true,
};

export function isHeicFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  return mime === 'image/heic' || mime === 'image/heif' || EXTENSOES_HEIC.test(file.name);
}

export function isSupportedImageFile(file: File): boolean {
  const mime = (file.type || '').toLowerCase();
  if (mime.startsWith('image/')) return true;
  if (!mime && EXTENSOES_IMAGEM.test(file.name)) return true;
  return false;
}

async function defaultConvertHeic(options: {
  blob: Blob;
  toType?: string;
  quality?: number;
}): Promise<Blob | Blob[]> {
  const mod = await import('heic2any');
  const fn = mod.default as unknown as HeicConvertFn;
  return fn(options);
}

/**
 * Converte HEIC/HEIF quando necessário e comprime a imagem no navegador para WebP
 * (lado maior <= 1600 px, qualidade 0,8, meta <= 300 KB). A reconversão descarta EXIF/GPS.
 */
export async function compressReportImage(
  file: File,
  deps: CompressDependencies = {},
): Promise<File> {
  if (!isSupportedImageFile(file)) {
    throw new Error('Selecione apenas arquivos de imagem (JPG, PNG, WebP ou HEIC).');
  }

  const compressFn: CompressFn =
    deps.compress ??
    ((target, opts) => imageCompression(target, opts as Parameters<typeof imageCompression>[1]));

  let workingFile = file;

  if (isHeicFile(file)) {
    const convertHeic = deps.convertHeic ?? defaultConvertHeic;
    const converted = await convertHeic({
      blob: file,
      toType: 'image/jpeg',
      quality: 0.9,
    });
    const firstBlob = Array.isArray(converted) ? converted[0] : converted;
    if (!firstBlob) {
      throw new Error('Não foi possível converter a imagem HEIC.');
    }
    const baseName = file.name.replace(EXTENSOES_HEIC, '') || 'imagem';
    workingFile = new File([firstBlob], `${baseName}.jpg`, { type: 'image/jpeg' });
  }

  const compressedBlob = await compressFn(workingFile, IMAGE_COMPRESSION_DEFAULTS);
  const finalBase = workingFile.name.replace(/\.[^.]+$/, '') || 'evidencia';
  return new File([compressedBlob], `${finalBase}.webp`, { type: 'image/webp' });
}
