import type { Chapter, ChapterScope } from '../../shared/memory/chapters';
import {
  buildChapter,
  listClosedPeriodsWithActivity,
  scopeKeyOf,
} from '../../shared/memory/chapters';
import type { Moment } from '../../shared/memory/moments';
import { deriveMoments } from '../../shared/memory/moments';
import {
  buildMonthFacts,
  buildYearFacts,
  computeMonthMetrics,
  listQuietMonths,
  refreshRecapFigures,
  type MonthMetrics,
  type RecapFiguresRefresh,
  type RecapWorld,
} from '../../shared/memory/recapFacts';
import { isRecapV6 } from '../../shared/memory/payload';
import { appCtx } from '../db/v2/appDb';
import {
  getLatestMemories,
  getMemoryFacts,
  getRecapContext,
  scopeFromKey,
  type LatestMemory,
  type MemoryFacts,
} from '../db/v2/queries/loop';
import { CURRENT_FAMILY_MODELS, PROMPT_VERSION } from './generate';
import { chapterHash, legacyChapterHash } from './hash';
import { quietHash, type QuietScope } from './quiet';

// El estado del sistema de recaps: qué periodos cerrados con actividad están
// al día, cuáles no tienen recap, cuáles quedaron desactualizados y cuáles se
// pueden reescribir con el formato nuevo. Es la única pieza que compara hechos
// contra prosa — la detección automática, el backfill de Ajustes y la vista de
// reescritura preguntan aquí.

// Foto completa de los hechos + momentos derivados + el contexto v6 (fichas
// de juego y compras), cargada UNA vez y compartida por todo lo que haga falta
// calcular con ella: derivar momentos y métricas recorre la historia completa.
export type FactsSnapshot = {
  facts: MemoryFacts;
  moments: Moment[];
  world: RecapWorld;
  metrics: Map<number, MonthMetrics>;
};

export const loadFactsSnapshot = async (): Promise<FactsSnapshot> => {
  const ctx = appCtx();
  const facts = getMemoryFacts(ctx);
  const context = getRecapContext(ctx);
  const world: RecapWorld = {
    sessions: facts.sessions,
    events: facts.events,
    titlesByGame: facts.titlesByGame,
    manualBlocks: facts.manualBlocks,
    unlocks: facts.unlocks,
    games: context.games,
    purchases: context.purchases,
  };
  return {
    facts,
    moments: deriveMoments(facts.sessions, facts.manualHoursByGame),
    world,
    metrics: computeMonthMetrics(world),
  };
};

// El capítulo de un periodo sobre una foto ya cargada. Null = sin historia
// (no debería pasar para periodos listados con actividad, pero los datos
// pueden cambiar entre foto y foto — quien llama lo trata como "nada que
// hacer", nunca como error).
export const chapterFor = (
  snapshot: FactsSnapshot,
  scope: ChapterScope,
  now: Date,
): Chapter | null =>
  buildChapter(
    scope,
    snapshot.facts.sessions,
    snapshot.facts.events,
    snapshot.facts.titlesByGame,
    snapshot.moments,
    now,
    snapshot.facts.manualBlocks,
    snapshot.facts.unlocks,
  );

export type { QuietScope } from './quiet';

/**
 * A stored month or year recap's figures recomputed today (`refreshRecapFigures`),
 * or null when it paints none (v5, quiet lines) or its period has no chapter.
 */
export const recapFiguresNow = (
  snapshot: FactsSnapshot,
  memory: Pick<LatestMemory, 'scopeType' | 'scopeKey' | 'payload'>,
  now: Date,
): RecapFiguresRefresh | null => {
  const payload = memory.payload;
  if (!isRecapV6(payload) || payload.kind === 'quiet') return null;
  const awards = payload.kind === 'year' ? payload.awards : [];
  if (payload.numbers.length === 0 && awards.length === 0) return null;
  const scope = scopeFromKey(memory.scopeType, memory.scopeKey);
  if (!scope) return null;
  const chapter = chapterFor(snapshot, scope, now);
  if (!chapter) return null;
  const sheet =
    payload.kind === 'year'
      ? buildYearFacts(chapter, snapshot.world, snapshot.metrics)
      : buildMonthFacts(chapter, snapshot.world, snapshot.metrics);
  return refreshRecapFigures({ numbers: payload.numbers, awards }, sheet);
};

/** The stored recaps with the figures painted next to them as of today. */
export const withLiveRecapFigures = <
  M extends Pick<LatestMemory, 'scopeType' | 'scopeKey' | 'payload'>,
>(
  snapshot: FactsSnapshot,
  memories: readonly M[],
  now: Date,
): M[] =>
  memories.map((memory) => {
    const live = recapFiguresNow(snapshot, memory, now);
    if (!live) return memory;
    const payload = memory.payload;
    if (!isRecapV6(payload) || payload.kind === 'quiet') return memory;
    return {
      ...memory,
      payload:
        payload.kind === 'year'
          ? { ...payload, numbers: live.numbers, awards: live.awards }
          : { ...payload, numbers: live.numbers },
    };
  });

export type MemoriesOverview = {
  // Periodos cerrados con actividad sin recap, ascendentes.
  missing: ChapterScope[];
  // Los hechos cambiaron desde que se escribió (§7.2, el sourceHash no casa):
  // el recap ya no cuenta la verdad. Regenerar es manual.
  stale: ChapterScope[];
  // Hechos al día pero escrito con un prompt anterior (los v5) o con un
  // modelo de otra familia: no está roto, se PUEDE reescribir con el formato
  // nuevo. Nunca se reescribe solo.
  upgradable: ChapterScope[];
  current: number;
  quietMissing: QuietScope[];
  quietStale: QuietScope[];
  quietCurrent: number;
};

export const computeMemoriesOverview = async (
  now: Date = new Date(),
): Promise<{ overview: MemoriesOverview; snapshot: FactsSnapshot }> => {
  const snapshot = await loadFactsSnapshot();
  const stored = getLatestMemories(appCtx());

  const byScope = new Map<string, LatestMemory>(
    stored.map((memory) => [`${memory.scopeType}:${memory.scopeKey}`, memory]),
  );

  const { months, years } = listClosedPeriodsWithActivity(
    snapshot.facts.sessions,
    snapshot.facts.events,
    now,
    snapshot.facts.manualBlocks,
  );

  const missing: ChapterScope[] = [];
  const stale: ChapterScope[] = [];
  const upgradable: ChapterScope[] = [];
  let current = 0;

  for (const scope of [...months, ...years]) {
    const existing = byScope.get(`${scope.type}:${scopeKeyOf(scope)}`);
    // Una línea de mes tranquilo en un mes que ahora sí tiene capítulo no es
    // su recap: el mes está pendiente de su historia completa.
    if (!existing || existing.payload.kind === 'quiet') {
      missing.push(scope);
      continue;
    }
    const chapter = chapterFor(snapshot, scope, now);
    // Sin capítulo ya no hay hechos que narrar (se borró la actividad): el
    // recap guardado queda como recuerdo y no se cuenta en ningún cubo.
    if (!chapter) continue;
    // Vale CUALQUIERA de las dos firmas: la actual o la anterior a que las
    // decisiones fueran hechos (ver legacyChapterHash). Sin esto, aquel
    // cambio habría marcado obsoletos de golpe todos los recaps ya escritos.
    // Los hechos NUEVOS del prompt v6 (fichas de juego, compras, contexto)
    // NO entran en la firma a propósito: sumarlos habría marcado los 119
    // recaps v5 como obsoletos de la noche a la mañana.
    const sealed =
      chapterHash(chapter) === existing.sourceHash ||
      legacyChapterHash(chapter) === existing.sourceHash;
    // The signature does not carry money: a recap whose painted «spent» moved
    // (the per-currency, in-game-included figure of 516b72f7, a corrected
    // purchase) is out of date too. Only marked: it is rewritten from
    // Settings, never on its own (it costs money).
    const figuresMoved =
      sealed && (recapFiguresNow(snapshot, existing, now)?.moneyChanged.length ?? 0) > 0;
    if (!sealed || figuresMoved) {
      stale.push(scope);
    } else if (
      existing.promptVersion === PROMPT_VERSION &&
      // Vale el modelo actual y los anteriores de su misma familia (ver
      // CURRENT_FAMILY_MODELS): subir de versión no desactualiza lo escrito.
      CURRENT_FAMILY_MODELS.includes(existing.model)
    ) {
      current++;
    } else {
      upgradable.push(scope);
    }
  }

  const narratable = new Set(months.map((scope) => scopeKeyOf(scope)));
  const quietMissing: QuietScope[] = [];
  const quietStale: QuietScope[] = [];
  let quietCurrent = 0;
  for (const entry of listQuietMonths(snapshot.world, narratable, now)) {
    const scope: QuietScope = { type: 'quiet', year: entry.year, month: entry.month };
    const existing = byScope.get(`month:${entry.key}`);
    if (!existing) {
      quietMissing.push(scope);
    } else if (existing.payload.kind !== 'quiet') {
      // Un recap de mes completo de cuando el mes sí tenía capítulo: se queda
      // como recuerdo, no se pisa con una línea.
      continue;
    } else if (existing.sourceHash === quietHash(snapshot.world, scope)) {
      quietCurrent++;
    } else {
      quietStale.push(scope);
    }
  }

  return {
    overview: { missing, stale, upgradable, current, quietMissing, quietStale, quietCurrent },
    snapshot,
  };
};
