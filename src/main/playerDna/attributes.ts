import {
  PLAYER_DNA_ATTRIBUTES,
  type PlayerDnaAttributeId,
  type PlayerDnaFact,
  type PlayerDnaLevel,
} from '../../shared/playerDna';
import type { PlayerDnaMetrics } from './summary';

// LOS ATRIBUTOS Y EL NIVEL DE LA FICHA: deterministas, sin IA, puros.
//
// Cada atributo es un entero de 0 a 100 calculado de una cifra del resumen, y
// lleva el hecho del que sale para que la UI enseñe la cifra real al lado. Si
// no hay base (el hecho no se emitió), el atributo es null y la UI lo pinta
// como «sin datos», nunca como cero.
//
//   FOCUS      = % de tus horas en tu top 3 de juegos.               (focus.top3_share)
//   FINISHER   = % de los juegos jugados que están terminados.       (library.finish_rate)
//   NIGHT OWL  = 2 × % (redondeado, el que se enseña) de horas medidas que
//                empiezan de 22:00 a 6:00, tope 100.
//                Esa franja es un tercio del día: la mitad de tus horas
//                ahí ya es un búho de manual.                       (time.late_share)
//   EXPLORER   = variedad de géneros: el número efectivo de géneros
//                principales, e^H (H = entropía de Shannon del reparto de
//                horas), escalado de 1 género → 0 a 8 géneros a partes
//                iguales → 100. Un género que se lleva casi todo baja la
//                cifra aunque hayas probado muchos.                 (genre.distinct)
//   PATIENCE   = 50 + 50 × log2(r), con r la mediana de tus horas frente al
//                main story de HowLongToBeat en lo que terminas (redondeada a
//                un decimal, como su hecho). r = 1 → 50, r = 2 → 100,
//                r = 0.5 → 0.                                       (finish.hltb_ratio)
//   LOYALTY    = máx(racha más larga / 30 días × 100, juegos rejugados × 25),
//                tope 100. El hecho es el que manda en esa cifra.   (streak.longest
//                                                                    o library.replayed)
//
// EL NIVEL: una curva logarítmica de las horas totales, como la XP de un RPG
// (subir cuesta cada vez más):
//
//   LV(h)       = 1 + floor(25 × log10(1 + h / 10)), tope 99
//   horas(LV)   = 10 × (10^((LV − 1) / 25) − 1)     (la inversa: dónde empieza)
//
//   0 h → LV 1 · 10 h → LV 8 · 100 h → LV 27 · 1.000 h → LV 51 · 10.000 h → LV 76
//
// La barra de XP va de horas(LV) a horas(LV + 1).

export const MAX_LEVEL = 99;

const clamp = (value: number): number => Math.max(0, Math.min(100, Math.round(value)));

/** Las horas en las que empieza un nivel (la inversa de levelForHours). */
export const hoursForLevel = (level: number): number =>
  level <= 1 ? 0 : 10 * (10 ** ((level - 1) / 25) - 1);

export const levelForHours = (hours: number): number => {
  const safe = Math.max(0, Number.isFinite(hours) ? hours : 0);
  let level = Math.min(MAX_LEVEL, 1 + Math.floor(25 * Math.log10(1 + safe / 10)));
  // Redondeos de coma flotante en la frontera: el nivel nunca empieza por
  // encima de tus horas.
  while (level > 1 && hoursForLevel(level) > safe + 1e-9) level -= 1;
  return level;
};

export const computeLevel = (totalHours: number): PlayerDnaLevel => {
  const level = levelForHours(totalHours);
  const levelStartHours = hoursForLevel(level);
  const nextLevelHours = level >= MAX_LEVEL ? levelStartHours : hoursForLevel(level + 1);
  return {
    level,
    totalHours: Math.round(totalHours * 10) / 10,
    levelStartHours: Math.round(levelStartHours * 10) / 10,
    nextLevelHours: Math.round(nextLevelHours * 10) / 10,
  };
};

/** Número efectivo de géneros: e^H sobre el reparto de horas. 0 si no hay horas. */
export const effectiveGenres = (genreHours: readonly number[]): number => {
  const total = genreHours.reduce((sum, hours) => sum + Math.max(0, hours), 0);
  if (total <= 0) return 0;
  const entropy = genreHours.reduce((sum, hours) => {
    if (hours <= 0) return sum;
    const p = hours / total;
    return sum - p * Math.log(p);
  }, 0);
  return Math.exp(entropy);
};

export type ComputedAttribute = {
  id: PlayerDnaAttributeId;
  score: number | null;
  fact: PlayerDnaFact | null;
};

export const computeAttributes = (
  metrics: PlayerDnaMetrics,
  facts: readonly PlayerDnaFact[],
): ComputedAttribute[] => {
  const byId = new Map(facts.map((fact) => [fact.id, fact]));
  const fact = (id: string): PlayerDnaFact | null => byId.get(id) ?? null;

  const scoreOf = (id: PlayerDnaAttributeId): ComputedAttribute => {
    switch (id) {
      case 'focus':
        return {
          id,
          score: metrics.top3Share === null ? null : clamp(metrics.top3Share),
          fact: fact('focus.top3_share'),
        };
      case 'finisher':
        return {
          id,
          score: metrics.finishRate === null ? null : clamp(metrics.finishRate),
          fact: fact('library.finish_rate'),
        };
      case 'night_owl':
        return {
          id,
          score: metrics.lateShare === null ? null : clamp(Math.round(metrics.lateShare) * 2),
          fact: fact('time.late_share'),
        };
      case 'explorer': {
        const source = fact('genre.distinct');
        if (!source) return { id, score: null, fact: null };
        const effective = effectiveGenres(metrics.genreHours);
        return { id, score: clamp(((effective - 1) / 7) * 100), fact: source };
      }
      case 'patience':
        return {
          id,
          score:
            metrics.hltbRatio === null || metrics.hltbRatio <= 0
              ? null
              : clamp(50 + 50 * Math.log2(metrics.hltbRatio)),
          fact: fact('finish.hltb_ratio'),
        };
      case 'loyalty': {
        const streakScore =
          metrics.longestStreak === null ? null : (metrics.longestStreak / 30) * 100;
        const replayScore = metrics.replayed > 0 ? metrics.replayed * 25 : null;
        if (streakScore === null && replayScore === null) return { id, score: null, fact: null };
        const replayWins =
          replayScore !== null && (streakScore === null || replayScore > streakScore);
        return {
          id,
          score: clamp(Math.max(streakScore ?? 0, replayScore ?? 0)),
          fact: replayWins ? fact('library.replayed') : fact('streak.longest'),
        };
      }
    }
  };

  return PLAYER_DNA_ATTRIBUTES.map((id) => {
    const attribute = scoreOf(id);
    // Sin el hecho que lo respalda no hay atributo (la UI no tendría cifra real).
    return attribute.fact ? attribute : { id, score: null, fact: null };
  });
};

/** Los atributos en líneas para el modelo: `[attr.focus] FOCUS 62/100 — cifra etiqueta`. */
export const renderAttributesForPrompt = (
  attributes: readonly ComputedAttribute[],
  format: (fact: PlayerDnaFact) => string,
): string =>
  attributes
    .filter((attribute) => attribute.score !== null && attribute.fact)
    .map(
      (attribute) =>
        `[attr.${attribute.id}] ${attribute.id.replace('_', ' ').toUpperCase()} ${attribute.score}/100, from [${attribute.fact?.id}] ${attribute.fact ? format(attribute.fact) : ''}`,
    )
    .join('\n');
