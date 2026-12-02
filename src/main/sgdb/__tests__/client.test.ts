// QUÉ BLINDA:
//  · V19-5: un fallo de red al hablar con SteamGridDB sube como el fallo de red
//    que es (con su code), no como «Cannot read properties of undefined
//    (reading 'data')» — el bug del catch del paquete.
//  · V19-7: un 401/403 es la clave, apuntada y dicha con el nombre del servicio;
//    con la clave ya rechazada no se vuelve a preguntar; una respuesta buena
//    deja la clave en «Working».
import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import { AxiosError, AxiosHeaders, type AxiosResponse } from 'axios';
import { keyStateOf, resetKeyHealthForTests } from '../../config/keyHealth';
import { describeSgdbError } from '../errors';
import { sgdbRequest } from '../client';

const KEY = 'invented-sgdb-key';
const config = { headers: new AxiosHeaders() };

const answer = (status: number, data: unknown): AxiosError =>
  new AxiosError(`Request failed with status code ${status}`, 'ERR_BAD_REQUEST', config, null, {
    status,
    statusText: '',
    headers: {},
    config,
    data,
  } as AxiosResponse);

let savedKey: string | undefined;
beforeEach(() => {
  savedKey = process.env.STEAMGRIDDB_API_KEY;
  process.env.STEAMGRIDDB_API_KEY = KEY;
  resetKeyHealthForTests();
});
afterEach(() => {
  if (savedKey === undefined) delete process.env.STEAMGRIDDB_API_KEY;
  else process.env.STEAMGRIDDB_API_KEY = savedKey;
  resetKeyHealthForTests();
});

describe('sgdbRequest', () => {
  it('a network failure stays a network failure (V19-5)', async () => {
    const offline = new AxiosError('getaddrinfo ENOTFOUND www.steamgriddb.com', 'ENOTFOUND');
    await assert.rejects(
      sgdbRequest(KEY, 'get', '/games/steam/10', {}, async () => {
        throw offline;
      }),
      (error: unknown) => {
        assert.equal(error, offline);
        assert.doesNotMatch(describeSgdbError(error), /reading 'data'/);
        assert.match(describeSgdbError(error), /ENOTFOUND/);
        return true;
      },
    );
    assert.equal(keyStateOf('sgdb'), 'unchecked', 'no answer says nothing about the key');
  });

  it('a 401 is the key: said by name, remembered, and not asked again (V19-7)', async () => {
    let sent = 0;
    const refuse = async (): Promise<never> => {
      sent += 1;
      throw answer(401, { success: false, errors: ['Unauthorized'] });
    };
    await assert.rejects(sgdbRequest(KEY, 'get', '/search/autocomplete/x', {}, refuse), {
      name: 'KeyRejectedError[sgdb]',
      message: "SteamGridDB didn't accept your key. Check it in Settings → Integrations.",
    });
    assert.equal(keyStateOf('sgdb'), 'rejected');
    await assert.rejects(sgdbRequest(KEY, 'get', '/grids/game/1', {}, refuse), {
      name: 'KeyRejectedError[sgdb]',
    });
    assert.equal(sent, 1);
    // Otra clave, otra historia.
    process.env.STEAMGRIDDB_API_KEY = 'another-key';
    assert.equal(keyStateOf('sgdb'), 'unchecked');
  });

  it('an answer (data, or a 404 «Game not found») means the key works', async () => {
    const data = await sgdbRequest(KEY, 'get', '/games/id/1', {}, async () => ({
      data: { success: true, data: { id: 1 } },
    }));
    assert.deepEqual(data, { id: 1 });
    assert.equal(keyStateOf('sgdb'), 'working');
    resetKeyHealthForTests();
    await assert.rejects(
      sgdbRequest(KEY, 'get', '/games/steam/10', {}, async () => {
        throw answer(404, { success: false, errors: ['Game not found'] });
      }),
      (error: unknown) => error instanceof AxiosError && error.message === 'Game not found',
    );
    assert.equal(keyStateOf('sgdb'), 'working');
  });
});
