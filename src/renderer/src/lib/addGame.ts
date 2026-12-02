import type { IgdbSearchResult, SelectedGame } from '../../../shared/types';

// A DÓNDE VA UN JUEGO NUEVO. El alta es una sola («Add game») y lo primero que
// pregunta, a la vista, es a dónde va: «I have it» → la biblioteca, «I want to
// play it» → el Plan. Aquí, la respuesta de serie y las palabras de cada sitio.

export type AddDestination = 'library' | 'plan';

/** Las pantallas del Plan (la cola, Upcoming y la página de un planeado). */
const isPlanScreen = (pathname: string): boolean =>
  pathname === '/plan' || pathname.startsWith('/plan/');

/**
 * El destino con el que abre el alta: el que pide quien la abre («Plan a game»,
 * «Add to Plan», la saga…) o, si no pide ninguno, el de la pantalla: el Plan
 * en las pantallas del Plan y la biblioteca en el resto. No se recuerda entre
 * aperturas.
 */
export const defaultDestination = (pathname: string, asked?: AddDestination): AddDestination =>
  asked ?? (isPlanScreen(pathname) ? 'plan' : 'library');

/**
 * Lo que dice el catálogo caído (sin red, token caducado, 429), en la paleta
 * de Ctrl K y en «Add game»: UNA frase para el mismo fallo, con su consejo y
 * con la comilla curva de la casa (TRA-H5).
 */
export const CATALOG_UNREACHABLE =
  'Couldn’t reach the catalog — check your connection and try again.';

/** La ruta de la página de un juego según dónde vive. */
export const gamePagePath = (gameId: string, where: AddDestination): string =>
  where === 'plan' ? `/plan/${gameId}` : `/games/${gameId}`;

/** Las dos respuestas, con su línea, tal como las enseña el alta. */
export const DESTINATIONS: readonly {
  value: AddDestination;
  label: string;
  detail: string;
  /** El botón de guardar con este destino. */
  submit: string;
}[] = [
  {
    value: 'library',
    label: 'I have it',
    detail: 'Goes to your library. You own it or you are playing it.',
    submit: 'Add to library',
  },
  {
    value: 'plan',
    label: 'I want to play it',
    detail: 'Goes to your Plan. For someday; it stays out of your library.',
    submit: 'Add to Plan',
  },
];

/**
 * Un resultado del catálogo (IGDB) pasa a ser LA selección del alta. Lo usan
 * el buscador de «Add game» y Ctrl K, que abre el alta con el juego ya elegido
 * o lo apunta en el Plan directamente: la misma selección por los dos caminos.
 */
export const selectedFromIgdb = (result: IgdbSearchResult): SelectedGame => ({
  source: { igdbId: result.igdbId },
  title: result.title,
  coverUrl: result.coverUrl,
  releaseYear: result.releaseYear,
  platforms: result.platforms,
  genres: result.genres,
  summary: result.summary,
});

/**
 * Sin las claves de IGDB no hay catálogo (SCK-H1). Desde el 2026-12-02 un
 * juego se puede dar de alta A MANO igualmente (título y lo demás del
 * formulario, sin carátula ni datos del catálogo): lo que piden las claves es
 * buscar, las carátulas y los datos del catálogo. Lo dicen igual el alta,
 * Ctrl K y Home.
 */
export const IGDB_KEYS_NEEDED = 'Searching the catalog needs your IGDB keys.';
// The words of adding by hand live in lib/addByHand.ts: only the dialogs that
// load on demand use them, and this module is part of the start-up bundle.
