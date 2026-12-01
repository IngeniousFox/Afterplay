// QUÉ BLINDA: la plataforma de un playthrough que se crea sin preguntar es la
// misma en todas las puertas: 'Emulated' para un emulado, si no la primera
// plataforma oficial y, sin ninguna, 'PC'. Empezar un juego del Plan desde
// Home ponía 'Steam' a todos (HOM-H8). Puro.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GameDetail } from '../../../../shared/types';
import { promoteInputOf } from '../../components/home/shelf/shelfMoves';
import { defaultPlatformOf } from '../statusChange';

describe('defaultPlatformOf', () => {
  it('emulado, primera oficial o PC', () => {
    assert.equal(
      defaultPlatformOf({ isEmulated: true, officialPlatforms: ['Super Nintendo'] }),
      'Emulated',
    );
    assert.equal(
      defaultPlatformOf({ isEmulated: false, officialPlatforms: ['PlayStation 5', 'PC'] }),
      'PlayStation 5',
    );
    assert.equal(defaultPlatformOf({ isEmulated: false, officialPlatforms: null }), 'PC');
    assert.equal(defaultPlatformOf({ isEmulated: false, officialPlatforms: [] }), 'PC');
  });
});

describe('empezar desde Home (promoteInputOf)', () => {
  const planned = (patch: Partial<GameDetail>): GameDetail =>
    ({
      id: 'g1',
      endless: false,
      isEmulated: false,
      officialPlatforms: ['Nintendo Switch', 'PC'],
      iterations: [],
      executablePath: null,
      installDirectory: null,
      installSizeBytes: null,
      ...patch,
    }) as unknown as GameDetail;

  it('sin playthrough, la misma regla que la ficha, no «Steam»', () => {
    assert.equal(promoteInputOf(planned({})).iteration.playedPlatform, 'Nintendo Switch');
    assert.equal(
      promoteInputOf(planned({ officialPlatforms: null })).iteration.playedPlatform,
      'PC',
    );
  });

  it('con playthrough, la suya', () => {
    const iterations = [{ playedPlatform: 'Steam Deck', origin: 'Gift', format: 'digital' }];
    assert.equal(
      promoteInputOf(planned({ iterations } as unknown as Partial<GameDetail>)).iteration
        .playedPlatform,
      'Steam Deck',
    );
  });
});
