import { and, desc, eq, type SQL } from 'drizzle-orm';
import { sameCallGame, type CallGameKey } from '../../../../../shared/callCheck';
import type { CallResolution, CallStance, NotebookCall } from '../../../../../shared/companion';
import { games, notebookCalls, type NotebookCallRow } from '../../schema';
import { liveGame, liveRow } from '../common/alive';
import type { QueryContext } from '../common/context';
import { getNote } from './notebook';

// Los pronósticos del compañero (AFTERPLAY-2.0.md §7.4 «Compañero»). Cada
// «te va a gustar / no» es una fila que luego se resuelve contra lo jugado.
// Sincroniza (tabla U) y se escribe solo por la puerta.
//
// El juego y la nota reescrita son referencias `keep` (registro): si se
// borran, el pronóstico se queda. Al leer, un juego o una nota que ya no
// están vivos se devuelven como null (el título se guardó con el pronóstico).

/** `igdb:<id>` o `steam:<appid>`: la única forma admitida de clave externa. */
export const EXTERNAL_ID_PATTERN = /^(igdb|steam):[1-9][0-9]{0,11}$/;

function gameAlive(ctx: QueryContext, gameId: string): { id: string; title: string } | null {
  return (
    ctx.db
      .select({ id: games.id, title: games.title })
      .from(games)
      .where(and(eq(games.id, gameId), liveGame()))
      .get() ?? null
  );
}

function toCall(ctx: QueryContext, row: NotebookCallRow): NotebookCall {
  return {
    id: row.id,
    gameId: row.gameId && gameAlive(ctx, row.gameId) ? row.gameId : null,
    gameTitle: row.gameTitle,
    externalId: row.externalId,
    stance: row.stance,
    statement: row.statement,
    madeAt: row.madeAt,
    resolution: row.resolution,
    resolvedAt: row.resolvedAt,
    resolutionText: row.resolutionText,
    rewrittenNoteId:
      row.rewrittenNoteId && getNote(ctx, row.rewrittenNoteId) ? row.rewrittenNoteId : null,
    resolvedBy: row.resolvedBy,
    followedUpAt: row.followedUpAt,
    notPlayedSince: false,
  };
}

export interface ListCallsOptions {
  readonly resolution?: CallResolution;
  readonly gameId?: string;
  /** Sin límite si no se indica. */
  readonly limit?: number;
}

export interface CallsPage {
  readonly calls: NotebookCall[];
  /** Cuántos hay con ese filtro, aunque `calls` venga recortado. */
  readonly total: number;
}

/** Pronósticos vivos, del más reciente al más antiguo (`madeAt`, luego id). */
export function listCalls(ctx: QueryContext, options: ListCallsOptions = {}): CallsPage {
  const conditions: SQL[] = [liveRow.notebook_calls()];
  if (options.resolution) conditions.push(eq(notebookCalls.resolution, options.resolution));
  if (options.gameId) conditions.push(eq(notebookCalls.gameId, options.gameId));
  const rows = ctx.db
    .select()
    .from(notebookCalls)
    .where(and(...conditions))
    .orderBy(desc(notebookCalls.madeAt), desc(notebookCalls.id))
    .all();
  const shown = options.limit === undefined ? rows : rows.slice(0, options.limit);
  return { calls: shown.map((row) => toCall(ctx, row)), total: rows.length };
}

export function getCall(ctx: QueryContext, id: string): NotebookCall | null {
  const row = ctx.db
    .select()
    .from(notebookCalls)
    .where(and(eq(notebookCalls.id, id), liveRow.notebook_calls()))
    .get();
  return row ? toCall(ctx, row) : null;
}

export type RecordCallInput = {
  readonly stance: CallStance;
  readonly statement: string;
  readonly externalId?: string | null;
} & (
  | { readonly gameId: string; readonly title?: undefined }
  | { readonly gameId?: undefined; readonly title: string }
);

export type RecordCallResult =
  | { readonly ok: true; readonly call: NotebookCall }
  | { readonly ok: false; readonly reason: 'game_not_found' };

/** Los pronósticos abiertos de un juego, del más reciente al más antiguo. */
function openCallsOf(ctx: QueryContext, game: CallGameKey): NotebookCallRow[] {
  return ctx.db
    .select()
    .from(notebookCalls)
    .where(and(liveRow.notebook_calls(), eq(notebookCalls.resolution, 'open')))
    .orderBy(desc(notebookCalls.madeAt), desc(notebookCalls.id))
    .all()
    .filter((row) => sameCallGame(row, game));
}

/**
 * Apunta un pronóstico. Con `gameId`, el juego tiene que estar vivo en la
 * biblioteca y su título se copia; sin él, título libre. Nace `open`.
 *
 * Un juego tiene como mucho UN pronóstico abierto: si ya hay uno, no se apunta
 * otro; ese pasa a decir lo nuevo. Con la misma postura sigue contando desde
 * su fecha (es el mismo pronóstico, dicho otra vez); si la postura cambia, es
 * otro pronóstico y cuenta desde ahora. Los ya resueltos no se tocan.
 */
export function recordCall(ctx: QueryContext, input: RecordCallInput): RecordCallResult {
  return ctx.store.transaction(() => {
    let gameId: string | null = null;
    let title: string;
    if (input.gameId !== undefined) {
      const game = gameAlive(ctx, input.gameId);
      if (!game) return { ok: false, reason: 'game_not_found' } as const;
      gameId = game.id;
      title = game.title;
    } else {
      title = input.title;
    }
    const externalId = input.externalId ?? null;
    const [standing] = openCallsOf(ctx, { gameId, externalId, gameTitle: title });
    if (standing) {
      ctx.store.patch('notebook_calls', standing.id, {
        stance: input.stance,
        statement: input.statement,
        ...(standing.stance === input.stance ? {} : { madeAt: ctx.now() }),
        // Lo que ahora se sabe del juego y antes no.
        ...(gameId && !standing.gameId ? { gameId, gameTitle: title } : {}),
        ...(externalId && !standing.externalId ? { externalId } : {}),
      });
      return { ok: true, call: getCall(ctx, standing.id) as NotebookCall } as const;
    }
    const { id } = ctx.store.create('notebook_calls', {
      gameId,
      gameTitle: title,
      ...(input.externalId ? { externalId: input.externalId } : {}),
      stance: input.stance,
      statement: input.statement,
      madeAt: ctx.now(),
      resolution: 'open',
    });
    return { ok: true, call: getCall(ctx, id) as NotebookCall } as const;
  });
}

export interface ResolveCallInput {
  readonly resolution: CallResolution;
  readonly text?: string | null;
  /** La nota reescrita por este pronóstico. Tiene que estar viva. */
  readonly rewrittenNoteId?: string | null;
  /** Quién lo resuelve. Por defecto el modelo (la herramienta resolve_call). */
  readonly by?: 'model' | 'user';
}

export type ResolveCallResult =
  | { readonly ok: true; readonly call: NotebookCall }
  | { readonly ok: false; readonly reason: 'call_not_found' | 'note_not_found' };

/**
 * Resuelve (o reabre, con `open`) un pronóstico. `resolvedAt` es ahora al
 * resolverlo y null al reabrirlo.
 */
export function resolveCall(
  ctx: QueryContext,
  id: string,
  input: ResolveCallInput,
): ResolveCallResult {
  return ctx.store.transaction(() => {
    if (!getCall(ctx, id)) return { ok: false, reason: 'call_not_found' } as const;
    if (input.rewrittenNoteId && !getNote(ctx, input.rewrittenNoteId)) {
      return { ok: false, reason: 'note_not_found' } as const;
    }
    const reopening = input.resolution === 'open';
    ctx.store.patch('notebook_calls', id, {
      resolution: input.resolution,
      resolvedAt: reopening ? null : ctx.now(),
      resolutionText: reopening ? null : (input.text ?? null),
      resolvedBy: reopening ? null : (input.by ?? 'model'),
      ...(input.rewrittenNoteId !== undefined ? { rewrittenNoteId: input.rewrittenNoteId } : {}),
    });
    return { ok: true, call: getCall(ctx, id) as NotebookCall } as const;
  });
}

/**
 * Borra un pronóstico (borrado blando: sincroniza como cualquier borrado). Deja
 * de verse en el cuaderno, en la ficha y en las cuentas de aciertos y fallos.
 * false si no existe o ya estaba borrado.
 */
export function removeCall(ctx: QueryContext, id: string): boolean {
  return ctx.store.transaction(() => {
    if (!getCall(ctx, id)) return false;
    ctx.store.remove('notebook_calls', id);
    return true;
  });
}

// ── Lo que hace la app con lo jugado (§15.10.4) ─────────────────────────────

/** Engancha un pronóstico de título libre a un juego de la biblioteca. */
export function attachCallToGame(ctx: QueryContext, id: string, gameId: string): void {
  if (!getCall(ctx, id) || !gameAlive(ctx, gameId)) return;
  ctx.store.patch('notebook_calls', id, { gameId });
}

/**
 * Deja un solo pronóstico abierto por juego: el más reciente se queda y los
 * demás abiertos del mismo juego se quitan (lápida). Arregla lo apuntado antes
 * de que `recordCall` lo impidiera, y lo que llegue repetido de otro PC. Sin
 * repetidos no escribe nada. Devuelve cuántos quitó.
 */
export function mergeRepeatedOpenCalls(ctx: QueryContext): number {
  return ctx.store.transaction(() => {
    const open = ctx.db
      .select()
      .from(notebookCalls)
      .where(and(liveRow.notebook_calls(), eq(notebookCalls.resolution, 'open')))
      .orderBy(desc(notebookCalls.madeAt), desc(notebookCalls.id))
      .all();
    const kept: NotebookCallRow[] = [];
    let removed = 0;
    for (const call of open) {
      if (kept.some((other) => sameCallGame(other, call))) {
        ctx.store.remove('notebook_calls', call.id);
        removed += 1;
      } else {
        kept.push(call);
      }
    }
    return removed;
  });
}

/**
 * Lo que dice la regla de lo jugado. Sin cambios no escribe nada (la puerta
 * compara antes): aplicarla dos veces, o en dos PCs, no mueve el sync.
 */
export function applyRuleResolution(
  ctx: QueryContext,
  id: string,
  result:
    | { readonly resolution: 'right' | 'wrong'; readonly at: Date; readonly text: string }
    | { readonly resolution: 'open' },
): void {
  ctx.store.patch(
    'notebook_calls',
    id,
    result.resolution === 'open'
      ? { resolution: 'open', resolvedAt: null, resolutionText: null, resolvedBy: null }
      : {
          resolution: result.resolution,
          resolvedAt: result.at,
          resolutionText: result.text,
          resolvedBy: 'rule',
        },
  );
}

/** Ya se habló de estos fallos en una conversación: no se vuelven a preguntar. */
export function markCallsFollowedUp(ctx: QueryContext, ids: readonly string[], at: Date): void {
  ctx.store.transaction(() => {
    for (const id of ids) {
      if (getCall(ctx, id)) ctx.store.patch('notebook_calls', id, { followedUpAt: at });
    }
  });
}
