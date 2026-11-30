import { randomUUID } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  TALK_IMAGE_MAX_BYTES,
  TALK_IMAGE_MAX_EDGE,
  TALK_IMAGE_MAX_PATCHES,
  TALK_IMAGE_PATCH,
  type TalkImage,
  type TalkImageType,
} from '../../shared/companion';

// LAS IMÁGENES DE TALK EN ESTE PC (entrega 3). Los ficheros viven en una
// carpeta propia dentro de la carpeta de datos del perfil (`talk-images`,
// junto a `covers`, `screenshots`… de la caché de imágenes); en la base, solo
// lo justo para encontrarlos (`local_talk_messages.attachments`). Nada de esto
// sincroniza. El renderer ya las manda reducidas (`prepareImage`); aquí se
// comprueba de nuevo por los bytes, no por lo que diga quien llama.

export const TALK_IMAGES_FOLDER = 'talk-images';

const EXTENSIONS: Record<TalkImageType, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

/** Tipo y tamaño de una imagen leídos de su cabecera; null si no es PNG, JPEG, WebP ni GIF. */
export function sniffImage(
  bytes: Uint8Array,
): { mediaType: TalkImageType; width: number; height: number } | null {
  const b = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (b.length >= 24 && b.readUInt32BE(0) === 0x89504e47 && b.readUInt32BE(4) === 0x0d0a1a0a) {
    if (b.toString('ascii', 12, 16) !== 'IHDR') return null;
    return { mediaType: 'image/png', width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  }
  if (
    b.length >= 10 &&
    (b.toString('ascii', 0, 6) === 'GIF87a' || b.toString('ascii', 0, 6) === 'GIF89a')
  ) {
    return { mediaType: 'image/gif', width: b.readUInt16LE(6), height: b.readUInt16LE(8) };
  }
  if (
    b.length >= 30 &&
    b.toString('ascii', 0, 4) === 'RIFF' &&
    b.toString('ascii', 8, 12) === 'WEBP'
  ) {
    const kind = b.toString('ascii', 12, 16);
    if (kind === 'VP8X') {
      return {
        mediaType: 'image/webp',
        width: 1 + b.readUIntLE(24, 3),
        height: 1 + b.readUIntLE(27, 3),
      };
    }
    if (kind === 'VP8L') {
      const bits = b.readUInt32LE(21);
      return {
        mediaType: 'image/webp',
        width: (bits & 0x3fff) + 1,
        height: ((bits >> 14) & 0x3fff) + 1,
      };
    }
    if (kind === 'VP8 ') {
      return {
        mediaType: 'image/webp',
        width: b.readUInt16LE(26) & 0x3fff,
        height: b.readUInt16LE(28) & 0x3fff,
      };
    }
    return null;
  }
  if (b.length >= 4 && b[0] === 0xff && b[1] === 0xd8) {
    // Los marcadores hasta el primer SOF (tamaño de la imagen).
    let at = 2;
    while (at + 9 < b.length) {
      if (b[at] !== 0xff) return null;
      const marker = b[at + 1]!;
      if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
        at += 2;
        continue;
      }
      const length = b.readUInt16BE(at + 2);
      const isSof =
        marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (isSof) {
        return {
          mediaType: 'image/jpeg',
          height: b.readUInt16BE(at + 5),
          width: b.readUInt16BE(at + 7),
        };
      }
      at += 2 + length;
    }
    return null;
  }
  return null;
}

export type ImageRejection = 'not_image' | 'too_large' | 'too_many_pixels';

/** Lo que admite: un tipo de la API, dentro del peso y ya reducida al tamaño que procesa. */
export function checkImage(
  bytes: Uint8Array,
):
  | { ok: true; mediaType: TalkImageType; width: number; height: number }
  | { ok: false; reason: ImageRejection } {
  const sniffed = sniffImage(bytes);
  if (!sniffed || sniffed.width < 1 || sniffed.height < 1)
    return { ok: false, reason: 'not_image' };
  if (bytes.byteLength > TALK_IMAGE_MAX_BYTES) return { ok: false, reason: 'too_large' };
  const patches =
    Math.ceil(sniffed.width / TALK_IMAGE_PATCH) * Math.ceil(sniffed.height / TALK_IMAGE_PATCH);
  if (
    Math.max(sniffed.width, sniffed.height) > TALK_IMAGE_MAX_EDGE ||
    patches > TALK_IMAGE_MAX_PATCHES
  ) {
    return { ok: false, reason: 'too_many_pixels' };
  }
  return { ok: true, ...sniffed };
}

/** Guarda una imagen ya comprobada y devuelve lo que se apunta de ella. */
export function saveImage(dir: string, bytes: Uint8Array): TalkImage | ImageRejection {
  const checked = checkImage(bytes);
  if (!checked.ok) return checked.reason;
  mkdirSync(dir, { recursive: true });
  const id = randomUUID();
  const fileName = `${id}.${EXTENSIONS[checked.mediaType]}`;
  writeFileSync(join(dir, fileName), bytes);
  return {
    id,
    mediaType: checked.mediaType,
    width: checked.width,
    height: checked.height,
    bytes: bytes.byteLength,
    fileName,
  };
}

/** El nombre de fichero, sin nada que salga de la carpeta. */
const safeName = (fileName: string): string | null =>
  /^[0-9a-f-]{36}\.(png|jpg|webp|gif)$/.test(fileName) ? fileName : null;

export const imagePath = (dir: string, image: Pick<TalkImage, 'fileName'>): string | null => {
  const name = safeName(image.fileName);
  return name ? join(dir, name) : null;
};

/** Los bytes en base64 para mandarla; null si el fichero ya no está. */
export function readImageBase64(dir: string, image: TalkImage): string | null {
  const path = imagePath(dir, image);
  if (!path) return null;
  try {
    return readFileSync(path).toString('base64');
  } catch {
    return null;
  }
}

/** Borra los ficheros de estas imágenes (los que falten, nada). */
export function deleteImages(dir: string, images: readonly Pick<TalkImage, 'fileName'>[]): void {
  for (const image of images) {
    const path = imagePath(dir, image);
    if (path) rmSync(path, { force: true });
  }
}

/**
 * Los ficheros que no son de ningún mensaje y llevan más de `olderThanMs`
 * (adjuntos que no llegaron a mandarse, una charla borrada a medias): fuera.
 */
export function sweepOrphanImages(
  dir: string,
  referenced: ReadonlySet<string>,
  now: number,
  olderThanMs = 24 * 60 * 60 * 1000,
): number {
  let removed = 0;
  let names: string[];
  try {
    names = readdirSync(dir);
  } catch {
    return 0;
  }
  for (const name of names) {
    if (!safeName(name) || referenced.has(name)) continue;
    const path = join(dir, name);
    try {
      if (now - statSync(path).mtimeMs < olderThanMs) continue;
      rmSync(path, { force: true });
      removed++;
    } catch {
      // Uno que no se pudo mirar o borrar: la próxima vez.
    }
  }
  return removed;
}
