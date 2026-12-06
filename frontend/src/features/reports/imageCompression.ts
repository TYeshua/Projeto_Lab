import { erroParaUsuario } from '../../lib/db';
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

export const TARGET_MAX_IMAGE_BYTES = 150 * 1024;
export const FALLBACK_IMAGE_QUALITY = 0.6;

export const IMAGE_COMPRESSION_DEFAULTS: CompressionOptions = {
  maxSizeMB: 0.15,
  maxWidthOrHeight: 1280,
  fileType: 'image/webp',
  initialQuality: 0.75,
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

async function defaultCompressImage(file: File, options: CompressionOptions): Promise<Blob | File> {
  const mod = await import('browser-image-compression');
  const fn = mod.default as unknown as CompressFn;
  return fn(file, options);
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
 * C1: converte HEIC/HEIF quando necessário e comprime a imagem sob demanda no navegador para WebP
 * (lado maior <= 1280 px, qualidade 0,75, meta <= 150 KB). Se a primeira tentativa passar de
 * 150 KB, refaz uma vez com qualidade 0,6. A reconversão descarta EXIF/GPS.
 */
export async function compressReportImage(
  file: File,
  deps: CompressDependencies = {},
): Promise<File> {
  return comprimirParaWebp(
    file,
    IMAGE_COMPRESSION_DEFAULTS,
    TARGET_MAX_IMAGE_BYTES,
    'evidencia',
    deps,
  );
}

/** Fase 2A (A2): foto de perfil em WebP, lado maior <= 512 px, meta <= 120 KB (bucket: 1 MiB). */
export const AVATAR_COMPRESSION: CompressionOptions = {
  maxSizeMB: 0.12,
  maxWidthOrHeight: 512,
  fileType: 'image/webp',
  initialQuality: 0.8,
  useWebWorker: true,
};
export const TARGET_MAX_AVATAR_BYTES = 120 * 1024;

export async function compressAvatarImage(
  file: File,
  deps: CompressDependencies = {},
): Promise<File> {
  const webp = await comprimirParaWebp(
    file,
    AVATAR_COMPRESSION,
    TARGET_MAX_AVATAR_BYTES,
    'avatar',
    deps,
  );
  return new File([webp], 'avatar.webp', { type: 'image/webp' });
}

async function comprimirParaWebp(
  file: File,
  opcoes: CompressionOptions,
  metaBytes: number,
  nomePadrao: string,
  deps: CompressDependencies,
): Promise<File> {
  if (!isSupportedImageFile(file)) {
    throw erroParaUsuario('Selecione apenas arquivos de imagem (JPG, PNG, WebP ou HEIC).');
  }

  const compressFn: CompressFn = deps.compress ?? defaultCompressImage;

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
      throw erroParaUsuario('Não foi possível converter a imagem HEIC.');
    }
    const baseName = file.name.replace(EXTENSOES_HEIC, '') || 'imagem';
    workingFile = new File([firstBlob], `${baseName}.jpg`, { type: 'image/jpeg' });
  }

  let compressedBlob = await compressFn(workingFile, opcoes);
  if (compressedBlob.size > metaBytes) {
    compressedBlob = await compressFn(workingFile, {
      ...opcoes,
      initialQuality: FALLBACK_IMAGE_QUALITY,
    });
  }

  const finalBase = workingFile.name.replace(/\.[^.]+$/, '') || nomePadrao;
  return new File([compressedBlob], `${finalBase}.webp`, { type: 'image/webp' });
}
