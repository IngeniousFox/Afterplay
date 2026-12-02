// QUÉ BLINDA: el edificio de un juego. La escala es honesta (60 px por hora
// como mucho, 300 a 470 px de dibujo), la planta dice cuántas horas es, cada
// sentada es una franja en su hora acumulada, lo escrito a mano es la base,
// un logro se enciende a la hora en que cayó, arriba va lo que toca por
// estado, la duración elegida estira el eje, «Reached» y «passed» salen de
// las franjas, y los rótulos de las líneas no se pisan ni pisan la placa.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { defaultLength, lengthsOf, lengthSub, placeLengthLabels } from '../lengths';
import {
  buildElevation,
  crossingOf,
  reachedOf,
  type ElevationInput,
  type ElevPlaythrough,
} from '../model';
import { headline, gameFacts, handHoursLine, spellsOf } from '../sentences';
import { furtherUp, hltbMarks, placeMarks, scaleFor, ticksFor } from '../scale';

const NOW = new Date(2026, 10, 20, 12).getTime();
const at = (m: number, d: number, h = 21, min = 0): number =>
  new Date(2026, m - 1, d, h, min).getTime();

const sitting = (
  id: string,
  start: number,
  hours: number,
  note: string | null = null,
): ElevPlaythrough['sessions'][number] => ({
  id,
  start,
  seconds: Math.round(hours * 3600),
  note,
  live: false,
});

const playthrough = (over: Partial<ElevPlaythrough> = {}): ElevPlaythrough => ({
  id: 'p1',
  handHours: 0,
  sessions: [],
  events: [],
  rating: null,
  state: 'started',
  ...over,
});

const input = (over: Partial<ElevationInput> = {}): ElevationInput => ({
  now: NOW,
  endless: false,
  state: 'playing',
  hltb: { main: 12, extras: 23, full: 35 },
  ratio: 1,
  playthroughs: [],
  unlocks: [],
  ...over,
});

describe('ficha: la escala', () => {
  it('como mucho 60 px por hora; un juego corto es una casita en un dibujo de 300 px', () => {
    const scale = scaleFor(2 * 1.2);
    assert.equal(scale.pxPerHour, 60);
    assert.equal(scale.height, 300);
    assert.equal(scale.unit, 1);
  });

  it('un juego largo llena 470 px y cada planta son varias horas', () => {
    const scale = scaleFor(448 * 1.2);
    assert.equal(scale.height, 470);
    assert.ok(scale.pxPerHour < 1);
    assert.equal(scale.unit, 25);
  });

  it('las marcas de horas se apartan de las líneas de HowLongToBeat', () => {
    const scale = scaleFor(24);
    const ticks = ticksFor(scale, [12]);
    assert.ok(
      (!ticks.includes(12) && !ticks.includes(10)) || Math.abs(10 - 12) * scale.pxPerHour >= 20,
    );
    assert.ok(ticks.length > 0 && ticks.length <= 6);
  });

  it('las líneas que no caben van arriba, en una frase; los rótulos juntos no se pisan', () => {
    const scale = scaleFor(20);
    const { placed, above } = placeMarks(
      [
        ...hltbMarks({ main: 4, extras: 4.2, full: 35 }),
        { key: 'pace', label: 'At your pace', hours: 4.4, you: true },
      ],
      scale,
    );
    assert.equal(above.length, 1);
    assert.equal(furtherUp(above), 'Further up: everything, 35h.');
    for (let i = 1; i < placed.length; i++)
      assert.ok(placed[i]!.labelY - placed[i - 1]!.labelY >= 19);
  });
});

describe('ficha: el edificio', () => {
  it('cada sentada es una franja en su hora acumulada, encima de lo escrito a mano', () => {
    const e = buildElevation(
      input({
        playthroughs: [
          playthrough({
            handHours: 3,
            sessions: [sitting('a', at(10, 15), 2), sitting('b', at(10, 16), 1.5)],
          }),
        ],
      }),
    );
    assert.equal(e.hours, 6.5);
    assert.equal(e.handHours, 3);
    assert.deepEqual(e.bases, [{ playthroughId: 'p1', from: 0, to: 3 }]);
    assert.deepEqual(
      e.bands.map((b) => [b.id, b.from, b.to]),
      [
        ['a', 3, 5],
        ['b', 5, 6.5],
      ],
    );
  });

  it('un logro se enciende a la hora en que cayó, dentro de su sentada', () => {
    const e = buildElevation(
      input({
        playthroughs: [
          playthrough({
            sessions: [sitting('a', at(10, 15, 20), 2), sitting('b', at(10, 16, 20), 2)],
          }),
        ],
        unlocks: [
          { name: 'First', at: at(10, 16, 21), percent: 40 },
          { name: 'Offline', at: at(9, 1, 12), percent: 3 },
        ],
      }),
    );
    assert.equal(e.lights.length, 1);
    assert.equal(e.lights[0]!.hours, 3);
  });

  it('arriba: grúa jugando, tejado terminado, solo esperas sin final, descansando o dejado', () => {
    const one = [playthrough({ sessions: [sitting('a', at(10, 15), 4)] })];
    assert.equal(buildElevation(input({ playthroughs: one })).cap, 'crane');
    assert.equal(buildElevation(input({ playthroughs: one, state: 'finished' })).cap, 'roof');
    assert.equal(buildElevation(input({ playthroughs: one, state: 'resting' })).cap, 'rebar');
    assert.equal(buildElevation(input({ playthroughs: one, state: 'dropped' })).cap, 'rebar');
    assert.equal(buildElevation(input({ playthroughs: one, endless: true })).cap, 'rebar');
  });

  it('las tres duraciones son líneas; la elegida estira el eje; ninguna para un juego sin final', () => {
    const one = [playthrough({ sessions: [sitting('a', at(10, 15), 17.9)] })];
    const usual = buildElevation(input({ playthroughs: one, goal: 12 }));
    assert.deepEqual(
      usual.marks.map((mark) => mark.key),
      ['main'],
    );
    assert.ok(usual.marks.every((mark) => !mark.you));
    const all = buildElevation(input({ playthroughs: one, goal: 35 }));
    assert.ok(all.scale.axis >= 35);
    assert.ok(all.marks.some((mark) => mark.key === 'full'));
    // El edificio encoge para que quepa la línea.
    assert.ok(all.scale.pxPerHour < usual.scale.pxPerHour);
    const endless = buildElevation(input({ playthroughs: one, endless: true, goal: 35 }));
    assert.equal(endless.marks.length, 0);
  });

  it('«Reached»: las horas de su playthrough al acabar cada sentada, con lo escrito a mano', () => {
    const reached = reachedOf([
      playthrough({ id: 'p1', handHours: 10 }),
      playthrough({
        id: 'p2',
        handHours: 1,
        sessions: [sitting('a', at(10, 15), 2), sitting('b', at(10, 16), 1.5)],
      }),
    ]);
    assert.equal(reached.get('a'), 3);
    assert.equal(reached.get('b'), 4.5);
  });

  it('«passed»: la sentada que cruzó la duración, o las horas escritas a mano', () => {
    const sessions = [sitting('a', at(10, 15), 5), sitting('b', at(10, 18), 9)];
    assert.equal(crossingOf([playthrough({ sessions })], 12), at(10, 18));
    assert.equal(crossingOf([playthrough({ sessions })], 30), null);
    assert.equal(crossingOf([playthrough({ handHours: 20 })], 12), 'hand');
  });

  it('varios playthroughs se apilan con su junta', () => {
    const e = buildElevation(
      input({
        state: 'finished',
        playthroughs: [
          playthrough({
            id: 'p1',
            handHours: 10,
            events: [{ type: 'completed', at: at(1, 3), precision: 'day', note: null }],
            state: 'completed',
          }),
          playthrough({
            id: 'p2',
            sessions: [sitting('a', at(10, 15), 5)],
            events: [
              { type: 'started', at: at(10, 15), precision: 'day', note: null },
              {
                type: 'completed',
                at: at(10, 20),
                precision: 'day',
                note: 'Better the second time',
              },
            ],
            state: 'completed',
          }),
        ],
      }),
    );
    assert.deepEqual(e.joints, [10]);
    // Cuánto tarda la gente se mide desde la junta del último playthrough.
    const usual = e.marks.find((mark) => mark.key === 'main');
    assert.ok(usual && Math.abs(usual.y - 22 * e.scale.pxPerHour) < 1e-6);
    assert.equal(e.hours, 15);
    assert.equal(e.base, 10);
    assert.deepEqual(
      e.segments.map((s) => [s.playthroughId, s.from, s.to]),
      [
        ['p1', 0, 10],
        ['p2', 10, 15],
      ],
    );
  });

  it('cientos de horas escritas a mano: base rayada y su nota', () => {
    const e = buildElevation(
      input({
        endless: true,
        state: 'resting',
        hltb: { main: null, extras: null, full: null },
        playthroughs: [
          playthrough({
            handHours: 386,
            sessions: Array.from({ length: 58 }, (_, i) =>
              sitting(`s${i}`, at(10, 2) + i * 3_600_000 * 6, 1.07),
            ),
            events: [{ type: 'resting', at: at(11, 13), precision: 'day', note: null }],
            state: 'resting',
          }),
        ],
      }),
    );
    assert.equal(e.scale.unit, 25);
    assert.match(e.caption, /One floor is 25 hours of play/);
    assert.match(e.caption, /the hatched base is 386h written down by hand/);
  });

  // BIB-H11: 7 h + 9,5 h a mano decían «17h» en la leyenda y «16h 30m» en la placa.
  it('la leyenda dice las horas a mano con la misma duración que la placa', () => {
    const e = buildElevation(
      input({
        endless: true,
        state: 'resting',
        hltb: { main: null, extras: null, full: null },
        playthroughs: [
          playthrough({ id: 'a', handHours: 7, state: 'resting' }),
          playthrough({ id: 'b', handHours: 9.5, state: 'resting' }),
        ],
      }),
    );
    assert.match(e.caption, /the hatched base is 16h 30m written down by hand/);
  });
});

describe('ficha: las duraciones bajo el edificio', () => {
  it('solo las que se saben; de entrada, la habitual', () => {
    const lengths = lengthsOf({ main: null, extras: 23, full: 35 });
    assert.deepEqual(
      lengths.map((l) => l.key),
      ['extras', 'full'],
    );
    assert.equal(defaultLength(lengths), 'extras');
    assert.equal(defaultLength(lengthsOf({ main: 12, extras: 23, full: 35 })), 'main');
    assert.equal(defaultLength([]), null);
  });

  it('lo que dice cada botón bajo su cifra', () => {
    const base = { now: NOW, unplayed: false, finished: false, ratio: 1.1, crossing: null };
    assert.equal(
      lengthSub({ ...base, hours: 17.9, target: 12, crossing: at(11, 11) }),
      'passed 11 Nov',
    );
    assert.equal(lengthSub({ ...base, hours: 17.9, target: 12, crossing: 'hand' }), 'passed');
    assert.equal(lengthSub({ ...base, hours: 17.9, target: 23 }), '5h 6m to go');
    assert.equal(lengthSub({ ...base, finished: true, hours: 21, target: 35 }), '14h short');
    assert.equal(lengthSub({ ...base, unplayed: true, hours: 0, target: 12 }), 'about 13h for you');
  });

  it('los rótulos de las líneas no se pisan entre ellos ni con la placa del total', () => {
    const placed = placeLengthLabels(
      [
        { key: 'main', y: 100 },
        { key: 'extras', y: 105 },
        { key: 'full', y: 300 },
      ],
      [{ low: 110, high: 136 }],
    );
    const main = placed.get('main')!;
    const extras = placed.get('extras')!;
    assert.ok(main >= 103);
    assert.ok(extras >= main + 18);
    for (const bottom of [main, extras])
      assert.ok(bottom + 18 <= 108 || bottom >= 138, 'pisa la placa');
    assert.equal(placed.get('full'), 303);
  });

  it('la segunda frase sigue a la duración elegida', () => {
    const base = { endless: false, finishedHours: null, ratio: 1 };
    assert.equal(
      headline({ ...base, state: 'playing', hours: 17.9, main: 23, length: 'extras' })[1],
      '5h 6m short of the extras.',
    );
    assert.equal(
      headline({ ...base, state: 'playing', hours: 40, main: 35, length: 'full' })[1],
      '5h past everything.',
    );
    assert.equal(
      headline({ ...base, state: 'unplayed', hours: 0, main: 23, length: 'extras' })[1],
      'About 23h with the extras, at your pace.',
    );
  });
});

describe('ficha: lo que dice', () => {
  const base = { endless: false, finishedHours: null, ratio: 1 };
  it('el titular por estado', () => {
    assert.deepEqual(headline({ ...base, state: 'playing', hours: 17.27, main: 12 }), [
      '17h 16m in.',
      '5h 16m past the usual ending.',
    ]);
    assert.deepEqual(headline({ ...base, state: 'playing', hours: 2.47, main: 4, ratio: 1.12 }), [
      '2h 28m in.',
      'About 2h 1m from the usual ending, at your pace.',
    ]);
    assert.deepEqual(
      headline({ ...base, state: 'finished', hours: 20.13, finishedHours: 20.13, main: 16 }),
      ['Finished in 20h 8m.', '4h 8m more than most people take.'],
    );
    assert.deepEqual(
      headline({ ...base, endless: true, state: 'resting', hours: 448.73, main: null }),
      ['448h 44m, and no roof.', 'It has no credits to reach, so its building never gets one.'],
    );
    assert.equal(
      headline({ ...base, state: 'dropped', hours: 26.33, main: null })[0],
      '26h 20m in, then put down.',
    );
  });

  it('REC-H2: un final sin horas se dice con su estado, nunca «Not started yet.»', () => {
    assert.deepEqual(headline({ ...base, state: 'finished', hours: 0, main: 4 }), [
      'Finished, with no hours recorded.',
      'Hours played before Afterplay go in Edit.',
    ]);
    assert.equal(
      headline({ ...base, state: 'dropped', hours: 0, main: null })[0],
      'Dropped, with no hours recorded.',
    );
    assert.equal(
      headline({ ...base, state: 'resting', hours: 0, main: null })[0],
      'On hold, with no hours recorded.',
    );
    assert.equal(
      headline({ ...base, state: 'playing', hours: 0, main: null })[0],
      'No hours in it yet.',
    );
    assert.equal(
      headline({ ...base, state: 'unplayed', hours: 0, main: null })[0],
      'Not started yet.',
    );
  });

  it('REC-H3: las horas escritas a mano se dicen donde se dice el tiempo', () => {
    assert.equal(handHoursLine(12, 10), '12h in all, 10h of them written down by hand.');
    assert.equal(handHoursLine(2, 2), '2h, all of it written down by hand.');
    assert.equal(handHoursLine(5, 0), null);
  });

  it('rachas: no más de seis noches a oscuras entre medias, con el día de 06:00', () => {
    const spells = spellsOf([
      { start: at(10, 15, 23), seconds: 3600 },
      { start: at(10, 16, 2), seconds: 3600 },
      { start: at(10, 20, 21), seconds: 3600 },
      { start: at(11, 9, 21), seconds: 3600 },
    ]);
    assert.equal(spells.length, 2);
    assert.equal(spells[0]!.days, 2);
  });

  it('las frases de etiqueta y valor', () => {
    const facts = gameFacts({
      now: NOW,
      endless: false,
      finished: false,
      sessions: [
        { start: at(10, 15), seconds: 7200 },
        { start: at(11, 12), seconds: 5580 },
        { start: at(11, 12, 23), seconds: 60 },
      ],
      sessionCount: 3,
      hltb: { main: 12, extras: 23, full: 35 },
      achievements: { unlocked: 41, total: 62, rarest: { name: 'Far Pass', percent: 6.8 } },
      rating: null,
      spend: 13.56,
      hours: 17.27,
    });
    const by = Object.fromEntries(facts.map((f) => [f.label, f.value]));
    assert.equal(by['Last sat down'], 'Thu 12 Nov, 1h 33m');
    assert.equal(by['Came to it'], '3 sessions over 2 days, in two spells');
    assert.equal(by['Most people take'], '12h. With the extras, 23h; everything, 35h');
    assert.equal(by.Achievements, '41 of 62. Rarest so far: Far Pass, 6.8% of players');
    assert.equal(by.Paid, '€13.56, which is €0.79 an hour so far');
  });
});
