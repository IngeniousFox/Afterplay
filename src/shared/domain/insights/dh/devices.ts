import {
  byDesc,
  fmtDuration,
  fmtPercent,
  localParts,
  playYearOfKey,
  median,
  notEnoughSentence,
  safeRatio,
  sampleOf,
  sentence,
  sum,
  timedSessions,
  type DhSample,
  type DhSentence,
} from './core';
import type { DhDeviceKind, DhOptions, DhSession } from './types';

// CAPÍTULO G: VARIOS PCS. Solo sesiones medidas: es un dato de fiabilidad A.

export const G1_MIN_SESSIONS = 10;

export type DayBand = 'night' | 'morning' | 'afternoon' | 'evening';
export const DAY_BANDS: readonly DayBand[] = ['night', 'morning', 'afternoon', 'evening'];
const BAND_PHRASES: Record<DayBand, string> = {
  night: 'late at night',
  morning: 'in the morning',
  afternoon: 'in the afternoon',
  evening: 'in the evening',
};

// Franja por la hora de INICIO: 0-6 noche, 6-12 mañana, 12-18 tarde, 18-24 noche temprana.
export const dayBandOf = (hour: number): DayBand =>
  hour < 6 ? 'night' : hour < 12 ? 'morning' : hour < 18 ? 'afternoon' : 'evening';

export type SessionStyle = 'long sessions' | 'medium sessions' | 'short sessions';
export const sessionStyleOf = (medianSec: number): SessionStyle =>
  medianSec >= 2 * 3600
    ? 'long sessions'
    : medianSec < 45 * 60
      ? 'short sessions'
      : 'medium sessions';

export interface G1Device extends DhSample {
  deviceId: string;
  deviceName: string;
  kind: DhDeviceKind;
  // El dispositivo `legacy` agrupa todo el historial de la 1.x: no es un PC.
  legacy: boolean;
  seconds: number;
  share: number;
  sessions: number;
  medianSessionSec: number | null;
  bandSeconds: Record<DayBand, number>;
  favouriteBand: DayBand | null;
  favouriteGame: { gameId: string; title: string; seconds: number } | null;
  style: SessionStyle | null;
  sessionIds: string[];
  phrase: DhSentence | null;
}

export interface G1Result extends DhSample {
  basis: 'measured';
  devices: G1Device[];
  // Cuántos PCs reales (no legacy) llegan al mínimo: con 2 o más se comparan.
  comparable: number;
  legacyMode: 'exclude' | 'mark';
  sentence: DhSentence;
}

export interface G1Options extends DhOptions {
  // 'mark' (por defecto) lo deja en la lista con `legacy: true` y fuera de la
  // frase; 'exclude' lo quita también de la lista y de los porcentajes.
  legacy?: 'exclude' | 'mark';
  // Si se da, solo cuentan las sesiones que arrancaron ese año.
  year?: number;
}

export const deviceHabits = (sessions: readonly DhSession[], options: G1Options = {}): G1Result => {
  const legacyMode = options.legacy ?? 'mark';
  const included = timedSessions(sessions).filter(
    (session) =>
      (legacyMode === 'mark' || session.deviceKind !== 'legacy') &&
      (options.year === undefined ||
        playYearOfKey(session.startedAt, options.timeZone) === options.year),
  );
  const groups = new Map<string, DhSession[]>();
  for (const session of included) {
    const list = groups.get(session.deviceId) ?? [];
    list.push(session);
    groups.set(session.deviceId, list);
  }
  const totalSeconds = sum(included.map((session) => session.durationSec ?? 0));

  const devices: G1Device[] = [];
  for (const [deviceId, list] of groups) {
    const first = list[0];
    const bandSeconds: Record<DayBand, number> = { night: 0, morning: 0, afternoon: 0, evening: 0 };
    const gameSeconds = new Map<string, { gameId: string; title: string; seconds: number }>();
    for (const session of list) {
      const seconds = session.durationSec ?? 0;
      bandSeconds[dayBandOf(localParts(session.startedAt, options.timeZone).hour)] += seconds;
      const game = gameSeconds.get(session.gameId) ?? {
        gameId: session.gameId,
        title: session.gameTitle,
        seconds: 0,
      };
      game.seconds += seconds;
      gameSeconds.set(session.gameId, game);
    }
    const seconds = sum(list.map((session) => session.durationSec ?? 0));
    const medianSessionSec = median(list.map((session) => session.durationSec ?? 0));
    const favouriteBand =
      [...DAY_BANDS].sort(
        (a, b) => bandSeconds[b] - bandSeconds[a] || DAY_BANDS.indexOf(a) - DAY_BANDS.indexOf(b),
      )[0] ?? null;
    const favouriteGame =
      [...gameSeconds.values()].sort(
        byDesc(
          (game) => game.seconds,
          (game) => game.gameId,
        ),
      )[0] ?? null;
    const sample = sampleOf(list.length, G1_MIN_SESSIONS);
    const style = medianSessionSec === null ? null : sessionStyleOf(medianSessionSec);
    const legacy = first.deviceKind === 'legacy';
    devices.push({
      ...sample,
      deviceId,
      deviceName: first.deviceName,
      kind: first.deviceKind,
      legacy,
      seconds,
      share: safeRatio(seconds, totalSeconds) ?? 0,
      sessions: list.length,
      medianSessionSec,
      bandSeconds,
      favouriteBand,
      favouriteGame,
      style,
      sessionIds: list.map((session) => session.id),
      phrase:
        sample.enough && style && favouriteBand && favouriteGame && medianSessionSec !== null
          ? sentence('{device}: {style} {band} · median {median} · favourite {game}', {
              device: first.deviceName,
              style,
              band: BAND_PHRASES[favouriteBand],
              median: fmtDuration(medianSessionSec),
              game: favouriteGame.title,
            })
          : null,
    });
  }
  devices.sort(
    byDesc<G1Device>(
      (device) => device.seconds,
      (device) => device.deviceId,
    ),
  );

  const real = devices.filter((device) => !device.legacy);
  const ready = real.filter((device) => device.enough);
  // La muestra de la tarjeta es la del PC real con más sesiones: basta con
  // que uno llegue al mínimo para decir algo de él.
  const sample = sampleOf(Math.max(0, ...real.map((device) => device.sessions)), G1_MIN_SESSIONS);

  let text: DhSentence;
  if (ready.length >= 2)
    text = sentence('{phrases}', {
      phrases: ready.map((device) => device.phrase?.text ?? device.deviceName).join(' · '),
    });
  else if (ready.length === 1) {
    const only = ready[0];
    text = sentence('{share} of your measured play is on {device}: {style} {band}.', {
      share: fmtPercent(safeRatio(only.seconds, sum(real.map((device) => device.seconds))) ?? 0),
      device: only.deviceName,
      style: only.style ?? 'sessions',
      band: only.favouriteBand ? BAND_PHRASES[only.favouriteBand] : '',
    });
  } else
    text = notEnoughSentence(
      sample,
      'measured session on a 2.0 PC',
      'measured sessions on a 2.0 PC',
    );

  return {
    ...sample,
    basis: 'measured',
    devices,
    comparable: ready.length,
    legacyMode,
    sentence: text,
  };
};
