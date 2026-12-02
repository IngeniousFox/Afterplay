// QUÉ BLINDA: las cifras del panel de trabajo (las de la fila de antes y un
// poco más, cada una con adónde lleva), las del Plan con su sitio en Up next,
// y las últimas sesiones como filas con sus marcas.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { gameFigures, planFigures, upNextPlace, waitingWords } from '../figures';
import { releaseLine, upNextWords } from '../lot';
import type { GameListItem } from '../../../../../../../shared/types';
import { neighboursOf } from '../neighbours';
import { recentRows, type RecentSessionInput } from '../recent';
import { lengthSub } from '../lengths';
import { longDay, shortDay } from '../words';

const NOW = new Date(2026, 10, 20, 12).getTime();

describe('ficha: las cifras del panel', () => {
  it('ninguna repite el titular: sentada media, sesiones, logros, gastado, por hora, la última vez', () => {
    const figures = gameFigures({
      now: NOW,
      hours: 17.88,
      sessions: 12,
      days: 12,
      spells: 2,
      averageSeconds: 5400,
      achievements: { unlocked: 41, total: 62, rarest: { name: 'Far Pass', percent: '6.8%' } },
      spent: 13.56,
      last: { at: new Date(2026, 10, 19, 21).getTime(), seconds: 5580 },
    });
    const by = Object.fromEntries(figures.map((f) => [f.key, f]));
    assert.deepEqual(
      figures.map((f) => f.key),
      ['average', 'sessions', 'achievements', 'spent', 'perHour', 'last'],
    );
    assert.equal(by.average!.format(5400), '1h 30m');
    assert.equal(by.sessions!.sub, 'over 12 days, in two spells');
    assert.equal(by.achievements!.format(41), '41 of 62');
    assert.equal(by.achievements!.sub, 'rarest: Far Pass, 6.8%');
    assert.equal(by.perHour!.format(by.perHour!.value as number), '€0.76');
    assert.equal(by.last!.format(by.last!.value as number), '19 Nov');
    assert.equal(by.last!.sub, 'for 1h 33m');
    assert.equal(by.sessions!.goes, 'sessions');
    assert.equal(by.spent!.goes, 'spend');
    assert.equal(by.last!.goes, 'day');
  });

  it('sin gasto no hay gastado ni por hora; sin catálogo no hay logros; sin sentadas, sin media ni última vez', () => {
    const figures = gameFigures({
      now: NOW,
      hours: 2,
      sessions: 1,
      days: 1,
      spells: 1,
      averageSeconds: null,
      achievements: null,
      spent: 0,
      last: null,
    });
    const by = Object.fromEntries(figures.map((f) => [f.key, f]));
    // Una cifra sin nada que decir no se dibuja.
    assert.equal(by.achievements, undefined);
    assert.equal(by.spent, undefined);
    assert.equal(by.perHour, undefined);
    assert.equal(by.average, undefined);
    assert.equal(by.last, undefined);
    // Una sola sesión: «Sessions 1», sin tramo (nunca «over 1 day»).
    assert.equal(by.sessions!.sub, undefined);
  });

  it('varias sesiones en un mismo día van «in one day», nunca «over 1 day»', () => {
    const figures = gameFigures({
      now: NOW,
      hours: 2,
      sessions: 3,
      days: 1,
      spells: 1,
      averageSeconds: 2400,
      achievements: null,
      spent: 0,
      last: null,
    });
    const by = Object.fromEntries(figures.map((f) => [f.key, f]));
    assert.equal(by.sessions!.sub, 'in one day');
  });

  it('el dinero de las cifras lleva separador de miles, como el resto de la app (TRA-H5)', () => {
    const figures = gameFigures({
      now: NOW,
      hours: 2,
      sessions: 1,
      days: 1,
      spells: 1,
      averageSeconds: null,
      achievements: null,
      spent: 12_345.5,
      last: null,
    });
    const spent = figures.find((f) => f.key === 'spent')!;
    assert.equal(spent.format(spent.value as number), '€12,345.50');
    const plan = planFigures({
      now: NOW,
      plannedAt: NOW,
      achievementsToEarn: null,
      spent: 1_001_072.48,
    });
    const already = plan.find((f) => f.key === 'spent')!;
    assert.equal(already.format(already.value as number), '€1,001,072.48');
  });

  it('sin sesiones: ni sesiones ni media ni última vez; lo gastado y desde cuándo lo tienes', () => {
    const figures = gameFigures({
      now: NOW,
      hours: 0,
      sessions: 0,
      days: 0,
      spells: 0,
      averageSeconds: null,
      achievements: null,
      spent: 13.56,
      last: null,
      addedAt: NOW - 38 * 86_400_000,
    });
    assert.deepEqual(
      figures.map((f) => f.key),
      ['spent', 'since'],
    );
    const since = figures[1]!;
    assert.equal(since.format(since.value as number), '13 Oct');
    assert.equal(since.sub, '38 days');
  });

  it('un juego del Plan: sin «to beat» ni «a tu ritmo»; su sitio en Up next y la espera', () => {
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
      plannedAt: new Date(2026, 6, 19).getTime(),
      achievementsToEarn: 88,
      spent: 19.99,
    });
    const by = Object.fromEntries(figures.map((f) => [f.key, f]));
    // Su sitio en Up next lo dice el panel, y desde cuándo, la cabecera.
    assert.deepEqual(
      figures.map((f) => f.key),
      ['waiting', 'achievements', 'spent'],
    );
    assert.equal(by.waiting!.sub, undefined);
    assert.equal(by.waiting!.format(by.waiting!.value as number), '4 months');
    assert.equal(by.spent!.goes, 'spend');
    // Sin gasto no hay cifra de gastado.
    const bare = planFigures({ now: NOW, plannedAt: NOW, achievementsToEarn: null, spent: 0 });
    assert.deepEqual(
      bare.map((f) => f.key),
      ['waiting'],
    );
  });

  it('Up next y la salida, en palabras para el panel', () => {
    assert.equal(upNextWords(3), 'Third in Up next');
    assert.equal(upNextWords(12), '#12 in Up next');
    assert.equal(upNextWords(null), 'Not pinned to Up next');
    assert.equal(
      releaseLine(
        { at: new Date(2027, 0, 28).getTime(), precision: 'day', year: 2027, unreleased: true },
        NOW,
      ),
      'Out on 28 Jan 2027, in 69 days',
    );
    assert.equal(
      releaseLine({ at: null, precision: null, year: 2027, unreleased: true }, NOW),
      'Out in 2027',
    );
    assert.equal(
      releaseLine({ at: null, precision: null, year: null, unreleased: true }, NOW),
      'Not out yet',
    );
    assert.equal(
      releaseLine({ at: null, precision: null, year: 2018, unreleased: false }, NOW),
      'Out since 2018',
    );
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

  it('V13-5: el día de cada fila es el de juego (de 06:00 a 06:00), como en Sessions', () => {
    // Miércoles 2 de diciembre de 2026, de 03:05 a 03:07: es la noche del martes 1.
    const night = new Date(2026, 11, 2, 3, 5);
    const rows = recentRows(
      [
        session('night', 2, {
          startedAt: night,
          endedAt: new Date(night.getTime() + 120_000),
          durationSec: 120,
        }),
        // Una a mano con solo el día se queda en su fecha (se guarda a medianoche).
        session('hand', 1, {
          startedAt: new Date(2026, 11, 2),
          isManual: true,
          datePrecision: 'day',
        }),
      ],
      new Map(),
    );
    const by = Object.fromEntries(rows.map((row) => [row.id, row]));
    assert.equal(shortDay(by.night!.day, NOW), 'Tue 1 Dec');
    assert.equal(longDay(by.night!.day, NOW), 'Tuesday 1 December');
    assert.equal(shortDay(by.hand!.day, NOW), 'Wed 2 Dec');
  });

  it('V13-5: «Last played» del panel dice el día de juego de la sentada', () => {
    const figures = gameFigures({
      now: NOW,
      hours: 1,
      sessions: 1,
      days: 1,
      spells: 1,
      averageSeconds: null,
      achievements: null,
      spent: 0,
      last: { at: new Date(2026, 11, 2, 3, 5).getTime(), seconds: 120 },
    });
    const last = figures.find((figure) => figure.key === 'last')!;
    assert.equal(last.format(last.value as number), '1 Dec');
    // Y «passed 1 Dec» bajo una duración que cruzó esa misma sentada.
    assert.equal(
      lengthSub({
        now: NOW,
        unplayed: false,
        finished: false,
        hours: 10,
        target: 9,
        crossing: new Date(2026, 11, 2, 3, 5).getTime(),
        ratio: 1,
      }),
      'passed 1 Dec',
    );
  });

  it('«Reached»: solo las sesiones con hora llevan hasta dónde llegaron', () => {
    const rows = recentRows(
      [session('timed', 2), session('hand', 1, { isManual: true, datePrecision: 'day' })],
      new Map(),
      5,
      new Map([
        ['timed', 3.5],
        ['hand', 2],
      ]),
    );
    assert.deepEqual(
      rows.map((row) => [row.id, row.reached]),
      [
        ['timed', 3.5],
        ['hand', null],
      ],
    );
  });
});

describe('ficha: los vecinos de la calle', () => {
  const game = (id: string, title: string, lastPlayed: number | null, hours = 0): GameListItem =>
    ({
      id,
      title,
      coverUrl: null,
      totalHours: hours,
      hltbMain: 10,
      currentState: hours > 0 ? 'completed' : null,
      lastPlayedAt: lastPlayed === null ? null : new Date(lastPlayed),
    }) as unknown as GameListItem;

  it('el de antes y el de después en el orden por defecto de la Library (lo último jugado arriba)', () => {
    const games = [
      game('c', 'Never', null),
      game('a', 'Newest', 300, 12),
      game('b', 'Middle', 200, 4.5),
    ];
    const middle = neighboursOf(games, 'b');
    assert.equal(middle.prev?.title, 'Newest');
    assert.equal(middle.prev?.line, 'Beaten, 12h');
    assert.equal(middle.next?.title, 'Never');
    assert.equal(middle.next?.line, 'Not started');
    assert.equal(middle.next?.played, false);
    assert.equal(neighboursOf(games, 'a').prev, null);
    assert.equal(neighboursOf(games, 'c').next, null);
  });

  it('V16-1: a Beaten game with no hours says Beaten, not Not started', () => {
    const beatenNoHours = {
      ...game('d', 'Inscryption', 250),
      currentState: 'completed',
    } as unknown as GameListItem;
    const games = [game('a', 'Newest', 300, 12), beatenNoHours, game('b', 'Middle', 200, 4.5)];
    const line = neighboursOf(games, 'a').next;
    assert.equal(line?.title, 'Inscryption');
    assert.equal(line?.line, 'Beaten');
    assert.equal(line?.played, false);
  });
});
