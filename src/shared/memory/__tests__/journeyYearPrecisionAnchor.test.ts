import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildJourneyTimeline } from '../journeyMonths';
import type { RecapWorld } from '../recapFacts';
import { manualHoursAnchor } from '../../playthroughState';

// V14-2 bis: de dónde sale un mes de julio en el Journey sin nada en julio.
//
// `manualHoursAnchor` cuelga las horas escritas a mano del `occurredAt` CRUDO
// del fin (o del inicio) del playthrough, sin mirar su `datePrecision`. Y el
// selector de fecha conserva el día elegido antes al cambiar la precisión a
// Year (DateWithPrecisionPicker: `onChange({ ...value, precision })`, y
// precisionDate.ts lo dice: «cambiar de Day a Year conserva el día de
// antes»), y el guardado escribe `parseIsoDate(isoDate)` tal cual. Así un
// «Beaten · 2026» queda guardado el 14 de julio, la ficha lo pinta solo como
// «2026» (sin día), y sus horas a mano caen en el mes de julio del Journey.
//
// Esto fija el comportamiento ACTUAL (la causa), no el deseado: si se decide
// que una fecha de solo año no coloque horas en un mes, este test cambia.

describe('V14-2 bis: un fin con precisión de año guardado en un día de julio', () => {
  it('lleva las horas a mano a julio aunque ningún evento se vea en julio', () => {
    const yearOnlyEnd = {
      gameId: 'witch',
      type: 'completed' as const,
      // Elegido el 14 de julio con precisión Day y cambiado después a Year.
      occurredAt: new Date(2026, 6, 14),
      datePrecision: 'year' as const,
    };
    const anchor = manualHoursAnchor([yearOnlyEnd], undefined, undefined, 'datePrecision');
    assert.equal(anchor?.getMonth(), 6);

    const world: RecapWorld = {
      sessions: [],
      events: [yearOnlyEnd],
      titlesByGame: new Map([['witch', 'Celeste Witch']]),
      manualBlocks: [{ gameId: 'witch', hours: 5, anchor }],
      unlocks: [],
      games: new Map(),
      purchases: [],
    };
    const timeline = buildJourneyTimeline(world, new Date(2026, 11, 2, 12));
    const july = timeline.months.find((month) => month.key === '2026-07');
    assert.ok(july, 'July exists only because of the year-precision date');
    assert.equal(july.hours, 5);
    assert.deepEqual(
      july.games.map((game) => [game.title, game.hours]),
      [['Celeste Witch', 5]],
    );
    // El único evento del mes es el de precisión de año: no dice día.
    assert.deepEqual(
      july.events.map((event) => event.precision),
      ['year'],
    );
  });
});
