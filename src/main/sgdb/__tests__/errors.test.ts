import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AxiosError, AxiosHeaders, type InternalAxiosRequestConfig } from 'axios';
import { describeSgdbError, isSgdbNotFound } from '../errors';

// Lo que se blinda: el texto que acaba en consola NUNCA lleva la clave, aunque
// el AxiosError la tenga en config.headers y en request._header, que es
// exactamente donde la deja el paquete "steamgriddb".

const FAKE_KEY = 'clave-falsa-0123456789abcdef';

const axiosErrorFor = (status: number | null, errors?: string[]): AxiosError => {
  const config = {
    url: 'https://www.steamgriddb.com/api/v2/games/steam/292030',
    headers: new AxiosHeaders({ Authorization: `Bearer ${FAKE_KEY}` }),
  } as InternalAxiosRequestConfig;
  const request = {
    _header: `GET /api/v2/games/steam/292030 HTTP/1.1\r\nAuthorization: Bearer ${FAKE_KEY}\r\n\r\n`,
  };
  const response =
    status === null
      ? undefined
      : {
          status,
          statusText: '',
          data: { success: false, ...(errors ? { errors } : {}) },
          headers: {},
          config,
          request,
        };
  const error = new AxiosError(
    status === null ? 'timeout of 0ms exceeded' : `Request failed with status code ${status}`,
    status === null ? 'ECONNABORTED' : 'ERR_BAD_REQUEST',
    config,
    request,
    response,
  );
  // Igual que hace el paquete en su catch.
  if (errors) error.message = errors.join(', ');
  return error;
};

describe('describeSgdbError', () => {
  it('un 404 de SGDB: estado, mensaje y code, sin la clave', () => {
    const text = describeSgdbError(axiosErrorFor(404, ['Game not found']));
    assert.equal(text, 'HTTP 404 Game not found (ERR_BAD_REQUEST)');
    assert.ok(!text.includes(FAKE_KEY));
    assert.ok(!text.includes('Bearer'));
  });

  it('un 401 sin errors en el cuerpo usa error.message', () => {
    const text = describeSgdbError(axiosErrorFor(401));
    assert.equal(text, 'HTTP 401 Request failed with status code 401 (ERR_BAD_REQUEST)');
    assert.ok(!text.includes(FAKE_KEY));
  });

  it('sin respuesta (timeout) no hay estado, pero sí mensaje y code', () => {
    const text = describeSgdbError(axiosErrorFor(null));
    assert.equal(text, 'timeout of 0ms exceeded (ECONNABORTED)');
    assert.ok(!text.includes(FAKE_KEY));
  });

  it('un Error normal o un valor suelto se describen sin reventar', () => {
    assert.equal(
      describeSgdbError(new Error('SteamGridDB tardó demasiado en responder')),
      'SteamGridDB tardó demasiado en responder',
    );
    assert.equal(describeSgdbError('algo raro'), 'algo raro');
    assert.equal(describeSgdbError(undefined), 'error desconocido');
  });

  it('tapa la clave si algún mensaje la hubiera arrastrado', () => {
    const previous = process.env.STEAMGRIDDB_API_KEY;
    process.env.STEAMGRIDDB_API_KEY = FAKE_KEY;
    try {
      const text = describeSgdbError(new Error(`fallo con ${FAKE_KEY} dentro`));
      assert.equal(text, 'fallo con *** dentro');
    } finally {
      if (previous === undefined) delete process.env.STEAMGRIDDB_API_KEY;
      else process.env.STEAMGRIDDB_API_KEY = previous;
    }
  });
});

describe('isSgdbNotFound', () => {
  it('solo el 404 es "no lo tiene"', () => {
    assert.equal(isSgdbNotFound(axiosErrorFor(404, ['Game not found'])), true);
    assert.equal(isSgdbNotFound(axiosErrorFor(401)), false);
    assert.equal(isSgdbNotFound(axiosErrorFor(500)), false);
    assert.equal(isSgdbNotFound(axiosErrorFor(null)), false);
    assert.equal(isSgdbNotFound(new Error('Game not found')), false);
  });
});
