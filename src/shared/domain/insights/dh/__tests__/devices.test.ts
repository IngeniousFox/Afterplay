import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { dayBandOf, deviceHabits, G1_MIN_SESSIONS, sessionStyleOf } from '../devices';
import type { DhSession } from '../types';
import { session } from './fixtures';

const UTC = { timeZone: 'UTC' };
const legacy = { deviceId: 'old', deviceName: 'Afterplay 1.x', deviceKind: 'legacy' as const };
const laptop = { deviceId: 'lap', deviceName: 'Laptop' };

const many = (
  count: number,
  iso: (i: number) => string,
  minutes: number,
  extra: Partial<DhSession> = {},
): DhSession[] =>
  Array.from({ length: count }, (_, i) => session(`g${i % 2}`, iso(i), minutes, extra));

describe('G1 · tus máquinas, tus costumbres', () => {
  it('la realidad del usuario: casi todo en legacy y 10 sesiones en un PC nuevo', () => {
    const sessions = [
      ...many(30, (i) => `2026-07-${String((i % 28) + 1).padStart(2, '0')}T21:00:00Z`, 120, legacy),
      ...many(G1_MIN_SESSIONS, (i) => `2026-11-${String(i + 1).padStart(2, '0')}T23:00:00Z`, 150),
    ];
    const result = deviceHabits(sessions, UTC);
    const old = result.devices.find((device) => device.legacy);
    assert.ok(old, 'legacy se marca, no se esconde');
    assert.equal(old?.phrase?.text.startsWith('Afterplay 1.x'), true);
    assert.equal(result.comparable, 1);
    assert.equal(result.enough, true);
    assert.equal(
      result.sentence.text,
      '100% of your measured play is on Desktop: long sessions in the evening.',
    );
  });

  it('con legacy excluido desaparece de la lista y de los porcentajes', () => {
    const sessions = [
      ...many(5, () => '2026-07-01T21:00:00Z', 60, legacy),
      ...many(5, () => '2026-11-01T10:00:00Z', 60),
    ];
    const result = deviceHabits(sessions, { ...UTC, legacy: 'exclude' });
    assert.equal(result.devices.length, 1);
    assert.equal(result.devices[0].share, 1);
    assert.equal(result.enough, false);
    assert.equal(result.sentence.text, 'Needs 5 more measured sessions on a 2.0 PC to show this.');
  });

  it('con dos PCs compara sus costumbres', () => {
    const sessions = [
      ...many(12, (i) => `2026-10-${String(i + 1).padStart(2, '0')}T01:00:00Z`, 150),
      ...many(12, (i) => `2026-10-${String(i + 1).padStart(2, '0')}T15:00:00Z`, 30, laptop),
    ];
    const result = deviceHabits(sessions, UTC);
    assert.equal(result.comparable, 2);
    assert.equal(result.devices[0].deviceName, 'Desktop');
    assert.equal(result.devices[0].favouriteBand, 'night');
    assert.equal(result.devices[1].style, 'short sessions');
    assert.equal(
      result.sentence.text,
      'Desktop: long sessions late at night · median 2h 30m · favourite Game g0 · Laptop: short sessions in the afternoon · median 0h 30m · favourite Game g0',
    );
    assert.equal(result.devices[0].sessionIds.length, 12);
  });

  it('excluye sesiones abiertas y no medidas, y filtra por año', () => {
    const sessions = [
      session('g', '2025-01-01T10:00:00Z', 60),
      session('g', '2026-01-01T10:00:00Z', 60),
      session('g', '2026-01-02T10:00:00Z', 60, { durationSec: null }),
      session('g', '2026-01-03T10:00:00Z', 60, { measured: false }),
    ];
    const result = deviceHabits(sessions, { ...UTC, year: 2026 });
    assert.equal(result.devices[0].sessions, 1);
  });

  it('la franja usa la hora local del que mira', () => {
    const late = [session('g', '2026-06-01T21:30:00Z', 60)];
    assert.equal(deviceHabits(late, UTC).devices[0].favouriteBand, 'evening');
    assert.equal(
      deviceHabits(late, { timeZone: 'Asia/Tokyo' }).devices[0].favouriteBand,
      'morning',
    );
  });

  it('franjas y estilos', () => {
    assert.deepEqual([0, 6, 12, 18, 23].map(dayBandOf), [
      'night',
      'morning',
      'afternoon',
      'evening',
      'evening',
    ]);
    assert.equal(sessionStyleOf(2 * 3600), 'long sessions');
    assert.equal(sessionStyleOf(44 * 60), 'short sessions');
    assert.equal(sessionStyleOf(3600), 'medium sessions');
  });

  it('sin sesiones', () => {
    const result = deviceHabits([], UTC);
    assert.equal(result.devices.length, 0);
    assert.equal(result.n, 0);
    assert.equal(result.enough, false);
  });
});
