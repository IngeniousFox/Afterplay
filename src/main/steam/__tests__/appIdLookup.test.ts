// QUÉ BLINDA (V19-5): guardar un Steam App ID con la red de Steam cortada
// decía «Steam App ID saved» y nada más. La búsqueda dice ahora lo que sabe, y
// una tienda que no contesta no es «no tiene ficha».
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lookUpSteamAppId } from '../appIdLookup';
import type { SteamStoreDetails } from '../store';

const page = { title: 'Lantern' } as SteamStoreDetails;

describe('lookUpSteamAppId', () => {
  it('found, not found, and a store that does not answer are three different things', async () => {
    assert.equal(await lookUpSteamAppId(10, async () => page), 'found');
    assert.equal(await lookUpSteamAppId(10, async () => null), 'not_found');
    const offline = Object.assign(new Error('getaddrinfo ENOTFOUND api.steampowered.com'), {
      code: 'ENOTFOUND',
    });
    assert.equal(
      await lookUpSteamAppId(10, async () => {
        throw offline;
      }),
      'unreachable',
    );
  });

  it('a store that hangs is unreachable once the limit passes', async () => {
    const never = (): Promise<SteamStoreDetails | null> => new Promise(() => {});
    assert.equal(await lookUpSteamAppId(10, never, 20), 'unreachable');
  });
});
