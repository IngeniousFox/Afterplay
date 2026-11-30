import {
  TALK_IMAGE_MAX_BYTES,
  TALK_IMAGE_TYPES,
  talkImageTarget,
  type TalkImageType,
} from '../../../../shared/companion';

// UNA IMAGEN ANTES DE MANDARLA (entrega 3): la que se pega, se suelta o se
// elige. Se queda como está si ya es de un tipo que admite la API, cabe en el
// tamaño que procesa (`talkImageTarget`) y en el peso; si no, se dibuja al
// tamaño que procesa la API y se guarda en PNG, que no emborrona la letra
// pequeña de una captura. Solo si el PNG pesa demasiado (una foto grande) se
// pasa a JPEG de calidad alta. Un GIF va como imagen fija: la API solo mira
// su primer fotograma («Animations are unsupported, and only the first frame
// is used», guía de visión).

export type PreparedImage = {
  bytes: Uint8Array;
  mediaType: TalkImageType;
  width: number;
  height: number;
  /** Algo que decir al añadirla (un GIF que va quieto, una imagen que se reduce). */
  note: string | null;
};

export type PrepareRefusal = { error: string };

export const NOT_A_PICTURE = 'Only pictures can be shown to Talk (PNG, JPEG, WebP or GIF).';
export const GIF_NOTE = 'GIFs go as a still picture: Claude only sees the first frame.';

/** Si un fichero (por su tipo) es una imagen que se le puede enseñar. */
export const isTalkImageFile = (file: { type: string }): boolean =>
  (TALK_IMAGE_TYPES as readonly string[]).includes(file.type);

const toBlob = (canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> =>
  new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('encode'))), type, quality),
  );

export async function prepareImage(file: Blob): Promise<PreparedImage | PrepareRefusal> {
  if (!isTalkImageFile(file)) return { error: NOT_A_PICTURE };
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return { error: NOT_A_PICTURE };
  }
  try {
    const target = talkImageTarget(bitmap.width, bitmap.height);
    const resized = target.width !== bitmap.width || target.height !== bitmap.height;
    const gif = file.type === 'image/gif';
    if (!resized && !gif && file.size <= TALK_IMAGE_MAX_BYTES) {
      return {
        bytes: new Uint8Array(await file.arrayBuffer()),
        mediaType: file.type as TalkImageType,
        width: bitmap.width,
        height: bitmap.height,
        note: null,
      };
    }
    const canvas = document.createElement('canvas');
    canvas.width = target.width;
    canvas.height = target.height;
    const context = canvas.getContext('2d');
    if (!context) return { error: 'That picture could not be prepared.' };
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, target.width, target.height);
    let blob = await toBlob(canvas, 'image/png');
    let mediaType: TalkImageType = 'image/png';
    for (const quality of [0.92, 0.85]) {
      if (blob.size <= TALK_IMAGE_MAX_BYTES) break;
      blob = await toBlob(canvas, 'image/jpeg', quality);
      mediaType = 'image/jpeg';
    }
    if (blob.size > TALK_IMAGE_MAX_BYTES) {
      return { error: 'That picture is too large to send, even made smaller.' };
    }
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      mediaType,
      width: target.width,
      height: target.height,
      note: gif ? GIF_NOTE : null,
    };
  } finally {
    bitmap.close();
  }
}
