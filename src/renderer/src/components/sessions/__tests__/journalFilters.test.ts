import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { applyJournalPatch, droppedFilterLine, parseDayParam } from '../journalFilters';

describe('droppedFilterLine (SES-H6, v13)', () => {
  it('una línea que dice qué filtro del enlace no se pudo aplicar', () => {
    assert.equal(droppedFilterLine([]), null);
    assert.equal(droppedFilterLine(['day']), 'That link pointed to a day with no sessions.');
    assert.equal(
      droppedFilterLine(['game']),
      'That link pointed to a game that is no longer here.',
    );
    assert.equal(
      droppedFilterLine(['device', 'day', 'game']),
      'That link pointed to a day with no sessions, a game that is no longer here and a device that is no longer here.',
    );
  });
});

// Los filtros de Sesiones en la URL: cada cambio deja los demás como estaban,
// y dos cambios seguidos se encadenan (el segundo parte del primero).

describe('applyJournalPatch', () => {
  it('cambia solo lo que se nombra', () => {
    const next = applyJournalPatch(new URLSearchParams('period=week&device=pc'), {
      game: 'g1',
    });
    assert.equal(next.toString(), 'period=week&device=pc&game=g1');
  });

  it('«All time» y null quitan el parámetro', () => {
    const next = applyJournalPatch(new URLSearchParams('period=week&game=g1&day=2026-11-14'), {
      period: 'all',
      game: null,
      day: null,
    });
    assert.equal(next.toString(), '');
  });

  it('dos cambios seguidos, cada uno sobre el anterior, quedan los dos', () => {
    const first = applyJournalPatch(new URLSearchParams('period=week'), { period: 'all' });
    const second = applyJournalPatch(first, { game: 'g1' });
    assert.equal(second.get('period'), null);
    assert.equal(second.get('game'), 'g1');
  });

  it('el día va como YYYY-MM-DD', () => {
    const next = applyJournalPatch(new URLSearchParams(), { day: new Date(2026, 10, 4) });
    assert.equal(next.get('day'), '2026-11-04');
  });
});

describe('parseDayParam', () => {
  it('reads a real day', () => {
    assert.equal(parseDayParam('2026-11-04')?.getTime(), new Date(2026, 10, 4).getTime());
  });

  it('refuses an impossible day instead of turning it into another (SES-H6)', () => {
    assert.equal(parseDayParam('2026-02-31'), null);
    assert.equal(parseDayParam('2026-13-01'), null);
    assert.equal(parseDayParam('2026-11-4'), null);
  });
});
