import type {
  NotebookCall,
  TalkConversationSummary,
  TalkStarter,
} from '../../../../shared/companion';
import { playDayOf } from '../../../../shared/playDay';
import { formatDayMonthYear, formatTime } from '../../../../shared/format';
import type { TimeFormat } from '../../../../shared/dateTypes';
import type { TextRange } from '../../../../shared/talkSearch';

// LAS PALABRAS Y LAS CUENTAS DE TALK (fase 4; siguen en la orilla): cómo se agrupan
// las charlas por tiempo, qué dice cada caja de la apertura, dónde va un
// separador de día y cómo se trocea un texto con lo que casó en la búsqueda.
// Puro: se prueba solo.

const DAY_MS = 24 * 60 * 60 * 1000;

const startOfDay = (date: Date): number =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();

/** Días naturales entre dos fechas (0 = el mismo día). */
export const daysBetween = (date: Date, now: Date): number =>
  Math.round((startOfDay(now) - startOfDay(date)) / DAY_MS);

const WEEKDAY: Intl.DateTimeFormatOptions = { weekday: 'long' };

/**
 * Un día dicho como lo dice una persona, para ir detrás de un verbo:
 * «today», «yesterday», «on Sunday» (esta semana) u «on 14 October».
 */
export function dayPhrase(date: Date, now: Date = new Date()): string {
  const days = daysBetween(date, now);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `on ${date.toLocaleDateString('en-GB', WEEKDAY)}`;
  const sameYear = date.getFullYear() === now.getFullYear();
  return `on ${date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  })}`;
}

// ── La lista de charlas, por tiempo ─────────────────────────────────────────

export type TalkGroup = { label: string; talks: TalkConversationSummary[] };

/** La etiqueta del grupo de una charla: Today, Yesterday, This week o el mes. */
export function groupLabel(date: Date, now: Date = new Date()): string {
  const days = daysBetween(date, now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return 'This week';
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('en-GB', {
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/** Las charlas (ya de la más reciente a la más vieja) en grupos por tiempo, en orden. */
export function groupTalks(
  talks: readonly TalkConversationSummary[],
  now: Date = new Date(),
): TalkGroup[] {
  const groups: TalkGroup[] = [];
  for (const talk of talks) {
    const label = groupLabel(talk.lastActivityAt, now);
    const last = groups.at(-1);
    if (last && last.label === label) last.talks.push(talk);
    else groups.push({ label, talks: [talk] });
  }
  return groups;
}

/** Los títulos que llevan dos o más charlas (TLK-H17: tres «What should I play next?»). */
export function repeatedTitles(talks: readonly { title: string }[]): Set<string> {
  const seen = new Set<string>();
  const repeated = new Set<string>();
  for (const { title } of talks) {
    if (seen.has(title)) repeated.add(title);
    seen.add(title);
  }
  return repeated;
}

/**
 * Cuándo empezó una charla, para distinguirla de otras con el mismo título:
 * «Started 21:04» hoy; si no, con su día («Started 17 Apr 2024, 21:04»).
 */
export function startedLineOf(createdAt: Date, now: Date, timeFormat: TimeFormat): string {
  const time = formatTime(createdAt, timeFormat);
  return daysBetween(createdAt, now) <= 0
    ? `Started ${time}`
    : `Started ${formatDayMonthYear(createdAt)}, ${time}`;
}

// ── El separador de día dentro de un hilo ───────────────────────────────────

/** «Today», «Yesterday», «Monday» (esta semana) o «14 October»: encima de un mensaje de otro día. */
export function dayMark(date: Date, now: Date = new Date()): string {
  const days = daysBetween(date, now);
  if (days <= 0) return 'Today';
  if (days === 1) return 'Yesterday';
  if (days < 7) return date.toLocaleDateString('en-GB', WEEKDAY);
  const sameYear = date.getFullYear() === now.getFullYear();
  return date.toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
}

/** Si entre dos mensajes cambió el día (va un separador antes del segundo). */
export const newDay = (previous: Date | null, next: Date): boolean =>
  previous !== null && startOfDay(previous) !== startOfDay(next);

// ── Las cajas de la apertura ────────────────────────────────────────────────

/** La etiqueta callada de cada sugerencia: qué tipo de cosa se le pide. */
export const STARTER_TAGS = {
  playing: 'Help with a game',
  finished: 'What next',
  plan: 'Your Plan',
  release: 'Coming up',
  month: 'You',
  discover: 'Something new',
  notebook: 'Its notes',
  wrong: 'A call that went out',
} as const;

export type OpeningBox =
  | {
      key: string;
      kind: 'game';
      gameId: string;
      gameTitle: string;
      /** Lo que se pregunta (va a la caja de escribir). */
      question: string;
      /** Un dato callado, en una línea. */
      fact: string;
      /** Qué tipo de sugerencia es. */
      tag: string;
      /** Un pronóstico que resultó fallado: va grapado a la caja. */
      wrongCall?: NotebookCall;
    }
  | {
      key: string;
      kind: 'notebook';
      question: string;
      fact: string;
      tag: string;
      noteCount: number;
    }
  /** Sin juego de la biblioteca: una pregunta con su dato (si lo hay). */
  | { key: string; kind: 'ask'; question: string; fact: string | null; tag: string };

const entries = (count: number): string => `${count} ${count === 1 ? 'entry' : 'entries'}`;

/** «November», como lo dice el calendario de la persona. */
const monthName = (date: Date): string => date.toLocaleDateString('en-GB', { month: 'long' });

/** Lo que dice cada sugerencia de la apertura, según de dónde sale. */
export function starterBox(starter: TalkStarter, now: Date = new Date()): OpeningBox {
  switch (starter.kind) {
    case 'playing':
      return {
        key: `playing:${starter.gameId}`,
        kind: 'game',
        gameId: starter.gameId,
        gameTitle: starter.gameTitle,
        question: `Stuck in ${starter.gameTitle}? Tell me where.`,
        // Días de juego (de 06:00 a 06:00): lo de anoche a la 01:00 es «today».
        fact: `Played ${dayPhrase(playDayOf(starter.fact.lastPlayedAt), playDayOf(now))}`,
        tag: STARTER_TAGS.playing,
      };
    case 'finished':
      return {
        key: `finished:${starter.gameId}`,
        kind: 'game',
        gameId: starter.gameId,
        gameTitle: starter.gameTitle,
        question: `What should I play after ${starter.gameTitle}?`,
        fact: `Finished ${dayPhrase(starter.fact.finishedAt, now)}`,
        tag: STARTER_TAGS.finished,
      };
    case 'plan':
      return {
        key: 'plan',
        kind: 'ask',
        question: 'Which one from my Plan should go next?',
        fact: `${starter.fact.planCount} ${starter.fact.planCount === 1 ? 'game' : 'games'} in your Plan`,
        tag: STARTER_TAGS.plan,
      };
    case 'release': {
      const when =
        starter.fact.days <= 1 ? 'is out tomorrow' : `is out in ${starter.fact.days} days`;
      const question = `${starter.gameTitle} ${when}. Worth it?`;
      const fact = `Out on ${starter.fact.releaseDate.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' })}`;
      return starter.gameId
        ? {
            key: `release:${starter.gameId}`,
            kind: 'game',
            gameId: starter.gameId,
            gameTitle: starter.gameTitle,
            question,
            fact,
            tag: STARTER_TAGS.release,
          }
        : {
            key: `release:${starter.gameTitle}`,
            kind: 'ask',
            question,
            fact,
            tag: STARTER_TAGS.release,
          };
    }
    case 'month':
      return {
        key: 'month',
        kind: 'ask',
        question: `How was my ${monthName(starter.fact.month)}?`,
        fact: `${starter.fact.sessions} ${starter.fact.sessions === 1 ? 'session' : 'sessions'}`,
        tag: STARTER_TAGS.month,
      };
    case 'discover':
      return {
        key: 'discover',
        kind: 'ask',
        question: "Find me something I don't have.",
        fact: null,
        tag: STARTER_TAGS.discover,
      };
    case 'notebook':
      return {
        key: 'notebook',
        kind: 'notebook',
        question: 'What have you learned about me?',
        fact: entries(starter.fact.noteCount),
        noteCount: starter.fact.noteCount,
        tag: STARTER_TAGS.notebook,
      };
  }
}

/**
 * Las sugerencias de la apertura, en orden: primero los pronósticos fallados
 * de los que aún no se habló (con su juego), luego las de `starters` sin
 * repetir juego.
 */
export function openingBoxes(
  starters: readonly TalkStarter[],
  wrongCalls: readonly NotebookCall[],
  now: Date = new Date(),
): OpeningBox[] {
  const boxes: OpeningBox[] = [];
  const seen = new Set<string>();
  for (const call of wrongCalls) {
    if (!call.gameId || seen.has(call.gameId)) continue;
    seen.add(call.gameId);
    boxes.push({
      key: `wrong:${call.id}`,
      kind: 'game',
      gameId: call.gameId,
      gameTitle: call.gameTitle,
      question: `You were wrong about ${call.gameTitle}. `,
      fact: `It was wrong about ${call.gameTitle}. Tell it why?`,
      tag: STARTER_TAGS.wrong,
      wrongCall: call,
    });
  }
  for (const starter of starters) {
    const gameId = 'gameId' in starter ? starter.gameId : null;
    if (gameId && seen.has(gameId)) continue;
    if (gameId) seen.add(gameId);
    boxes.push(starterBox(starter, now));
  }
  return boxes;
}

// ── Lo que casó en la búsqueda ──────────────────────────────────────────────

export type MarkedPiece = { text: string; hit: boolean };

/** Un texto en trozos, marcando los rangos que casaron (en orden, sin solapes). */
export function markRanges(text: string, ranges: readonly TextRange[]): MarkedPiece[] {
  const pieces: MarkedPiece[] = [];
  let at = 0;
  for (const range of ranges) {
    const start = Math.max(at, Math.min(range.start, text.length));
    const end = Math.max(start, Math.min(range.end, text.length));
    if (start > at) pieces.push({ text: text.slice(at, start), hit: false });
    if (end > start) pieces.push({ text: text.slice(start, end), hit: true });
    at = end;
  }
  if (at < text.length) pieces.push({ text: text.slice(at), hit: false });
  return pieces;
}

/** Los juegos que miró una respuesta, sin repetir, en el orden en que salieron. */
export function lookedGames(
  tools: readonly { games?: readonly { id: string; title: string }[] }[],
): { id: string; title: string }[] {
  const seen = new Set<string>();
  const out: { id: string; title: string }[] = [];
  for (const tool of tools) {
    for (const game of tool.games ?? []) {
      if (seen.has(game.id)) continue;
      seen.add(game.id);
      out.push(game);
    }
  }
  return out;
}

/** Lo que queda por escribir antes del tope: se dice solo cerca de él. */
export function charsLeftLine(length: number, max: number): string | null {
  const left = max - length;
  if (left > 400) return null;
  if (left <= 0) return 'No characters left.';
  return `${left} ${left === 1 ? 'character' : 'characters'} left.`;
}
