import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { inFilter, LIBRARY_FILTERS } from '../lib/libraryFilters';
import { liveInfoOf, remoteOpenOnWeb } from '../lib/liveSession';

// Dos hallazgos de la segunda pasada de sync (§27) en la web: una sesión de un
// PC que calla se dice como en el escritorio (SYN-H10), y On Hold y Resting son
// dos filtros con sus nombres (SYN-H9).

describe('SYN-H10: una sesión abierta de un PC, vista desde la web', () => {
  const at = (hour: number, minute: number): number =>
    new Date(2026, 11, 2, hour, minute).getTime();
  const info = {
    since: at(14, 0),
    deviceId: 'pc-a',
    deviceName: 'AP-PLAYTEST',
    lastSeenAt: at(14, 30),
  };

  it('con señal fresca, «Playing on X now», hasta su última señal', () => {
    const open = remoteOpenOnWeb(info, at(14, 31));
    assert.equal(open?.words, 'Playing on AP-PLAYTEST now, since 14:00');
    assert.equal(open?.seconds, 30 * 60);
  });

  it('callada 4 minutos, «Still open…, last seen…» y sin correr', () => {
    const open = remoteOpenOnWeb(info, at(14, 34));
    assert.equal(open?.stale, true);
    assert.equal(open?.words, 'Still open on AP-PLAYTEST, last seen at 14:30');
    assert.equal(open?.seconds, 30 * 60);
  });

  it('el cronómetro del móvil (dispositivo «web») y un hub viejo corren aquí', () => {
    assert.equal(remoteOpenOnWeb({ ...info, deviceId: 'web' }, at(14, 34)), null);
    assert.equal(remoteOpenOnWeb({ since: info.since }, at(14, 34)), null);
  });

  it('la ficha da su sesión abierta con lo que manda el hub', () => {
    assert.deepEqual(
      liveInfoOf({
        isLive: true,
        liveSince: info.since,
        liveDeviceId: 'pc-a',
        liveDeviceName: 'AP-PLAYTEST',
        liveLastSeenAt: info.lastSeenAt,
      }),
      info,
    );
    assert.equal(liveInfoOf({ isLive: false, liveSince: null }), null);
  });
});

describe('SYN-H9: los filtros de Library en la web', () => {
  const byKey = (key: string): (typeof LIBRARY_FILTERS)[number] => {
    const filter = LIBRARY_FILTERS.find((option) => option.key === key);
    assert.ok(filter, key);
    return filter;
  };

  it('On Hold y Resting son dos filtros con los nombres del escritorio', () => {
    assert.equal(byKey('on_hold').label, 'On Hold');
    assert.equal(byKey('resting').label, 'Resting');
  });

  it('«Resting» ya no enseña los On Hold, ni al revés', () => {
    assert.equal(inFilter(byKey('resting'), 'on_hold'), false);
    assert.equal(inFilter(byKey('resting'), 'resting'), true);
    assert.equal(inFilter(byKey('on_hold'), 'on_hold'), true);
    assert.equal(inFilter(byKey('on_hold'), 'resting'), false);
  });

  it('cada estado cae en un solo filtro (más All)', () => {
    for (const state of ['started', 'completed', 'dropped', 'on_hold', 'resting', null] as const) {
      const hits = LIBRARY_FILTERS.filter(
        (option) => option.key !== 'all' && inFilter(option, state),
      );
      assert.equal(hits.length, 1, String(state));
    }
  });
});
