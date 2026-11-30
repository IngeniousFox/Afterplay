import type { Page } from '@playwright/test';

// EL RITMO DE UN TURNO, MEDIDO DENTRO DE LA PÁGINA. Un bucle de
// requestAnimationFrame apunta en cada fotograma lo que se ve de la última
// respuesta: cuántas letras pintadas, su fase, veredictos, notas, si sigue
// siendo el mismo elemento. Lo usan talk.spec.ts y las capturas del ritmo.

export type RhythmSample = {
  /** ms desde que empezó a medir. */
  t: number;
  /** Letras visibles del texto de la última respuesta. */
  len: number;
  phase: string | null;
  verdicts: number;
  slips: number;
  activity: boolean;
  ended: boolean;
  /** La última respuesta es el mismo elemento que la primera vez que se vio. */
  same: boolean;
  answers: number;
  bubbles: number;
  /** La página estaba a la vista (si no, requestAnimationFrame se para y no hay medida). */
  visible: boolean;
};

type Sampler = { samples: RhythmSample[]; stop: boolean };

export const startRhythm = async (page: Page): Promise<void> => {
  await page.evaluate(() => {
    const store = globalThis as unknown as { __rhythm?: Sampler };
    const sampler: Sampler = { samples: [], stop: false };
    store.__rhythm = sampler;
    let first: Element | null = null;
    const start = performance.now();
    const tick = (now: number): void => {
      const answers = document.querySelectorAll('[data-answer]');
      const answer = answers[answers.length - 1] ?? null;
      if (answer && !first) first = answer;
      sampler.samples.push({
        t: now - start,
        len: answer?.querySelector('[data-answer-text]')?.textContent?.length ?? 0,
        phase: answer?.getAttribute('data-phase') ?? null,
        verdicts: answer?.querySelectorAll('[data-verdict]').length ?? 0,
        slips: answer?.querySelectorAll('[data-note-slip]').length ?? 0,
        activity: Boolean(answer?.querySelector('[data-activity]')),
        ended: Boolean(answer?.querySelector('[data-ended]')),
        same: answer === null || answer === first,
        answers: answers.length,
        bubbles: document.querySelectorAll('[data-user-bubble]').length,
        visible: document.visibilityState === 'visible',
      });
      if (!sampler.stop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
};

export const stopRhythm = (page: Page): Promise<RhythmSample[]> =>
  page.evaluate(() => {
    const sampler = (globalThis as unknown as { __rhythm?: Sampler }).__rhythm;
    if (!sampler) return [];
    sampler.stop = true;
    // Una última lectura del DOM al parar: si los fotogramas se hubieran
    // parado (ventana oculta), la medida no se queda en el último que hubo.
    const answers = document.querySelectorAll('[data-answer]');
    const answer = answers[answers.length - 1] ?? null;
    const lastSample = sampler.samples.at(-1);
    if (lastSample) {
      sampler.samples.push({
        ...lastSample,
        len: answer?.querySelector('[data-answer-text]')?.textContent?.length ?? 0,
        visible: document.visibilityState === 'visible',
      });
    }
    return sampler.samples;
  });

export type RhythmStats = {
  frames: number;
  finalLen: number;
  /** Lo más que creció el texto entre dos fotogramas. */
  maxStep: number;
  /** La pausa más larga sin crecer mientras aún no estaba entero. */
  maxPauseMs: number;
  /** Del primer texto visible al texto entero. */
  writeMs: number;
  /** Del primer fotograma al primer texto. */
  firstTextAt: number;
};

/** Lo que importa de una serie de fotogramas. */
export function rhythmStats(samples: readonly RhythmSample[]): RhythmStats {
  const finalLen = samples.at(-1)?.len ?? 0;
  const first = samples.findIndex((s) => s.len > 0);
  const full = samples.findIndex((s) => s.len >= finalLen && finalLen > 0);
  let maxStep = 0;
  let maxPause = 0;
  let lastChange = first >= 0 ? samples[first]!.t : 0;
  for (let i = Math.max(1, first); i <= full && i < samples.length; i++) {
    const step = samples[i]!.len - samples[i - 1]!.len;
    maxStep = Math.max(maxStep, step);
    if (step !== 0) {
      maxPause = Math.max(maxPause, samples[i]!.t - lastChange);
      lastChange = samples[i]!.t;
    }
  }
  return {
    frames: samples.length,
    finalLen,
    maxStep,
    maxPauseMs: Math.round(maxPause),
    writeMs: first >= 0 && full >= 0 ? Math.round(samples[full]!.t - samples[first]!.t) : 0,
    firstTextAt: first >= 0 ? Math.round(samples[first]!.t) : -1,
  };
}
