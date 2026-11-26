import { seedOf, type CityLayout } from '../../../../../shared/domain/home/city';
import { drawCitySliced } from './cityCanvas';
import { coverThumb } from './cityCovers';
import {
  CITY_SNAPSHOT_VERSION,
  citySnapshotKey,
  citySnapshotSignature,
  saveCitySnapshot,
} from './citySnapshot';

// HACER LA INSTANTÁNEA (citySnapshot.ts): con la ciudad ya completa, se pinta
// entera en un lienzo fuera de pantalla, a tandas cortas (cada pieza con su
// miniatura: grande la de delante, pequeña la de fondo) y
// otro con solo sus ventanas, y se guardan como WebP. Si la firma (los datos y
// el sitio) es la misma que la guardada, no se repite.

/** Las instantáneas ya guardadas en esta sesión, por clave: no se repiten. */
const saved = new Map<string, string>();

/** La firma: cuántas piezas, dónde y cómo de altas, en este tamaño y versión. */
export const citySignature = (layout: CityLayout, width: number, height: number): string => {
  const text = [
    CITY_SNAPSHOT_VERSION,
    width,
    height,
    ...layout.buildings.map(
      (item) =>
        `${item.building.key}:${item.left}:${item.height}:${item.row}:${item.building.coverUrl ?? ''}`,
    ),
    ...layout.sites.map(
      (item) => `s${item.site.id}:${item.left}:${item.height}:${item.planHeight}`,
    ),
    ...layout.endless.map((item) => `e${item.endless.id}:${item.left}:${item.height}`),
  ].join('|');
  return `${layout.buildings.length}-${seedOf(text).toString(36)}-${seedOf([...text].reverse().join('')).toString(36)}`;
};

const blobOf = (canvas: HTMLCanvasElement): Promise<Blob | null> =>
  new Promise((resolve) => canvas.toBlob(resolve, 'image/webp', 0.9));

export const captureCity = async (
  layout: CityLayout,
  width: number,
  height: number,
  isStale: () => boolean,
): Promise<void> => {
  const key = citySnapshotKey(width, height);
  const signature = citySignature(layout, width, height);
  if (saved.get(key) === signature) return;
  if ((await citySnapshotSignature(key)) === signature) {
    saved.set(key, signature);
    return;
  }

  // Con las miniaturas ya cargadas (las de delante, grandes): nada que pedir.
  const city = document.createElement('canvas');
  if (!(await drawCitySliced(city, layout, width, height, 'snapshot', coverThumb, isStale))) return;
  const bloom = document.createElement('canvas');
  if (!(await drawCitySliced(bloom, layout, width, height, 'bloom', coverThumb, isStale))) return;
  const [cityBlob, bloomBlob] = await Promise.all([blobOf(city), blobOf(bloom)]);
  if (!cityBlob || !bloomBlob || isStale()) return;
  await saveCitySnapshot({
    key,
    version: CITY_SNAPSHOT_VERSION,
    signature,
    width,
    height,
    savedAt: Date.now(),
    city: cityBlob,
    bloom: bloomBlob,
  });
  saved.set(key, signature);
};
