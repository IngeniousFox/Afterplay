import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ElectronApplication, Page } from '@playwright/test';
import {
  upcomingInterest,
  type UpcomingDatePrecision,
  type UpcomingFeed,
  type UpcomingPlatform,
  type UpcomingRelease,
  type UpcomingStatus,
} from '../src/shared/upcoming';

// PLAN > UPCOMING CON DATOS SEMBRADOS.
//
// El main de los e2e no sale a la red, así que el calendario se siembra
// sustituyendo en el MAIN los dos manejadores de lectura (`upcoming:getFeed` y
// `upcoming:getStatus`) por unos que contestan lo que diga el test (el mismo
// truco que e2e/askLibrary.ts). El renderer, el preload y los hooks son los de
// verdad. Como Home ya pudo pedir el feed vacío al arrancar (y TanStack lo
// guarda sin caducidad), tras sustituirlos se recarga la ventana.
//
// El feed sale de un RECORTE de una carga real del 23-nov-2026 (IGDB y la
// tienda de Steam: títulos públicos, nada personal) en `upcomingFixture.json`,
// con las fechas corridas para que «hoy» sea el día en que corre el test: los
// días del calendario y «Further out» se corren por días, y los meses pasados
// por meses enteros. Los tráilers son ids falsos (no se abren en los tests: el
// reproductor saldría a YouTube).

/** El día de la carga real (medianoche UTC). */
const DATA_TODAY = Date.UTC(2026, 10, 23);
const DAY_MS = 86_400_000;

type CutDate = [UpcomingPlatform, number | null, number, 0 | 1];
type CutGame = {
  id: string;
  n: string;
  h: number;
  r: number | null;
  rc: number;
  f: number | null;
  s: number | null;
  so: 0 | 1;
  w: number | null;
  dv: string | null;
  sa: string | null;
  ge: string[];
  tg: string[];
  dm: 0 | 1;
  tr: 0 | 1;
  rv: [number, number] | null;
  sm: string | null;
  d: CutDate[];
};
type Cut = {
  windowIds: string[];
  months: { m: [number, number]; ids: string[] }[];
  laterIds: string[];
  games: CutGame[];
};

const cut = (): Cut =>
  JSON.parse(readFileSync(join(process.cwd(), 'e2e', 'upcomingFixture.json'), 'utf8')) as Cut;

const precisionOf = (format: number): UpcomingDatePrecision =>
  format === 0
    ? 'day'
    : format === 1
      ? 'month'
      : format === 2
        ? 'year'
        : format <= 6
          ? 'quarter'
          : 'tba';

/** Un id de colección estable a partir del nombre de la saga. */
const sagaId = (name: string): number =>
  [...name].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) % 1_000_000, 7) + 1;

const shiftMonths = (ms: number, months: number): number => {
  const d = new Date(ms);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + months, 1));
  const last = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  return Date.UTC(target.getUTCFullYear(), target.getUTCMonth(), Math.min(d.getUTCDate(), last));
};

export const releaseIdOf = (game: { id: string }): string =>
  game.id.startsWith('s') ? `steam:${game.id.slice(1)}` : `igdb:${game.id}`;

export type UpcomingFixtureOptions = {
  /** «Ahora» del test; por defecto, el reloj. */
  now?: number;
  /** La URL de portada de cada juego (null: sin portada, que es lo que no sale a la red). */
  cover?: (title: string, index: number) => string | null;
};

/** El feed sembrado, con «hoy» en el día local de `now`. */
export const buildUpcomingFeed = ({
  now = Date.now(),
  cover = () => null,
}: UpcomingFixtureOptions = {}): UpcomingFeed => {
  const data = cut();
  const local = new Date(now);
  const today = Date.UTC(local.getFullYear(), local.getMonth(), local.getDate());
  const dayShift = Math.round((today - DATA_TODAY) / DAY_MS) * DAY_MS;
  const monthShift = local.getFullYear() * 12 + local.getMonth() - (2026 * 12 + 10);
  const inMonths = new Set(data.months.flatMap((month) => month.ids));
  const shift = (id: string, ms: number): number =>
    inMonths.has(id) ? shiftMonths(ms, monthShift) : ms + dayShift;

  const releases = data.games.map((game, index): UpcomingRelease => {
    const first = game.f === null ? null : shift(game.id, game.f * 1000);
    const steamOnly = game.so === 1;
    return {
      id: releaseIdOf(game),
      igdbId: steamOnly ? null : Number(game.id),
      steamAppId: game.s,
      title: game.n,
      coverUrl: cover(game.n, index),
      summary: game.sm,
      developer: game.dv,
      collection: game.sa ? { id: sagaId(game.sa), name: game.sa } : null,
      genres: game.ge,
      steamTags: game.tg,
      dates: game.d.map(([platform, at, format, steam]) => {
        const precision = precisionOf(format);
        const date = at === null || precision === 'tba' ? null : shift(game.id, at * 1000);
        return {
          platform,
          date,
          precision: date === null ? 'tba' : precision,
          source: steam === 1 ? 'steam' : 'igdb',
          port:
            precision === 'day' && date !== null && first !== null && date - first > 60 * DAY_MS,
        };
      }),
      firstReleaseAt: first,
      hype: game.h,
      steamWishlistRank: game.w,
      rating: game.r,
      ratingCount: game.rc,
      steamReviews: game.rv ? { percentPositive: game.rv[0], count: game.rv[1] } : null,
      hasDemo: game.dm === 1,
      trailerVideoId: game.tr === 1 ? `e2eTrailer${String(index).padStart(2, '0')}` : null,
      steamOnly,
      interest: upcomingInterest({
        hype: game.h,
        ratingCount: game.rc,
        steamWishlistRank: game.w,
      }),
    };
  });
  const idOf = new Map(data.games.map((game) => [game.id, releaseIdOf(game)]));
  const ids = (list: string[]): string[] => list.map((id) => idOf.get(id) ?? id);
  return {
    generatedAt: now - 3 * 3_600_000,
    releases,
    windowIds: ids(data.windowIds),
    windowTotal: 2162,
    months: data.months
      .map(({ m: [year, month], ids: monthIds }) => ({
        month: Date.UTC(year, month + monthShift, 1),
        releaseIds: ids(monthIds),
      }))
      .sort((a, b) => a.month - b.month),
    laterIds: ids(data.laterIds),
  };
};

export const readyStatus = (now = Date.now()): UpcomingStatus => ({
  state: 'idle',
  lastSuccessAt: now - 3 * 3_600_000,
  error: null,
  missingCredentials: false,
});

export const MISSING_KEYS_STATUS: UpcomingStatus = {
  state: 'idle',
  lastSuccessAt: null,
  error: null,
  missingCredentials: true,
};

/**
 * Sustituye en el main las lecturas del calendario y recarga la ventana para
 * que el renderer las vuelva a pedir. `refresh` contesta el mismo estado.
 */
export const seedUpcoming = async (
  app: ElectronApplication,
  window: Page,
  { feed, status }: { feed: UpcomingFeed; status: UpcomingStatus },
): Promise<void> => {
  await app.evaluate(
    ({ ipcMain }, reply) => {
      for (const channel of ['upcoming:getFeed', 'upcoming:getStatus', 'upcoming:refresh'])
        ipcMain.removeHandler(channel);
      ipcMain.handle('upcoming:getFeed', () => reply.feed);
      ipcMain.handle('upcoming:getStatus', () => reply.status);
      ipcMain.handle('upcoming:refresh', () => reply.status);
    },
    { feed, status },
  );
  await window.reload();
  await window.waitForLoadState('domcontentloaded');
  await window.getByRole('link', { name: 'Home', exact: true }).waitFor({ state: 'visible' });
};
