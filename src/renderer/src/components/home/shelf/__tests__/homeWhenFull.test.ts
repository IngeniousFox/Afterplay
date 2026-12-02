// QUÉ BLINDA (Home con una biblioteca de años, P2): los encargos que no caben en
// la calle se dicen («4 of 7»), los infinitos en curso tienen sitio y cuenta,
// la lista del «+N» se puede buscar por nombre, y un título larguísimo no se
// sale de su lomo. Puro.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildShelf,
  ORDER_MAX,
  type ShelfGame,
  type ShelfInput,
  type ShelfPlanned,
} from '../../../../../../shared/domain/home/shelf';
import { spineTitleLines } from '../spineSize';
import { filterByTitle, handsSub, onOrderSub } from '../words';

const NOW = new Date(2026, 11, 2, 12).getTime();
const DAY = 86_400_000;

const planned = (id: string, inDays: number): ShelfPlanned => ({
  id,
  title: id,
  coverUrl: null,
  heroUrl: null,
  endless: false,
  hltbMain: 10,
  pinnedAt: null,
  release: {
    releaseDate: new Date(2026, 11, 2 + inDays).getTime(),
    releaseDatePrecision: 'day',
  } as ShelfPlanned['release'],
  plannedAt: NOW - 10 * DAY,
});

const game = (id: string, status: ShelfGame['status'], endless: boolean): ShelfGame => ({
  id,
  title: id,
  coverUrl: null,
  heroUrl: null,
  status,
  endless,
  hltbMain: endless ? null : 20,
  totalHours: 5,
  lastPlayedAt: null,
  addedAt: NOW - 400 * DAY,
  sessionCount: 1,
  canLaunch: false,
  live: null,
  manualHours: [],
});

const session = (gameId: string, daysAgo: number): ShelfInput['sessions'][number] => ({
  id: `${gameId}-${daysAgo}`,
  playthroughId: `${gameId}-pt`,
  gameId,
  deviceId: null,
  startedAt: NOW - daysAgo * DAY,
  endedAt: NOW - daysAgo * DAY + 3_600_000,
  durationSec: 3600,
  manual: false,
  note: null,
});

const input = (parts: Partial<ShelfInput>): ShelfInput => ({
  now: NOW,
  games: [],
  planned: [],
  sessions: [],
  events: [],
  unlocks: [],
  thisDeviceId: null,
  ...parts,
});

describe('P2-H10: «On order» says when it shows only the nearest', () => {
  it('seven releases in 90 days: the street keeps the nearest four and counts all seven', () => {
    const days = [6, 20, 34, 59, 60, 61, 90];
    const shelf = buildShelf(input({ planned: days.map((d) => planned(`G${d}`, d)) }));
    assert.equal(shelf.order.length, ORDER_MAX);
    assert.equal(shelf.orderTotal, 7);
    assert.equal(
      onOrderSub(
        shelf.order.map((item) => item.daysLeft),
        shelf.orderTotal,
      ),
      'the nearest 4 of 7 on their way, the next in 6 days',
    );
  });

  it('all of them in the street: the words as before', () => {
    assert.equal(onOrderSub([25, 53], 2), '2 on their way, the next in 25 days');
    assert.equal(onOrderSub([25]), '1 on its way, in 25 days');
  });
});

describe('P2-I1: endless games in play have a place and a count', () => {
  const games = [
    game('Hands A', 'playing', false),
    game('Hands B', 'playing', false),
    game('Endless lately', 'playing', true),
    game('Endless years ago', 'playing', true),
    game('Endless resting', 'resting', true),
    game('Endless dropped', 'dropped', true),
  ];
  const sessions = [
    session('Endless lately', 3),
    session('Endless years ago', 2123),
    session('Endless resting', 400),
    session('Endless dropped', 2),
  ];
  const shelf = buildShelf(input({ games, sessions }));

  it('the hands keep the ones with credits; the endless in Playing are counted apart', () => {
    assert.deepEqual(shelf.hands.map((hand) => hand.id).sort(), ['Hands A', 'Hands B']);
    assert.equal(shelf.endlessPlaying, 2);
    assert.equal(
      handsSub(shelf.hands.length, shelf.endlessPlaying),
      'two on the go, plus two endless plugged in',
    );
    assert.equal(handsSub(66, 4), '66 on the go, plus four endless plugged in');
    assert.equal(handsSub(66, 0), '66 on the go');
  });

  it('the ones not played lately are listed (newest first), never the dropped one', () => {
    assert.deepEqual(
      shelf.plugged.map((cart) => cart.id),
      ['Endless lately'],
    );
    assert.deepEqual(
      shelf.unplugged.map((item) => item.id),
      ['Endless resting', 'Endless years ago'],
    );
  });
});

describe('P2-H9: the «+N» list can be searched by name', () => {
  const list = [{ title: 'Marrow Garden Origins' }, { title: 'Ōkami' }, { title: 'Gale Fall 64' }];

  it('by any part of the name, without case or accents', () => {
    assert.deepEqual(
      filterByTitle(list, 'GARDEN').map((item) => item.title),
      ['Marrow Garden Origins'],
    );
    assert.deepEqual(
      filterByTitle(list, 'oka').map((item) => item.title),
      ['Ōkami'],
    );
  });

  it('empty, all of them', () => {
    assert.equal(filterByTitle(list, '  ').length, 3);
  });
});

describe('P2-H8: a 300-letter title stays inside its spine', () => {
  it('a 150 px spine leaves room for seven lines and its hours, never fewer than one', () => {
    assert.equal(spineTitleLines(150), 7);
    assert.ok(spineTitleLines(150) * 15 + 17 + 3 <= 150 - 7);
    assert.equal(spineTitleLines(20), 1);
    assert.ok(spineTitleLines(96, true) < spineTitleLines(96));
  });
});
