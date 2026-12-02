// QUÉ BLINDA (lectura de Home con 53 juegos): las cajas pequeñas de «In your
// hands» no se encogen hasta ser ilegibles (caben las que caben enteras y el
// resto va a un «+N»), y la calle de «On order» vacía dice qué va en ella: los
// del Plan que salen pronto y NO están en Up next (los fijados siguen en la
// pila). Puro.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildShelf,
  ORDER_WINDOW_DAYS,
  type ShelfInput,
  type ShelfPlanned,
} from '../../../../../../shared/domain/home/shelf';
import { heroOf } from '../piece';
import { handsThatFit } from '../spineSize';
import { ORDER_EMPTY } from '../words';

const base = { caseWidth: 100, overlap: 14, moreWidth: 56 };

describe('handsThatFit', () => {
  it('si caben todas, todas y sin «+N»', () => {
    assert.equal(handsThatFit({ ...base, available: 14 + 86 * 3, total: 3 }), 3);
  });

  it('si no, las que caben enteras con sitio para el «+N»', () => {
    // 10 cajas en 500 px: (500 - 56 - 14) / 86 = 5 enteras.
    assert.equal(handsThatFit({ ...base, available: 500, total: 10 }), 5);
  });

  it('sin sitio, ninguna (solo el recuento)', () => {
    assert.equal(handsThatFit({ ...base, available: 40, total: 4 }), 0);
    assert.equal(handsThatFit({ ...base, available: 500, total: 0 }), 0);
  });
});

describe('REC-H15: el juego de delante', () => {
  const hands = (...list: string[]): { id: string; live: null }[] =>
    list.map((id) => ({ id, live: null }));

  it('lo traído a mano se queda mientras no se juegue otra cosa', () => {
    assert.equal(heroOf(hands('A', 'B'), { id: 'B', over: 'A' }), 'B');
  });

  it('jugar a otro (pasa a ser el primero) lo trae delante', () => {
    assert.equal(heroOf(hands('C', 'A', 'B'), { id: 'B', over: 'A' }), 'C');
  });

  it('una sesión en vivo manda; sin manos, nada', () => {
    assert.equal(
      heroOf(
        [
          { id: 'A', live: { since: 0, remote: false, deviceName: null } },
          { id: 'B', live: null },
        ],
        { id: 'B', over: 'A' },
      ),
      'A',
    );
    assert.equal(heroOf([], null), null);
  });
});

describe('«On order»: qué va ahí', () => {
  const NOW = new Date(2026, 11, 2, 12).getTime();
  const DAY = 86_400_000;
  const planned = (id: string, inDays: number, pinned: boolean): ShelfPlanned => ({
    id,
    title: id,
    coverUrl: null,
    heroUrl: null,
    endless: false,
    hltbMain: 10,
    pinnedAt: pinned ? NOW - DAY : null,
    release: {
      releaseDate: new Date(2026, 11, 2 + inDays).getTime(),
      releaseDatePrecision: 'day',
    } as ShelfPlanned['release'],
    plannedAt: NOW - 10 * DAY,
  });
  const input = (list: ShelfPlanned[]): ShelfInput => ({
    now: NOW,
    games: [],
    planned: list,
    sessions: [],
    events: [],
    unlocks: [],
    thisDeviceId: null,
  });

  it('los fijados que salen en 1 y 6 días están en la pila, no en la calle', () => {
    const shelf = buildShelf(input([planned('Rayman', 1, true), planned('Guns', 6, true)]));
    assert.equal(shelf.order.length, 0);
    assert.deepEqual(shelf.pile.slabs.map((slab) => [slab.id, slab.kind]).sort(), [
      ['Guns', 'unreleased'],
      ['Rayman', 'unreleased'],
    ]);
    assert.match(ORDER_EMPTY, new RegExp(`next ${ORDER_WINDOW_DAYS} days`));
    assert.match(ORDER_EMPTY, /Up next stay on the pile/);
  });

  it('sin fijar, van a la calle', () => {
    const shelf = buildShelf(input([planned('Rayman', 1, false)]));
    assert.deepEqual(
      shelf.order.map((item) => item.id),
      ['Rayman'],
    );
  });
});
