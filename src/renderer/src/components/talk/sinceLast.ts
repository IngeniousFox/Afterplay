import { formatDuration, pluralize } from '../../../../shared/format';

// «SINCE LAST TIME» (Talk «la orilla», la apertura): lo que ha pasado en tus
// juegos desde la última charla, en tres o cuatro líneas y sin llamar al
// modelo. Solo datos que el renderer ya tiene: las sesiones cerradas desde
// esa fecha (por juego, con su tiempo), los juegos que terminaste y lo que
// entró en el Plan. Nada que decir, ninguna línea (y la tarjeta no sale).
// Puro: se prueba solo.

/** Un trozo de una línea; `strong` es el título de un juego. */
export type SincePart = { text: string; strong?: boolean };
export type SinceLine = { key: string; parts: SincePart[] };

export type SinceInput = {
  /** La última actividad de la charla más reciente. */
  since: Date;
  sessions: readonly {
    gameId: string;
    gameTitle: string;
    startedAt: Date;
    durationSec: number | null;
  }[];
  /** Los juegos terminados (fecha del cambio de estado y su título). */
  finished: readonly { gameId: string; title: string; at: Date }[];
  /** Los juegos del Plan, con la fecha en que entraron. */
  planned: readonly { id: string; title: string; addedAt: Date }[];
  /** Cuántas líneas como mucho (por defecto 4). */
  max?: number;
};

/** Cuántos juegos con sus sesiones se nombran, como mucho. */
const SESSION_GAMES = 2;

export function sinceLastLines(input: SinceInput): SinceLine[] {
  const from = input.since.getTime();
  const lines: SinceLine[] = [];

  // Las sesiones cerradas desde entonces, por juego, de más a menos tiempo.
  const byGame = new Map<string, { title: string; count: number; seconds: number }>();
  for (const session of input.sessions) {
    if (session.startedAt.getTime() < from) continue;
    if (session.durationSec === null || session.durationSec <= 0) continue;
    const entry = byGame.get(session.gameId) ?? { title: session.gameTitle, count: 0, seconds: 0 };
    entry.count += 1;
    entry.seconds += session.durationSec;
    byGame.set(session.gameId, entry);
  }
  const played = [...byGame.entries()].sort((a, b) => b[1].seconds - a[1].seconds);
  for (const [gameId, entry] of played.slice(0, SESSION_GAMES)) {
    lines.push({
      key: `sessions:${gameId}`,
      parts: [
        { text: `${pluralize(entry.count, 'session')} of ` },
        { text: entry.title, strong: true },
        { text: `, ${formatDuration(entry.seconds)}` },
      ],
    });
  }
  if (played.length > SESSION_GAMES) {
    const rest = played.length - SESSION_GAMES;
    lines.push({
      key: 'sessions:rest',
      parts: [{ text: `And ${pluralize(rest, 'other game')} played` }],
    });
  }

  // Lo que terminaste (cada juego una vez, el más reciente delante).
  const done = new Map<string, string>();
  for (const item of [...input.finished].sort((a, b) => b.at.getTime() - a.at.getTime())) {
    if (item.at.getTime() < from || done.has(item.gameId)) continue;
    done.set(item.gameId, item.title);
  }
  const finished = [...done.values()];
  if (finished.length === 1) {
    lines.push({
      key: 'finished',
      parts: [{ text: 'You finished ' }, { text: finished[0]!, strong: true }],
    });
  } else if (finished.length === 2) {
    lines.push({
      key: 'finished',
      parts: [
        { text: 'You finished ' },
        { text: finished[0]!, strong: true },
        { text: ' and ' },
        { text: finished[1]!, strong: true },
      ],
    });
  } else if (finished.length > 2) {
    lines.push({
      key: 'finished',
      parts: [
        { text: 'You finished ' },
        { text: finished[0]!, strong: true },
        { text: ` and ${pluralize(finished.length - 1, 'more game')}` },
      ],
    });
  }

  // Lo que entró en el Plan.
  const planned = input.planned.filter((game) => game.addedAt.getTime() >= from);
  if (planned.length === 1) {
    lines.push({
      key: 'planned',
      parts: [{ text: planned[0]!.title, strong: true }, { text: ' went on your Plan' }],
    });
  } else if (planned.length > 1) {
    lines.push({
      key: 'planned',
      parts: [{ text: `${pluralize(planned.length, 'game')} went on your Plan` }],
    });
  }

  return lines.slice(0, input.max ?? 4);
}
