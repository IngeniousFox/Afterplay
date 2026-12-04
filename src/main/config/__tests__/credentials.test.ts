import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, beforeEach, describe, it, mock } from 'node:test';
import type { CredentialsValues } from '../../../shared/types';

// LLEVARSE LAS CLAVES A OTRO PC (export/import de credentials.ts).
//
// Lo que se blinda aquí no es "que escriba un fichero", sino las decisiones
// que hacen que un traslado no te deje tirado a medio camino:
//
//   1. Ida y vuelta: lo exportado en un PC entra igual en otro.
//   2. El fichero habla en NOMBRES DE ENTORNO, no en campos internos — es lo
//      que permite escribirlo a mano y que renombrar un campo del tipo no
//      invalide los ficheros exportados ayer.
//   3. Importar FUSIONA: un fichero con una sola clave no borra las demás.
//   4. Lo importado se vuelve a CIFRAR (el traslado va en claro, el reposo no).
//   5. Un fichero que no es de esto falla y deja lo que había intacto.
//   6. El fichero soltado en la carpeta de datos: se aplica, se BORRA (va en
//      claro, así que renombrarlo dejaba las claves legibles para siempre) y se
//      cuenta UNA vez — y si está roto se queda donde está para corregirlo.
//
// QUE ES REAL Y QUE ES DOBLE: el módulo es el de verdad, escribiendo ficheros
// de verdad en una carpeta temporal por test. Lo doblado es electron y nada
// más: app.getPath (la carpeta de datos) y safeStorage (DPAPI, que no existe
// fuera de Electron). El cifrado falso es un prefijo — basta para distinguir
// "guardado en claro" de "guardado cifrado", que es lo que importa aquí.

const CIFRA = 'dpapi:';

let userDataDir = '';
let cifradoDisponible = true;

mock.module('electron', {
  namedExports: {
    app: {
      getPath: (): string => userDataDir,
      // isPackaged en true A PROPOSITO: con false, initCredentials mira el
      // .env DEL PROYECTO (importLegacyEnv), que en esta máquina tiene
      // credenciales reales — el test acabaría hablando con una base de
      // verdad. Es la misma trampa del susto del 3-ago-2026.
      isPackaged: true,
    },
    safeStorage: {
      isAsyncEncryptionAvailable: (): Promise<boolean> => Promise.resolve(cifradoDisponible),
      encryptStringAsync: (value: string): Promise<Buffer> =>
        Promise.resolve(Buffer.from(`${CIFRA}${value}`, 'utf-8')),
      decryptStringAsync: (
        buffer: Buffer,
      ): Promise<{ result: string; shouldReEncrypt: boolean }> => {
        const text = buffer.toString('utf-8');
        if (!text.startsWith(CIFRA)) return Promise.reject(new Error('cifrado con otra cuenta'));
        return Promise.resolve({ result: text.slice(CIFRA.length), shouldReEncrypt: false });
      },
    },
  },
});

// El módulo real, importado DESPUES del doble. En un before() y no con
// top-level await: los tests compilan como CJS.
let credenciales: typeof import('../credentials');

const VACIAS: CredentialsValues = {
  twitchClientId: null,
  twitchClientSecret: null,
  steamGridDbApiKey: null,
  databaseUrl: null,
  databaseAuthToken: null,
  r2AccountId: null,
  r2Bucket: null,
  r2AccessKeyId: null,
  r2SecretAccessKey: null,
  s3Endpoint: null,
  s3Region: null,
  s3Bucket: null,
  s3AccessKeyId: null,
  s3SecretAccessKey: null,
  s3AddressingMode: null,
  anthropicApiKey: null,
  steamApiKey: null,
  steamUserId64: null,
  raUsername: null,
  raApiKey: null,
};

const conClaves = (overrides: Partial<CredentialsValues>): CredentialsValues => ({
  ...VACIAS,
  ...overrides,
});

const carpetasCreadas: string[] = [];

// Una carpeta de datos NUEVA por test: es lo que hace que cada uno empiece
// sin credentials.json, como una instalación virgen.
const carpetaNueva = (): string => {
  const dir = mkdtempSync(join(tmpdir(), 'afterplay-keys-'));
  carpetasCreadas.push(dir);
  return dir;
};

let ajustes: typeof import('../store');

before(async () => {
  credenciales = await import('../credentials');
  ajustes = await import('../store');
});

beforeEach(async () => {
  userDataDir = carpetaNueva();
  cifradoDisponible = true;
  // config.json vive en la carpeta de datos: cada test, el suyo.
  ajustes.resetConfigStoreForTests();
  // Las claves se cargan en memoria al arrancar: cada test arranca la suya.
  await credenciales.initCredentials();
});

after(() => {
  for (const dir of carpetasCreadas) {
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('exportar claves', () => {
  it('escribe un fichero con los nombres de entorno, no con los campos internos', async () => {
    await credenciales.setCredentials(
      conClaves({ twitchClientId: 'cliente-1', steamApiKey: 'steam-abc' }),
    );

    const destino = carpetaNueva();
    const ruta = credenciales.exportCredentialsTo(destino);

    assert.equal(ruta, join(destino, credenciales.KEYS_FILE_NAME));
    const contenido = JSON.parse(readFileSync(ruta, 'utf-8')) as {
      afterplayKeys: number;
      keys: Record<string, string>;
    };
    assert.equal(contenido.afterplayKeys, 1);
    assert.deepEqual(contenido.keys, {
      TWITCH_CLIENT_ID: 'cliente-1',
      STEAM_API_KEY: 'steam-abc',
    });
  });

  it('se niega a exportar cuando no hay ninguna clave configurada', async () => {
    // Un fichero de aspecto correcto y vacío por dentro no falla hasta el
    // otro PC, donde ya no hay forma de saber de quien fue la culpa.
    assert.throws(() => credenciales.exportCredentialsTo(carpetaNueva()), /no keys to export/i);
  });
});

describe('importar claves', () => {
  it('lo exportado en un PC entra igual en otro', async () => {
    await credenciales.setCredentials(
      conClaves({
        twitchClientId: 'cliente-1',
        twitchClientSecret: 'secreto-1',
        databaseUrl: 'libsql://mi-base.turso.io',
        databaseAuthToken: 'token-largo',
      }),
    );
    const traslado = credenciales.exportCredentialsTo(carpetaNueva());

    // El PC de destino: carpeta de datos virgen, sin credentials.json.
    userDataDir = carpetaNueva();
    await credenciales.initCredentials();
    const resultado = await credenciales.importCredentialsFromFile(traslado);

    assert.equal(resultado.imported, 4);
    assert.equal(resultado.values.twitchClientId, 'cliente-1');
    assert.equal(resultado.values.databaseAuthToken, 'token-largo');
    assert.deepEqual(credenciales.getCredentials(), resultado.values);
  });

  it('fusiona en vez de reemplazar: lo que no trae el fichero se queda', async () => {
    await credenciales.setCredentials(
      conClaves({ twitchClientId: 'cliente-1', twitchClientSecret: 'secreto-1' }),
    );

    const soloSteam = join(carpetaNueva(), 'claves.json');
    writeFileSync(soloSteam, JSON.stringify({ keys: { STEAM_API_KEY: 'steam-abc' } }));
    const resultado = await credenciales.importCredentialsFromFile(soloSteam);

    assert.equal(resultado.imported, 1);
    assert.equal(resultado.values.steamApiKey, 'steam-abc');
    // Lo importante: seguir teniendo IGDB después de importar solo Steam.
    assert.equal(resultado.values.twitchClientId, 'cliente-1');
    assert.equal(resultado.values.twitchClientSecret, 'secreto-1');
  });

  it('pisa el valor viejo cuando el fichero SI trae esa clave', async () => {
    await credenciales.setCredentials(conClaves({ twitchClientId: 'el-viejo' }));

    const fichero = join(carpetaNueva(), 'claves.json');
    writeFileSync(fichero, JSON.stringify({ keys: { TWITCH_CLIENT_ID: 'el-nuevo' } }));
    await credenciales.importCredentialsFromFile(fichero);

    assert.equal(credenciales.getCredentials().twitchClientId, 'el-nuevo');
  });

  it('acepta un .env escrito a mano y un JSON plano', async () => {
    const env = join(carpetaNueva(), '.env');
    writeFileSync(env, 'TWITCH_CLIENT_ID=desde-env\nSTEAMGRIDDB_API_KEY=sgdb-1\n');
    assert.equal((await credenciales.importCredentialsFromFile(env)).imported, 2);
    assert.equal(credenciales.getCredentials().twitchClientId, 'desde-env');

    const plano = join(carpetaNueva(), 'plano.json');
    writeFileSync(plano, JSON.stringify({ STEAM_API_KEY: 'steam-plano' }));
    assert.equal((await credenciales.importCredentialsFromFile(plano)).imported, 1);
    assert.equal(credenciales.getCredentials().steamApiKey, 'steam-plano');
  });

  it('guarda cifrado lo que llega en claro', async () => {
    const fichero = join(carpetaNueva(), 'claves.json');
    writeFileSync(fichero, JSON.stringify({ keys: { DATABASE_AUTH_TOKEN: 'token-secreto' } }));
    await credenciales.importCredentialsFromFile(fichero);

    // El traslado va en claro por narices (DPAPI es por máquina), pero el
    // reposo no: en credentials.json no puede quedar el valor legible.
    const guardado = readFileSync(join(userDataDir, 'credentials.json'), 'utf-8');
    assert.ok(!guardado.includes('token-secreto'));
    assert.equal(credenciales.getCredentials().databaseAuthToken, 'token-secreto');
  });

  it('un fichero que no es de esto falla y deja lo que habia intacto', async () => {
    await credenciales.setCredentials(conClaves({ twitchClientId: 'cliente-1' }));

    const ajeno = join(carpetaNueva(), 'otra-cosa.json');
    writeFileSync(ajeno, JSON.stringify({ nombre: 'una lista de la compra' }));
    await assert.rejects(() => credenciales.importCredentialsFromFile(ajeno), /Afterplay keys/i);

    const roto = join(carpetaNueva(), 'roto.json');
    writeFileSync(roto, '{ esto no es json');
    await assert.rejects(() => credenciales.importCredentialsFromFile(roto), /keys file/i);

    assert.equal(credenciales.getCredentials().twitchClientId, 'cliente-1');
  });
});

describe('el fichero soltado en la carpeta de datos', () => {
  const soltar = (contenido: string): string => {
    const ruta = join(userDataDir, credenciales.KEYS_FILE_NAME);
    writeFileSync(ruta, contenido);
    return ruta;
  };

  it('se aplica en el arranque, se BORRA y se cuenta una sola vez', async () => {
    const ruta = soltar(
      JSON.stringify({
        keys: { TWITCH_CLIENT_ID: 'del-fichero', DATABASE_AUTH_TOKEN: 'token-secreto' },
      }),
    );

    await credenciales.initCredentials();

    assert.equal(credenciales.getCredentials().twitchClientId, 'del-fichero');
    assert.equal(process.env.TWITCH_CLIENT_ID, 'del-fichero');
    // Retirado: si se quedara, cada arranque volveria a pisar lo que hayas
    // cambiado en Ajustes desde entonces.
    assert.ok(!existsSync(ruta));
    // Y retirado quiere decir BORRADO, no renombrado. Esto fijaba lo contrario
    // (`existsSync(`${ruta}.imported.bak`)`), y ese .bak era el fichero EN
    // CLARO entero —token de Turso incluido— quedandose para siempre en la
    // carpeta de datos, justo al lado del credentials.json que se cifra para
    // que esos valores no esten legibles en reposo.
    assert.ok(!existsSync(`${ruta}.imported.bak`));
    assert.deepEqual(
      readdirSync(userDataDir).filter((nombre) => nombre.includes('afterplay-keys')),
      [],
      'ninguna copia legible del fichero de claves sobrevive al arranque',
    );
    assert.equal(credenciales.getCredentials().databaseAuthToken, 'token-secreto');

    assert.deepEqual(credenciales.takeStartupKeysImport(), [
      {
        ok: true,
        fileName: credenciales.KEYS_FILE_NAME,
        imported: 2,
        skipped: [],
        removed: true,
      },
    ]);
    // Y una sola vez: el aviso ya se dio, un segundo montaje no lo repite.
    assert.deepEqual(credenciales.takeStartupKeysImport(), []);
  });

  it('un destino de partidas mal escrito no entra; el resto sí, y el aviso dice por qué (CLV-H1)', async () => {
    await credenciales.setCredentials(conClaves(S3_BUENO));
    soltar(
      JSON.stringify({
        afterplayKeys: 1,
        keys: { S3_ENDPOINT: 'https://h/x', S3_ADDRESSING_MODE: 'path', STEAM_API_KEY: 'steam-1' },
      }),
    );

    await credenciales.initCredentials();

    assert.equal(credenciales.getCredentials().s3Endpoint, S3_BUENO.s3Endpoint);
    assert.equal(credenciales.getCredentials().steamApiKey, 'steam-1');
    const [aviso] = credenciales.takeStartupKeysImport();
    assert.equal(aviso?.ok, true);
    if (aviso?.ok) {
      assert.equal(aviso.imported, 1);
      assert.equal(aviso.skipped.length, 1);
      assert.match(aviso.skipped[0].part, /Cloud saves \(S3 compatible\)/);
      assert.match(aviso.skipped[0].reason, /without a path or query/);
    }
  });

  it('manda sobre las credenciales que ya hubiera', async () => {
    // No esta condicionado a que falten, como si lo esta el .env legado:
    // soltar el fichero es una orden explicita de "usa estas".
    await credenciales.setCredentials(conClaves({ twitchClientId: 'las-de-siempre' }));
    soltar(JSON.stringify({ keys: { TWITCH_CLIENT_ID: 'las-nuevas' } }));

    await credenciales.initCredentials();

    assert.equal(credenciales.getCredentials().twitchClientId, 'las-nuevas');
    credenciales.takeStartupKeysImport();
  });

  it('si esta roto se queda donde esta y el fallo viaja', async () => {
    await credenciales.setCredentials(conClaves({ twitchClientId: 'las-de-siempre' }));
    const ruta = soltar('{ esto tampoco es json');

    await credenciales.initCredentials();

    // Se deja para poder corregirlo y volver a arrancar.
    assert.ok(existsSync(ruta));
    assert.ok(!existsSync(`${ruta}.imported.bak`));
    assert.equal(credenciales.getCredentials().twitchClientId, 'las-de-siempre');

    const [aviso] = credenciales.takeStartupKeysImport();
    assert.equal(aviso?.ok, false);
  });

  it('sin fichero soltado no hay nada que contar', async () => {
    await credenciales.initCredentials();
    assert.deepEqual(credenciales.takeStartupKeysImport(), []);
  });
});

const S3_BUENO = {
  s3Endpoint: 'https://s3.example.com',
  s3Region: 'eu-1',
  s3Bucket: 'copias',
  s3AccessKeyId: 'id-s3',
  s3SecretAccessKey: 'secreto-s3',
} satisfies Partial<CredentialsValues>;

describe('el destino de las partidas en un fichero de claves (CLV-H1, CLV-H8)', () => {
  it('un direccionamiento con mayúscula se guarda en minúscula (PAR-15)', async () => {
    await credenciales.setCredentials(conClaves(S3_BUENO));
    const fichero = join(carpetaNueva(), 'claves.json');
    writeFileSync(fichero, JSON.stringify({ keys: { S3_ADDRESSING_MODE: 'Path' } }));

    const resultado = await credenciales.importCredentialsFromFile(fichero);

    assert.deepEqual(resultado.skipped, []);
    assert.equal(credenciales.getCredentials().s3AddressingMode, 'path');
  });

  it('un endpoint con ruta no entra, lo de antes se queda y se dice por qué (PAR-16)', async () => {
    await credenciales.setCredentials(conClaves(S3_BUENO));
    const fichero = join(carpetaNueva(), 'claves.json');
    writeFileSync(fichero, JSON.stringify({ keys: { S3_ENDPOINT: 'https://h/x' } }));

    const resultado = await credenciales.importCredentialsFromFile(fichero);

    assert.equal(resultado.imported, 0);
    assert.equal(resultado.skipped.length, 1);
    assert.equal(credenciales.getCredentials().s3Endpoint, S3_BUENO.s3Endpoint);
  });

  it('exportar lleva el direccionamiento en uso y el destino elegido', async () => {
    await credenciales.setCredentials(conClaves(S3_BUENO));
    ajustes.setConfigValue('saveStorageProvider', 's3');

    const ruta = credenciales.exportCredentialsTo(carpetaNueva());
    const { keys } = JSON.parse(readFileSync(ruta, 'utf-8')) as { keys: Record<string, string> };

    assert.equal(keys.S3_ADDRESSING_MODE, 'path');
    assert.equal(keys[credenciales.STORAGE_PROVIDER_ENV], 's3');
  });

  it('en un PC sin destino, el fichero deja el mismo montaje que el de origen', async () => {
    await credenciales.setCredentials(conClaves(S3_BUENO));
    ajustes.setConfigValue('saveStorageProvider', 's3');
    const traslado = credenciales.exportCredentialsTo(carpetaNueva());

    userDataDir = carpetaNueva();
    ajustes.resetConfigStoreForTests();
    await credenciales.initCredentials();
    assert.equal(ajustes.getConfigValue('saveStorageProvider'), 'cloudflare');
    const resultado = await credenciales.importCredentialsFromFile(traslado);

    assert.deepEqual(resultado.skipped, []);
    assert.equal(ajustes.getConfigValue('saveStorageProvider'), 's3');
    assert.equal(credenciales.getCredentials().s3AddressingMode, 'path');
  });

  it('en un PC que ya guarda en otro sitio, el destino no se cambia solo', async () => {
    await credenciales.setCredentials(
      conClaves({
        r2AccountId: 'cuenta1',
        r2Bucket: 'b',
        r2AccessKeyId: 'k',
        r2SecretAccessKey: 's',
      }),
    );
    const fichero = join(carpetaNueva(), 'claves.json');
    writeFileSync(
      fichero,
      JSON.stringify({
        keys: {
          S3_ENDPOINT: S3_BUENO.s3Endpoint,
          S3_REGION: 'eu-1',
          S3_BUCKET: 'copias',
          S3_ACCESS_KEY_ID: 'id-s3',
          S3_SECRET_ACCESS_KEY: 'secreto-s3',
          [credenciales.STORAGE_PROVIDER_ENV]: 's3',
        },
      }),
    );

    const resultado = await credenciales.importCredentialsFromFile(fichero);

    assert.equal(resultado.imported, 5);
    assert.equal(ajustes.getConfigValue('saveStorageProvider'), 'cloudflare');
    assert.match(resultado.skipped[0]?.reason ?? '', /keeps backing up to Cloudflare R2/);
  });
});

describe('emparejado con el hub del sync 2.0', () => {
  const emparejado = { hubUrl: 'https://hub.ejemplo.test', token: 'ap1.inquilino.secreto-largo' };

  it('guarda el token CIFRADO y lo devuelve descifrado', async () => {
    await credenciales.writeSyncCredentials(emparejado);

    const guardado = readFileSync(join(userDataDir, 'credentials.json'), 'utf-8');
    assert.ok(!guardado.includes('secreto-largo'), 'el token no queda legible en reposo');
    assert.ok(!guardado.includes('hub.ejemplo.test'), 'ni la dirección');
    assert.deepEqual(credenciales.readSyncCredentials(), emparejado);
  });

  it('no viaja al renderer, ni a process.env, ni al fichero de claves exportado', async () => {
    await credenciales.setCredentials(conClaves({ twitchClientId: 'cliente-1' }));
    await credenciales.writeSyncCredentials(emparejado);

    // getCredentials es lo que recibe la pestaña Connections.
    assert.ok(!JSON.stringify(credenciales.getCredentials()).includes('secreto-largo'));
    const exportado = credenciales.exportCredentialsTo(carpetaNueva());
    assert.ok(!readFileSync(exportado, 'utf-8').includes('secreto-largo'));
    assert.ok(!readFileSync(exportado, 'utf-8').includes('hub.ejemplo.test'));
    assert.ok(!Object.values(process.env).some((value) => value?.includes('secreto-largo')));
  });

  it('un fichero de claves no puede traerlo (el emparejado va por su propia vía)', async () => {
    await credenciales.writeSyncCredentials(emparejado);

    const fichero = join(carpetaNueva(), 'claves.json');
    writeFileSync(
      fichero,
      JSON.stringify({ keys: { TWITCH_CLIENT_ID: 'x', SYNC_HUB_TOKEN: 'ap1.otro.token' } }),
    );
    await credenciales.importCredentialsFromFile(fichero);

    assert.deepEqual(credenciales.readSyncCredentials(), emparejado);
  });

  it('guardar claves de servicios desde Ajustes NO borra el emparejado', async () => {
    await credenciales.writeSyncCredentials(emparejado);

    // El borrador de Connections no conoce las claves del sync: nunca las manda.
    await credenciales.setCredentials(conClaves({ steamApiKey: 'steam-abc' }));
    assert.deepEqual(credenciales.readSyncCredentials(), emparejado);

    const fichero = join(carpetaNueva(), 'claves.json');
    writeFileSync(fichero, JSON.stringify({ keys: { STEAM_API_KEY: 'otra' } }));
    await credenciales.importCredentialsFromFile(fichero);
    assert.deepEqual(credenciales.readSyncCredentials(), emparejado);
    assert.equal(credenciales.getCredentials().steamApiKey, 'otra');
  });

  it('desemparejar borra solo el emparejado y deja las claves de servicios', async () => {
    await credenciales.setCredentials(conClaves({ twitchClientId: 'cliente-1' }));
    await credenciales.writeSyncCredentials(emparejado);

    await credenciales.clearSyncCredentials();

    assert.equal(credenciales.readSyncCredentials(), null);
    assert.equal(credenciales.getCredentials().twitchClientId, 'cliente-1');
    assert.ok(!readFileSync(join(userDataDir, 'credentials.json'), 'utf-8').includes('syncHub'));
  });

  it('sin emparejar (o con solo una de las dos) no hay emparejado', async () => {
    assert.equal(credenciales.readSyncCredentials(), null);
    writeFileSync(
      join(userDataDir, 'credentials.json'),
      JSON.stringify({ version: 1, encrypted: false, values: { syncHubUrl: 'https://x.test' } }),
    );
    await credenciales.initCredentials();
    assert.equal(credenciales.readSyncCredentials(), null);
  });
});

describe('sellos para el sync de credenciales', () => {
  it('guardar sella solo las claves sincronizadas que cambian de verdad', async () => {
    const antes = Date.now();
    await credenciales.setCredentials(
      conClaves({ twitchClientId: 'cliente-1', databaseUrl: 'libsql://mi-base.turso.io' }),
    );
    const primero = credenciales.getCredentialStamps();
    assert.ok(primero.twitchClientId >= antes);
    assert.equal(primero.databaseUrl, undefined, 'Turso nunca se sella: no viaja');

    // Guardar otra vez lo mismo no cambia el sello (aunque pase el tiempo).
    await new Promise<void>((resolve) => setTimeout(resolve, 5));
    await credenciales.setCredentials(
      conClaves({ twitchClientId: ' cliente-1 ', steamApiKey: 'steam-abc' }),
    );
    const segundo = credenciales.getCredentialStamps();
    assert.equal(segundo.twitchClientId, primero.twitchClientId);
    assert.ok(segundo.steamApiKey > primero.twitchClientId);
  });

  it('borrar una clave también la sella (el borrado debe viajar)', async () => {
    await credenciales.setCredentials(conClaves({ raApiKey: 'ra-1' }));
    const antes = credenciales.getCredentialStamps().raApiKey;
    await new Promise<void>((resolve) => setTimeout(resolve, 5));

    await credenciales.setCredentials(conClaves({}));

    assert.ok(credenciales.getCredentialStamps().raApiKey > antes);
  });

  it('importar un fichero sella lo que trae', async () => {
    const fichero = join(carpetaNueva(), 'claves.json');
    writeFileSync(fichero, JSON.stringify({ keys: { RA_USERNAME: 'usuario-importado' } }));
    const antes = Date.now();

    await credenciales.importCredentialsFromFile(fichero);

    assert.ok(credenciales.getCredentialStamps().raUsername >= antes);
  });

  it('applySyncedCredentials escribe sin sello nuevo y respeta Turso y el emparejado', async () => {
    const emparejado = { hubUrl: 'https://hub.example.test', token: 'ap1.inquilino.secreto' };
    await credenciales.setCredentials(
      conClaves({
        steamApiKey: 'steam-local',
        databaseUrl: 'libsql://mi-base.turso.io',
        databaseAuthToken: 'token-turso',
      }),
    );
    await credenciales.writeSyncCredentials(emparejado);

    await credenciales.applySyncedCredentials(
      {
        steamApiKey: null,
        raApiKey: 'ra-del-hub',
        // Aunque llegaran, estas no se aplican jamás.
        databaseUrl: 'libsql://otra.turso.io',
        databaseAuthToken: 'token-ajeno',
      },
      { steamApiKey: 111, raApiKey: 222 },
    );

    const valores = credenciales.getCredentials();
    assert.equal(valores.steamApiKey, null);
    assert.equal(valores.raApiKey, 'ra-del-hub');
    assert.equal(valores.databaseUrl, 'libsql://mi-base.turso.io');
    assert.equal(valores.databaseAuthToken, 'token-turso');
    assert.deepEqual(credenciales.readSyncCredentials(), emparejado);
    const sellos = credenciales.getCredentialStamps();
    assert.equal(sellos.steamApiKey, 111);
    assert.equal(sellos.raApiKey, 222);
    assert.equal(process.env.RA_API_KEY, 'ra-del-hub');
    assert.equal(process.env.STEAM_API_KEY, undefined);
  });
});
