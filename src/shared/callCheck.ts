// LOS PRONÓSTICOS, CONTRASTADOS CON LO JUGADO (AFTERPLAY-2.0.md §15.10.4).
//
// Una función pura: dado un pronóstico y lo que la biblioteca sabe de ese
// juego, dice si acertó, falló o sigue abierto, con la fecha del hecho que lo
// decide y una frase llana. Sin red, sin modelo, sin «ahora» salvo para los
// plazos: dos PCs con los mismos datos llegan a lo mismo (salvo zona horaria,
// que decide qué es «una tarde»). Las reglas viven en CALL_RULES.

export const CALL_RULES = {
  /** Juego sin final: tardes distintas jugadas después del pronóstico para darlo por bueno. */
  endlessEvenings: 8,
  /** «Lo empezó y lo dejó»: días sin tocarlo desde lo último que hizo con él… */
  leftAfterDays: 60,
  /** …habiendo jugado menos de estas horas desde el pronóstico. */
  leftUnderHours: 3,
  /** Sin jugarlo en este tiempo, sigue abierto pero se lee «Not played since». */
  staleAfterDays: 365,
} as const;

const DAY_MS = 24 * 60 * 60 * 1000;

export type CallStanceKey = 'will_like' | 'wont_like' | 'unsure';
export type FactEventType = 'started' | 'completed' | 'dropped' | 'on_hold' | 'resting';

export interface CallPlaythroughFacts {
  /** Solo contenido añadido (DLC, expansión): no cuenta para el juego base. */
  readonly extraContent: boolean;
  /** Eventos de estado con fecha conocida (los de fecha desconocida no se pasan). */
  readonly events: readonly { readonly type: FactEventType; readonly at: Date }[];
  readonly sessions: readonly {
    readonly startedAt: Date;
    readonly endedAt: Date | null;
    readonly durationSec: number | null;
  }[];
}

export interface CallGameFacts {
  readonly endless: boolean;
  readonly playthroughs: readonly CallPlaythroughFacts[];
}

export type CallCheckReason = 'finished' | 'evenings' | 'dropped' | 'set_down' | 'left';

export type CallCheck =
  | {
      readonly state: 'right' | 'wrong';
      readonly reason: CallCheckReason;
      /** El hecho que lo decide: es la fecha de resolución (igual en todos los PCs). */
      readonly at: Date;
      readonly text: string;
    }
  | {
      readonly state: 'open';
      /** Un año sin jugarlo: abierto, fuera de la cuenta de aciertos y fallos. */
      readonly notPlayedSince: boolean;
    };

const NUMBER_WORDS = [
  'no',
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
const count = (n: number, one: string, many: string): string =>
  `${n <= 10 ? NUMBER_WORDS[n] : String(n)} ${n === 1 ? one : many}`;

/** «2 h 10 m», «45 m», «under a minute». */
export function playedTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return 'under a minute';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} m`;
  return m === 0 ? `${h} h` : `${h} h ${m} m`;
}

const dayKey = (date: Date): string =>
  `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

interface Candidate {
  readonly reason: CallCheckReason;
  readonly at: Date;
  readonly text: string;
  readonly positive: boolean;
}

/**
 * El estado de un pronóstico según lo jugado DESPUÉS de hacerlo. No mira si
 * ya está resuelto a mano: eso lo decide quien aplica (`applyCallChecks`).
 */
export function checkCall(
  call: { readonly stance: CallStanceKey; readonly madeAt: Date },
  facts: CallGameFacts | null,
  now: Date,
): CallCheck {
  const made = call.madeAt.getTime();
  const base = (facts?.playthroughs ?? []).filter((pt) => !pt.extraContent);
  const candidates: Candidate[] = [];
  let playedSince = false;

  // Tardes jugadas después del pronóstico, en todos los playthroughs del juego base.
  const sessionsAfter = base
    .flatMap((pt) => pt.sessions)
    .filter((s) => s.startedAt.getTime() >= made)
    .sort((a, b) => a.startedAt.getTime() - b.startedAt.getTime());
  const evenings: Date[] = [];
  const seenDays = new Set<string>();
  for (const session of sessionsAfter) {
    const key = dayKey(session.startedAt);
    if (seenDays.has(key)) continue;
    seenDays.add(key);
    evenings.push(session.startedAt);
  }
  if (sessionsAfter.length > 0) playedSince = true;

  const eveningsBefore = (at: number): number =>
    evenings.filter((day) => day.getTime() <= at).length;

  if (facts?.endless) {
    const nth = evenings[CALL_RULES.endlessEvenings - 1];
    if (nth) {
      candidates.push({
        reason: 'evenings',
        at: nth,
        text: `You played it on ${count(CALL_RULES.endlessEvenings, 'evening', 'evenings')} since.`,
        positive: true,
      });
    }
  }

  for (const pt of base) {
    const events = [...pt.events].sort((a, b) => a.at.getTime() - b.at.getTime());
    const before = events.filter((e) => e.at.getTime() < made);
    const after = events.filter((e) => e.at.getTime() >= made);
    if (after.length > 0) playedSince = true;
    const stateAtCall = before[before.length - 1]?.type ?? null;
    const openAtCall = stateAtCall === 'started' || stateAtCall === 'resting';
    const firstSessionAfter = pt.sessions.find((s) => s.startedAt.getTime() >= made);
    const begunAfter =
      after.some((e) => e.type === 'started') ||
      (before.length === 0 && firstSessionAfter !== undefined);
    const secondsAfter = pt.sessions
      .filter((s) => s.startedAt.getTime() >= made)
      .reduce((sum, s) => sum + (s.durationSec ?? 0), 0);

    const completed = !facts?.endless ? after.find((e) => e.type === 'completed') : undefined;
    if (completed) {
      const n = eveningsBefore(completed.at.getTime());
      candidates.push({
        reason: 'finished',
        at: completed.at,
        text: n > 0 ? `You finished it in ${count(n, 'evening', 'evenings')}.` : 'You finished it.',
        positive: true,
      });
    }

    if (openAtCall || begunAfter) {
      const stop = after.find((e) => e.type === 'dropped' || e.type === 'on_hold');
      if (stop) {
        const played = pt.sessions
          .filter(
            (s) => s.startedAt.getTime() >= made && s.startedAt.getTime() <= stop.at.getTime(),
          )
          .reduce((sum, s) => sum + (s.durationSec ?? 0), 0);
        const verb = stop.type === 'dropped' ? 'dropped' : 'set it down';
        candidates.push({
          reason: stop.type === 'dropped' ? 'dropped' : 'set_down',
          at: stop.at,
          text:
            played > 0
              ? `You ${verb === 'dropped' ? 'dropped it' : verb} after ${playedTime(played)}.`
              : `You ${verb === 'dropped' ? 'dropped it' : verb}.`,
          positive: false,
        });
      }
    }

    if (
      begunAfter &&
      !completed &&
      !after.some((e) => e.type === 'dropped' || e.type === 'on_hold')
    ) {
      const activity = [
        ...after.map((e) => e.at.getTime()),
        ...pt.sessions
          .filter((s) => s.startedAt.getTime() >= made)
          .map((s) => (s.endedAt ?? s.startedAt).getTime()),
      ];
      const last = Math.max(...activity);
      const deadline = last + CALL_RULES.leftAfterDays * DAY_MS;
      if (
        Number.isFinite(last) &&
        secondsAfter < CALL_RULES.leftUnderHours * 3600 &&
        now.getTime() >= deadline
      ) {
        candidates.push({
          reason: 'left',
          at: new Date(deadline),
          text:
            secondsAfter > 0
              ? `You started it and left it after ${playedTime(secondsAfter)}.`
              : 'You started it and left it untouched.',
          positive: false,
        });
      }
    }
  }

  // Lo que pasó primero decide; con empate, lo bueno antes (orden fijo).
  candidates.sort(
    (a, b) => a.at.getTime() - b.at.getTime() || Number(b.positive) - Number(a.positive),
  );
  const decisive = candidates[0];
  if (decisive && call.stance !== 'unsure') {
    const right = call.stance === 'will_like' ? decisive.positive : !decisive.positive;
    return {
      state: right ? 'right' : 'wrong',
      reason: decisive.reason,
      at: decisive.at,
      text: decisive.text,
    };
  }
  return {
    state: 'open',
    notPlayedSince: !playedSince && now.getTime() - made >= CALL_RULES.staleAfterDays * DAY_MS,
  };
}

/** Un título comparable: minúsculas, sin acentos, sin signos y con espacios simples. */
export function normaliseTitle(title: string): string {
  return title
    .replace(/[™®©]/g, '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
