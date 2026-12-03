import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  CALL_RULES,
  checkCall,
  normaliseTitle,
  playedTime,
  sameCallGame,
  type CallCheck,
  type CallGameKey,
  type CallGameFacts,
  type CallPlaythroughFacts,
  type CallStanceKey,
  type FactEventType,
} from '../callCheck';

// La regla de lo jugado, caso por caso: cada postura con cada desenlace, los
// juegos sin final, las partidas solo de contenido añadido, el borde de 60
// días y 3 horas, la marca del año y que dé lo mismo dos veces.

const MADE = new Date(2026, 0, 10, 12);
const at = (days: number, hour = 21): Date =>
  new Date(MADE.getFullYear(), MADE.getMonth(), MADE.getDate() + days, hour);

const run = (
  events: [FactEventType, number][],
  sessions: [number, number][] = [],
  extraContent = false,
): CallPlaythroughFacts => ({
  extraContent,
  events: events.map(([type, day]) => ({ type, at: at(day) })),
  sessions: sessions.map(([day, minutes]) => ({
    startedAt: at(day, 20),
    endedAt: new Date(at(day, 20).getTime() + minutes * 60_000),
    durationSec: minutes * 60,
  })),
});
const game = (playthroughs: CallPlaythroughFacts[], endless = false): CallGameFacts => ({
  endless,
  playthroughs,
});
const check = (stance: CallStanceKey, facts: CallGameFacts | null, nowDays = 400): CallCheck =>
  checkCall({ stance, madeAt: MADE }, facts, at(nowDays));

const FINISHED = game([
  run(
    [
      ['started', 1],
      ['completed', 6],
    ],
    [
      [1, 90],
      [2, 60],
      [4, 120],
      [6, 60],
    ],
  ),
]);
const DROPPED = game([
  run(
    [
      ['started', 1],
      ['dropped', 3],
    ],
    [
      [1, 80],
      [2, 50],
    ],
  ),
]);
const SET_DOWN = game([
  run(
    [
      ['started', 1],
      ['on_hold', 3],
    ],
    [[1, 30]],
  ),
]);
const LEFT = game([run([['started', 1]], [[1, 70]])]);
const ENDLESS = game(
  [
    run(
      [['started', 1]],
      [1, 2, 3, 4, 5, 6, 7, 8].map((d) => [d, 60]),
    ),
  ],
  true,
);

describe('la regla de lo jugado', () => {
  it('cada postura con cada desenlace', () => {
    const table: [CallGameFacts, string, string, string][] = [
      // hechos, will_like, wont_like, motivo
      [FINISHED, 'right', 'wrong', 'finished'],
      [DROPPED, 'wrong', 'right', 'dropped'],
      [SET_DOWN, 'wrong', 'right', 'set_down'],
      [LEFT, 'wrong', 'right', 'left'],
      [ENDLESS, 'right', 'wrong', 'evenings'],
    ];
    for (const [facts, will, wont, reason] of table) {
      const yes = check('will_like', facts);
      const no = check('wont_like', facts);
      assert.equal(yes.state, will, reason);
      assert.equal(no.state, wont, reason);
      assert.equal(yes.state !== 'open' ? yes.reason : null, reason);
      // `unsure` no se resuelve nunca.
      assert.equal(check('unsure', facts).state, 'open', reason);
    }
  });

  it('frases llanas, sin nada de la historia', () => {
    assert.deepEqual(check('will_like', FINISHED), {
      state: 'right',
      reason: 'finished',
      at: at(6),
      text: 'You finished it in four evenings.',
    });
    const dropped = check('will_like', DROPPED);
    assert.equal(dropped.state !== 'open' ? dropped.text : null, 'You dropped it after 2h 10m.');
    const setDown = check('will_like', SET_DOWN);
    assert.equal(setDown.state !== 'open' ? setDown.text : null, 'You set it down after 30m.');
    const left = check('will_like', LEFT);
    assert.equal(
      left.state !== 'open' ? left.text : null,
      'You started it and left it after 1h 10m.',
    );
    assert.equal(playedTime(7_200), '2h');
    assert.equal(playedTime(30), 'under a minute');
  });

  it('lo de antes del pronóstico no cuenta; lo abierto entonces sí', () => {
    // Terminado ANTES del pronóstico: no lo decide.
    const before = game([
      run(
        [
          ['started', -20],
          ['completed', -10],
        ],
        [[-20, 120]],
      ),
    ]);
    assert.equal(check('will_like', before).state, 'open');
    // Abierto al hacer el pronóstico y dejado después: cuenta.
    const openThenDropped = game([
      run(
        [
          ['started', -5],
          ['dropped', 4],
        ],
        [
          [-5, 60],
          [2, 30],
        ],
      ),
    ]);
    assert.equal(check('will_like', openThenDropped).state, 'wrong');
    // Dejado antes y retomado después sin más: no hay desenlace aún.
    const droppedBefore = game([
      run([
        ['started', -10],
        ['dropped', -8],
      ]),
    ]);
    assert.equal(check('will_like', droppedBefore).state, 'open');
  });

  it('lo que pasó primero decide', () => {
    const finishedThenDropped = game([
      run(
        [
          ['started', 1],
          ['completed', 5],
        ],
        [[1, 60]],
      ),
      run(
        [
          ['started', 6],
          ['dropped', 8],
        ],
        [[6, 30]],
      ),
    ]);
    assert.equal(check('will_like', finishedThenDropped).state, 'right');
    const droppedThenFinished = game([
      run(
        [
          ['started', 1],
          ['dropped', 2],
        ],
        [[1, 30]],
      ),
      run(
        [
          ['started', 10],
          ['completed', 20],
        ],
        [[10, 300]],
      ),
    ]);
    assert.equal(check('will_like', droppedThenFinished).state, 'wrong');
  });

  it('las partidas solo de contenido añadido no deciden sobre el juego base', () => {
    const dlcOnly = game([
      run(
        [
          ['started', 1],
          ['completed', 4],
        ],
        [[1, 120]],
        true,
      ),
    ]);
    assert.equal(check('will_like', dlcOnly).state, 'open');
    const dlcDropped = game([
      run(
        [
          ['started', 1],
          ['dropped', 2],
        ],
        [[1, 20]],
        true,
      ),
    ]);
    assert.equal(check('wont_like', dlcDropped).state, 'open');
  });

  it('juego sin final: hacen falta 8 tardes distintas; un «completed» no lo decide', () => {
    const seven = game(
      [
        run(
          [['started', 1]],
          [1, 2, 3, 4, 5, 6, 7].map((d) => [d, 60]),
        ),
      ],
      true,
    );
    assert.equal(check('will_like', seven, 30).state, 'open');
    // Dos sesiones la misma tarde son una tarde.
    const sameDay = game(
      [
        run(
          [['started', 1]],
          [
            [1, 30],
            [1, 30],
            [2, 30],
            [3, 30],
            [4, 30],
            [5, 30],
            [6, 30],
            [7, 30],
          ],
        ),
      ],
      true,
    );
    assert.equal(check('will_like', sameDay, 30).state, 'open');
    const eight = check('will_like', ENDLESS, 30);
    assert.equal(eight.state, 'right');
    assert.equal(eight.state === 'right' ? eight.at.getTime() : 0, at(8, 20).getTime());
    assert.equal(CALL_RULES.endlessEvenings, 8);
  });

  it('el borde de 60 días y 3 horas', () => {
    // 59 días sin tocarlo: todavía no.
    assert.equal(check('will_like', LEFT, 1 + 59).state, 'open');
    // 60 días: sí, y la fecha del hecho es la del plazo.
    const leftNow = check('will_like', LEFT, 1 + 61);
    assert.equal(leftNow.state, 'wrong');
    // Con 3 horas o más jugadas no es «dejarlo».
    const three = game([
      run(
        [['started', 1]],
        [
          [1, 120],
          [2, 60],
        ],
      ),
    ]);
    assert.equal(check('will_like', three, 300).state, 'open');
    const almost = game([
      run(
        [['started', 1]],
        [
          [1, 120],
          [2, 59],
        ],
      ),
    ]);
    assert.equal(check('will_like', almost, 300).state, 'wrong');
    assert.deepEqual([CALL_RULES.leftAfterDays, CALL_RULES.leftUnderHours], [60, 3]);
  });

  it('sin jugarlo: abierto; al año, «Not played since», sin resolverse', () => {
    assert.deepEqual(check('will_like', game([]), 100), { state: 'open', notPlayedSince: false });
    assert.deepEqual(check('will_like', game([]), 366), { state: 'open', notPlayedSince: true });
    assert.deepEqual(check('will_like', null, 366), { state: 'open', notPlayedSince: true });
    // Jugado un poco (sin desenlace): no es «sin jugar».
    const touched = game([run([], [[100, 300]])]);
    assert.deepEqual(check('will_like', touched, 500), { state: 'open', notPlayedSince: false });
  });

  it('es determinista: dos veces, lo mismo', () => {
    for (const facts of [FINISHED, DROPPED, LEFT, ENDLESS]) {
      assert.deepEqual(check('will_like', facts), check('will_like', facts));
    }
  });

  it('títulos comparables', () => {
    assert.equal(normaliseTitle('  Invented: Lantern™ — Édition  '), 'invented lantern edition');
  });

  it('dos pronósticos del mismo juego: por su id, su clave de catálogo o su título', () => {
    const key = (
      gameId: string | null,
      externalId: string | null,
      gameTitle: string,
    ): CallGameKey => ({
      gameId,
      externalId,
      gameTitle,
    });
    assert.equal(sameCallGame(key('a', null, 'One'), key('a', null, 'Renamed')), true);
    // Dos juegos distintos de Afterplay con el mismo título no son el mismo.
    assert.equal(sameCallGame(key('a', null, 'Twin'), key('b', null, 'Twin')), false);
    assert.equal(sameCallGame(key(null, 'igdb:7', 'One'), key(null, 'igdb:7', 'Other')), true);
    assert.equal(sameCallGame(key(null, 'igdb:7', 'Twin'), key(null, 'igdb:8', 'Twin')), false);
    // Uno con clave y otro solo con título, o claves de catálogos distintos: decide el título.
    assert.equal(
      sameCallGame(key(null, 'igdb:7', 'Invented Lantern'), key(null, null, 'invented  lantern!')),
      true,
    );
    assert.equal(sameCallGame(key(null, 'igdb:7', 'Twin'), key(null, 'steam:9', 'Twin')), true);
    assert.equal(
      sameCallGame(key('a', null, 'Invented Lantern'), key(null, 'igdb:7', 'Invented Lantern')),
      true,
    );
    assert.equal(sameCallGame(key(null, null, 'One'), key(null, null, 'Other')), false);
    assert.equal(sameCallGame(key(null, null, '!!'), key(null, null, '??')), false);
  });
});
