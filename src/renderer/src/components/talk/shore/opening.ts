// LO QUE DICE LA APERTURA DE UNA CHARLA VACÍA (Talk «la orilla»): el titular
// y, si hace falta, una línea debajo. Con cajas en el arco, solo la pregunta;
// sin biblioteca, el titular de siempre con su explicación; llegando desde un
// juego, ese juego. Puro: se prueba solo.

export type OpeningMode = 'boxes' | 'empty' | 'game';

export const EMPTY_EXPLANATION =
  'Ask me anything about games: help with the one you are playing, what to play next (yours or not), or how your month went. I look at your library before I answer, and I keep notes on what I learn about you.';

export const GAME_EXPLANATION =
  'Ask whether it is for you, or tell me how it went. I will look at what you played before I answer.';

export function openingWords({
  mode,
  gameTitle,
}: {
  mode: OpeningMode;
  gameTitle: string | null;
}): { heading: string; line: string | null } {
  if (mode === 'game' && gameTitle) {
    return { heading: `Talk about ${gameTitle}`, line: GAME_EXPLANATION };
  }
  if (mode === 'empty' || mode === 'game') {
    return { heading: 'Talk about games', line: EMPTY_EXPLANATION };
  }
  return { heading: 'What shall we talk about?', line: null };
}
