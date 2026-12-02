// QUÉ BLINDA: las reglas de la estantería de Home. El ritmo (ratio, tarde y
// horas por semana) con y sin muestra; el orden, el «apagado» y las notas de lo
// que tienes en las manos; las ventanas de los enchufados, la puerta y lo
// encargado, justo dentro y justo fuera; la pila en el orden de Up next con sus
// acumulados; la balda del año con las horas de cada partida; que ningún juego
// salga en dos sitios ni lo dejado en ninguno; y la probabilidad de la caja.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: todo es real; `buildShelf` es pura y recibe
// `now`. Las fechas se construyen en hora LOCAL (como las calcula la app), así
// que los tests no dependen de la zona horaria de la máquina. Datos sintéticos.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildShelf,
  finishOdds,
  finishTableOf,
  type OddsGame,
  type ShelfEvent,
  type ShelfGame,
  type ShelfInput,
  type ShelfPlanned,
  type ShelfSession,
  weeksAtPace,
} from '../shelf';

// Miércoles 25 de noviembre de 2026, 19:37.
const at = (day: number, hour = 20, minute = 0, month = 10, year = 2026): number =>
  new Date(year, month, day, hour, minute).getTime();
const NOW = at(25, 19, 37);
const daysAgo = (days: number, hour = 20): number => {
  const date = new Date(2026, 10, 25 - days, hour);
  return date.getTime();
};
const dayStart = (ms: number): number => {
  const date = new Date(ms);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
};

const game = (patch: Partial<ShelfGame> & { id: string }): ShelfGame => ({
  title: patch.id,
  coverUrl: null,
  heroUrl: null,
  status: 'playing',
  endless: false,
  hltbMain: null,
  totalHours: 0,
  lastPlayedAt: null,
  sessionCount: 0,
  canLaunch: true,
  live: null,
  manualHours: [],
  ...patch,
});

const planned = (patch: Partial<ShelfPlanned> & { id: string }): ShelfPlanned => ({
  title: patch.id,
  coverUrl: null,
  heroUrl: null,
  endless: false,
  hltbMain: null,
  pinnedAt: null,
  release: { releaseDate: null, releaseDatePrecision: null, releaseYear: null },
  plannedAt: daysAgo(100),
  ...patch,
});

const releasedOn = (day: number): ShelfPlanned['release'] => ({
  releaseDate: day,
  releaseDatePrecision: 'day',
  releaseYear: new Date(day).getFullYear(),
});

let sessionSeq = 0;
const session = (
  gameId: string,
  startedAt: number,
  minutes: number,
  patch: Partial<ShelfSession> = {},
): ShelfSession => ({
  id: `s${++sessionSeq}`,
  playthroughId: `${gameId}:1`,
  gameId,
  deviceId: 'pc',
  startedAt,
  endedAt: startedAt + minutes * 60_000,
  durationSec: minutes * 60,
  manual: false,
  note: null,
  ...patch,
});

const event = (
  gameId: string,
  type: ShelfEvent['type'],
  when: number,
  patch: Partial<ShelfEvent> = {},
): ShelfEvent => ({
  gameId,
  playthroughId: `${gameId}:1`,
  type,
  at: when,
  precision: 'day',
  ...patch,
});

const input = (patch: Partial<ShelfInput>): ShelfInput => ({
  now: NOW,
  games: [],
  planned: [],
  sessions: [],
  events: [],
  unlocks: [],
  thisDeviceId: 'pc',
  ...patch,
});

const ids = (items: readonly { id: string }[]): string[] => items.map((item) => item.id);

describe('REC-H15: lo que acabas de jugar va delante', () => {
  it('una «última vez» en el futuro (reloj adelantado) no gana al recién jugado', () => {
    const shelf = buildShelf(
      input({
        games: [
          game({ id: 'Lantern', lastPlayedAt: NOW + 12 * 3_600_000 }),
          game({ id: 'Stardew', lastPlayedAt: NOW - 5 * 60_000 }),
        ],
      }),
    );
    assert.deepEqual(ids(shelf.hands), ['Stardew', 'Lantern']);
  });

  it('VAC-H7: con las manos vacías, nombra el último sin empezar; con algo en ellas, nada', () => {
    const empty = buildShelf(
      input({
        games: [
          game({ id: 'Old', status: 'unplayed', addedAt: daysAgo(30) }),
          game({ id: 'New', status: 'unplayed', addedAt: daysAgo(1) }),
          game({ id: 'Done', status: 'beaten' }),
        ],
      }),
    );
    assert.deepEqual(empty.waiting, { id: 'New', title: 'New' });
    const busy = buildShelf(
      input({ games: [game({ id: 'P' }), game({ id: 'New', status: 'unplayed' })] }),
    );
    assert.equal(busy.waiting, null);
  });

  it('un poco por delante del reloj (el minuto redondeado) sí cuenta', () => {
    const shelf = buildShelf(
      input({
        games: [
          game({ id: 'Old', lastPlayedAt: NOW - 3_600_000 }),
          game({ id: 'Now', lastPlayedAt: NOW + 30_000 }),
        ],
      }),
    );
    assert.deepEqual(ids(shelf.hands), ['Now', 'Old']);
  });
});

/** N partidas terminadas con `hours` y HLTB 10, una por juego. */
const finishedGames = (
  count: number,
  hours: (index: number) => number,
): { games: ShelfGame[]; events: ShelfEvent[] } => {
  const games: ShelfGame[] = [];
  const events: ShelfEvent[] = [];
  for (let index = 0; index < count; index++) {
    const id = `done${index}`;
    games.push(
      game({
        id,
        status: 'beaten',
        hltbMain: 10,
        totalHours: hours(index),
        manualHours: [{ playthroughId: `${id}:1`, hours: hours(index) }],
      }),
    );
    events.push(event(id, 'completed', at(1, 20, 0, 0, 2025)));
  }
  return { games, events };
};

describe('buildShelf: el ritmo', () => {
  it('sin 8 partidas terminadas el ratio es 1 y se dice', () => {
    const seven = finishedGames(7, () => 20);
    const pace = buildShelf(input(seven)).pace;
    assert.equal(pace.ratio, 1);
    assert.equal(pace.ratioKnown, false);
    assert.equal(pace.ratioSample, 7);
  });

  it('con 8 es la mediana de horas / HLTB, sin infinitos, sin HLTB ni partidas a 0 h', () => {
    const eight = finishedGames(8, (index) => [8, 9, 10, 11, 12, 13, 14, 30][index] as number);
    const noise = [
      game({ id: 'endless', status: 'beaten', endless: true, hltbMain: 10, totalHours: 99 }),
      game({ id: 'nohltb', status: 'beaten', totalHours: 99 }),
      game({ id: 'zero', status: 'beaten', hltbMain: 10 }),
    ];
    const pace = buildShelf(
      input({
        games: [...eight.games, ...noise],
        events: [
          ...eight.events,
          event('endless', 'completed', at(2, 20, 0, 0, 2025)),
          event('nohltb', 'completed', at(2, 20, 0, 0, 2025)),
          event('zero', 'completed', at(2, 20, 0, 0, 2025)),
        ],
        sessions: [session('endless', at(1, 20, 0, 0, 2025), 99 * 60)],
      }),
    ).pace;
    assert.equal(pace.ratioKnown, true);
    assert.equal(pace.ratioSample, 8);
    assert.equal(pace.ratio, 1.15); // (11 + 12) / 2 / 10
  });

  it('una partida que se terminó y luego se dejó no cuenta en el ratio', () => {
    const eight = finishedGames(8, () => 20);
    eight.events.push(event('done0', 'dropped', at(3, 20, 0, 0, 2025)));
    assert.equal(buildShelf(input(eight)).pace.ratioSample, 7);
  });

  it('la tarde: mediana de las sesiones medidas de 5 min o más, con 5 como mínimo', () => {
    const four = [30, 60, 90, 120].map((minutes, index) =>
      session('a', daysAgo(index + 1), minutes),
    );
    const noise = [session('a', daysAgo(10), 4), session('a', daysAgo(11), 300, { manual: true })];
    const games = [game({ id: 'a' })];
    assert.equal(buildShelf(input({ games, sessions: [...four, ...noise] })).pace.eveningMin, null);
    const five = [...four, session('a', daysAgo(9), 100)];
    const pace = buildShelf(input({ games, sessions: [...five, ...noise] })).pace;
    assert.equal(pace.eveningMin, 90);
    assert.equal(pace.eveningSample, 5);
  });

  it('las horas por semana salen de 3 partidas terminadas casi todo medidas', () => {
    const games: ShelfGame[] = [];
    const sessions: ShelfSession[] = [];
    const events: ShelfEvent[] = [];
    // 20 h en dos semanas (10/semana), 30 h en tres (10/semana), 12 h en 2 días (1 semana: 12).
    const plan: [string, number, number][] = [
      ['w1', 20, 14],
      ['w2', 30, 21],
      ['w3', 12, 2],
    ];
    for (const [id, hours, days] of plan) {
      const start = at(1, 20, 0, 3, 2026);
      games.push(game({ id, status: 'beaten', totalHours: hours }));
      sessions.push(session(id, start, hours * 60));
      events.push(event(id, 'completed', start + days * 86_400_000, { precision: 'datetime' }));
    }
    // Una con poco medido (60 % a mano) no entra.
    games.push(
      game({
        id: 'manual',
        status: 'beaten',
        manualHours: [{ playthroughId: 'manual:1', hours: 6 }],
      }),
    );
    sessions.push(session('manual', at(1, 20, 0, 3, 2026), 4 * 60));
    events.push(event('manual', 'completed', at(2, 20, 0, 3, 2026)));

    const pace = buildShelf(input({ games, sessions, events })).pace;
    assert.equal(pace.weekSource, 'finished');
    assert.equal(pace.weekSample, 3);
    assert.equal(pace.weekHours, 10);
  });

  it('sin muestra, las horas medidas de las últimas 8 semanas entre 8; sin ninguna, null', () => {
    const games = [game({ id: 'a' })];
    const recent = [
      session('a', daysAgo(3), 8 * 60),
      session('a', daysAgo(55), 8 * 60),
      session('a', daysAgo(57), 50 * 60), // fuera de las 8 semanas
      session('a', daysAgo(5), 50 * 60, { manual: true }),
    ];
    const pace = buildShelf(input({ games, sessions: recent })).pace;
    assert.equal(pace.weekSource, 'recent');
    assert.equal(pace.weekHours, 2);
    const none = buildShelf(input({ games, sessions: [session('a', daysAgo(80), 60)] })).pace;
    assert.equal(none.weekHours, null);
    assert.equal(none.weekSource, null);
  });

  // HOM-H1: con unos minutos medidos, todos de hoy, salían «692 weeks to the
  // credits» y «0 hours a week».
  it('unos minutos de una tarde no son un ritmo', () => {
    const games = [game({ id: 'a', hltbMain: 16, totalHours: 0.07 })];
    const today = [session('a', NOW - 3 * 3_600_000, 4), session('a', NOW - 3_600_000, 3)];
    const pace = buildShelf(input({ games, sessions: today })).pace;
    assert.equal(pace.weekHours, null);
    assert.equal(pace.weekSource, null);
    // Aunque fueran horas: un solo día no da para un ritmo semanal.
    const oneLongDay = buildShelf(input({ games, sessions: [session('a', daysAgo(1), 600)] }));
    assert.equal(oneLongDay.pace.weekHours, null);
  });

  it('por debajo de una hora a la semana, sin ritmo', () => {
    const games = [game({ id: 'a' })];
    // 2 h en 8 semanas: 0,25 h a la semana.
    const thin = [session('a', daysAgo(3), 60), session('a', daysAgo(50), 60)];
    assert.equal(buildShelf(input({ games, sessions: thin })).pace.weekHours, null);
  });

  it('con dos semanas de historia, entre dos semanas y no entre ocho', () => {
    const games = [game({ id: 'a' })];
    // 10 h hace 3 días y 10 h hace 14: lo medido cubre dos semanas.
    const sessions = [session('a', daysAgo(3), 600), session('a', daysAgo(14), 600)];
    const pace = buildShelf(input({ games, sessions })).pace;
    assert.equal(pace.weekSource, 'recent');
    assert.ok(pace.weekHours !== null && Math.abs(pace.weekHours - 10) < 0.2, `${pace.weekHours}`);
  });
});

describe('weeksAtPace', () => {
  it('medias semanas, «over-a-year» pasado el año, null sin ritmo que valga', () => {
    assert.equal(weeksAtPace(68, 10.6), 6.5);
    assert.equal(weeksAtPace(16, 1), 16);
    assert.equal(weeksAtPace(60, 1), 'over-a-year');
    assert.equal(weeksAtPace(16, 0.008), null);
    assert.equal(weeksAtPace(16, null), null);
  });
});

describe('buildShelf: en tus manos', () => {
  it('Playing no infinitos, el jugado más recientemente delante y lo vivo antes que nada', () => {
    const games = [
      game({ id: 'old', lastPlayedAt: daysAgo(10) }),
      game({ id: 'new', lastPlayedAt: daysAgo(1) }),
      game({ id: 'never' }),
      game({ id: 'endless', endless: true, lastPlayedAt: daysAgo(0) }),
      game({ id: 'beaten', status: 'beaten', lastPlayedAt: daysAgo(0) }),
    ];
    assert.deepEqual(ids(buildShelf(input({ games })).hands), ['new', 'old', 'never']);

    const live = games.map((item) =>
      item.id === 'old'
        ? { ...item, live: { since: NOW - 60_000, remote: true, deviceName: 'Deck' } }
        : item,
    );
    assert.deepEqual(ids(buildShelf(input({ games: live })).hands), ['old', 'new', 'never']);
  });

  it('apagado con más de 60 días sin tocarlo, encendido con 60 justos', () => {
    const games = [
      game({ id: 'sixty', lastPlayedAt: daysAgo(60) }),
      game({ id: 'sixtyone', lastPlayedAt: daysAgo(61) }),
      // Sin jugar nunca: cuenta desde que pasó a Playing.
      game({ id: 'held' }),
    ];
    const hands = buildShelf(
      input({ games, events: [event('held', 'started', daysAgo(200))] }),
    ).hands;
    const cold = Object.fromEntries(hands.map((hand) => [hand.id, hand.cold]));
    assert.deepEqual(cold, { sixty: false, sixtyone: true, held: true });
    assert.equal(hands.find((hand) => hand.id === 'held')?.heldDays, 200);
  });

  it('horas, progreso, créditos, última tarde, notas y la última sesión', () => {
    const sessions = [
      session('a', at(20, 18), 30, { note: 'first' }),
      session('a', at(20, 22), 60, { note: '  ' }),
      session('a', at(22, 20), 45, { note: 'second' }),
      session('a', at(23, 20), 20, { note: 'third' }),
      session('a', at(24, 20), 50, { note: 'fourth' }),
      session('a', at(24, 23), 40),
      session('a', at(1, 20, 0, 0), 600, { manual: true }),
    ];
    const [hand] = buildShelf(
      input({
        games: [game({ id: 'a', hltbMain: 20, totalHours: 15, lastPlayedAt: at(24, 23) })],
        sessions,
      }),
    ).hands;
    assert.ok(hand);
    assert.equal(hand.progress, 0.75);
    assert.equal(hand.toCredits, 5);
    assert.deepEqual(hand.lastEvening, { day: dayStart(at(24, 20)), seconds: 90 * 60 });
    assert.equal(hand.evenings, 4);
    assert.equal(hand.measuredSessions, 6);
    assert.equal(hand.daysSinceLast, 1);
    assert.deepEqual(
      hand.notes.map((note) => note.text),
      ['fourth', 'third', 'second'],
    );
    assert.equal(hand.lastSessionId, sessions[5]?.id);
  });

  it('V13-5: la nota de una sentada de madrugada lleva el día de juego; la de una a mano, su fecha', () => {
    const [hand] = buildShelf(
      input({
        games: [game({ id: 'a', totalHours: 2 })],
        sessions: [
          // Martes 24 a las 02:30: la noche del lunes 23.
          session('a', at(24, 2, 30), 30, { note: 'late' }),
          session('a', at(22, 0, 0), 60, { note: 'by hand', manual: true }),
        ],
      }),
    ).hands;
    assert.ok(hand);
    assert.deepEqual(
      hand.notes.map((note) => [note.text, note.day]),
      [
        ['late', dayStart(at(23))],
        ['by hand', dayStart(at(22))],
      ],
    );
  });

  it('pasados los créditos el progreso pasa de 1 y no faltan horas', () => {
    const [hand] = buildShelf(
      input({ games: [game({ id: 'a', hltbMain: 10, totalHours: 12 })] }),
    ).hands;
    assert.equal(hand?.progress, 1.2);
    assert.equal(hand?.toCredits, 0);
    assert.equal(hand?.lastSessionId, null);
  });
});

describe('buildShelf: enchufados', () => {
  it('infinitos con sesión en 45 días; 46 ya no', () => {
    const games = [
      game({ id: 'in', endless: true, status: 'resting' }),
      game({ id: 'out', endless: true }),
    ];
    const sessions = [session('in', daysAgo(45), 60), session('out', daysAgo(46), 60)];
    assert.deepEqual(ids(buildShelf(input({ games, sessions })).plugged), ['in']);
  });

  it('la luz: encendida hasta 14 días, templada hasta 30, apagada después; 4 como mucho', () => {
    const ages = [0, 14, 15, 30, 31];
    const games = ages.map((age) => game({ id: `e${age}`, endless: true }));
    const sessions = ages.map((age) => session(`e${age}`, daysAgo(age), 60));
    const plugged = buildShelf(input({ games, sessions })).plugged;
    assert.deepEqual(
      plugged.map((cartridge) => [cartridge.id, cartridge.light]),
      [
        ['e0', 'lit'],
        ['e14', 'lit'],
        ['e15', 'warm'],
        ['e30', 'warm'],
      ],
    );
  });

  it('el último tramo de tardes, en este PC si las tiene aquí', () => {
    const games = [game({ id: 'e', endless: true, totalHours: 400 })];
    const sessions = [
      session('e', daysAgo(20), 60),
      session('e', daysAgo(10), 60),
      session('e', daysAgo(7), 60),
      session('e', daysAgo(7, 23), 60),
      session('e', daysAgo(5), 60),
      session('e', daysAgo(2), 60, { deviceId: 'deck' }),
    ];
    const [cartridge] = buildShelf(input({ games, sessions })).plugged;
    assert.equal(cartridge?.hours, 400);
    assert.equal(cartridge?.daysSinceLast, 2);
    assert.deepEqual(cartridge?.stretch, {
      evenings: 3,
      from: dayStart(daysAgo(10)),
      to: dayStart(daysAgo(5)),
      thisDevice: true,
    });
    const elsewhere = buildShelf(input({ games, sessions, thisDeviceId: 'laptop' })).plugged[0];
    assert.deepEqual(elsewhere?.stretch, {
      evenings: 4,
      from: dayStart(daysAgo(10)),
      to: dayStart(daysAgo(2)),
      thisDevice: false,
    });
  });
});

describe('buildShelf: la pila', () => {
  it('los fijados en el orden de Up next, con tipos, acumulados y total', () => {
    const eight = finishedGames(8, () => 15); // ratio 1.5
    const plan = [
      planned({ id: 'second', hltbMain: 10, pinnedAt: daysAgo(20) }),
      planned({ id: 'first', hltbMain: 4, pinnedAt: daysAgo(30) }),
      planned({ id: 'untimed', pinnedAt: daysAgo(10) }),
      planned({
        id: 'unreleased',
        hltbMain: 30,
        pinnedAt: daysAgo(5),
        release: releasedOn(at(10, 0, 0, 1, 2027)),
      }),
      planned({ id: 'third', hltbMain: 2, pinnedAt: daysAgo(1) }),
      planned({ id: 'loose', hltbMain: 8 }),
    ];
    const games = [...eight.games, game({ id: 'a', lastPlayedAt: daysAgo(1) })];
    // 3 h/semana en 8 semanas: dos días (uno solo no es un ritmo) y una
    // sesión de hace más de 8 semanas para que lo medido las cubra enteras.
    const sessions = [
      session('a', daysAgo(1), 12 * 60),
      session('a', daysAgo(30), 12 * 60),
      session('a', daysAgo(70), 1),
    ];
    const pile = buildShelf(input({ games, events: eight.events, planned: plan, sessions })).pile;

    assert.deepEqual(ids(pile.slabs), ['first', 'second', 'untimed', 'unreleased', 'third']);
    assert.deepEqual(
      pile.slabs.map((slab) => [slab.kind, slab.yours, slab.fromHours, slab.toHours]),
      [
        ['timed', 6, 0, 6],
        ['timed', 15, 6, 21],
        ['untimed', null, 21, 21],
        ['unreleased', 45, 21, 21],
        ['timed', 3, 21, 24],
      ],
    );
    assert.equal(pile.slabs[3]?.releaseDay, dayStart(at(10, 0, 0, 1, 2027)));
    assert.equal(pile.slabs[0]?.pinnedDays, 30);
    assert.deepEqual(pile.total, { timed: 3, hours: 24, weeks: 8 });
  });

  it('sin horas por semana, el total no habla de semanas', () => {
    const pile = buildShelf(
      input({ planned: [planned({ id: 'p', hltbMain: 5, pinnedAt: daysAgo(1) })] }),
    ).pile;
    assert.deepEqual(pile.total, { timed: 1, hours: 5, weeks: null });
  });
});

describe('buildShelf: la puerta y lo encargado', () => {
  it('en la puerta: no fijados, con día, de hoy a hace 60 días; el más reciente delante', () => {
    const plan = [
      planned({ id: 'today', release: releasedOn(at(25, 0, 0)) }),
      planned({ id: 'sixty', release: releasedOn(daysAgo(60, 0)), plannedAt: daysAgo(300) }),
      planned({ id: 'sixtyone', release: releasedOn(daysAgo(61, 0)) }),
      planned({ id: 'pinned', pinnedAt: daysAgo(3), release: releasedOn(daysAgo(3, 0)) }),
      planned({
        id: 'month',
        release: { releaseDate: daysAgo(3, 0), releaseDatePrecision: 'month', releaseYear: 2026 },
      }),
      planned({ id: 'ten', hltbMain: 10, release: releasedOn(daysAgo(10, 0)) }),
    ];
    const door = buildShelf(input({ planned: plan })).door;
    assert.deepEqual(ids(door), ['today', 'ten', 'sixty']);
    assert.deepEqual(
      door.map((parcel) => [parcel.daysOut, parcel.planDays, parcel.yours]),
      [
        [0, 100, null],
        [10, 100, 10],
        [60, 300, null],
      ],
    );
  });

  it('8 como mucho en la puerta', () => {
    const plan = Array.from({ length: 10 }, (_, index) =>
      planned({ id: `d${index}`, release: releasedOn(daysAgo(index + 1, 0)) }),
    );
    assert.equal(buildShelf(input({ planned: plan })).door.length, 8);
  });

  it('encargados: de mañana a 90 días, el más cercano primero, 4 como mucho, con su muesca', () => {
    const ahead = (days: number): number => new Date(2026, 10, 25 + days).getTime();
    const plan = [
      planned({ id: 'ninety', release: releasedOn(ahead(90)) }),
      planned({ id: 'ninetyone', release: releasedOn(ahead(91)) }),
      planned({ id: 'tomorrow', release: releasedOn(ahead(1)) }),
      planned({ id: 'fourteen', release: releasedOn(ahead(14)) }),
      planned({ id: 'pinned', pinnedAt: daysAgo(1), release: releasedOn(ahead(5)) }),
    ];
    const games = [game({ id: 'a' })];
    // 7 h/semana: 56 h en 8 semanas, en dos días (y historia de más de 8).
    const sessions = [
      session('a', daysAgo(1), 28 * 60),
      session('a', daysAgo(30), 28 * 60),
      session('a', daysAgo(70), 1),
    ];
    const order = buildShelf(input({ planned: plan, games, sessions })).order;
    assert.deepEqual(ids(order), ['tomorrow', 'fourteen', 'ninety']);
    assert.deepEqual(
      order.map((parcel) => [parcel.daysLeft, parcel.depthHours]),
      [
        [1, 1],
        [14, 14],
        [90, 90],
      ],
    );
    const many = Array.from({ length: 6 }, (_, index) =>
      planned({ id: `o${index}`, release: releasedOn(ahead(index + 1)) }),
    );
    assert.equal(buildShelf(input({ planned: many })).order.length, 4);
    assert.equal(buildShelf(input({ planned: many })).order[0]?.depthHours, null);
  });

  it('un fijado sin salir se queda en la pila y no va a lo encargado', () => {
    const shelf = buildShelf(
      input({
        planned: [planned({ id: 'p', pinnedAt: daysAgo(1), release: releasedOn(at(30, 0, 0)) })],
      }),
    );
    assert.deepEqual(ids(shelf.pile.slabs), ['p']);
    assert.equal(shelf.pile.slabs[0]?.kind, 'unreleased');
    assert.deepEqual(shelf.order, []);
  });
});

describe('buildShelf: la balda del año', () => {
  it('solo las partidas terminadas este año, en orden, con las horas de ESA partida', () => {
    const games = [
      game({
        id: 'twice',
        status: 'beaten',
        hltbMain: 10,
        totalHours: 30,
        manualHours: [{ playthroughId: 'twice:1', hours: 18 }],
      }),
      game({ id: 'last-year', status: 'beaten' }),
      game({ id: 'undated', status: 'beaten' }),
      game({ id: 'endless', endless: true, status: 'beaten' }),
    ];
    const sessions = [
      session('twice', at(1, 20, 0, 5), 12 * 60, { playthroughId: 'twice:2' }),
      session('twice', at(2, 20, 0, 5), 60, { manual: true, playthroughId: 'twice:2' }),
    ];
    const events = [
      event('twice', 'completed', at(1, 0, 0, 0, 2025)),
      event('twice', 'completed', at(3, 20, 0, 5), { playthroughId: 'twice:2' }),
      event('last-year', 'completed', at(31, 23, 50, 11, 2025), { precision: 'datetime' }),
      event('undated', 'completed', at(3, 20, 0, 4), { precision: 'unknown' }),
      event('endless', 'completed', at(3, 20, 0, 4)),
      event('twice', 'completed', at(1, 0, 10, 0, 2026), {
        playthroughId: 'twice:3',
        precision: 'datetime',
      }),
    ];
    const finished = buildShelf(input({ games, sessions, events })).finished;
    assert.equal(finished.year, 2026);
    assert.deepEqual(
      finished.spines.map((spine) => [spine.key, spine.hours, spine.day]),
      [
        ['twice:3', 0, dayStart(at(1, 0, 10, 0, 2026))],
        ['twice:2', 13, dayStart(at(3, 20, 0, 5))],
      ],
    );
    assert.equal(finished.hours, 13);
    assert.equal(finished.daysLeft, 36);
  });

  it('los años de la silueta: del primer terminado a hoy, vacíos incluidos', () => {
    const games = [
      game({ id: 'twice', status: 'beaten', hltbMain: 10 }),
      game({ id: 'old', status: 'beaten', manualHours: [{ playthroughId: 'old:1', hours: 7 }] }),
      game({ id: 'undated', status: 'beaten' }),
      game({ id: 'endless', endless: true, status: 'beaten' }),
    ];
    const sessions = [session('twice', at(1, 20, 0, 5), 12 * 60, { playthroughId: 'twice:2' })];
    const events = [
      event('old', 'completed', at(31, 23, 50, 11, 2023), { precision: 'datetime' }),
      event('twice', 'completed', at(1, 0, 0, 0, 2025)),
      event('twice', 'completed', at(3, 20, 0, 5), { playthroughId: 'twice:2' }),
      event('undated', 'completed', at(3, 20, 0, 4, 2019), { precision: 'unknown' }),
      event('endless', 'completed', at(3, 20, 0, 4, 2018)),
    ];
    const shelf = buildShelf(input({ games, sessions, events }));
    assert.deepEqual(shelf.years, [
      { year: 2023, finished: 1, hours: 7 },
      { year: 2024, finished: 0, hours: 0 },
      { year: 2025, finished: 1, hours: 0 },
      { year: 2026, finished: 1, hours: 12 },
    ]);
    // El año de hoy cuenta lo mismo que la balda.
    const today = shelf.years.at(-1);
    assert.equal(today?.finished, shelf.finished.finished);
    assert.equal(today?.hours, shelf.finished.hours);
  });

  it('sin nada terminado no hay años', () => {
    assert.deepEqual(buildShelf(input({})).years, []);
  });

  // P3-H12: un «Beaten» tecleado en 2030 no crea años por venir; está en la
  // balda de este año, con su fecha tecleada y marcado como futuro.
  it('a finish dated after this year stands on this year shelf and adds no years', () => {
    const games = [game({ id: 'now', status: 'beaten' }), game({ id: 'later', status: 'beaten' })];
    const events = [
      event('now', 'completed', at(3, 20, 0, 5)),
      event('later', 'completed', at(1, 0, 0, 0, 2030), { precision: 'day' }),
    ];
    const shelf = buildShelf(input({ games, events }));
    // V19-M2-3: it stands on the shelf, but «Finished in 2026» counts 1.
    assert.deepEqual(
      shelf.years.map((year) => [year.year, year.finished]),
      [[2026, 1]],
    );
    assert.equal(shelf.finished.spines.length, 2, 'both stand on the shelf');
    assert.equal(shelf.finished.finished, 1, 'only one has happened');
    const later = shelf.finished.spines.find((spine) => spine.gameId === 'later');
    assert.equal(later?.future, true);
    assert.equal(later?.day, dayStart(at(1, 0, 0, 0, 2030)));
    assert.equal(shelf.finished.spines.find((spine) => spine.gameId === 'now')?.future, false);
  });
});

describe('buildShelf: lo dejado no sale', () => {
  it('un juego dejado o abandonado, aunque esté a punto de acabar, no está en ningún sitio', () => {
    const games = [
      game({ id: 'dropped', status: 'dropped', hltbMain: 20, totalHours: 18 }),
      game({ id: 'resting', status: 'resting', hltbMain: 20, totalHours: 19 }),
      game({ id: 'droppedEndless', status: 'dropped', endless: true, totalHours: 40 }),
    ];
    const shelf = buildShelf(
      input({
        games,
        sessions: games.map((item) => session(item.id, daysAgo(2), 60)),
        events: [
          event('dropped', 'dropped', daysAgo(3)),
          event('resting', 'resting', daysAgo(3)),
          event('droppedEndless', 'dropped', daysAgo(1)),
        ],
      }),
    );
    const places = [
      ...ids(shelf.hands),
      ...ids(shelf.plugged),
      ...ids(shelf.pile.slabs),
      ...ids(shelf.door),
      ...ids(shelf.order),
      ...shelf.finished.spines.map((spine) => spine.gameId),
    ];
    assert.deepEqual(places, []);
    assert.equal(Object.hasOwn(shelf, 'dust'), false);
  });
});

describe('buildShelf: un sitio por juego', () => {
  it('ningún juego ni planeado sale en dos sitios', () => {
    const games = [
      game({ id: 'hand', lastPlayedAt: daysAgo(1), hltbMain: 10, totalHours: 9 }),
      game({ id: 'plug', endless: true, status: 'playing' }),
    ];
    const ahead = (days: number): number => new Date(2026, 10, 25 + days).getTime();
    const plan = [
      planned({
        id: 'pile',
        hltbMain: 5,
        pinnedAt: daysAgo(2),
        release: releasedOn(daysAgo(5, 0)),
      }),
      planned({ id: 'door', release: releasedOn(daysAgo(5, 0)) }),
      planned({ id: 'order', release: releasedOn(ahead(5)) }),
    ];
    const shelf = buildShelf(
      input({
        games,
        planned: plan,
        sessions: [session('plug', daysAgo(1), 60), session('hand', daysAgo(1), 60)],
      }),
    );
    const places = [
      ...ids(shelf.hands),
      ...ids(shelf.plugged),
      ...ids(shelf.pile.slabs),
      ...ids(shelf.door),
      ...ids(shelf.order),
    ];
    assert.deepEqual(places, ['hand', 'plug', 'pile', 'door', 'order']);
    assert.equal(new Set(places).size, places.length);
  });

  it('el pie es el de siempre', () => {
    const footer = buildShelf(
      input({ games: [game({ id: 'a' })], sessions: [session('a', daysAgo(1), 60)] }),
    ).footer;
    assert.equal(footer.daysSinceLast, 1);
    // Un solo día no es una racha (HOM-H11: «On a 1-day run»).
    assert.equal(footer.run, null);
  });

  it('la racha: desde dos días seguidos; con uno solo, la última de verdad', () => {
    const games = [game({ id: 'a' })];
    const footerOf = (days: number[]): ReturnType<typeof buildShelf>['footer'] =>
      buildShelf(input({ games, sessions: days.map((ago) => session('a', daysAgo(ago), 30)) }))
        .footer;
    assert.deepEqual(footerOf([0, 1]).run, { kind: 'current', days: 2 });
    // Hoy solo, y antes una de tres días: se dice esa.
    assert.deepEqual(footerOf([0, 5, 6, 7]).run, {
      kind: 'last',
      days: 3,
      from: dayStart(daysAgo(7)),
      to: dayStart(daysAgo(5)),
    });
    assert.equal(footerOf([0]).run, null);
  });
});

describe('finishOdds', () => {
  const odds = (patch: Partial<OddsGame>): OddsGame => ({
    endless: false,
    hltbMain: 15,
    hours: 1,
    finished: false,
    ...patch,
  });

  it('por tramo de duración: con 5 juegos hay frase, con 4 no', () => {
    const four = [
      odds({ finished: true }),
      odds({ finished: true }),
      odds({}),
      odds({}),
      // Fuera de la cuenta: infinitos, sin empezar y sin HLTB.
      odds({ endless: true, finished: true }),
      odds({ hours: 0 }),
      odds({ hltbMain: null, finished: true }),
    ];
    assert.equal(finishOdds({ hltbMain: 20, hours: 0 }, finishTableOf(four)), null);
    const five = [...four, odds({ hltbMain: 10, finished: true })];
    assert.deepEqual(finishOdds({ hltbMain: 20, hours: 0 }, finishTableOf(five)), {
      kind: 'length',
      from: 10,
      to: 25,
      percent: 60,
      started: 5,
      finished: 3,
    });
    // 25 h ya es del tramo siguiente.
    assert.equal(finishOdds({ hltbMain: 25, hours: 0 }, finishTableOf(five)), null);
    assert.equal(finishOdds({ hltbMain: null, hours: 3 }, finishTableOf(five)), null);
  });

  it('por avance: el más lejano alcanzado con muestra, y si no, el tramo', () => {
    const library = [
      ...Array.from({ length: 5 }, () => odds({ hours: 8, finished: true })), // ≥ 50 %
      ...Array.from({ length: 4 }, () => odds({ hours: 12 })), // ≥ 75 %, solo 4
      odds({ hours: 2 }),
    ];
    const table = finishTableOf(library);
    // Al 80 %: el grupo del 75 % tiene 4 (no llega), así que habla de la mitad.
    assert.deepEqual(finishOdds({ hltbMain: 15, hours: 12 }, table), {
      kind: 'reach',
      share: 0.5,
      percent: 56,
      started: 9,
      finished: 5,
    });
    // Al 30 %: un cuarto del camino.
    assert.deepEqual(finishOdds({ hltbMain: 10, hours: 3 }, table), {
      kind: 'reach',
      share: 0.25,
      percent: 56,
      started: 9,
      finished: 5,
    });
    // Al 10 %: por duración.
    assert.equal(finishOdds({ hltbMain: 15, hours: 1.5 }, table)?.kind, 'length');
  });

  it('la estantería trae la tabla: terminado es Beaten o una partida con completed', () => {
    const games = [
      ...Array.from({ length: 3 }, (_, index) =>
        game({ id: `b${index}`, status: 'beaten', hltbMain: 5, totalHours: 5 }),
      ),
      game({ id: 'replay', status: 'playing', hltbMain: 5, totalHours: 6 }),
      game({ id: 'quit', status: 'dropped', hltbMain: 5, totalHours: 1 }),
    ];
    const shelf = buildShelf(
      input({ games, events: [event('replay', 'completed', daysAgo(400))] }),
    );
    assert.deepEqual(finishOdds({ hltbMain: 5, hours: 0 }, shelf.odds), {
      kind: 'length',
      from: 0,
      to: 10,
      percent: 80,
      started: 5,
      finished: 4,
    });
  });
});
