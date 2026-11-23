import {
  byDesc,
  calendarDaysBetween,
  fmtNumber,
  fmtPercent,
  hoursByGame,
  isDurationPrecision,
  lastEventOf,
  firstEventOf,
  localParts,
  mean,
  notEnoughSentence,
  pluralize,
  safeRatio,
  sampleOf,
  sentence,
  sum,
  timedSessions,
  type DhSample,
  type DhSentence,
} from './core';
import type {
  DhAchievement,
  DhAchievementCatalog,
  DhOptions,
  DhPlaythrough,
  DhSession,
} from './types';

// CAPÍTULO E: LOS LOGROS.

export interface DhBucket {
  label: string;
  count: number;
  achievementIds: string[];
}

const emptyBuckets = (labels: readonly string[]): DhBucket[] =>
  labels.map((label) => ({ label, count: 0, achievementIds: [] }));

const modalIndex = (buckets: readonly DhBucket[]): number => {
  let best = 0;
  buckets.forEach((bucket, index) => {
    if (bucket.count > buckets[best].count) best = index;
  });
  return best;
};

// ── E1 · Cuándo caen tus logros ────────────────────────────────────────────

export const E1_MIN_UNLOCKS = 20;
// Margen tras el cierre de la sesión: Steam a veces fecha el logro un poco
// después de que el vigilante cierre la sesión.
export const E1_SESSION_GRACE_MIN = 5;
export const E1_SESSION_LABELS: readonly string[] = [
  '0–15′',
  '15–30′',
  '30–60′',
  '1–1.5 h',
  '1.5 h+',
];
export const E1_LIFE_LABELS: readonly string[] = ['0–20%', '20–40%', '40–60%', '60–80%', '80–100%'];

const SESSION_PHRASES = [
  'in the first 15 minutes of a session',
  '15 to 30 minutes into a session',
  'half an hour to an hour into a session',
  'after the first hour of a session',
  'deep into long sessions',
];
const LIFE_PHRASES = [
  'in the opening stretch of a game',
  'early in a game',
  'midway through a game',
  'in the second half of a game',
  'in the final stretch of a game',
];

export interface E1Histogram extends DhSample {
  buckets: DhBucket[];
}

export interface E1Result {
  // Minuto del desbloqueo dentro de su sesión medida.
  inSession: E1Histogram & { basis: 'measured' };
  // % del recorrido del juego. 'hours' = horas medidas acumuladas, solo en
  // juegos sin horas manuales; 'calendar' = días entre el inicio y el final
  // fechados al día. Se usa la base de horas si llega al mínimo.
  inLife: E1Histogram & { basis: 'hours' | 'calendar' };
  lifeByHours: E1Histogram;
  lifeByCalendar: E1Histogram;
  // Logros descartados por fecha no fiable.
  unreliable: number;
  sentence: DhSentence;
}

const sessionBucket = (minutes: number): number =>
  minutes < 15 ? 0 : minutes < 30 ? 1 : minutes < 60 ? 2 : minutes < 90 ? 3 : 4;

const lifeBucket = (fraction: number): number => Math.min(4, Math.floor(fraction * 5));

export const achievementTiming = (
  achievements: readonly DhAchievement[],
  sessions: readonly DhSession[],
  playthroughs: readonly DhPlaythrough[],
  options: DhOptions = {},
): E1Result => {
  const timed = timedSessions(sessions);
  const sessionsById = new Map(timed.map((session) => [session.id, session]));
  const sessionsByGame = new Map<string, DhSession[]>();
  for (const session of timed) {
    const list = sessionsByGame.get(session.gameId) ?? [];
    list.push(session);
    sessionsByGame.set(session.gameId, list);
  }
  const games = hoursByGame(playthroughs);
  const playthroughsByGame = new Map<string, DhPlaythrough[]>();
  for (const playthrough of playthroughs) {
    const list = playthroughsByGame.get(playthrough.gameId) ?? [];
    list.push(playthrough);
    playthroughsByGame.set(playthrough.gameId, list);
  }
  const playthroughsById = new Map(
    playthroughs.map((playthrough) => [playthrough.id, playthrough]),
  );

  const inSession = emptyBuckets(E1_SESSION_LABELS);
  const byHours = emptyBuckets(E1_LIFE_LABELS);
  const byCalendar = emptyBuckets(E1_LIFE_LABELS);
  let unreliable = 0;

  for (const achievement of achievements) {
    if (!achievement.dateReliable) {
      unreliable++;
      continue;
    }
    const unlock = achievement.unlockedAt.getTime();

    // En la sesión.
    const session = achievement.sessionId ? sessionsById.get(achievement.sessionId) : undefined;
    if (session && session.durationSec !== null) {
      const minutes = (unlock - session.startedAt.getTime()) / 60_000;
      if (minutes >= 0 && minutes <= session.durationSec / 60 + E1_SESSION_GRACE_MIN) {
        const bucket = inSession[sessionBucket(minutes)];
        bucket.count++;
        bucket.achievementIds.push(achievement.id);
      }
    }

    // En la vida del juego, por horas medidas (solo juegos 100 % medidos).
    const game = games.get(achievement.gameId);
    const gameSessions = sessionsByGame.get(achievement.gameId) ?? [];
    if (game && game.manualHours === 0 && gameSessions.length > 0) {
      let total = 0;
      let before = 0;
      for (const item of gameSessions) {
        const start = item.startedAt.getTime();
        const duration = (item.durationSec ?? 0) * 1000;
        total += duration;
        if (start + duration <= unlock) before += duration;
        else if (start <= unlock) before += unlock - start;
      }
      const fraction = safeRatio(before, total);
      if (fraction !== null) {
        const bucket = byHours[lifeBucket(Math.min(1, Math.max(0, fraction)))];
        bucket.count++;
        bucket.achievementIds.push(achievement.id);
      }
    }

    // En la vida del juego, por calendario (inicio y final fechados al día).
    const owner =
      (achievement.playthroughId ? playthroughsById.get(achievement.playthroughId) : undefined) ??
      (playthroughsByGame.get(achievement.gameId)?.length === 1
        ? playthroughsByGame.get(achievement.gameId)?.[0]
        : undefined);
    if (owner && !owner.endless) {
      const started = firstEventOf(owner, 'started', isDurationPrecision);
      const completed = lastEventOf(owner, 'completed', isDurationPrecision);
      if (started && completed) {
        const span = calendarDaysBetween(
          started.occurredAt,
          completed.occurredAt,
          options.timeZone,
        );
        const done = calendarDaysBetween(
          started.occurredAt,
          achievement.unlockedAt,
          options.timeZone,
        );
        const fraction = safeRatio(done, span);
        if (fraction !== null && fraction >= 0 && fraction <= 1) {
          const bucket = byCalendar[lifeBucket(fraction)];
          bucket.count++;
          bucket.achievementIds.push(achievement.id);
        }
      }
    }
  }

  const histogram = (buckets: DhBucket[]): E1Histogram => ({
    ...sampleOf(sum(buckets.map((bucket) => bucket.count)), E1_MIN_UNLOCKS),
    buckets,
  });
  const session = histogram(inSession);
  const lifeByHours = histogram(byHours);
  const lifeByCalendar = histogram(byCalendar);
  const inLife = lifeByHours.enough
    ? { ...lifeByHours, basis: 'hours' as const }
    : { ...lifeByCalendar, basis: 'calendar' as const };

  let text: DhSentence;
  if (session.enough && inLife.enough)
    text = sentence('Most achievements land {session}, and {life}.', {
      session: SESSION_PHRASES[modalIndex(session.buckets)],
      life: LIFE_PHRASES[modalIndex(inLife.buckets)],
    });
  else if (session.enough)
    text = sentence('Most achievements land {session}.', {
      session: SESSION_PHRASES[modalIndex(session.buckets)],
    });
  else if (inLife.enough)
    text = sentence('Most achievements land {life}.', {
      life: LIFE_PHRASES[modalIndex(inLife.buckets)],
    });
  else
    text = notEnoughSentence(
      session,
      'achievement linked to a session',
      'achievements linked to a session',
    );

  return {
    inSession: { ...session, basis: 'measured' },
    inLife,
    lifeByHours,
    lifeByCalendar,
    unreliable,
    sentence: text,
  };
};

// ── E2 · Logros por hora ───────────────────────────────────────────────────

export const E2_MIN_GAMES = 5;
// Desde qué % del catálogo se considera que «persigues» los logros.
export const E2_HUNTER_SHARE = 0.9;

export interface E2Game {
  gameId: string;
  title: string;
  unlocked: number;
  catalogTotal: number | null;
  catalogShare: number | null;
  hours: number;
  perHour: number | null;
  meanRarity: number | null;
}

export interface E2Result extends DhSample {
  basis: 'registered';
  games: E2Game[];
  // Puntos de la dispersión: juegos con catálogo conocido y horas.
  points: E2Game[];
  hunters: E2Game[];
  overallPerHour: number | null;
  gameIds: string[];
  sentence: DhSentence;
}

export const achievementRate = (
  achievements: readonly DhAchievement[],
  catalogs: readonly DhAchievementCatalog[],
  playthroughs: readonly DhPlaythrough[],
): E2Result => {
  const hours = hoursByGame(playthroughs);
  const catalogByGame = new Map(catalogs.map((catalog) => [catalog.gameId, catalog.total]));
  const byGame = new Map<string, DhAchievement[]>();
  for (const achievement of achievements) {
    const list = byGame.get(achievement.gameId) ?? [];
    list.push(achievement);
    byGame.set(achievement.gameId, list);
  }

  const games: E2Game[] = [];
  for (const [gameId, list] of byGame) {
    const total = catalogByGame.get(gameId);
    const catalogTotal = total !== undefined && total > 0 ? total : null;
    const gameHours = hours.get(gameId)?.totalHours ?? 0;
    const rarities = list
      .map((achievement) => achievement.globalPercent)
      .filter((value): value is number => value !== null);
    games.push({
      gameId,
      title: hours.get(gameId)?.title ?? list[0].gameTitle,
      unlocked: list.length,
      catalogTotal,
      catalogShare: catalogTotal === null ? null : Math.min(1, list.length / catalogTotal),
      hours: gameHours,
      perHour: safeRatio(list.length, gameHours),
      meanRarity: mean(rarities),
    });
  }
  games.sort(
    byDesc<E2Game>(
      (game) => game.unlocked,
      (game) => game.gameId,
    ),
  );
  const points = games.filter((game) => game.catalogShare !== null && game.hours > 0);
  const hunters = points.filter((game) => (game.catalogShare ?? 0) >= E2_HUNTER_SHARE);
  const withHours = games.filter((game) => game.hours > 0);
  const overallPerHour = safeRatio(
    sum(withHours.map((game) => game.unlocked)),
    sum(withHours.map((game) => game.hours)),
  );
  const sample = sampleOf(points.length, E2_MIN_GAMES);

  let text: DhSentence;
  if (!sample.enough)
    text = notEnoughSentence(
      sample,
      'game with achievements and hours',
      'games with achievements and hours',
    );
  else if (hunters.length === 0)
    text = sentence(
      'You average {rate} achievements an hour; no game is past {share} of its list yet.',
      {
        rate: fmtNumber(overallPerHour ?? 0, 1),
        share: fmtPercent(E2_HUNTER_SHARE),
      },
    );
  else
    text = sentence('You chase achievements in {hunters}; on average you get {rate} an hour.', {
      hunters: pluralize(hunters.length, 'game', 'games'),
      rate: fmtNumber(overallPerHour ?? 0, 1),
    });

  return {
    ...sample,
    basis: 'registered',
    games,
    points,
    hunters,
    overallPerHour,
    gameIds: points.map((game) => game.gameId),
    sentence: text,
  };
};

// ── E3 · La hazaña más rara de cada año ────────────────────────────────────

export const E3_MIN_YEARS = 2;

export interface E3Year {
  year: number;
  achievementId: string;
  name: string;
  gameId: string;
  gameTitle: string;
  globalPercent: number;
  unlockedAt: Date;
}

export interface E3Result extends DhSample {
  basis: 'reconstructed';
  years: E3Year[];
  rarest: E3Year | null;
  achievementIds: string[];
  sentence: DhSentence;
}

export const rarestPerYear = (
  achievements: readonly DhAchievement[],
  options: DhOptions = {},
): E3Result => {
  const best = new Map<number, E3Year>();
  for (const achievement of achievements) {
    if (!achievement.dateReliable || achievement.globalPercent === null) continue;
    const year = localParts(achievement.unlockedAt, options.timeZone).year;
    const current = best.get(year);
    const better =
      !current ||
      achievement.globalPercent < current.globalPercent ||
      (achievement.globalPercent === current.globalPercent &&
        achievement.unlockedAt.getTime() < current.unlockedAt.getTime());
    if (better)
      best.set(year, {
        year,
        achievementId: achievement.id,
        name: achievement.name,
        gameId: achievement.gameId,
        gameTitle: achievement.gameTitle,
        globalPercent: achievement.globalPercent,
        unlockedAt: achievement.unlockedAt,
      });
  }
  const years = [...best.values()].sort((a, b) => a.year - b.year);
  const rarest =
    [...years].sort(
      (a, b) =>
        a.globalPercent - b.globalPercent || a.unlockedAt.getTime() - b.unlockedAt.getTime(),
    )[0] ?? null;
  const sample = sampleOf(years.length, E3_MIN_YEARS);
  return {
    ...sample,
    basis: 'reconstructed',
    years,
    rarest,
    achievementIds: years.map((year) => year.achievementId),
    sentence:
      sample.enough && rarest
        ? sentence(
            'Your rarest feat: {name} in {game}, which {percent} of players have, in {year}.',
            {
              name: rarest.name,
              game: rarest.gameTitle,
              percent: `${fmtNumber(rarest.globalPercent, 1)}%`,
              year: String(rarest.year),
            },
          )
        : notEnoughSentence(
            sample,
            'year with rated achievements',
            'years with rated achievements',
          ),
  };
};
