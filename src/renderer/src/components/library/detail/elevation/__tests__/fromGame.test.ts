// QUÉ BLINDA (V14-2): unas horas a mano inválidas de una versión anterior (un
// −10) cuentan como 0 en el edificio de la ficha, como en el resto de sumas.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GameDetail } from '../../../../../../../shared/types';
import { noLightsLine, playthroughsOf } from '../fromGame';
import { recentRows, type RecentSessionInput } from '../recent';

const NOW = new Date(2026, 11, 2, 12).getTime();

const gameWithHand = (manualTotalPlayed: number | null): GameDetail =>
  ({
    stateHistory: [],
    iterations: [
      {
        id: 'it1',
        manualTotalPlayed,
        rating: null,
        currentState: null,
        sessions: [
          {
            id: 's1',
            isManual: true,
            datePrecision: 'day',
            startedAt: new Date(2026, 10, 3),
            endedAt: new Date(2026, 10, 3, 2),
            durationSec: 7200,
            note: null,
          },
        ],
      },
    ],
  }) as unknown as GameDetail;

describe('playthroughsOf: hand hours', () => {
  it('an invalid legacy −10 counts as 0, the manual session still adds its 2 h', () => {
    assert.equal(playthroughsOf(gameWithHand(-10), NOW)[0]!.handHours, 2);
  });

  it('a valid value is added as it is', () => {
    assert.equal(playthroughsOf(gameWithHand(5), NOW)[0]!.handHours, 7);
    assert.equal(playthroughsOf(gameWithHand(null), NOW)[0]!.handHours, 2);
  });
});

// P3-H2: una sesión abierta de otro PC cuenta hasta su última señal en la
// ficha (su edificio, el titular y las últimas sesiones); la de este PC corre.
// P3-H8: una sesión medida de 0 s no se «escribió a mano».
describe('noLightsLine', () => {
  it('a timed session of 0 s is not called written down by hand', () => {
    assert.match(
      noLightsLine([{ isManual: false, datePrecision: 'datetime' }]),
      /^Its timed sessions add up to less than a second/,
    );
  });

  it('sessions written down by hand without a time still say so', () => {
    assert.match(
      noLightsLine([{ isManual: true, datePrecision: 'day' }]),
      /^Its sessions were written down by hand, without a time/,
    );
  });
});

describe('playthroughsOf and recentRows: an open session of another PC', () => {
  const START = new Date(2026, 11, 2, 10);
  type OpenSession = RecentSessionInput & { deviceId: string; lastHeartbeatAt: Date | null };
  const openOn = (deviceId: string, lastHeartbeatAt: Date | null): OpenSession => ({
    id: 'open',
    isManual: false,
    datePrecision: 'datetime',
    startedAt: START,
    endedAt: null,
    durationSec: null,
    note: null,
    deviceId,
    lastHeartbeatAt,
  });
  const gameWith = (session: ReturnType<typeof openOn>): GameDetail =>
    ({
      stateHistory: [],
      iterations: [
        {
          id: 'it1',
          manualTotalPlayed: null,
          rating: null,
          currentState: null,
          sessions: [session],
        },
      ],
    }) as unknown as GameDetail;

  it('counts to its last heartbeat, a week later too', () => {
    const remote = openOn('other', new Date(2026, 11, 2, 10, 30));
    const weekLater = new Date(2026, 11, 9, 12).getTime();
    assert.equal(playthroughsOf(gameWith(remote), weekLater, 'pc')[0]!.sessions[0]!.seconds, 1800);
    const [row] = recentRows([remote], new Map(), undefined, new Map(), {
      thisDeviceId: 'pc',
      now: weekLater,
    });
    assert.equal(row?.seconds, 1800);
    assert.equal(row?.elsewhere, 'other');
  });

  it('this PC own open session keeps counting', () => {
    const own = openOn('pc', null);
    assert.equal(playthroughsOf(gameWith(own), NOW, 'pc')[0]!.sessions[0]!.seconds, 7200);
    const [row] = recentRows([own], new Map(), undefined, new Map(), {
      thisDeviceId: 'pc',
      now: NOW,
    });
    assert.equal(row?.elsewhere, null);
  });
});
