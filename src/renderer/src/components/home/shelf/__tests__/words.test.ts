// QUÉ BLINDA: las frases de la estantería de Home salen con los textos de la
// maqueta (horas, tardes y semanas a tu ritmo, la probabilidad de la caja) y
// los lomos solo llevan el nombre cuando cabe entero. Puro, sin React.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildShelf,
  type Shelf,
  type ShelfGame,
  type ShelfHand,
  type ShelfInput,
  type ShelfSession,
} from '../../../../../../shared/domain/home/shelf';
import { describe as describeBox } from '../describe';
import { lastEveningLine, progressLine, subOf } from '../piece';
import { spineKind, spineWidth } from '../spineSize';
import {
  aboutSpan,
  hm,
  longWord,
  oddsSentence,
  ordinal,
  remoteLiveWords,
  setDownSay,
  span,
  weekRateWord,
  weeksWord,
} from '../words';

describe('SYN-H10: Home dice lo mismo que la ficha de una sesión de otro PC', () => {
  const at = (hour: number, minute: number): number =>
    new Date(2026, 11, 2, hour, minute).getTime();
  const live = {
    since: at(14, 0),
    remote: true,
    deviceName: 'AP-PLAYTEST',
    lastSignal: at(14, 30),
  };

  it('con señal fresca, «Playing on X now»', () => {
    assert.equal(
      remoteLiveWords(live, at(14, 31), '24h'),
      'Playing on AP-PLAYTEST now, since 14:00',
    );
  });

  it('callada 4 minutos, nunca «right now»: «Still open…, last seen…»', () => {
    const words = remoteLiveWords(live, at(14, 34), '24h');
    assert.equal(words, 'Still open on AP-PLAYTEST, last seen at 14:30');
  });

  it('la de este PC no lleva esa frase', () => {
    assert.equal(remoteLiveWords({ ...live, remote: false }, at(14, 34), '24h'), null);
  });

  it('la caja dada la vuelta lleva la frase que le pasan, no «right now»', () => {
    const words = remoteLiveWords(live, at(14, 34), '24h');
    const hand = {
      ...({} as ShelfHand),
      live,
      notes: [],
      lastEvening: null,
      hltb: null,
      progress: null,
      hours: 0,
      canLaunch: false,
    } as ShelfHand;
    const box = describeBox(
      { place: 'hands', item: hand },
      { pace: null } as unknown as Shelf,
      null,
      words,
    );
    assert.ok(box.blurb.includes('Still open on AP-PLAYTEST, last seen at 14:30.'));
  });
});

describe('estantería: las palabras', () => {
  it('horas en «1h 33m»', () => {
    assert.equal(hm(1.55), '1h 33m');
    assert.equal(hm(0.67), '40m');
    assert.equal(hm(12), '12h');
    assert.equal(hm(0), '0m');
    assert.equal(hm(0.004), 'under 1m');
  });

  it('tardes si es corto, semanas a tu ritmo si no, horas sin ritmo', () => {
    const pace = { eveningMin: 100, weekHours: 10.8 };
    assert.equal(span(1.5, pace), 'one evening');
    assert.equal(span(4, pace), 'three evenings');
    assert.equal(span(68, pace), 'six and a half weeks');
    assert.equal(span(198, pace), 'eighteen and a half weeks');
    assert.equal(span(68, { eveningMin: null, weekHours: null }), 'about 68 hours');
    assert.equal(span(3, { eveningMin: null, weekHours: 10 }), 'a week');
    assert.equal(weeksWord(16), 'sixteen weeks');
    assert.equal(longWord(730), 'fourteen years');
    assert.equal(longWord(30), 'seven months');
  });

  it('la probabilidad de la caja, por avance y por duración', () => {
    assert.equal(
      oddsSentence({ kind: 'reach', share: 0.75, percent: 87, started: 40, finished: 35 }),
      'You finish 87% of the games you take three quarters of the way.',
    );
    assert.equal(
      oddsSentence({ kind: 'length', from: 0, to: 10, percent: 73, started: 30, finished: 22 }),
      'You finish 73% of the games under 10 hours that you start.',
    );
    assert.equal(
      oddsSentence({ kind: 'length', from: 50, to: Infinity, percent: 0, started: 5, finished: 0 }),
      'You started five games over 50 hours and finished none of them.',
    );
  });

  it('un lomo lleva el nombre entero o ninguno', () => {
    assert.equal(spineWidth(55.8), 134);
    assert.equal(spineWidth(0.1), 2);
    assert.equal(spineKind('Horizon Zero Dawn', 134, 150), 'wide');
    assert.equal(spineKind('Cairn', 43, 150), 'vertical');
    assert.equal(spineKind('Cairn', 10, 150), 'art');
    // 16 px de ancho: un renglón de unas 22 letras; un nombre más largo no se corta.
    assert.equal(spineKind('Scritchy Scratchy', 16, 150), 'vertical');
    assert.equal(spineKind('Librarian: Tidy Up the Arcane Library!', 16, 150), 'art');
  });
});

describe('estantería: «Set it down» dice qué estado le quedó', () => {
  it('On Hold para un juego con final, Resting para un endless', () => {
    assert.match(setDownSay('Lantern Bay', 'on_hold'), /^Lantern Bay is On Hold\./);
    assert.match(setDownSay('Orbit Orchard', 'resting'), /^Orbit Orchard is Resting\./);
  });
});

// HOM-H1: sin un ritmo que valga no hay semanas; pasado el año, no se cuentan.
describe('estantería: el ritmo dice algo creíble o nada', () => {
  it('pasado el año, «more than a year»; sin ritmo, horas', () => {
    assert.equal(span(60, { eveningMin: null, weekHours: 1 }), 'more than a year');
    assert.equal(span(16, { eveningMin: null, weekHours: 0.008 }), 'about 16 hours');
    assert.equal(aboutSpan(68, { eveningMin: 100, weekHours: 10.8 }), 'about six and a half weeks');
    assert.equal(aboutSpan(1.5, { eveningMin: 100, weekHours: 10.8 }), 'about one evening');
    assert.equal(aboutSpan(68, { eveningMin: null, weekHours: null }), 'about 68 hours');
    assert.equal(aboutSpan(600, { eveningMin: null, weekHours: 2 }), 'more than a year');
  });

  it('nunca «0 hours a week» ni «1 hours»', () => {
    assert.equal(weekRateWord(1.2), '1 hour');
    assert.equal(weekRateWord(0.2), '1 hour');
    assert.equal(weekRateWord(10.6), '11 hours');
  });
});

const NOW = new Date(2026, 11, 1, 21, 0).getTime();
const playing = (patch: Partial<ShelfGame>): ShelfGame => ({
  id: 'g',
  title: 'Saltmarsh Tales',
  coverUrl: null,
  heroUrl: null,
  status: 'playing',
  endless: false,
  hltbMain: 16,
  totalHours: 0,
  lastPlayedAt: null,
  sessionCount: 0,
  canLaunch: true,
  live: null,
  manualHours: [],
  ...patch,
});
const shelfOf = (patch: Partial<ShelfInput>): Shelf =>
  buildShelf({
    now: NOW,
    games: [],
    planned: [],
    sessions: [],
    events: [],
    unlocks: [],
    thisDeviceId: 'pc',
    ...patch,
  });
const minutesToday = (minutes: number, hour: number, id: string): ShelfSession => {
  const startedAt = new Date(2026, 11, 1, hour).getTime();
  return {
    id,
    playthroughId: 'g:1',
    gameId: 'g',
    deviceId: 'pc',
    startedAt,
    endedAt: startedAt + minutes * 60_000,
    durationSec: minutes * 60,
    manual: false,
    note: null,
  };
};

describe('estantería: la caja de un juego en tus manos', () => {
  it('cuatro minutos medidos hoy: sin semanas absurdas', () => {
    const shelf = shelfOf({
      games: [playing({ totalHours: 4 / 60, lastPlayedAt: NOW - 3_600_000, sessionCount: 1 })],
      sessions: [minutesToday(4, 19, 's1')],
      events: [
        {
          gameId: 'g',
          playthroughId: 'g:1',
          type: 'started',
          at: NOW - 7_200_000,
          precision: 'datetime',
        },
      ],
    });
    const hand = shelf.hands[0] as ShelfHand;
    const told = describeBox({ place: 'hands', item: hand }, shelf, hand.id).blurb.join(' ');
    assert.doesNotMatch(told, /weeks/);
    assert.match(told, /about 16 hours from the credits/);
    assert.equal(
      progressLine(hand, shelf),
      '0% of the usual 16 hours. About 16 hours to the credits.',
    );
  });

  // HOM-H2: con horas a mano y sin sesiones, empezado hoy.
  it('horas a mano y nada medido: lo dice, aunque empezara hoy', () => {
    const shelf = shelfOf({
      games: [playing({ hltbMain: 8, totalHours: 5.5 })],
      events: [
        {
          gameId: 'g',
          playthroughId: 'g:1',
          type: 'started',
          at: NOW - 60_000,
          precision: 'datetime',
        },
      ],
    });
    const hand = shelf.hands[0] as ShelfHand;
    assert.equal(lastEveningLine(hand), '5h 30m in it, none of it timed by Afterplay.');
    assert.equal(
      lastEveningLine({ ...hand, hours: 0, heldDays: 0 }),
      'Just off the pile. No evenings yet.',
    );
    assert.equal(
      lastEveningLine({ ...hand, hours: 0, heldDays: 12 }),
      'Nothing measured here. 12 days in your hands.',
    );
  });

  // HOM-H4: la duración de la casa en el cartucho, nunca «0h».
  it('un enchufado de unos segundos no dice «0h»', () => {
    const shelf = shelfOf({
      games: [playing({ endless: true, status: 'resting', totalHours: 20 / 3600, hltbMain: null })],
      sessions: [minutesToday(1 / 3, 20, 's1')],
    });
    const cart = shelf.plugged[0];
    assert.ok(cart);
    assert.equal(subOf({ place: 'plugged', item: cart }, shelf), 'under 1m, last on 1 December');
  });
});

describe('estantería: la caja de una losa de la pila', () => {
  it('sin ritmo, solo las horas: ni semanas ni fecha de créditos', () => {
    const shelf = shelfOf({
      planned: [
        {
          id: 'p',
          title: 'Cocoon',
          coverUrl: null,
          heroUrl: null,
          endless: false,
          hltbMain: 10,
          pinnedAt: NOW - 86_400_000,
          release: { releaseDate: null, releaseDatePrecision: null, releaseYear: 2023 },
          plannedAt: NOW - 86_400_000,
        },
      ],
      games: [playing({})],
      sessions: [minutesToday(4, 19, 's1')],
    });
    const slab = shelf.pile.slabs[0];
    assert.ok(slab);
    const told = describeBox({ place: 'pile', item: slab, index: 0 }, shelf, null).blurb.join(' ');
    assert.equal(told, 'About 10 hours at the usual length.');
  });
});

describe('ordinal', () => {
  it('pasada la lista de palabras, el sufijo que toca', () => {
    assert.equal(ordinal(1), 'first');
    assert.deepEqual([21, 22, 23, 24, 111, 112, 113, 101].map(ordinal), [
      '21st',
      '22nd',
      '23rd',
      '24th',
      '111th',
      '112th',
      '113th',
      '101st',
    ]);
  });
});
