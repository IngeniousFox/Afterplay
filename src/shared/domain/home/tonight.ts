// HOME 2.0: UN TELEVISOR YA ENCENDIDO.
//
// `buildTonight` decide qué canales existen esta noche, qué dice el tubo en
// cada uno y cómo se dibuja la guía. Es pura: sin React, sin IPC, con `now`
// inyectado y sin azar (el «Lucky dip» recibe el juego ya elegido en
// `landLuckyDip`). El renderer junta los datos de los hooks que ya existían y
// pinta lo que sale de aquí.
//
// Reglas que la atraviesan:
//   · Un canal sin candidato no existe, ni en el tubo ni en la guía, y los que
//     existen se numeran 1, 2, 3… sin huecos.
//   · Un juego no sale en dos canales (salvo la curiosidad del Rerun, que habla
//     del juego del canal 1 a propósito).
//   · Solo se cuentan horas MEDIDAS cuando se habla de hábitos (sesiones,
//     medianas, franjas); el progreso contra HowLongToBeat usa las horas
//     totales del juego, que son las que enseña la ficha.
//   · Nada se presenta como «para continuar» si está terminado o abandonado.

import { DAY_MS, startOfDayMs } from '../../dateMath';
import { formatHours, pluralize } from '../../format';
import { sortUpNext, type PlanShelfReaders } from '../../planShelves';
import { releaseCountdown, type GameRelease } from '../../releaseDate';
import {
  guidePct,
  guideScaleOf,
  guideTicks,
  measuredSeconds,
  shadedSpans,
  sittingFor,
  sittingsOf,
  usualHoursOf,
  usualWindowLeft,
  WEEKDAY_NAMES,
  type GuideScale,
  type Ms,
  type Sittings,
  type TonightSession,
  type UsualHours,
} from './tonightTime';

export type { Ms, TonightSession } from './tonightTime';

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;

// ── Entrada ─────────────────────────────────────────────────────────────────

export type TonightStatus =
  'playing' | 'beaten' | 'dropped' | 'on_hold' | 'resting' | 'plan' | 'unplayed';

export type TonightGame = {
  id: string;
  title: string;
  coverUrl: string | null;
  heroUrl: string | null;
  status: TonightStatus;
  endless: boolean;
  hltbMain: number | null;
  /** Horas totales (medidas y manuales): las de la ficha. */
  totalHours: number;
  lastPlayedAt: Ms | null;
  sessionCount: number;
  /** Sesión abierta: la de este PC si hay una; si no, la de otro (remote). */
  live: { since: Ms; remote: boolean; deviceName: string | null } | null;
  /** Tiene ejecutable que lanzar desde aquí. */
  canLaunch: boolean;
};

export type TonightPlanned = {
  id: string;
  igdbId: number | null;
  title: string;
  coverUrl: string | null;
  heroUrl: string | null;
  hltbMain: number | null;
  pinnedAt: Ms | null;
  release: GameRelease<Ms>;
};

export type TonightRadar = {
  igdbId: number;
  title: string;
  coverUrl: string | null;
  collectionName: string | null;
  release: GameRelease<Ms>;
  dismissed: boolean;
};

/** Un estreno del calendario de Upcoming (caché local). `day`: medianoche local. */
export type TonightUpcoming = {
  id: string;
  igdbId: number | null;
  title: string;
  collectionName: string | null;
  day: Ms | null;
};

/** Un recap mensual YA generado (los «tranquilos» quedan fuera antes de llegar aquí). */
export type TonightRecap = {
  scopeKey: string;
  headline: string;
  body: string | null;
  readMinutes: number | null;
};

export type TonightUnlock = {
  gameId: string;
  gameTitle: string;
  achievementId: string;
  name: string;
  at: Ms;
};

export type TonightInput<F extends { id: string } = { id: string }> = {
  now: Ms;
  games: readonly TonightGame[];
  planned: readonly TonightPlanned[];
  sessions: readonly TonightSession[];
  radar: readonly TonightRadar[];
  upcoming: readonly TonightUpcoming[];
  recaps: readonly TonightRecap[];
  /** El dato «About you» de hoy (ya elegido por fecha), o null. */
  fact: F | null;
  curiosities: readonly { gameId: string; text: string }[];
  /** Los logros recientes, el más nuevo primero. */
  unlocks: readonly TonightUnlock[];
};

// ── Salida ──────────────────────────────────────────────────────────────────

/** Texto con trozos destacados. `time` se formatea en el renderer (12/24 h). */
export type SayPart = string | { strong: string } | { time: Ms };
export type Say = SayPart[];

export type ChannelKind =
  'continue' | 'still-going' | 'always-on' | 'short-feature' | 'premiere' | 'rerun' | 'lucky-dip';

export type TonightAction =
  | { kind: 'play'; gameId: string }
  | { kind: 'open-game'; gameId: string }
  | { kind: 'open-plan'; plannedId: string }
  | { kind: 'see-plan' }
  | { kind: 'dismiss-radar'; igdbId: number }
  | { kind: 'open-upcoming' }
  | { kind: 'read-month'; scopeKey: string }
  | { kind: 'see-stats' }
  | { kind: 'tune-random' }
  | { kind: 'tune-again' };

export type GuideBlock = {
  /** % de la guía. */
  left: number;
  width: number;
  label: string;
  /** Hora de fin escrita a la derecha (solo si acaba dentro de la guía). */
  until: Ms | null;
  /** Se desvanece por la derecha: no acaba o no cabe. */
  fade: boolean;
};

export type GuideTrack =
  | { kind: 'block'; block: GuideBlock; played: { left: number; width: number } | null }
  | { kind: 'text'; text: string };

export type ChannelState =
  | { led: 'status'; status: TonightStatus; text: string }
  | { led: 'live'; text: string }
  | { led: 'remote'; text: string }
  | { led: 'tube'; text: string };

export type TonightChannel<F extends { id: string } = { id: string }> = {
  n: number;
  kind: ChannelKind;
  /** El nombre del canal en el OSD (mayúsculas). */
  osd: string;
  /** La etiqueta de la fila de la guía. */
  label: string;
  rowTitle: string;
  rowCover: string | null;
  /** Sin carátula: un glifo en la fila (Rerun ↺, Lucky dip ?). */
  rowGlyph: string | null;
  art: { heroUrl: string | null; coverUrl: string | null };
  /** El juego de la biblioteca del canal (null para planeados, estrenos, recaps). */
  gameId: string | null;
  /** El planeado del canal, si lo es. */
  plannedId: string | null;
  state: ChannelState;
  live: { since: Ms; remote: boolean } | null;
  title: string;
  say: Say | null;
  sub: Say | null;
  progress: { playedHours: number; hltbHours: number } | null;
  note: { text: string; at: Ms } | null;
  fact: F | null;
  track: GuideTrack;
  actions: TonightAction[];
  /** Solo Lucky dip: entre qué juegos elige. */
  pool: TonightPlanned[] | null;
};

export type TonightFooter = {
  /** Días de calendario desde la última sesión medida (0 = hoy). */
  daysSinceLast: number | null;
  twoWeeks: { seconds: number; games: number } | null;
  run: { kind: 'current'; days: number } | { kind: 'last'; days: number; from: Ms; to: Ms } | null;
  achievement: TonightUnlock | null;
};

export type TonightGuide = {
  start: Ms;
  end: Ms;
  nowPct: number;
  ticks: { at: Ms; pct: number }[];
  shaded: { left: number; width: number }[];
  /** La cabecera: el día y, con muestra, la franja más larga. */
  weekday: string;
  usual: { from: Ms; to: Ms } | null;
};

export type Tonight<F extends { id: string } = { id: string }> = {
  now: Ms;
  channels: TonightChannel<F>[];
  guide: TonightGuide;
  footer: TonightFooter;
};

// ── Frases ──────────────────────────────────────────────────────────────────

const strong = (text: string): SayPart => ({ strong: text });
// «52m» en vez de «0h 52m»: por debajo de la hora sobran las horas.
const hoursText = (hours: number): string =>
  Math.round(hours * 60) < 60 ? `${Math.max(0, Math.round(hours * 60))}m` : formatHours(hours);

/** Horas redondeadas al alza a la hora entera cuando son muchas: «About 6h left». */
const roundHours = (hours: number): string =>
  hours >= 3 ? `${Math.round(hours)}h` : hoursText(Math.round(hours * 4) / 4);

const NUMBER_WORDS = [
  'zero',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
];
const capitalize = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

const shortDate = (at: Ms): string =>
  new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

const monthYear = (year: number, month: number): string =>
  new Date(year, month, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

const calendarDays = (from: Ms, to: Ms): number =>
  Math.round((startOfDayMs(new Date(to)) - startOfDayMs(new Date(from))) / DAY_MS);

const lastPlayedText = (at: Ms, now: Ms): string => {
  const days = calendarDays(at, now);
  if (days <= 0) return 'last played today';
  if (days === 1) return 'last played yesterday';
  return `last played ${days} days ago`;
};

const STATUS_LABEL: Record<TonightStatus, string> = {
  playing: 'Playing',
  beaten: 'Beaten',
  dropped: 'Dropped',
  on_hold: 'On hold',
  resting: 'Resting',
  plan: 'In your Plan',
  unplayed: 'Not played yet',
};

/** El día del calendario como número estable (para las rotaciones diarias). */
export const localDayNumber = (now: Ms): number => {
  const date = new Date(now);
  return Math.floor(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS);
};

// ── Contexto común a todos los canales ──────────────────────────────────────

type Context = {
  now: Ms;
  scale: GuideScale;
  sittings: Sittings;
  usual: UsualHours;
  sessions: readonly TonightSession[];
  /** Segundos medidos por juego en los últimos 30 días. */
  month: Map<string, number>;
};

const MONTH_WINDOW_MS = 30 * DAY_MS;

const monthSecondsByGame = (sessions: readonly TonightSession[], now: Ms): Map<string, number> => {
  const byGame = new Map<string, number>();
  for (const session of sessions) {
    if (session.startedAt < now - MONTH_WINDOW_MS || session.startedAt > now) continue;
    const seconds = measuredSeconds(session, now);
    if (seconds <= 0) continue;
    byGame.set(session.gameId, (byGame.get(session.gameId) ?? 0) + seconds);
  }
  return byGame;
};

const measuredHoursOf = (sessions: readonly TonightSession[], gameId: string, now: Ms): number =>
  sessions.reduce(
    (sum, session) => (session.gameId === gameId ? sum + measuredSeconds(session, now) : sum),
    0,
  ) / 3600;

// La sesión habitual, en texto: «1h 26m».
const sittingText = (seconds: number): string => hoursText(seconds / 3600);

// El bloque que empieza en «ahora» y dura `minutes`.
const blockFrom = (
  ctx: Context,
  minutes: number,
  labels: { inside: string; beyond: string },
  forceFade = false,
): GuideBlock => {
  const end = ctx.now + minutes * MINUTE_MS;
  const left = guidePct(ctx.scale, ctx.now);
  const inside = end <= ctx.scale.end;
  return {
    left,
    width: guidePct(ctx.scale, end) - left,
    label: inside ? labels.inside : labels.beyond,
    until: inside && !forceFade ? end : null,
    fade: forceFade || !inside,
  };
};

const sittingBlock = (ctx: Context, gameId: string | null): GuideTrack => {
  const sitting = sittingFor(ctx.sittings, gameId);
  if (sitting === null) return { kind: 'text', text: 'No sittings measured yet.' };
  const label = `your usual sitting, ${sittingText(sitting)}`;
  return {
    kind: 'block',
    block: blockFrom(ctx, sitting / 60, { inside: label, beyond: label }, true),
    played: null,
  };
};

// Lo jugado de la sesión en vivo desde el inicio de la guía hasta «ahora».
const playedSpan = (
  ctx: Context,
  live: TonightGame['live'],
): { left: number; width: number } | null => {
  if (!live) return null;
  const left = guidePct(ctx.scale, live.since);
  const right = guidePct(ctx.scale, ctx.now);
  return right > left ? { left, width: right - left } : null;
};

// ── Lo que dice un juego empezado (canales 1 y 2) ───────────────────────────

type Reading = {
  say: Say;
  sub: Say | null;
  track: GuideTrack;
  progress: TonightChannel['progress'];
};

// (c) Infinito: como el canal Always on.
// «Your most played game this month» solo si lo es de TODA la biblioteca; si
// no, las horas de los últimos 30 días a secas.
const endlessReading = (ctx: Context, game: TonightGame): Reading => {
  const monthSeconds = ctx.month.get(game.id) ?? 0;
  let say: Say;
  if (monthSeconds > 0) {
    const top = [...ctx.month.entries()].sort((a, b) => b[1] - a[1])[0];
    say =
      top && top[0] === game.id
        ? ['Your most played game this month: ', strong(hoursText(monthSeconds / 3600)), '.']
        : [strong(hoursText(monthSeconds / 3600)), ' in the last 30 days.'];
  } else {
    const measured = measuredHoursOf(ctx.sessions, game.id, ctx.now);
    say =
      measured > 0
        ? [strong(roundHours(measured)), ' measured so far.']
        : [strong(roundHours(game.totalHours)), ' played so far.'];
  }
  const sitting = sittingFor(ctx.sittings, game.id);
  return {
    say,
    sub: [
      sitting === null
        ? 'No credits to reach.'
        : `No credits to reach. A usual sitting is ${sittingText(sitting)}.`,
    ],
    track: sittingBlock(ctx, game.id),
    progress: null,
  };
};

const sittingsWord = (count: number): string =>
  count <= 10 ? (NUMBER_WORDS[count] ?? String(count)) : String(count);

const startedReading = (ctx: Context, game: TonightGame): Reading => {
  if (game.endless) return endlessReading(ctx, game);
  const sitting = sittingFor(ctx.sittings, game.id);
  const usualSub = (): Say | null =>
    sitting === null ? null : [`Your usual sitting here is ${sittingText(sitting)}.`];
  const hltb = game.hltbMain !== null && game.hltbMain > 0 ? game.hltbMain : null;

  // (a) Con HowLongToBeat y horas por delante.
  if (hltb !== null && game.totalHours < hltb) {
    const leftHours = hltb - game.totalHours;
    const leftMinutes = leftHours * 60;
    const credits = ctx.now + leftMinutes * MINUTE_MS;
    const fits = credits <= ctx.scale.end;
    const sittingsLeft =
      sitting === null ? null : Math.max(1, Math.round((leftHours * 3600) / sitting));
    const sittingsPart =
      sittingsLeft === null
        ? null
        : sittingsLeft === 1
          ? 'About one of your usual sittings.'
          : `${capitalize(sittingsWord(sittingsLeft))} of your usual sittings.`;
    const say: Say = fits
      ? ['Start now and the credits roll around ', { time: credits }, '.']
      : ['About ', strong(roundHours(leftHours)), ` left of a ${roundHours(hltb)} game.`];
    const subParts = [
      fits ? `${hoursText(leftHours)} left of a ${roundHours(hltb)} game.` : null,
      sittingsPart,
    ].filter((part): part is string => part !== null);
    return {
      say,
      sub: subParts.length > 0 ? [subParts.join(' ')] : null,
      track: {
        kind: 'block',
        block: blockFrom(ctx, leftMinutes, {
          inside: 'to the credits',
          beyond: `${roundHours(leftHours)} left`,
        }),
        played: playedSpan(ctx, game.live),
      },
      progress: { playedHours: game.totalHours, hltbHours: hltb },
    };
  }

  const track = ((): GuideTrack => {
    const base = sittingBlock(ctx, game.id);
    return base.kind === 'block' ? { ...base, played: playedSpan(ctx, game.live) } : base;
  })();

  // (b) Ya pasó el HowLongToBeat.
  if (hltb !== null) {
    return {
      say: [
        strong(roundHours(game.totalHours)),
        ` in, ${roundHours(game.totalHours - hltb)} past the usual main story.`,
      ],
      sub: usualSub(),
      track,
      progress: null,
    };
  }

  // (d) Sin HowLongToBeat.
  return {
    say:
      game.sessionCount > 0
        ? [
            strong(roundHours(game.totalHours)),
            ` in across ${pluralize(game.sessionCount, 'session')}.`,
          ]
        : [strong(roundHours(game.totalHours)), ' in so far.'],
    sub: usualSub(),
    track,
    progress: null,
  };
};

const lastNoteOf = (
  sessions: readonly TonightSession[],
  gameId: string,
): { text: string; at: Ms } | null => {
  let best: { text: string; at: Ms } | null = null;
  for (const session of sessions) {
    if (session.gameId !== gameId) continue;
    const text = session.note?.trim();
    if (!text) continue;
    if (!best || session.startedAt > best.at) best = { text, at: session.startedAt };
  }
  return best;
};

const gameArt = (game: {
  heroUrl: string | null;
  coverUrl: string | null;
}): TonightChannel['art'] => ({
  heroUrl: game.heroUrl,
  coverUrl: game.coverUrl,
});

const gameActions = (game: TonightGame): TonightAction[] => [
  ...(game.canLaunch && !game.live ? [{ kind: 'play', gameId: game.id } as const] : []),
  { kind: 'open-game', gameId: game.id },
];

const stateOfGame = (game: TonightGame, now: Ms): ChannelState => {
  if (game.live) {
    const where = game.live.deviceName ?? 'this PC';
    return { led: game.live.remote ? 'remote' : 'live', text: `Session running on ${where}` };
  }
  const base = game.endless && game.status !== 'playing' ? 'Endless' : STATUS_LABEL[game.status];
  return {
    led: 'status',
    status: game.status,
    text: game.lastPlayedAt !== null ? `${base}, ${lastPlayedText(game.lastPlayedAt, now)}` : base,
  };
};

// ── Un planeado (Up next, Short feature, Lucky dip) ─────────────────────────

const plannedReading = (
  ctx: Context,
  game: TonightPlanned,
  options: { usualLeftMs: number | null },
): Reading => {
  const hltb = game.hltbMain !== null && game.hltbMain > 0 ? game.hltbMain : null;
  if (hltb === null) {
    return {
      say: ['No HowLongToBeat time for this one yet.'],
      sub: null,
      track: { kind: 'text', text: 'No HowLongToBeat time yet.' },
      progress: null,
    };
  }
  const minutes = hltb * 60;
  const credits = ctx.now + minutes * MINUTE_MS;
  const fits = credits <= ctx.scale.end;
  const subParts = [`About ${roundHours(hltb)} long.`];
  if (options.usualLeftMs !== null) {
    const spareMs = options.usualLeftMs - minutes * MINUTE_MS;
    if (spareMs >= 30 * MINUTE_MS) {
      subParts.push(
        `It fits tonight with ${hoursText(spareMs / HOUR_MS)} of your usual evening to spare.`,
      );
    }
  }
  return {
    say: fits
      ? ['Start to credits before ', { time: credits }, '.']
      : ['About ', strong(roundHours(hltb)), ' to the credits.'],
    sub: [subParts.join(' ')],
    track: {
      kind: 'block',
      block: blockFrom(ctx, minutes, {
        inside: 'start to credits',
        beyond: `${roundHours(hltb)} to the credits`,
      }),
      played: null,
    },
    progress: null,
  };
};

const UP_NEXT: PlanShelfReaders<TonightPlanned> = {
  pinnedAt: (game) => game.pinnedAt,
  title: (game) => game.title,
  unreleased: () => false,
  releaseSortKey: () => 0,
};

// ── Estrenos ────────────────────────────────────────────────────────────────

type Premiere =
  | { source: 'plan'; game: TonightPlanned; days: number }
  | { source: 'radar'; game: TonightRadar; days: number }
  | { source: 'upcoming'; game: TonightUpcoming; days: number };

const releaseDays = (release: GameRelease<Ms>, now: Ms): number | null => {
  if (!releaseCountdown(release, new Date(now)) || release.releaseDate === null) return null;
  return calendarDays(now, release.releaseDate);
};

const closest = <T extends { days: number }>(items: T[]): T | null =>
  items.sort((a, b) => Math.abs(a.days) - Math.abs(b.days) || b.days - a.days)[0] ?? null;

const premiereOf = (input: TonightInput<{ id: string }>, used: Set<string>): Premiere | null => {
  const now = input.now;
  const plan = closest(
    input.planned
      .filter((game) => !used.has(game.id))
      .map((game) => ({ game, days: releaseDays(game.release, now) }))
      .filter((item): item is { game: TonightPlanned; days: number } => item.days !== null),
  );
  if (plan) return { source: 'plan', ...plan };

  const radar = closest(
    input.radar
      .filter((game) => !game.dismissed)
      .map((game) => ({ game, days: releaseDays(game.release, now) }))
      .filter((item): item is { game: TonightRadar; days: number } => item.days !== null),
  );
  if (radar) return { source: 'radar', ...radar };

  // La semana de lunes a domingo que contiene hoy.
  const today = startOfDayMs(new Date(now));
  const weekStart = today - ((new Date(now).getDay() + 6) % 7) * DAY_MS;
  const owned = new Set(
    [...input.planned.map((game) => game.igdbId)].filter((id): id is number => id !== null),
  );
  const week = input.upcoming
    .filter(
      (release) =>
        release.day !== null &&
        release.day >= weekStart &&
        release.day < weekStart + 7 * DAY_MS &&
        (release.igdbId === null || !owned.has(release.igdbId)),
    )
    .sort((a, b) => (a.day ?? 0) - (b.day ?? 0) || a.title.localeCompare(b.title))[0];
  if (week && week.day !== null) {
    return { source: 'upcoming', game: week, days: calendarDays(now, week.day) };
  }
  return null;
};

const premiereWhen = (days: number): string => {
  if (days < -1) return `Out ${-days} days ago`;
  if (days === -1) return 'Out yesterday';
  if (days === 0) return 'Out today';
  if (days === 1) return 'Out tomorrow';
  return `In ${days} days`;
};

// ── Canal a canal ───────────────────────────────────────────────────────────

type Draft<F extends { id: string }> = Omit<TonightChannel<F>, 'n'>;

const base = <F extends { id: string }>(
  draft: Partial<Draft<F>> &
    Pick<Draft<F>, 'kind' | 'osd' | 'label' | 'rowTitle' | 'state' | 'title' | 'track' | 'actions'>,
): Draft<F> => ({
  rowCover: null,
  rowGlyph: null,
  art: { heroUrl: null, coverUrl: null },
  gameId: null,
  plannedId: null,
  live: null,
  say: null,
  sub: null,
  progress: null,
  note: null,
  fact: null,
  pool: null,
  ...draft,
});

const byLastPlayed = (a: TonightGame, b: TonightGame): number =>
  (b.lastPlayedAt ?? -Infinity) - (a.lastPlayedAt ?? -Infinity);

const startedChannel = <F extends { id: string }>(
  ctx: Context,
  game: TonightGame,
  kind: 'continue' | 'still-going',
): Draft<F> => {
  const reading = startedReading(ctx, game);
  return base<F>({
    kind,
    osd: game.live ? 'LIVE' : kind === 'continue' ? 'CONTINUE' : 'STILL GOING',
    label: game.live ? 'Live' : kind === 'continue' ? 'Continue' : 'Still going',
    rowTitle: game.title,
    rowCover: game.coverUrl,
    art: gameArt(game),
    gameId: game.id,
    state: stateOfGame(game, ctx.now),
    live: game.live ? { since: game.live.since, remote: game.live.remote } : null,
    title: game.title,
    say: reading.say,
    sub: reading.sub,
    progress: kind === 'continue' ? reading.progress : null,
    note: kind === 'continue' ? lastNoteOf(ctx.sessions, game.id) : null,
    track: reading.track,
    actions: gameActions(game),
  });
};

const upNextChannel = <F extends { id: string }>(ctx: Context, game: TonightPlanned): Draft<F> => {
  const reading = plannedReading(ctx, game, { usualLeftMs: null });
  return base<F>({
    kind: 'continue',
    osd: 'UP NEXT',
    label: 'Up next',
    rowTitle: game.title,
    rowCover: game.coverUrl,
    art: gameArt(game),
    plannedId: game.id,
    state: { led: 'status', status: 'plan', text: 'First in your Up next' },
    title: game.title,
    say: reading.say,
    sub: reading.sub,
    track: reading.track,
    actions: [{ kind: 'open-plan', plannedId: game.id }],
  });
};

const lastPlayedChannel = <F extends { id: string }>(ctx: Context, game: TonightGame): Draft<F> =>
  base<F>({
    kind: 'continue',
    osd: 'LAST PLAYED',
    label: 'Last played',
    rowTitle: game.title,
    rowCover: game.coverUrl,
    art: gameArt(game),
    gameId: game.id,
    state: stateOfGame(game, ctx.now),
    title: game.title,
    say:
      game.sessionCount > 0
        ? [
            strong(roundHours(game.totalHours)),
            ` across ${pluralize(game.sessionCount, 'session')}.`,
          ]
        : [strong(roundHours(game.totalHours)), ' played.'],
    sub: null,
    note: lastNoteOf(ctx.sessions, game.id),
    track: {
      kind: 'text',
      text:
        game.lastPlayedAt !== null
          ? `Last played ${shortDate(game.lastPlayedAt)}.`
          : 'Not played yet.',
    },
    actions: [{ kind: 'open-game', gameId: game.id }],
  });

const alwaysOnChannel = <F extends { id: string }>(ctx: Context, game: TonightGame): Draft<F> => {
  const reading = endlessReading(ctx, game);
  return base<F>({
    kind: 'always-on',
    osd: 'ALWAYS ON',
    label: 'Always on',
    rowTitle: game.title,
    rowCover: game.coverUrl,
    art: gameArt(game),
    gameId: game.id,
    state: stateOfGame(game, ctx.now),
    live: game.live ? { since: game.live.since, remote: game.live.remote } : null,
    title: game.title,
    say: reading.say,
    sub: reading.sub,
    track:
      reading.track.kind === 'block'
        ? { ...reading.track, played: playedSpan(ctx, game.live) }
        : reading.track,
    actions: gameActions(game),
  });
};

const shortFeatureChannel = <F extends { id: string }>(
  ctx: Context,
  game: TonightPlanned,
  usualLeftMs: number | null,
): Draft<F> => {
  const reading = plannedReading(ctx, game, { usualLeftMs });
  return base<F>({
    kind: 'short-feature',
    osd: 'SHORT FEATURE',
    label: 'Short feature',
    rowTitle: game.title,
    rowCover: game.coverUrl,
    art: gameArt(game),
    plannedId: game.id,
    state: { led: 'status', status: 'plan', text: 'In your Plan, pinned in Up next' },
    title: game.title,
    say: reading.say,
    sub: reading.sub,
    track: reading.track,
    actions: [{ kind: 'open-plan', plannedId: game.id }],
  });
};

const premiereChannel = <F extends { id: string }>(premiere: Premiere): Draft<F> => {
  const when = premiereWhen(premiere.days);
  const past = premiere.days < 0;
  if (premiere.source === 'plan') {
    const { game } = premiere;
    const date = shortDate(game.release.releaseDate ?? 0);
    return base<F>({
      kind: 'premiere',
      osd: 'PREMIERE',
      label: 'Premiere',
      rowTitle: game.title,
      rowCover: game.coverUrl,
      art: gameArt(game),
      plannedId: game.id,
      state: { led: 'tube', text: `${when}, in your Plan` },
      title: game.title,
      say: past
        ? ['A game from your Plan came out on ', strong(date), '.']
        : premiere.days === 0
          ? ['A game from your Plan comes out ', strong('today'), '.']
          : ['A game from your Plan comes out on ', strong(date), '.'],
      sub:
        game.hltbMain !== null && game.hltbMain > 0
          ? [`About ${roundHours(game.hltbMain)} to the credits.`]
          : null,
      track: {
        kind: 'text',
        text: past
          ? `Out since ${date}. It is in your Plan.`
          : `Out ${premiere.days === 0 ? 'today' : `on ${date}`}. It is in your Plan.`,
      },
      actions: [{ kind: 'open-plan', plannedId: game.id }],
    });
  }
  if (premiere.source === 'radar') {
    const { game } = premiere;
    const date = shortDate(game.release.releaseDate ?? 0);
    const series = game.collectionName ? `${game.collectionName} series` : 'one of your sagas';
    return base<F>({
      kind: 'premiere',
      osd: 'PREMIERE',
      label: 'Premiere',
      rowTitle: game.title,
      rowCover: game.coverUrl,
      art: { heroUrl: null, coverUrl: game.coverUrl },
      state: { led: 'tube', text: `${when}, ${series}` },
      title: game.title,
      say: past
        ? ['A saga you play got a new entry on ', strong(date), '.']
        : premiere.days === 0
          ? ['A saga you play gets a new entry ', strong('today'), '.']
          : ['A saga you play gets a new entry on ', strong(date), '.'],
      sub: ['It is not in your Plan yet.'],
      track: {
        kind: 'text',
        text: past
          ? `Out since ${date}. Not in your Plan yet.`
          : `Out ${premiere.days === 0 ? 'today' : `on ${date}`}. Not in your Plan yet.`,
      },
      actions: [{ kind: 'see-plan' }, { kind: 'dismiss-radar', igdbId: game.igdbId }],
    });
  }
  const { game } = premiere;
  const date = shortDate(game.day ?? 0);
  return base<F>({
    kind: 'premiere',
    osd: 'PREMIERE',
    label: 'Premiere',
    rowTitle: game.title,
    // El calendario es una caché de textos: su arte no se pide desde Home.
    state: {
      led: 'tube',
      text: game.collectionName ? `${when}, ${game.collectionName} series` : when,
    },
    title: game.title,
    say: past
      ? ['Came out this week, on ', strong(date), '.']
      : premiere.days === 0
        ? ['Comes out ', strong('today'), '.']
        : ['Comes out this week, on ', strong(date), '.'],
    sub: ['From the Upcoming calendar. It is not in your Plan.'],
    track: { kind: 'text', text: `This week in Upcoming: ${date}.` },
    actions: [{ kind: 'open-upcoming' }],
  });
};

// El Rerun: un candidato por fuente, en orden fijo, y uno al día.
const rerunChannel = <F extends { id: string }>(
  ctx: Context,
  input: TonightInput<F>,
  first: TonightGame | null,
): Draft<F> | null => {
  const now = new Date(input.now);
  const gamesById = new Map(input.games.map((game) => [game.id, game]));
  const candidates: Draft<F>[] = [];

  const monthTop = (year: number, month: number): { game: TonightGame | null; seconds: number } => {
    const from = new Date(year, month, 1).getTime();
    const to = new Date(year, month + 1, 1).getTime();
    const byGame = new Map<string, number>();
    for (const session of ctx.sessions) {
      if (session.startedAt < from || session.startedAt >= to) continue;
      byGame.set(
        session.gameId,
        (byGame.get(session.gameId) ?? 0) + measuredSeconds(session, input.now),
      );
    }
    const top = [...byGame.entries()].sort((a, b) => b[1] - a[1])[0];
    return { game: top ? (gamesById.get(top[0]) ?? null) : null, seconds: top?.[1] ?? 0 };
  };

  const recapCandidate = (year: number, month: number, when: 'a year ago' | 'last month'): void => {
    const scopeKey = `${year}-${String(month + 1).padStart(2, '0')}`;
    const recap = input.recaps.find((item) => item.scopeKey === scopeKey);
    if (!recap) return;
    const name = monthYear(year, month);
    const top = monthTop(year, month);
    candidates.push(
      base<F>({
        kind: 'rerun',
        osd: 'RERUN',
        label: `Rerun, ${when}`,
        rowTitle: top.game?.title ?? name,
        rowGlyph: '↺',
        art: top.game ? gameArt(top.game) : { heroUrl: null, coverUrl: null },
        gameId: top.game?.id ?? null,
        state: { led: 'tube', text: `${capitalize(when)}, ${name}` },
        title: recap.headline,
        say:
          top.game && top.seconds > 0
            ? [
                'You played ',
                strong(top.game.title),
                ' the most that month: ',
                strong(hoursText(top.seconds / 3600)),
                '.',
              ]
            : null,
        sub: recap.body ? [recap.body] : null,
        track: {
          kind: 'text',
          text: `Your recap of ${name}.${recap.readMinutes !== null ? ` About ${recap.readMinutes} min to read.` : ''}`,
        },
        actions: [
          { kind: 'read-month', scopeKey },
          ...(top.game ? [{ kind: 'open-game', gameId: top.game.id } as const] : []),
        ],
      }),
    );
  };

  recapCandidate(now.getFullYear() - 1, now.getMonth(), 'a year ago');
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
  recapCandidate(lastMonth.getFullYear(), lastMonth.getMonth(), 'last month');

  if (input.fact) {
    candidates.push(
      base<F>({
        kind: 'rerun',
        osd: 'RERUN',
        label: 'Rerun, about you',
        rowTitle: 'A fact about you',
        rowGlyph: '↺',
        state: { led: 'tube', text: 'About you, from your Stats' },
        title: '',
        fact: input.fact,
        track: { kind: 'text', text: 'One thing your history says about you. It changes daily.' },
        actions: [{ kind: 'see-stats' }],
      }),
    );
  }

  if (first) {
    const texts = input.curiosities
      .filter((item) => item.gameId === first.id)
      .map((item) => item.text);
    const day = localDayNumber(input.now);
    const text =
      texts.length > 0 ? texts[((day % texts.length) + texts.length) % texts.length] : null;
    if (text) {
      candidates.push(
        base<F>({
          kind: 'rerun',
          osd: 'RERUN',
          label: 'Rerun, did you know?',
          rowTitle: first.title,
          rowGlyph: '↺',
          art: gameArt(first),
          gameId: first.id,
          state: { led: 'tube', text: 'Did you know?' },
          title: first.title,
          say: [text],
          track: { kind: 'text', text: `A bit of trivia about ${first.title}.` },
          actions: [{ kind: 'open-game', gameId: first.id }],
        }),
      );
    }
  }

  if (candidates.length === 0) return null;
  const day = localDayNumber(input.now);
  return candidates[((day % candidates.length) + candidates.length) % candidates.length] ?? null;
};

const luckyDipChannel = <F extends { id: string }>(
  planned: readonly TonightPlanned[],
  pinned: readonly TonightPlanned[],
): Draft<F> | null => {
  const fromUpNext = pinned.length >= 2;
  const pool = fromUpNext ? [...pinned] : planned.length >= 2 ? [...planned] : null;
  if (!pool) return null;
  return base<F>({
    kind: 'lucky-dip',
    osd: 'LUCKY DIP',
    label: 'Lucky dip',
    rowTitle: fromUpNext ? 'Something from Up next' : 'Something from your Plan',
    rowGlyph: '?',
    state: {
      led: 'tube',
      text: fromUpNext
        ? `${pinned.length} pinned in Up next, ${planned.length} in your Plan`
        : `${planned.length} in your Plan`,
    },
    title: 'Cannot decide?',
    say: ['Let the tuner land on one.'],
    sub: [
      fromUpNext
        ? 'It only picks from Up next, so it is always something you already chose.'
        : 'It picks from your Plan, so it is always something you already chose.',
    ],
    track: {
      kind: 'text',
      text: fromUpNext
        ? `Lands on one of your ${pinned.length} pinned games.`
        : `Lands on one of the ${planned.length} games in your Plan.`,
    },
    actions: [{ kind: 'tune-random' }],
    pool,
  });
};

/**
 * El Lucky dip después de girar el dial: el canal aterriza en `game`. El azar
 * vive fuera; esto solo pinta el juego elegido.
 */
export const landLuckyDip = <F extends { id: string }>(
  tonight: Tonight<F>,
  channel: TonightChannel<F>,
  game: TonightPlanned,
): TonightChannel<F> => {
  const fromUpNext = channel.rowTitle === 'Something from Up next';
  const ctx: Context = {
    now: tonight.now,
    scale: { start: tonight.guide.start, end: tonight.guide.end, now: tonight.now },
    sittings: { global: null, byGame: new Map() },
    usual: { weekday: 0, sessions: 0, shaded: null, run: null },
    sessions: [],
    month: new Map(),
  };
  const reading = plannedReading(ctx, game, { usualLeftMs: null });
  const hltb = game.hltbMain !== null && game.hltbMain > 0 ? game.hltbMain : null;
  const credits = hltb === null ? null : tonight.now + hltb * HOUR_MS;
  return {
    ...channel,
    title: game.title,
    art: gameArt(game),
    plannedId: game.id,
    state: {
      led: 'status',
      status: 'plan',
      text: fromUpNext
        ? 'Landed on a pinned game from your Plan'
        : 'Landed on a game from your Plan',
    },
    say:
      hltb === null || credits === null
        ? reading.say
        : credits <= tonight.guide.end
          ? ['About ', strong(roundHours(hltb)), '. Credits around ', { time: credits }, '.']
          : ['About ', strong(roundHours(hltb)), ' to the credits.'],
    sub: [
      fromUpNext
        ? `Chosen at random from the ${channel.pool?.length ?? 0} in Up next.`
        : `Chosen at random from the ${channel.pool?.length ?? 0} in your Plan.`,
    ],
    track: reading.track,
    actions: [{ kind: 'open-plan', plannedId: game.id }, { kind: 'tune-again' }],
  };
};

// ── El pie ──────────────────────────────────────────────────────────────────

const TWO_WEEKS_DAYS = 14;

export const footerOf = (
  sessions: readonly TonightSession[],
  unlocks: readonly TonightUnlock[],
  now: Ms,
): TonightFooter => {
  // Sin recortar por `now`: llega redondeado al minuto y una sesión recién abierta
  // empezó segundos después.
  const measured = sessions.filter((session) => !session.manual);
  const last = measured.reduce<Ms | null>(
    (latest, session) =>
      latest === null || session.startedAt > latest ? session.startedAt : latest,
    null,
  );

  const today = startOfDayMs(new Date(now));
  const windowStart = new Date(today);
  windowStart.setDate(windowStart.getDate() - (TWO_WEEKS_DAYS - 1));
  let seconds = 0;
  const games = new Set<string>();
  for (const session of measured) {
    if (session.startedAt < windowStart.getTime()) continue;
    const value = measuredSeconds(session, now);
    if (value <= 0) continue;
    seconds += value;
    games.add(session.gameId);
  }

  // Rachas: días con al menos una sesión medida (abierta incluida), como Stats.
  const dayKeys = new Set(measured.map((session) => startOfDayMs(new Date(session.startedAt))));
  const days = [...dayKeys].sort((a, b) => a - b);
  const runs: { from: Ms; to: Ms; days: number }[] = [];
  for (const day of days) {
    const previous = runs[runs.length - 1];
    if (previous && Math.round((day - previous.to) / DAY_MS) === 1) {
      previous.to = day;
      previous.days += 1;
    } else {
      runs.push({ from: day, to: day, days: 1 });
    }
  }
  const latestRun = runs[runs.length - 1] ?? null;
  const yesterday = startOfDayMs(new Date(new Date(today).setDate(new Date(today).getDate() - 1)));
  let run: TonightFooter['run'] = null;
  if (latestRun && (latestRun.to === today || latestRun.to === yesterday)) {
    run = { kind: 'current', days: latestRun.days };
  } else if (latestRun && latestRun.days >= 2) {
    run = { kind: 'last', days: latestRun.days, from: latestRun.from, to: latestRun.to };
  }

  return {
    daysSinceLast: last === null ? null : calendarDays(last, now),
    twoWeeks: seconds > 0 ? { seconds, games: games.size } : null,
    run,
    achievement: unlocks[0] ?? null,
  };
};

// ── Todo junto ──────────────────────────────────────────────────────────────

export const buildTonight = <F extends { id: string }>(input: TonightInput<F>): Tonight<F> => {
  const { now } = input;
  const scale = guideScaleOf(now);
  const usual = usualHoursOf(input.sessions, now);
  const ctx: Context = {
    now,
    scale,
    sittings: sittingsOf(input.sessions),
    usual,
    sessions: input.sessions,
    month: monthSecondsByGame(input.sessions, now),
  };
  const window = usualWindowLeft(usual, now);
  const guide: TonightGuide = {
    start: scale.start,
    end: scale.end,
    nowPct: guidePct(scale, now),
    ticks: guideTicks(scale),
    shaded: shadedSpans(scale, usual),
    weekday: WEEKDAY_NAMES[usual.weekday] ?? '',
    usual:
      usual.run === null
        ? null
        : {
            from: new Date(new Date(now).setHours(usual.run.startHour, 0, 0, 0)).getTime(),
            to: new Date(
              new Date(now).setHours(usual.run.startHour + usual.run.hours, 0, 0, 0),
            ).getTime(),
          },
  };
  const footer = footerOf(input.sessions, input.unlocks, now);

  // Nada jugado y el Plan vacío: el tubo enseña «Nothing played yet» y no hay guía.
  const anyPlayed = input.games.some((game) => game.lastPlayedAt !== null || game.live !== null);
  if (!anyPlayed && input.planned.length === 0) return { now, channels: [], guide, footer };

  const used = new Set<string>();
  const drafts: Draft<F>[] = [];
  const take = (draft: Draft<F> | null, ...ids: (string | null)[]): void => {
    if (!draft) return;
    drafts.push(draft);
    for (const id of ids) if (id !== null) used.add(id);
  };

  const live = input.games.filter((game) => game.live !== null);
  const liveGame = live.find((game) => !game.live?.remote) ?? live[0] ?? null;
  const playing = input.games.filter((game) => game.status === 'playing').sort(byLastPlayed);
  const upNext = sortUpNext(input.planned, UP_NEXT);
  const lastPlayed =
    input.games.filter((game) => game.lastPlayedAt !== null).sort(byLastPlayed)[0] ?? null;

  // 1. Continue (o Live, Up next, Last played).
  let first: TonightGame | null = null;
  if (liveGame) {
    first = liveGame;
    take(startedChannel<F>(ctx, liveGame, 'continue'), liveGame.id);
  } else if (playing[0]) {
    first = playing[0];
    take(startedChannel<F>(ctx, playing[0], 'continue'), playing[0].id);
  } else if (upNext[0]) {
    take(upNextChannel<F>(ctx, upNext[0]), upNext[0].id);
  } else if (lastPlayed) {
    first = lastPlayed;
    take(lastPlayedChannel<F>(ctx, lastPlayed), lastPlayed.id);
  }

  // 2. Still going: el siguiente en Playing.
  const next = playing.find((game) => !used.has(game.id));
  if (next) take(startedChannel<F>(ctx, next, 'still-going'), next.id);

  // 3. Always on: el infinito con más horas medidas en 30 días; si no, el último jugado.
  const endless = input.games.filter(
    (game) => game.endless && game.status !== 'dropped' && !used.has(game.id),
  );
  const alwaysOn =
    endless
      .filter((game) => (ctx.month.get(game.id) ?? 0) > 0)
      .sort((a, b) => (ctx.month.get(b.id) ?? 0) - (ctx.month.get(a.id) ?? 0))[0] ??
    endless.filter((game) => game.lastPlayedAt !== null).sort(byLastPlayed)[0] ??
    null;
  if (alwaysOn) take(alwaysOnChannel<F>(ctx, alwaysOn), alwaysOn.id);

  // 4. Short feature: un fijado que quepa en lo que queda de la franja de hoy.
  const shortable = upNext.filter(
    (game) => !used.has(game.id) && game.hltbMain !== null && game.hltbMain > 0,
  );
  const fitting = window
    ? shortable.find((game) => (game.hltbMain ?? 0) * HOUR_MS <= window.leftMs)
    : undefined;
  const short =
    fitting ??
    shortable
      .filter((game) => (game.hltbMain ?? 0) <= 3)
      .sort((a, b) => (a.hltbMain ?? 0) - (b.hltbMain ?? 0))[0] ??
    null;
  if (short) take(shortFeatureChannel<F>(ctx, short, window?.leftMs ?? null), short.id);

  // 5. Premiere.
  const premiere = premiereOf(input, used);
  if (premiere)
    take(premiereChannel<F>(premiere), premiere.source === 'plan' ? premiere.game.id : null);

  // 6. Rerun.
  take(rerunChannel<F>(ctx, input, first));

  // 7. Lucky dip.
  take(luckyDipChannel<F>(input.planned, upNext));

  return {
    now,
    channels: drafts.map((draft, index) => ({ ...draft, n: index + 1 })),
    guide,
    footer,
  };
};
