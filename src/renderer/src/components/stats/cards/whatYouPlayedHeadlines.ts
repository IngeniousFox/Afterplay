import {
  fillTemplate,
  yearPhrases,
  type DhSentence,
  type DhYearInput,
  type H4Result,
  type Headline,
} from '../../../../../shared/domain/insights/dh';
import type { StatsInsights } from '../../../../../shared/domain/statsInsights';
import type { HeadlineCandidate, HeadlineText } from '../kit/headlineScore';
import {
  manualYearsOf,
  toDhPlaythroughs,
  toDhPurchases,
  toDhSessions,
  type SessionLike,
} from './whatYouPlayedAdapter';

// H4 «LA FRASE DEL AÑO» COMO TITULARES DEL HERO.
//
// `yearPhrases` (insights/dh/yearMetrics) puntúa las ~11 métricas del año
// con una z frente a TUS otros años (`pickHeadlines`), suma un empujón si es
// récord y redacta las más extremas con plantillas. Aquí cada frase se
// convierte en un candidato a titular del kit (`HeadlineCandidate`) y compite
// con los de las tarjetas por los tres huecos del hero.
//
// · Solo con un año elegido y sin dispositivo: la historia no es por PC.
// · «Finished» se descarta: ese hecho ya lo propone `finishesHeadline` (con
//   la misma regla de fechas reales) y saldría dos veces.
// · Puro y sin React; lo registra `useYearPhraseHeadlines`
//   (whatYouPlayedData.ts) desde el hero.
// · Rareza: la puntuación de `pickHeadlines` (≥ 1; |z| ≤ 5 más 0,5 por
//   récord) llevada a 0-1 en la misma escala que `rarityVsHistory`.

export const H4_SKIPPED_KEYS: ReadonlySet<string> = new Set(['finished']);
export const H4_SLOTS = 3;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** 1 → 0,43 · 3 → 0,69 · 5,5 (récord extremo) → 1. */
export const rarityOfScore = (score: number): number => clamp01(0.3 + 0.13 * score);

/**
 * Parte una frase de plantilla en antes / cifra / después: la cifra es el
 * primer `{value}` o `{diff}` de la plantilla («You played **12 games**, …»).
 */
export const headlineTextOf = (phrase: DhSentence): HeadlineText => {
  const match = /\{(value|diff)\}/.exec(phrase.template);
  if (!match) return { before: phrase.text, emphasis: '', after: '' };
  let emphasis = phrase.values[match[1]] ?? '';
  let after = fillTemplate(phrase.template.slice(match.index + match[0].length), phrase.values);
  // «12 games» se lee como una cifra.
  const unit = /^ games\b/.exec(after);
  if (unit) {
    emphasis += unit[0];
    after = after.slice(unit[0].length);
  }
  return {
    before: fillTemplate(phrase.template.slice(0, match.index), phrase.values),
    emphasis,
    after,
  };
};

export const yearPhraseCandidate = (phrase: Headline): HeadlineCandidate => ({
  id: `what-you-played.year-phrase.${phrase.key}`,
  source: 'overview.year-phrase',
  rarity: rarityOfScore(phrase.score),
  text: headlineTextOf(phrase.sentence),
});

/** Los candidatos de H4, sin los que ya propone otra tarjeta. */
export const yearPhraseCandidates = (result: H4Result | null): HeadlineCandidate[] =>
  result && result.enough
    ? result.phrases
        .filter((phrase) => !H4_SKIPPED_KEYS.has(phrase.key))
        .slice(0, H4_SLOTS)
        .map(yearPhraseCandidate)
    : [];

/** H4 de un año a partir del DTO, las partidas de la biblioteca y las sesiones sueltas. */
export const yearPhrasesOf = (
  insights: StatsInsights,
  games: readonly { manualIterations: readonly { iterationId: string; year: number | null }[] }[],
  sessions: readonly SessionLike[],
  year: number,
  /** Overview's figures per year (`officialYears`): the phrases then say its numbers (P2-H7). */
  official?: DhYearInput['official'],
): H4Result =>
  yearPhrases(
    {
      // Las importadas de la 1.x llegan como sesiones `legacy_manual`: aquí
      // solo las tecleadas, o se contarían dos veces.
      playthroughs: toDhPlaythroughs(insights, {
        includeImported: false,
        manualYears: manualYearsOf(games),
      }),
      sessions: toDhSessions(sessions, insights.devices),
      purchases: toDhPurchases(insights),
      ...(official ? { official } : {}),
    },
    year,
  );
