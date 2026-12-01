import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { inspect } from 'node:util';
import Anthropic from '@anthropic-ai/sdk';
import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from 'axios';
import {
  describeError,
  redactText,
  safeErrorMessage,
  safeLogArg,
  stripUrl,
} from '../../../shared/safeError';
import { SyncRequestError } from '../../../shared/sync/protocol';
import { configuredSecrets, installSafeConsole } from '../safeLog';

// NINGUNA CREDENCIAL LLEGA A UN REGISTRO (ARM-H1).
//
// Cada caso fabrica el error que de verdad lanza un cliente de la app —con
// Axios real y un adaptador que falla en lugar de salir a la red— y lleva
// dentro una clave falsa y evidente. Se comprueba lo que se escribiría: la
// descripción, el argumento de consola ya tapado y su `inspect` (que es lo que
// Node imprime). Ninguno debe contener la clave. Sin pasar las claves
// configuradas: los formatos tienen que bastar solos.

const FAKE = {
  steam: 'FAKESTEAMKEY0123456789ABCDEF',
  raUser: 'fake-ra-user',
  ra: 'FAKERAKEY0123456789abcdef',
  twitchId: 'fakeclientid0123456789',
  twitchSecret: 'fakeclientsecret0123456789',
  igdbToken: 'fakeigdbbearertoken0123456789',
  sgdb: 'fakesgdbkey0123456789abcdef',
  anthropic: 'sk-ant-api03-FAKEFAKEFAKEFAKEFAKE',
  s3Access: 'FAKEACCESSKEYID0123',
  s3Secret: 'fakeSecretAccessKey/0123456789+abc',
  hub: 'ap1.faketenant.fakehubsecret0123456789',
  github: 'ghp_FAKEGITHUBTOKEN0123456789',
} as const;

const ALL_FAKES = Object.values(FAKE);

// Todo lo que podría acabar escrito a partir de un error.
const renderings = (error: unknown): string[] => [
  describeError(error),
  safeErrorMessage(error),
  String(safeLogArg(error)),
  inspect(safeLogArg(error), { depth: 10 }),
];

const assertNoSecret = (error: unknown, secrets: readonly string[] = ALL_FAKES): void => {
  for (const text of renderings(error)) {
    for (const secret of secrets) {
      assert.equal(text.includes(secret), false, `se filtra «${secret}» en:\n${text}`);
      assert.equal(
        text.includes(encodeURIComponent(secret)),
        false,
        `se filtra «${secret}» codificada en:\n${text}`,
      );
    }
  }
};

// Una petición de Node "ya escrita", como la que Axios cuelga del error.
const fakeClientRequest = (config: InternalAxiosRequestConfig): Record<string, unknown> => {
  const url = axios.getUri(config);
  const parsed = new URL(url);
  const headers = Object.entries(config.headers?.toJSON() ?? {})
    .map(([name, value]) => `${name}: ${String(value)}`)
    .join('\r\n');
  return {
    method: config.method?.toUpperCase(),
    path: `${parsed.pathname}${parsed.search}`,
    host: parsed.host,
    _header: `${config.method?.toUpperCase()} ${parsed.pathname}${parsed.search} HTTP/1.1\r\n${headers}\r\n\r\n`,
  };
};

// Un adaptador que contesta `status` (o falla sin respuesta, como un DNS caído).
const failingAdapter =
  (status: number | null): AxiosAdapter =>
  async (config) => {
    const request = fakeClientRequest(config);
    if (status === null) {
      throw new AxiosError(
        'getaddrinfo ENOTFOUND api.example.invalid',
        'ENOTFOUND',
        config,
        request,
      );
    }
    const response = {
      data: { error: 'nope' },
      status,
      statusText: 'Nope',
      headers: { 'content-type': 'application/json' },
      config,
      request,
    };
    throw new AxiosError(
      `Request failed with status code ${status}`,
      'ERR_BAD_REQUEST',
      config,
      request,
      response,
    );
  };

const capture = async (run: () => Promise<unknown>): Promise<unknown> => {
  try {
    await run();
  } catch (error) {
    return error;
  }
  assert.fail('la petición debía fallar');
};

describe('describeError con el error real de cada cliente', () => {
  it('Steam: la clave viaja en ?key= (DNS caído y 403)', async () => {
    for (const status of [null, 403]) {
      const error = await capture(() =>
        axios.get('https://api.steampowered.com/ISteamUserStats/GetSchemaForGame/v2/', {
          params: { key: FAKE.steam, appid: 620, l: 'english' },
          adapter: failingAdapter(status),
        }),
      );
      // Control: el error crudo SÍ lleva la clave (si no, el test no prueba nada).
      assert.ok(inspect(error, { depth: 10 }).includes(FAKE.steam));
      assertNoSecret(error);
      const text = describeError(error);
      assert.match(
        text,
        /GET https:\/\/api\.steampowered\.com\/ISteamUserStats\/GetSchemaForGame\/v2\//,
      );
      if (status === null) assert.match(text, /ENOTFOUND/);
      else assert.match(text, /HTTP 403/);
    }
  });

  it('RetroAchievements: usuario y clave en ?u= e ?y=', async () => {
    const error = await capture(() =>
      axios.get('https://retroachievements.org/API/API_GetUserRecentAchievements.php', {
        params: { u: FAKE.raUser, m: 60, y: FAKE.ra },
        adapter: failingAdapter(401),
      }),
    );
    assert.ok(inspect(error, { depth: 10 }).includes(FAKE.ra));
    assertNoSecret(error);
    assert.match(describeError(error), /HTTP 401/);
  });

  it('Twitch: client_secret en el cuerpo del POST del token', async () => {
    const error = await capture(() =>
      axios.post(
        'https://id.twitch.tv/oauth2/token',
        new URLSearchParams({
          client_id: FAKE.twitchId,
          client_secret: FAKE.twitchSecret,
          grant_type: 'client_credentials',
        }),
        { adapter: failingAdapter(400) },
      ),
    );
    assert.ok(inspect(error, { depth: 10 }).includes(FAKE.twitchSecret));
    assertNoSecret(error);
    assert.match(describeError(error), /POST https:\/\/id\.twitch\.tv\/oauth2\/token/);
  });

  it('IGDB: token Bearer y Client-ID en las cabeceras', async () => {
    const error = await capture(() =>
      axios.post('https://api.igdb.com/v4/games', 'fields name;', {
        headers: {
          'Client-ID': FAKE.twitchId,
          Authorization: `Bearer ${FAKE.igdbToken}`,
        },
        adapter: failingAdapter(401),
      }),
    );
    assert.ok(inspect(error, { depth: 10 }).includes(FAKE.igdbToken));
    assertNoSecret(error);
  });

  it('SteamGridDB: clave Bearer en las cabeceras', async () => {
    const error = await capture(() =>
      axios.get('https://www.steamgriddb.com/api/v2/grids/steam/620', {
        headers: { Authorization: `Bearer ${FAKE.sgdb}` },
        adapter: failingAdapter(500),
      }),
    );
    assert.ok(inspect(error, { depth: 10 }).includes(FAKE.sgdb));
    assertNoSecret(error);
  });

  it('Anthropic: un APIError con la petición colgada', () => {
    const error = new Anthropic.AuthenticationError(
      401,
      { type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } },
      undefined,
      new Headers({ 'request-id': 'req_fake' }),
    );
    // Por si una versión del SDK lo colgara: la petición con su cabecera.
    Object.assign(error, {
      request: { headers: { 'x-api-key': FAKE.anthropic } },
      options: { apiKey: FAKE.anthropic },
    });
    assertNoSecret(error);
    assert.match(describeError(error), /HTTP 401/);
  });

  it('S3/R2: un fallo del SDK con la respuesta y la firma colgadas', () => {
    const error = Object.assign(new Error('The request signature we calculated does not match'), {
      name: 'SignatureDoesNotMatch',
      $metadata: { httpStatusCode: 403 },
      $response: {
        headers: {
          authorization: `AWS4-HMAC-SHA256 Credential=${FAKE.s3Access}/20261201/auto/s3/aws4_request, Signature=abcdef`,
        },
      },
      Credentials: { accessKeyId: FAKE.s3Access, secretAccessKey: FAKE.s3Secret },
    });
    assertNoSecret(error);
    assert.match(describeError(error), /SignatureDoesNotMatch: .* \[HTTP 403\]/);
  });

  it('S3/R2: una URL prefirmada dentro del mensaje', () => {
    const error = new Error(
      `GET https://bucket.r2.example/x.zip?X-Amz-Credential=${FAKE.s3Access}%2F20261201&X-Amz-Signature=deadbeef failed`,
    );
    assertNoSecret(error);
  });

  it('Hub: el token de dispositivo en una cabecera escrita dentro del mensaje', () => {
    const error = new SyncRequestError(
      'network',
      `no se pudo contactar con el hub: Authorization: Bearer ${FAKE.hub}`,
    );
    const fetchError = Object.assign(new TypeError('fetch failed'), {
      cause: new Error(`connect ECONNREFUSED (token ${FAKE.hub})`),
    });
    assertNoSecret(error);
    assertNoSecret(fetchError);
  });

  it('Actualizador: un HttpError con las cabeceras en el mensaje', () => {
    const error = new Error(
      `404 Not Found\nHeaders: {"authorization": "token ${FAKE.github}", "x-github": "1"}`,
    );
    assertNoSecret(error);
  });

  it('un objeto cualquiera con cabeceras y config no se vuelca', () => {
    const error = {
      message: 'boom',
      config: { headers: { Authorization: `Bearer ${FAKE.sgdb}` }, params: { key: FAKE.steam } },
      headers: { 'x-api-key': FAKE.anthropic },
    };
    assertNoSecret(error);
    const notAnError = { status: 'failed', headers: { authorization: FAKE.sgdb }, key: FAKE.steam };
    assertNoSecret(notAnError);
  });
});

describe('redactText', () => {
  it('quita la query de una URL y los usuarios de una URL', () => {
    assert.equal(
      redactText(`see https://api.example.com/a/b?key=${FAKE.steam}&appid=1 now`),
      'see https://api.example.com/a/b?… now',
    );
    assert.equal(redactText('https://user:pass@host.example/x'), 'https://host.example/x');
  });

  it('tapa parámetros con nombre de clave aunque no haya URL completa', () => {
    const text = redactText(`/API/x.php?g=1&y=${FAKE.ra}&u=me`);
    assert.equal(text.includes(FAKE.ra), false);
    assert.match(text, /g=1/);
  });

  it('tapa los formatos conocidos y los valores dados', () => {
    assert.equal(redactText(`key ${FAKE.anthropic}`).includes(FAKE.anthropic), false);
    assert.equal(redactText(`t=${FAKE.hub}`).includes(FAKE.hub), false);
    assert.equal(redactText('x plainsecretvalue y', ['plainsecretvalue']), 'x *** y');
    // Los valores muy cortos no se tapan: taparían media consola.
    assert.equal(redactText('abc def', ['abc']), 'abc def');
  });

  it('deja intacto un texto normal', () => {
    const text = '[steam] logros: 3 juegos sin catalogo, encolados (C:\\Games\\x.exe)';
    assert.equal(redactText(text), text);
  });
});

describe('stripUrl', () => {
  it('quita query, fragmento y credenciales', () => {
    assert.equal(stripUrl('https://u:p@h.example/p?key=1#x'), 'https://h.example/p');
    assert.equal(stripUrl('/relative/path?key=1'), '/relative/path');
  });
});

describe('describeError', () => {
  it('conserva la pila de un fallo inesperado (sin datos)', () => {
    const text = describeError(new TypeError('cannot read x'));
    assert.match(text, /^TypeError: cannot read x/);
    assert.match(text, /\n\s+at /);
  });

  it('describe la causa', () => {
    const error = new Error('outer', { cause: Object.assign(new Error('inner'), { code: 'EX' }) });
    assert.match(describeError(error, { stack: false }), /outer \(cause: Error: inner \[EX\]\)/);
  });

  it('acepta cualquier cosa lanzada', () => {
    assert.equal(describeError('texto'), 'texto');
    assert.equal(describeError(undefined), 'undefined');
    assert.equal(describeError(42), '42');
  });
});

describe('configuredSecrets e installSafeConsole', () => {
  it('lee solo las variables secretas', () => {
    const secrets = configuredSecrets({
      STEAM_API_KEY: FAKE.steam,
      R2_BUCKET: 'my-bucket-name',
      STEAM_USER_ID64: '76561190000000000',
    });
    assert.deepEqual(secrets, [FAKE.steam]);
  });

  it('cualquier argumento de console.* sale tapado', async () => {
    const written: unknown[][] = [];
    const fakeConsole = {
      log: (...args: unknown[]) => void written.push(args),
      info: (...args: unknown[]) => void written.push(args),
      warn: (...args: unknown[]) => void written.push(args),
      error: (...args: unknown[]) => void written.push(args),
      debug: (...args: unknown[]) => void written.push(args),
      trace: (...args: unknown[]) => void written.push(args),
    } as unknown as Console;
    installSafeConsole(fakeConsole);
    const error = await capture(() =>
      axios.get('https://api.steampowered.com/x', {
        params: { key: FAKE.steam },
        adapter: failingAdapter(null),
      }),
    );
    fakeConsole.error('[steam] fallo:', error);
    fakeConsole.warn(`url https://h.example/p?key=${FAKE.steam}`);
    fakeConsole.log('n', 3, true);
    const all = inspect(written, { depth: 10 });
    assert.equal(all.includes(FAKE.steam), false, all);
    assert.deepEqual(written[2], ['n', 3, true]);
  });
});
