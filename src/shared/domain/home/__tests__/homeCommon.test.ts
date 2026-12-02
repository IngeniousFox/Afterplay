import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { footerOf, measuredSeconds, type HomeSession } from '../homeCommon';
import { openSessionEndMs } from '../../../liveSession';

// P3-H2 EN HOME: una sesión abierta de otro PC que se apagó sin cerrarla
// sumaba horas con el reloj de este PC («Last two weeks: 146h 1m» seis días
// después). Cuenta hasta su última señal; la de este PC sigue corriendo.

const at = (y: number, m: number, d: number, h: number, min = 0): number =>
  new Date(y, m - 1, d, h, min).getTime();

const open = (extra: Partial<HomeSession> = {}): HomeSession => ({
  gameId: 'elsewhere',
  startedAt: at(2026, 12, 10, 10),
  endedAt: null,
  durationSec: null,
  manual: false,
  note: null,
  ...extra,
});

describe('an open session in Home', () => {
  it('of another PC counts up to its last signal and stops there', () => {
    const lastSeen = at(2026, 12, 10, 10, 20);
    const session = open({
      openUntil: openSessionEndMs(
        {
          startedAt: new Date(at(2026, 12, 10, 10)),
          lastHeartbeatAt: new Date(lastSeen),
          deviceId: 'other',
        },
        'pc',
        at(2026, 12, 16, 12),
      ),
    });
    assert.equal(measuredSeconds(session, at(2026, 12, 10, 12)), 20 * 60);
    assert.equal(measuredSeconds(session, at(2026, 12, 16, 12)), 20 * 60);
    const footer = footerOf([session], [], at(2026, 12, 16, 12));
    assert.deepEqual(footer.twoWeeks, { seconds: 20 * 60, games: 1 });
  });

  it('of another PC that never beat adds nothing to the last two weeks', () => {
    const session = open({ openUntil: at(2026, 12, 10, 10) });
    assert.equal(footerOf([session], [], at(2026, 12, 16, 12)).twoWeeks, null);
  });

  it('of this PC keeps counting until now', () => {
    assert.equal(measuredSeconds(open(), at(2026, 12, 10, 12)), 2 * 3600);
  });
});
