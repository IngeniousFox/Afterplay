// QUÉ BLINDA: el edificio de un juego. La escala es honesta (60 px por hora
// como mucho, 300 a 470 px de dibujo), la planta dice cuántas horas es, cada
// sentada es una franja en su hora acumulada, lo escrito a mano es la base,
// un logro se enciende a la hora en que cayó, arriba va lo que toca por
// estado, y los rótulos nunca se pisan ni pisan la calle.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { layoutAnnotations, overlaps, type Annotation } from '../annotations';
import { buildElevation, type ElevationInput, type ElevPlaythrough } from '../model';
import { headline, gameFacts, spellsOf } from '../sentences';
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
  labelWidth: 330,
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
    assert.equal(furtherUp(above), 'Further up: everything, 35 h.');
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

  it('a tu ritmo: contorno de lo que falta mientras lo juegas; nada para un juego sin final', () => {
    const one = [playthrough({ sessions: [sitting('a', at(10, 15), 2.5)] })];
    const e = buildElevation(
      input({ playthroughs: one, hltb: { main: 4, extras: 5, full: 6 }, ratio: 1.2 }),
    );
    assert.ok(e.ghost && Math.abs(e.ghost.to - 4.8) < 1e-9);
    assert.ok(e.marks.some((mark) => mark.you));
    const endless = buildElevation(input({ playthroughs: one, endless: true }));
    assert.equal(endless.marks.length, 0);
    assert.equal(endless.ghost, null);
    assert.equal(endless.furtherUp, null);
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
    const finished = e.annotations.filter((a) => a.title.startsWith('Finished'));
    assert.equal(finished.length, 2);
    assert.ok(finished.some((a) => a.detail === '“Better the second time”'));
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
    assert.ok(e.annotations.some((a) => a.title === '386 h written down by hand'));
    assert.ok(e.annotations.some((a) => a.title === 'Resting since 13 November'));
    assert.ok(e.annotations.some((a) => a.title.startsWith('First timed on')));
    assert.match(e.caption, /One floor is 25 hours of play/);
  });
});

describe('ficha: los rótulos', () => {
  const note = (
    key: string,
    hours: number,
    priority = 3,
    title = 'Something happened',
  ): Annotation => ({
    key,
    priority,
    hours,
    title,
    detail: 'A second line under it.',
    quote: false,
  });

  it('nunca se pisan ni pisan la calle, aunque apunten a la misma planta', () => {
    const height = 470;
    const toY = (h: number): number => height - h * 20;
    const placed = layoutAnnotations(
      [note('a', 0, 1), note('b', 0.2, 2), note('c', 0.3, 3), note('d', 12, 4), note('e', 12.1, 5)],
      { height, width: 330, toY },
    );
    assert.equal(placed.length, 5);
    for (const a of placed) {
      assert.ok(a.top + a.height <= height + 0.01, `${a.key} pisa la calle`);
      assert.ok(a.top >= 0);
      for (const b of placed) if (a !== b) assert.ok(!overlaps(a, b), `${a.key} pisa ${b.key}`);
    }
  });

  it('siete como mucho, por importancia; si no caben, fuera los menos importantes', () => {
    const many = Array.from({ length: 12 }, (_, i) => note(`n${i}`, i, i));
    const placed = layoutAnnotations(many, { height: 300, width: 330, toY: (h) => 300 - h * 20 });
    assert.ok(placed.length <= 7);
    const kept = placed.map((p) => p.priority).sort((a, b) => a - b);
    assert.deepEqual(
      kept,
      kept.map((_, i) => i),
    );
  });
});

describe('ficha: lo que dice', () => {
  const base = { endless: false, finishedHours: null, ratio: 1 };
  it('el titular por estado', () => {
    assert.deepEqual(headline({ ...base, state: 'playing', hours: 17.27, main: 12 }), [
      '17 h 16 in.',
      '5 h 16 past the usual ending.',
    ]);
    assert.deepEqual(headline({ ...base, state: 'playing', hours: 2.47, main: 4, ratio: 1.12 }), [
      '2 h 28 in.',
      'About 2 h 01 from the usual ending, at your pace.',
    ]);
    assert.deepEqual(
      headline({ ...base, state: 'finished', hours: 20.13, finishedHours: 20.13, main: 16 }),
      ['Finished in 20 h 08.', '4 h 08 more than most people take.'],
    );
    assert.deepEqual(
      headline({ ...base, endless: true, state: 'resting', hours: 448.73, main: null }),
      ['448 h 44, and no roof.', 'It has no credits to reach, so its building never gets one.'],
    );
    assert.equal(
      headline({ ...base, state: 'dropped', hours: 26.33, main: null })[0],
      '26 h 20 in, then put down.',
    );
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
    assert.equal(by['Last sat down'], 'Thu 12 Nov, 1 h 33 min');
    assert.equal(by['Came to it'], '3 sessions over 2 days, in two spells');
    assert.equal(by['Most people take'], '12 h. With the extras, 23 h; everything, 35 h');
    assert.equal(by.Achievements, '41 of 62. Rarest so far: Far Pass, 6.8% of players');
    assert.equal(by.Paid, '€13.56, which is €0.79 an hour so far');
  });
});
