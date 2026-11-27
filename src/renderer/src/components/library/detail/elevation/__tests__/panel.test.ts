// QUÉ BLINDA: las cifras del panel de trabajo (las de la fila de antes y un
// poco más, cada una con adónde lleva), las del Plan con su sitio en Up next,
// y las últimas sesiones como filas con sus marcas.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { gameFigures, planFigures, upNextPlace, waitingWords } from '../figures';
import { recentRows, type RecentSessionInput } from '../recent';

const NOW = new Date(2026, 10, 20, 12).getTime();

describe('ficha: las cifras del panel', () => {
  it('tiempo, sesiones, logros, gastado, por hora y la última vez, con su destino', () => {
    const figures = gameFigures({
      now: NOW,
      hours: 17.88,
      sessions: 12,
      achievements: { unlocked: 41, total: 62 },
      spent: 13.56,
      lastAt: new Date(2026, 10, 19, 21).getTime(),
      liveMinutes: null,
    });
    const by = Object.fromEntries(figures.map((f) => [f.key, f]));
    assert.deepEqual(
      figures.map((f) => f.key),
      ['played', 'sessions', 'achievements', 'spent', 'perHour', 'last'],
    );
    assert.equal(by.played!.format(17.88), '17 h 53');
    assert.equal(by.achievements!.format(41), '41 of 62');
    assert.equal(by.perHour!.format(by.perHour!.value as number), '€0.76');
    assert.equal(by.last!.format(by.last!.value as number), '19 Nov');
    assert.equal(by.sessions!.goes, 'sessions');
    assert.equal(by.spent!.goes, 'spend');
    assert.equal(by.last!.goes, 'day');
  });

  it('sin gasto no hay por hora; sin catálogo no hay logros; la sesión en marcha suma', () => {
    const figures = gameFigures({
      now: NOW,
      hours: 2,
      sessions: 1,
      achievements: null,
      spent: 0,
      lastAt: null,
      liveMinutes: 42,
    });
    const by = Object.fromEntries(figures.map((f) => [f.key, f]));
    assert.equal(by.achievements, undefined);
    assert.equal(by.perHour!.value, null);
    assert.equal(by.last!.goes, null);
    assert.equal(by.played!.hint, '+42 min this sitting');
  });

  it('un juego del Plan: su sitio en Up next y cuánto lleva esperando', () => {
    const pinned = [
      { id: 'a', pinnedAt: 3 },
      { id: 'b', pinnedAt: 1 },
      { id: 'c', pinnedAt: null },
    ];
    assert.equal(upNextPlace(pinned, 'a'), 2);
    assert.equal(upNextPlace(pinned, 'c'), null);
    assert.equal(waitingWords(124), '4 months');
    assert.equal(waitingWords(9), '9 days');
    const figures = planFigures({
      now: NOW,
      main: 60,
      yours: 67.4,
      plannedAt: NOW - 124 * 86_400_000,
      achievementsToEarn: 88,
      spent: 0,
      place: 2,
    });
    const by = Object.fromEntries(figures.map((f) => [f.key, f]));
    assert.equal(by.toBeat!.format(60), '60 h');
    assert.equal(by.pace!.format(67.4), '67 h');
    assert.equal(by.place!.format(2), '#2');
    assert.equal(by.place!.label, 'In Up next');
  });
});

describe('ficha: las últimas sesiones', () => {
  const at = (d: number, h = 21): Date => new Date(2026, 10, d, h);
  const session = (
    id: string,
    d: number,
    extra: Record<string, unknown> = {},
  ): RecentSessionInput => ({
    id,
    startedAt: at(d),
    endedAt: new Date(at(d).getTime() + 3_600_000),
    durationSec: 3600,
    datePrecision: 'datetime',
    isManual: false,
    note: null,
    ...extra,
  });

  it('las cinco más nuevas, la más nueva primero, con sus marcas', () => {
    const rows = recentRows(
      [
        session('a', 1),
        session('b', 2, { isManual: true, datePrecision: 'day' }),
        session('c', 3, { closedBy: 'janitor' }),
        session('d', 4, { controllerSec: 3000 }),
        session('e', 5, { endedAt: null, durationSec: null }),
        session('f', 6, { note: '  ' }),
      ],
      new Map([['d', 3]]),
    );
    assert.deepEqual(
      rows.map((row) => row.id),
      ['f', 'e', 'd', 'c', 'b'],
    );
    const by = Object.fromEntries(rows.map((row) => [row.id, row]));
    assert.equal(by.f!.note, null);
    assert.equal(by.e!.live, true);
    assert.deepEqual(
      by.d!.marks.map((m) => m.text),
      ['Controller'],
    );
    assert.equal(by.d!.achievements, 3);
    assert.deepEqual(
      by.c!.marks.map((m) => m.text),
      ['Closed automatically'],
    );
    assert.deepEqual(
      by.b!.marks.map((m) => m.text),
      ['Added by hand'],
    );
    assert.equal(by.b!.timed, false);
  });
});
