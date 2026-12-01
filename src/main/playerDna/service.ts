import type { PlayerDnaState } from '../../shared/playerDna';
import { appCtx } from '../db/v2/appDb';
import { getGames, getPlannedGames } from '../db/v2/queries/library';
import { getAllSpendEvents, getAllStateEvents } from '../db/v2/queries/playthroughs';
import { readStatsSessionRows } from '../db/v2/queries/stats';
import { computeAttributes, computeLevel } from './attributes';
import { readPlayerDnaCache, writePlayerDnaCache } from './cache';
import { toPreviousReading } from './cacheFormat';
import { MODEL, PROMPT_VERSION, generatePlayerDnaProfile } from './generate';
import { stalenessOf } from './staleness';
import { MIN_PLAYED_GAMES, buildPlayerDnaSummary, type PlayerDnaSummary } from './summary';
import { safeErrorMessage } from '../lib/safeLog';

// El estado de la sección y la generación bajo demanda. Las lecturas son las
// consultas de Stats que ya existen (solo lectura): la biblioteca, las
// sesiones mínimas, los eventos de estado, el gasto y el Plan (de este, solo
// título, géneros, HLTB, portada y si está fijado: nunca sus notas).

let running: Promise<PlayerDnaState> | null = null;
let lastError: string | null = null;

const currentSummary = (): PlayerDnaSummary => {
  const ctx = appCtx();
  return buildPlayerDnaSummary({
    games: getGames(ctx),
    sessions: readStatsSessionRows(ctx),
    stateEvents: getAllStateEvents(ctx),
    spend: getAllSpendEvents(ctx),
    planned: getPlannedGames(ctx),
  });
};

export const getPlayerDnaState = (): PlayerDnaState => {
  const summary = currentSummary();
  const cached = readPlayerDnaCache();
  const staleReason = cached ? stalenessOf(cached, summary.fingerprint, PROMPT_VERSION) : null;
  return {
    profile: cached?.profile ?? null,
    generatedAt: cached?.generatedAt ?? null,
    previous: cached?.previous ?? null,
    stale: staleReason !== null,
    staleReason,
    enoughData: summary.playedGames >= MIN_PLAYED_GAMES,
    running: running !== null,
    lastError,
  };
};

// Una sola generación a la vez: un doble clic (o dos ventanas) esperan a la
// misma llamada en vez de pagar dos.
export const generatePlayerDna = (): Promise<PlayerDnaState> => {
  if (running) return running;
  const run = async (): Promise<void> => {
    lastError = null;
    try {
      const summary = currentSummary();
      if (summary.playedGames < MIN_PLAYED_GAMES) {
        throw new Error('Play a few more games before reading your DNA.');
      }
      const profile = await generatePlayerDnaProfile(summary.facts, {
        details: summary.details,
        signature: summary.signature,
        nemesis: summary.nemesis,
        soulmate: summary.soulmate,
        planCandidates: summary.planCandidates,
        attributes: computeAttributes(summary.metrics, summary.facts),
        level: computeLevel(summary.metrics.totalHours),
      });
      // La lectura que se sustituye pasa a ser la «anterior» (since last reading).
      const replaced = readPlayerDnaCache();
      writePlayerDnaCache({
        generatedAt: new Date(),
        model: MODEL,
        promptVersion: PROMPT_VERSION,
        fingerprint: summary.fingerprint,
        profile,
        previous: replaced ? toPreviousReading(replaced) : null,
      });
    } catch (error) {
      lastError = safeErrorMessage(error);
      console.warn(`[playerDna] no se pudo generar el perfil: ${lastError}`);
    }
  };
  // El .then corre siempre después de esta asignación (es asíncrono), así que
  // `running` vuelve a null aunque el fallo haya sido inmediato.
  running = run().then(() => {
    running = null;
    return getPlayerDnaState();
  });
  return running;
};
