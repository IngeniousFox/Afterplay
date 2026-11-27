import {
  NOTEBOOK_SECTIONS,
  type NotebookNote,
  type NotebookSection,
} from '../../../../../shared/companion';
import { noteIsStale } from '../words';

// SUS NOTAS COMO ESTRELLAS (Talk «la orilla»). Cada nota es una
// estrella sobre la ciudad, en tres constelaciones (las tres secciones), una
// junto a otra. Cada constelación tiene un número fijo de sitios: la nota toma
// el suyo por el orden en que se escribió, así que una nota nueva nunca mueve a
// las demás; pasado el último sitio, la nota no tiene estrella en el panorama
// (la cuenta sigue diciendo la verdad). Su brillo dice lo reciente que es y su
// color, de dónde salió. Puro: se prueba solo.

/** Un sitio en el cielo del panorama: x en % del ancho, y en % del alto del cielo (0 arriba). */
export type StarSpot = { x: number; y: number };

/**
 * La franja del centro (en % del ancho) que ocupa la pestaña de «Look up» a
 * 1000 px, con su margen: ninguna estrella cae ahí, a ningún ancho.
 */
export const LOOK_UP_CLEAR = { from: 41, to: 59 } as const;

/** Los sitios de cada constelación, de la primera nota a la última. */
export const STAR_SPOTS: Record<NotebookSection, readonly StarSpot[]> = {
  pulls_you_in: [
    { x: 22, y: 58 },
    { x: 25.5, y: 28 },
    { x: 29, y: 50 },
    { x: 32.5, y: 20 },
    { x: 35.5, y: 44 },
    { x: 38, y: 14 },
    { x: 40.5, y: 38 },
  ],
  wears_you_out: [
    { x: 59.5, y: 30 },
    { x: 62, y: 56 },
    { x: 64.5, y: 22 },
    { x: 67, y: 46 },
    { x: 69.5, y: 16 },
    { x: 71.5, y: 38 },
    { x: 73.5, y: 60 },
  ],
  where_you_are: [
    { x: 77, y: 18 },
    { x: 80.5, y: 36 },
    { x: 84, y: 12 },
    { x: 87.5, y: 30 },
    { x: 90.5, y: 14 },
    { x: 93.5, y: 40 },
    { x: 96.5, y: 22 },
  ],
};

/** Cuánto brilla: recién escrita o comprobada, normal, o apagándose (ya pregunta si sigue valiendo). */
export type StarBrightness = 'bright' | 'steady' | 'dim';

/** Los días en que una nota escrita, reescrita o confirmada sigue brillando. */
export const STAR_BRIGHT_DAYS = 14;

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * El brillo de una nota: brillante si se escribió, reescribió o confirmó en los
 * últimos STAR_BRIGHT_DAYS días; apagada si la app ya pregunta «Still true?»
 * por ella (`noteIsStale`, la misma regla); si no, normal.
 */
export function starBrightness(note: NotebookNote, now: Date): StarBrightness {
  const touched = Math.max(
    note.createdAt.getTime(),
    note.updatedAt.getTime(),
    note.confirmedAt?.getTime() ?? 0,
    note.replacedAt?.getTime() ?? 0,
  );
  if (now.getTime() - touched <= STAR_BRIGHT_DAYS * DAY_MS) return 'bright';
  if (noteIsStale(note, now)) return 'dim';
  return 'steady';
}

export type PlacedStar = {
  note: NotebookNote;
  section: NotebookSection;
  /** Su puesto en la constelación (el orden en que se escribió). */
  index: number;
  spot: StarSpot;
};

/**
 * Las estrellas del panorama, por constelación y en el orden en que se
 * escribieron (por `createdAt`; a igualdad, por id). Las que no caben no salen.
 */
export function placeStars(notes: readonly NotebookNote[]): Record<NotebookSection, PlacedStar[]> {
  const out = {} as Record<NotebookSection, PlacedStar[]>;
  for (const section of NOTEBOOK_SECTIONS) {
    const spots = STAR_SPOTS[section];
    out[section] = notes
      .filter((note) => note.section === section)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id))
      .slice(0, spots.length)
      .map((note, index) => ({ note, section, index, spot: spots[index] as StarSpot }));
  }
  return out;
}

/** «Not checked since <month>», para el tooltip de una estrella apagada. */
export function starStaleLine(note: NotebookNote, now: Date): string | null {
  if (!noteIsStale(note, now)) return null;
  const since = note.confirmedAt ?? note.updatedAt;
  const sameYear = since.getFullYear() === now.getFullYear();
  return `Not checked since ${since.toLocaleDateString('en-GB', {
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  })}`;
}

/** «12 notes», o «No notes yet». */
export const notesCount = (count: number): string =>
  count === 0 ? 'No notes yet' : `${count} ${count === 1 ? 'note' : 'notes'}`;
