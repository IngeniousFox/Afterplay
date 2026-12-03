import { and, isNull } from 'drizzle-orm';
import {
  checkCall,
  normaliseTitle,
  type CallGameFacts,
  type FactEventType,
} from '../../shared/callCheck';
import type { QueryContext } from '../db/v2/queries/common/context';
import { liveGame, liveRow } from '../db/v2/queries/common/alive';
import {
  applyRuleResolution,
  attachCallToGame,
  markCallsFollowedUp,
  mergeRepeatedOpenCalls,
} from '../db/v2/queries/companion';
import { getGameById } from '../db/v2/queries/library';
import { games, notebookCalls } from '../db/v2/schema';

// APLICAR LA REGLA DE LO JUGADO (§15.10.4) en este PC. Solo se llama en
// momentos naturales (al abrir Talk o el cuaderno y antes de un turno), nunca
// en segundo plano ni al arrancar, y nunca con Talk apagado: quien llama lo
// comprueba. Escribir lo mismo dos veces no escribe nada.

const FACT_TYPES = new Set<FactEventType>([
  'started',
  'completed',
  'dropped',
  'on_hold',
  'resting',
]);

/** Lo que la biblioteca sabe de un juego, en la forma que pide la regla. */
export function factsForGame(ctx: QueryContext, gameId: string): CallGameFacts | null {
  const game = getGameById(ctx, gameId);
  if (!game) return null;
  return {
    endless: game.endless,
    playthroughs: game.iterations.map((it) => ({
      extraContent: it.extraContent,
      events: game.stateHistory
        .filter(
          (event) =>
            event.iterationId === it.id &&
            event.datePrecision !== 'unknown' &&
            FACT_TYPES.has(event.type as FactEventType),
        )
        .map((event) => ({ type: event.type as FactEventType, at: event.occurredAt })),
      sessions: it.sessions.map((s) => ({
        startedAt: s.startedAt,
        endedAt: s.endedAt,
        durationSec: s.durationSec,
      })),
    })),
  };
}

type LibraryRef = { id: string; title: string; igdbId: number | null; steamAppId: number | null };

/** El juego de la biblioteca de un pronóstico de título libre, si hay uno y solo uno. */
export function matchCallGame(
  call: { externalId: string | null; gameTitle: string },
  library: readonly LibraryRef[],
): string | null {
  const external = /^(igdb|steam):(\d+)$/.exec(call.externalId ?? '');
  if (external) {
    const value = Number(external[2]);
    const hits = library.filter((game) =>
      external[1] === 'igdb' ? game.igdbId === value : game.steamAppId === value,
    );
    if (hits.length === 1) return hits[0]!.id;
    if (hits.length > 1) return null;
  }
  const title = normaliseTitle(call.gameTitle);
  if (!title) return null;
  const hits = library.filter((game) => normaliseTitle(game.title) === title);
  return hits.length === 1 ? hits[0]!.id : null;
}

export interface CallCheckSummary {
  readonly attached: number;
  /** Pronósticos abiertos repetidos del mismo juego que se quitaron. */
  readonly merged: number;
  readonly resolved: number;
}

/**
 * Engancha lo que se pueda, deja un solo pronóstico abierto por juego y aplica
 * la regla a lo abierto o resuelto por ella.
 */
export function applyCallChecks(ctx: QueryContext, now: Date = ctx.now()): CallCheckSummary {
  return ctx.store.transaction(() => {
    let attached = 0;
    let resolved = 0;
    const loose = ctx.db
      .select()
      .from(notebookCalls)
      .where(and(liveRow.notebook_calls(), isNull(notebookCalls.gameId)))
      .all();
    if (loose.length > 0) {
      const library = ctx.db
        .select({
          id: games.id,
          title: games.title,
          igdbId: games.igdbId,
          steamAppId: games.steamAppId,
        })
        .from(games)
        .where(liveGame())
        .all();
      for (const call of loose) {
        const gameId = matchCallGame(call, library);
        if (gameId) {
          attachCallToGame(ctx, call.id, gameId);
          attached += 1;
        }
      }
    }

    // Ya enganchados (dos del mismo juego pueden haberse apuntado con su título
    // y con su id): un juego, un pronóstico abierto; se queda el más reciente.
    const merged = mergeRepeatedOpenCalls(ctx);

    const rows = ctx.db.select().from(notebookCalls).where(liveRow.notebook_calls()).all();
    const factsCache = new Map<string, CallGameFacts | null>();
    for (const call of rows) {
      if (!call.gameId) continue;
      // Lo resuelto a mano (el modelo o la persona) no lo toca la regla.
      if (call.resolution !== 'open' && call.resolvedBy !== 'rule') continue;
      if (!factsCache.has(call.gameId)) factsCache.set(call.gameId, factsForGame(ctx, call.gameId));
      const facts = factsCache.get(call.gameId) ?? null;
      if (!facts) continue;
      const check = checkCall(call, facts, now);
      if (check.state === 'open') {
        if (call.resolution !== 'open') {
          applyRuleResolution(ctx, call.id, { resolution: 'open' });
          resolved += 1;
        }
        continue;
      }
      const same =
        call.resolution === check.state &&
        call.resolvedAt?.getTime() === check.at.getTime() &&
        call.resolutionText === check.text;
      if (same) continue;
      applyRuleResolution(ctx, call.id, {
        resolution: check.state,
        at: check.at,
        text: check.text,
      });
      resolved += 1;
    }
    return { attached, merged, resolved };
  });
}

/** «Not played since»: abierto y sin jugarse en un año. Se calcula al leer. */
export function notPlayedSince(
  ctx: QueryContext,
  call: { stance: 'will_like' | 'wont_like' | 'unsure'; madeAt: Date; gameId: string | null },
  now: Date,
  cache = new Map<string, CallGameFacts | null>(),
): boolean {
  const facts = call.gameId
    ? (cache.get(call.gameId) ??
      (() => {
        const value = factsForGame(ctx, call.gameId as string);
        cache.set(call.gameId as string, value);
        return value;
      })())
    : null;
  const check = checkCall(call, facts, now);
  return check.state === 'open' && check.notPlayedSince;
}

export interface FollowUp {
  readonly id: string;
  readonly gameId: string | null;
  readonly gameTitle: string;
  readonly statement: string;
  readonly resolutionText: string | null;
}

/** Los fallos que la regla encontró y de los que aún no se ha hablado. */
export function pendingFollowUps(ctx: QueryContext): FollowUp[] {
  return ctx.db
    .select()
    .from(notebookCalls)
    .where(and(liveRow.notebook_calls(), isNull(notebookCalls.followedUpAt)))
    .all()
    .filter((call) => call.resolution === 'wrong' && call.resolvedBy === 'rule')
    .sort((a, b) => (b.resolvedAt?.getTime() ?? 0) - (a.resolvedAt?.getTime() ?? 0))
    .slice(0, 5)
    .map((call) => ({
      id: call.id,
      gameId: call.gameId,
      gameTitle: call.gameTitle,
      statement: call.statement,
      resolutionText: call.resolutionText,
    }));
}

export const markFollowedUp = (ctx: QueryContext, ids: readonly string[], now: Date): void =>
  markCallsFollowedUp(ctx, ids, now);
