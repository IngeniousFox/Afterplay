// LA FRASE DE ACTIVIDAD, SIN PARPADEOS. Una frase se queda al menos
// PHRASE_MIN_MS; si mientras tanto llegan varios pasos, se salta al último
// (nunca una cola de frases viejas). Puro: se prueba solo.

export const PHRASE_MIN_MS = 600;

export type PhraseState = {
  readonly text: string;
  /** Cuándo empezó a verse. */
  readonly since: number;
  /** Cuenta las frases: la clave de cada una para el fundido. */
  readonly seq: number;
  /** La que se va (se funde mientras entra la nueva). */
  readonly previous: { readonly text: string; readonly seq: number } | null;
};

/**
 * La frase que se ve en `now` si se quiere enseñar `wanted`. Devuelve también
 * cuándo volver a mirar (`wakeAt`) si la nueva aún tiene que esperar.
 */
export function nextPhrase(
  state: PhraseState | null,
  wanted: string,
  now: number,
): { state: PhraseState; wakeAt: number | null } {
  if (!state) return { state: { text: wanted, since: now, seq: 0, previous: null }, wakeAt: null };
  if (state.text === wanted) return { state, wakeAt: null };
  if (now - state.since < PHRASE_MIN_MS) return { state, wakeAt: state.since + PHRASE_MIN_MS };
  return {
    state: {
      text: wanted,
      since: now,
      seq: state.seq + 1,
      previous: { text: state.text, seq: state.seq },
    },
    wakeAt: null,
  };
}
