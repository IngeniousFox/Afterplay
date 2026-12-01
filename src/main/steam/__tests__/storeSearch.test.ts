import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { before, beforeEach, describe, it, mock } from 'node:test';
import { pathToFileURL } from 'node:url';

// LA BÚSQUEDA EN LA TIENDA DE STEAM, el respaldo del alta (ALT-23).
//
// Una tienda que no contesta NO es una lista vacía: antes cualquier fallo
// volvía como `[]` y el alta decía «Nothing found in IGDB or on Steam», como si
// el juego no existiera. Ahora el fallo se lanza (y el alta dice que Steam no
// contestó); `[]` es solo «Steam contestó y no tiene nada».
//
// QUE ES REAL Y QUE ES DOBLE: searchSteamStore es el de verdad; axios es doble,
// con la URL RESUELTA del paquete (la cicatriz de hltb/client.test.ts:
// mock.module('axios') a secas no intercepta nada bajo tsx y sale a la red).

let answer: () => Promise<unknown> = async () => ({ data: { items: [] } });
const asked: unknown[] = [];

mock.module(pathToFileURL(createRequire(__filename).resolve('axios')).href, {
  defaultExport: {
    get: async (url: string, config: unknown): Promise<unknown> => {
      asked.push({ url, config });
      return answer();
    },
  },
});

let store: typeof import('../store');
before(async () => {
  store = await import('../store');
});

beforeEach(() => {
  asked.length = 0;
});

// El aviso del main va a la consola: aquí solo estorba.
const quietly = async <T>(run: () => Promise<T>): Promise<T> => {
  const original = console.warn;
  console.warn = (): void => {};
  try {
    return await run();
  } finally {
    console.warn = original;
  }
};

describe('searchSteamStore', () => {
  it('returns what Steam found', async () => {
    answer = async () => ({
      data: { items: [{ id: 4414410, name: 'Enter the kOS', tiny_image: 'https://img/k.jpg' }] },
    });
    assert.deepEqual(await store.searchSteamStore('kos'), [
      { appId: 4414410, title: 'Enter the kOS', thumbnailUrl: 'https://img/k.jpg' },
    ]);
  });

  it('an answer with nothing in it is an empty list', async () => {
    answer = async () => ({ data: { items: [] } });
    assert.deepEqual(await store.searchSteamStore('nothing'), []);
    answer = async () => ({ data: {} });
    assert.deepEqual(await store.searchSteamStore('nothing'), []);
  });

  it('a store that does not answer is an error, not an empty list', async () => {
    answer = async () => {
      throw new Error('connect ETIMEDOUT');
    };
    await quietly(() =>
      assert.rejects(store.searchSteamStore('kos'), store.SteamStoreUnreachableError),
    );
  });

  it('an answer that is not a search (an error page) is the same as no answer', async () => {
    answer = async () => ({ data: '<html>Access denied</html>' });
    await quietly(() =>
      assert.rejects(store.searchSteamStore('kos'), store.SteamStoreUnreachableError),
    );
  });

  it('an empty title asks nothing', async () => {
    assert.deepEqual(await store.searchSteamStore('   '), []);
    assert.equal(asked.length, 0);
  });
});
