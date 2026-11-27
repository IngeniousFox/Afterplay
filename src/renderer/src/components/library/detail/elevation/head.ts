import { dateByPrecision, listAnd, type Precision } from './words';

// LA CABECERA EN FRASES (B1): dónde está el juego, en fósforo («Playing since
// 15 October.»), y qué es («Racing and Simulator, by Some Studio, 2026.»): una
// frase, no una fila de chips. Puras.

export type StandingEvent = {
  type: 'started' | 'completed' | 'dropped' | 'on_hold' | 'resting' | 'plan_to_play';
  at: number;
  precision: Precision;
};

export type StandingInput = {
  now: number;
  planned: boolean;
  /** El estado de ahora (el del último playthrough), o null si nunca se jugó. */
  state: StandingEvent['type'] | null;
  /** El log de estados de la ficha, en orden. */
  events: readonly StandingEvent[];
  /** La primera sesión con hora, por si el juego empezó a jugarse sin evento. */
  firstSessionAt: number | null;
  /** Desde cuándo está en el Plan. */
  plannedAt: number | null;
  /** Sin salir todavía. */
  unreleased: boolean;
};

/** El último evento real (sin `plan_to_play`) de un tipo dado. */
const lastOf = (
  events: readonly StandingEvent[],
  types: readonly StandingEvent['type'][],
): StandingEvent | null => {
  let found: StandingEvent | null = null;
  for (const event of events) if (types.includes(event.type)) found = event;
  return found;
};

const dateOf = (event: StandingEvent | null, now: number): string | null =>
  event ? dateByPrecision(event.at, event.precision, now) : null;

/** «Playing since 15 October.», «Finished on 30 July.», «On your Plan, not out yet.» */
export const standingLine = (input: StandingInput): string => {
  const { now } = input;
  if (input.planned) {
    if (input.unreleased) return 'On your Plan, not out yet.';
    const since = input.plannedAt === null ? null : dateByPrecision(input.plannedAt, 'day', now);
    return since ? `On your Plan since ${since}.` : 'On your Plan.';
  }
  switch (input.state) {
    case 'completed': {
      const said = dateOf(lastOf(input.events, ['completed']), now);
      return said ? `Finished ${onOrIn(said)}.` : 'Finished.';
    }
    case 'dropped': {
      const said = dateOf(lastOf(input.events, ['dropped']), now);
      return said ? `Put down ${onOrIn(said)}.` : 'Put down.';
    }
    case 'on_hold':
    case 'resting': {
      const said = dateOf(lastOf(input.events, ['on_hold', 'resting']), now);
      return said ? `Resting since ${said}.` : 'Resting.';
    }
    case 'started': {
      const started = lastOf(input.events, ['started']);
      const said =
        dateOf(started, now) ??
        (input.firstSessionAt === null ? null : dateByPrecision(input.firstSessionAt, 'day', now));
      return said ? `Playing since ${said}.` : 'Playing.';
    }
    default:
      return input.firstSessionAt === null
        ? 'Not started yet.'
        : `Playing since ${dateByPrecision(input.firstSessionAt, 'day', now)}.`;
  }
};

// «on 15 October», pero «in October 2021» o «in 2021» cuando solo se sabe eso.
const onOrIn = (said: string): string => (/^\d{1,2} /.test(said) ? `on ${said}` : `in ${said}`);

export type AboutInput = {
  genres: readonly string[] | null;
  developer: string | null;
  releaseYear: number | null;
};

/** «Racing and Simulator, by Some Studio, 2026.»; null si no se sabe nada. */
export const aboutLine = ({ genres, developer, releaseYear }: AboutInput): string | null => {
  const kinds = (genres ?? []).slice(0, 2);
  if (kinds.length === 0 && !developer && !releaseYear) return null;
  const parts = [kinds.length ? listAnd(kinds) : 'A game'];
  if (developer) parts.push(`by ${developer}`);
  if (releaseYear) parts.push(String(releaseYear));
  return `${parts.join(', ')}.`;
};
