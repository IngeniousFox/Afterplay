// QUE BLINDA: el «volver» de la página de un juego. Que cada entrada del
// historial recuerde de dónde se llegó (empujar, sustituir, volver a una ya
// vista o a una desconocida), y que el enlace diga a dónde vuelve con el
// nombre de la pantalla —o del otro juego— y caiga en Library o Plan cuando
// no se sabe, o cuando lo de antes era la página del mismo juego en la otra
// sección (acaba de cambiar de sitio).
//
// QUE ES REAL Y QUE ES DOBLE: todo real (funciones puras); el historial, a mano.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { backTargetFor, recordNavigation, type Trail, type TrailLocation } from '../backLink';

const at = (key: string, pathname: string, search = ''): TrailLocation => ({
  key,
  pathname,
  search,
});

describe('recordNavigation', () => {
  it('remembers where a pushed entry came from', () => {
    const start: Trail = new Map([['a', null]]);
    const trail = recordNavigation(start, at('a', '/sessions'), at('b', '/games/7'), 'PUSH');
    assert.deepEqual(trail.get('b'), { pathname: '/sessions', search: '' });
  });

  it('keeps the search of the place it came from', () => {
    const trail = recordNavigation(
      new Map(),
      at('a', '/plan', '?tab=upcoming'),
      at('b', '/plan/3'),
      'PUSH',
    );
    assert.deepEqual(trail.get('b'), { pathname: '/plan', search: '?tab=upcoming' });
  });

  it('a replaced entry inherits where the one it replaces came from', () => {
    let trail: Trail = new Map([['a', null]]);
    trail = recordNavigation(trail, at('a', '/home'), at('b', '/stats'), 'PUSH');
    trail = recordNavigation(trail, at('b', '/stats'), at('c', '/stats', '?tab=you'), 'REPLACE');
    assert.deepEqual(trail.get('c'), { pathname: '/home', search: '' });
  });

  it('going back to a known entry does not rewrite it', () => {
    let trail: Trail = new Map([['a', null]]);
    trail = recordNavigation(trail, at('a', '/home'), at('b', '/games'), 'PUSH');
    trail = recordNavigation(trail, at('b', '/games'), at('c', '/games/1'), 'PUSH');
    const back = recordNavigation(trail, at('c', '/games/1'), at('b', '/games'), 'POP');
    assert.equal(back, trail);
    assert.deepEqual(back.get('b'), { pathname: '/home', search: '' });
  });

  it('an entry never seen before does not know where it came from', () => {
    const trail = recordNavigation(new Map(), at('a', '/home'), at('z', '/games/9'), 'POP');
    assert.equal(trail.get('z'), null);
  });
});

describe('backTargetFor', () => {
  const library = { section: 'library' as const, gameId: '7' };
  const plan = { section: 'plan' as const, gameId: '3' };
  const noTitles = (): string | null => null;
  const from = (pathname: string, search = ''): { pathname: string; search: string } => ({
    pathname,
    search,
  });

  it('names the screen it goes back to', () => {
    const cases: [string, string, string][] = [
      ['/games', '', 'Library'],
      ['/plan', '', 'Plan'],
      ['/plan', '?tab=upcoming', 'Upcoming'],
      ['/sessions', '', 'Sessions'],
      ['/home', '', 'Home'],
      ['/stats', '?game=7', 'Stats'],
      ['/stats', '?tab=journey', 'Journey'],
      ['/talk', '', 'Talk'],
      ['/talk/abc', '', 'Talk'],
      ['/talk/notebook', '', 'Talk'],
      ['/settings/sync', '', 'Settings'],
    ];
    for (const [pathname, search, label] of cases) {
      assert.deepEqual(backTargetFor(from(pathname, search), library, noTitles), {
        kind: 'history',
        label,
      });
    }
  });

  it('opened directly, it goes to the game’s own list', () => {
    assert.deepEqual(backTargetFor(null, library, noTitles), {
      kind: 'route',
      label: 'Library',
      to: '/games',
    });
    assert.deepEqual(backTargetFor(null, plan, noTitles), {
      kind: 'route',
      label: 'Plan',
      to: '/plan',
    });
  });

  it('back to another game’s page says which game', () => {
    const titleOf = (id: string): string | null => (id === '5' ? 'Saga Two' : null);
    assert.deepEqual(backTargetFor(from('/games/5'), library, titleOf), {
      kind: 'history',
      label: 'Saga Two',
    });
    assert.deepEqual(backTargetFor(from('/plan/8'), library, titleOf), {
      kind: 'history',
      label: 'Previous game',
    });
  });

  it('the same game’s page in the other section counts as opened directly', () => {
    // Recién pasado del Plan a la biblioteca: /plan/7 ya no existe.
    assert.deepEqual(backTargetFor(from('/plan/7'), library, noTitles), {
      kind: 'route',
      label: 'Library',
      to: '/games',
    });
  });
});
