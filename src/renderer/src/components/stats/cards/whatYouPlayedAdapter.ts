import type {
  StatsDeviceFact,
  StatsGameFacts,
  StatsInsights,
  StatsPlaythroughFact,
} from '../../../../../shared/domain/statsInsights';
import type {
  InsightLibraryGame,
  InsightPlaythrough,
} from '../../../../../shared/domain/insights/types';
import type {
  DhDeviceKind,
  DhPlaythrough,
  DhPurchase,
  DhSession,
} from '../../../../../shared/domain/insights/dh/types';
import { SPEND_FALLBACK_CURRENCY } from '../../../../../shared/domain/spend';

// EL ADAPTADOR DEL CAPÍTULO «WHAT YOU PLAYED» (y del hero, H4): del DTO de
// `stats:getInsights` (más las sesiones sueltas, que el DTO no trae) a las
// entradas planas de los cálculos (`insights/*` y `insights/dh/*`). Puro y sin
// React: cada filtro del periodo (Year, Device) se aplica aquí o en el cálculo.
//
// Reglas que respeta:
//   · Las horas de una partida son medidas + importadas de la 1.x + tecleadas.
//     Con un dispositivo elegido, SOLO lo medido en ese dispositivo: lo
//     tecleado y lo importado no tienen dispositivo.
//   · Las fechas `unknown` (papeleo del alta) viajan tal cual: cada cálculo
//     las saca de lo temporal con su propia regla.
//   · Las compras de B1 son solo `purchase` (los gastos dentro del juego no
//     dicen nada del gusto).

type Year = number | 'all';

const byDevice = (playthrough: StatsPlaythroughFact, deviceId: string): number =>
  (playthrough.measuredSecondsByDevice[deviceId] ?? 0) / 3600;

const libraryOf = (insights: StatsInsights): StatsGameFacts[] =>
  insights.games.filter((game) => !game.planned);

// ── A-C (B1) ───────────────────────────────────────────────────────────────

/**
 * Las partidas de la biblioteca con los metadatos de su juego, para B1. Con
 * `deviceId`, las horas son solo las medidas en ese dispositivo.
 */
export const toInsightPlaythroughs = (
  insights: StatsInsights,
  options: { deviceId?: string | null } = {},
): InsightPlaythrough[] => {
  const deviceId = options.deviceId ?? null;
  return libraryOf(insights).flatMap((game) =>
    game.playthroughs.map((playthrough): InsightPlaythrough => {
      const measuredHours =
        deviceId === null ? playthrough.measuredSeconds / 3600 : byDevice(playthrough, deviceId);
      const hours =
        deviceId === null
          ? measuredHours + playthrough.importedSeconds / 3600 + playthrough.manualHours
          : measuredHours;
      return {
        playthroughId: playthrough.id,
        gameId: game.gameId,
        title: game.title,
        genres: game.genres,
        steamTags: game.steamTags,
        hltbMain: game.hltb.main,
        hltbMainExtras: game.hltb.mainExtras,
        hltbCompletionist: game.hltb.completionist,
        ratingCritics: game.ratings.critics,
        ratingUsers: game.ratings.users,
        steamPositive: game.ratings.steamPositive,
        steamNegative: game.ratings.steamNegative,
        releaseDate: game.releaseDate,
        igdbCollections: game.collections.map((collection) => collection.name),
        developer: game.developer,
        origin: playthrough.origin || null,
        playedPlatform: playthrough.platform || null,
        rating: playthrough.rating,
        hours,
        measuredHours,
        endless: game.endless,
        events: playthrough.events.map((event) => ({
          type: event.type,
          at: event.at,
          precision: event.precision,
        })),
        spend: game.spend
          .filter((spend) => spend.type === 'purchase' && spend.playthroughId === playthrough.id)
          .map((spend) => ({ amount: spend.amount, at: spend.at })),
      };
    }),
  );
};

/** La biblioteca entera (jugada o no), referencia del lift de B1. */
export const toInsightLibrary = (insights: StatsInsights): InsightLibraryGame[] =>
  libraryOf(insights).map((game) => ({
    gameId: game.gameId,
    title: game.title,
    genres: game.genres,
    steamTags: game.steamTags,
    igdbCollections: game.collections.map((collection) => collection.name),
    purchased: game.spend.some((spend) => spend.type === 'purchase' && spend.amount > 0),
  }));

// ── D-H (F2, D3, G1, H4) ───────────────────────────────────────────────────

/** El año al que se atribuyen las horas tecleadas de cada partida (GameListItem.manualIterations). */
export const manualYearsOf = (
  games: readonly { manualIterations: readonly { iterationId: string; year: number | null }[] }[],
): Map<string, number | null> => {
  const years = new Map<string, number | null>();
  for (const game of games)
    for (const iteration of game.manualIterations) years.set(iteration.iterationId, iteration.year);
  return years;
};

export type DhPlaythroughOptions = {
  /** Solo lo medido en este dispositivo (y solo las partidas medidas allí). */
  deviceId?: string | null;
  /**
   * Las horas importadas de la 1.x van con las tecleadas («registradas»). Para
   * H4 NO: allí llegan como sesiones `legacy_manual` y se contarían dos veces.
   */
  includeImported?: boolean;
  manualYears?: ReadonlyMap<string, number | null>;
};

export const toDhPlaythroughs = (
  insights: StatsInsights,
  options: DhPlaythroughOptions = {},
): DhPlaythrough[] => {
  const deviceId = options.deviceId ?? null;
  const includeImported = options.includeImported ?? true;
  return libraryOf(insights).flatMap((game) =>
    game.playthroughs.flatMap((playthrough): DhPlaythrough[] => {
      const measuredHours =
        deviceId === null ? playthrough.measuredSeconds / 3600 : byDevice(playthrough, deviceId);
      if (deviceId !== null && measuredHours <= 0) return [];
      const manualHours =
        deviceId !== null
          ? 0
          : playthrough.manualHours + (includeImported ? playthrough.importedSeconds / 3600 : 0);
      return [
        {
          id: playthrough.id,
          gameId: game.gameId,
          title: game.title,
          measuredHours,
          manualHours,
          manualYear: options.manualYears?.get(playthrough.id) ?? null,
          events: playthrough.events.map((event) => ({
            type: event.type,
            occurredAt: new Date(event.at),
            precision: event.precision,
          })),
          origin: playthrough.origin || null,
          platform: playthrough.platform || null,
          endless: game.endless,
          isEmulated: game.isEmulated,
          genres: game.genres,
          hltbMainHours: game.hltb.main,
          releaseYear: game.releaseYear,
        },
      ];
    }),
  );
};

/**
 * Los gastos de la biblioteca (compras y dentro del juego); con `year`, solo
 * los de ese año; con `currency`, solo los pagados en esa moneda (V19-M2-1:
 * sin tipos de cambio, una cuenta de importes es de UNA moneda).
 */
export const toDhPurchases = (
  insights: StatsInsights,
  options: { year?: Year; currency?: string } = {},
): DhPurchase[] => {
  const year = options.year ?? 'all';
  const currency = options.currency;
  return libraryOf(insights).flatMap((game) =>
    game.spend
      .map((spend, index) => ({ spend, index }))
      .filter(({ spend }) => year === 'all' || new Date(spend.at).getFullYear() === year)
      .filter(
        ({ spend }) =>
          currency === undefined || (spend.currency || SPEND_FALLBACK_CURRENCY) === currency,
      )
      .map(({ spend, index }): DhPurchase => ({
        id: `${game.gameId}:${index}`,
        gameId: game.gameId,
        amount: spend.amount,
        occurredAt: new Date(spend.at),
        type: spend.type,
        precision: spend.precision,
      })),
  );
};

/** Lo mínimo de una sesión suelta (`SessionWithGame`) que necesitan G1 y H4. */
export type SessionLike = {
  id: string;
  gameId: string;
  gameTitle: string;
  iterationId: string;
  startedAt: Date;
  durationSec: number | null;
  deviceId: string;
  isManual: boolean;
};

const deviceKindOf = (kind: string | undefined): DhDeviceKind =>
  kind === 'legacy' || kind === 'web' ? kind : 'desktop';

/**
 * Las sesiones sueltas con su dispositivo (nombre y tipo, del DTO). Las
 * `legacy_manual` (`isManual`) llegan con `measured: false`: cuentan como
 * horas registradas, nunca en lo horario.
 */
export const toDhSessions = (
  sessions: readonly SessionLike[],
  devices: readonly StatsDeviceFact[],
): DhSession[] => {
  const known = new Map(devices.map((device) => [device.id, device]));
  return sessions.map((session) => {
    const device = known.get(session.deviceId);
    return {
      id: session.id,
      gameId: session.gameId,
      gameTitle: session.gameTitle,
      playthroughId: session.iterationId,
      startedAt: session.startedAt,
      durationSec: session.durationSec,
      deviceId: session.deviceId,
      deviceName: device?.name ?? 'Another PC',
      deviceKind: deviceKindOf(device?.kind),
      measured: !session.isManual,
    };
  });
};

/** Título y portada de cada juego, para los desgloses. */
export const gameIndexOf = (
  insights: StatsInsights,
): Map<string, { title: string; coverUrl: string | null; totalHours: number }> =>
  new Map(
    insights.games.map((game) => [
      game.gameId,
      { title: game.title, coverUrl: game.coverUrl, totalHours: game.totalHours },
    ]),
  );

/** Un emulador con sus horas medidas en el periodo y dispositivo elegidos (F2). */
export type EmulatorRow = {
  id: string;
  name: string;
  hours: number;
  sessions: number;
  /** Los juegos que se han jugado con él (en cualquier momento). */
  gameIds: string[];
};

/**
 * Los emuladores con alguna sesión medida y cerrada en el año (o en todo el
 * historial) y el dispositivo elegidos, de más a menos horas.
 */
export const emulatorRowsOf = (
  insights: StatsInsights,
  { year, deviceId }: { year: number | 'all'; deviceId: string | null },
): EmulatorRow[] =>
  insights.emulators
    .map((emulator) => {
      let seconds = 0;
      let sessions = 0;
      for (const usage of emulator.usage) {
        if (year !== 'all' && usage.year !== year) continue;
        if (deviceId !== null && usage.deviceId !== deviceId) continue;
        seconds += usage.seconds;
        sessions += usage.sessions;
      }
      return {
        id: emulator.id,
        name: emulator.name,
        hours: seconds / 3600,
        sessions,
        gameIds: emulator.gameIds,
      };
    })
    .filter((row) => row.sessions > 0 && row.hours > 0)
    .sort((a, b) => b.hours - a.hours || a.name.localeCompare(b.name));
