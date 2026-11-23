import {
  buildJourneyTimeline,
  type JourneyTimeline,
} from '../../../../../shared/memory/journeyMonths';
import type { RecapWorld } from '../../../../../shared/memory/recapFacts';
import type { QueryContext } from '../common';
import { getMemoryFacts, getRecapContext } from '../loop';

// Los meses del Journey con todo lo que pasó en cada uno (J2/J5/J7), sobre los
// MISMOS hechos que los recaps: así la página de un mes y su recap cuentan lo
// mismo. Solo lectura.
export function getJourneyTimeline(ctx: QueryContext, now: Date = new Date()): JourneyTimeline {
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
  return buildJourneyTimeline(world, now);
}
