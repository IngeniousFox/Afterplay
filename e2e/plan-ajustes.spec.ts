import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Locator, Page } from '@playwright/test';
import type { CredentialsValues, PromotePlannedGameInput } from '../src/shared/types';
import { expect, goTo, launchAfterplay, test } from './fixtures';
import type { SeedGame } from './sandbox';

// PLAN TO PLAY Y AJUSTES — dos pantallas sin relación entre sí, en el mismo
// fichero porque así se repartió la zona del E2E.
//
// LO QUE BLINDA cada bloque:
//  - Plan to play: que la lista SOLO trae planeados (games:getPlanned filtra
//    en el propio SQL, no en el renderer — un filtro roto ahí colaría
//    biblioteca entera en esta pantalla); que "Up next" es de verdad quien
//    decide el orden (splitPlanSections, lib/plan.ts) y no un accidente del
//    orden de inserción; y que promocionar un planeado (promotePlannedGame.ts)
//    es una ACTUALIZACIÓN del mismo id, no un borrar-y-recrear — así que el
//    historial del Plan (planHistory: cuándo entró y cuándo salió) tiene
//    que seguir ahí.
//  - Ajustes: que guardar una clave desde el formulario (CredentialsSection)
//    de verdad llega a credentials.json (settings:setCredentials) y no solo
//    al estado local del formulario; y que exportar/importar (el traslado a
//    otro PC) hace un ROUND-TRIP real — no solo que el botón no revienta.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: la app entera es real (Electron compilado,
// SQLite real con las migraciones del repo, IPC real) — lo único de mentira
// es el contenido de la biblioteca, que aquí se siembra a mano en vez de
// venir de e2e/seed.ts (ver el porqué justo debajo de UP_NEXT_SEED).
//
// CICATRIZ QUE ESTO DESTAPÓ, DE FIXTURE Y NO DE PRODUCCIÓN: e2e/seed.ts trae
// "Behind the Frame: The Finest Scenery" con un comentario que dice "PLANEADO
// normal, sin fijar" pero el dato que va justo debajo SÍ trae `pinnedAt`
// puesto (2026-08-06T13:50) — viene de una copia real de la biblioteca del
// dueño (scripts/gen-e2e-seed.ts vuelca planPinnedAt tal cual esté en su BD),
// así que probablemente lo fijó y el comentario a mano no se actualizó. Se
// comprobó en caliente con un test desechable: los TRES planeados del seed
// por defecto salen fijados en Up next, y la cola queda vacía. Eso hace
// imposible escribir aquí "un fijado sale arriba, uno sin fijar se queda
// abajo" contra ese seed — así que los tests 2 y 3 siembran su PROPIA
// biblioteca mínima (vía launchAfterplay({ games }), el patrón que ya
// contempla e2e/fixtures.ts) en vez de tocar e2e/seed.ts, que no está en la
// zona de este cambio.
test.describe('Plan to play', () => {
  test('lista los tres planeados del seed y ningún juego de la biblioteca', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;
    await goTo(page, '/plan');

    await expect(page.getByText('Octopath Traveler', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Chrono Trigger', { exact: true }).first()).toBeVisible();
    await expect(
      page.getByText('Behind the Frame: The Finest Scenery', { exact: true }).first(),
    ).toBeVisible();

    // Los ONCE juegos del seed son planeados o de biblioteca, nunca las dos
    // cosas — así que si algo de esto se viera aquí sería la query
    // (games:getPlanned) trayendo de más, no un filtro de UI mal puesto.
    await expect(page.getByText("Assassin's Creed II", { exact: true })).toHaveCount(0);
    await expect(page.getByText('Terraria', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Alan Wake', { exact: true })).toHaveCount(0);
    await expect(page.getByText('007 First Light', { exact: true })).toHaveCount(0);
  });
});

// Biblioteca mínima para los dos tests de orden de Up next: dos fijados con
// fechas de pin DISTINTAS (para poder afirmar quién va primero) y uno sin
// fijar. releaseYear en el pasado a propósito — isUnreleased() (releaseDate.ts)
// solo tiene releaseYear para decidir cuando no hay releaseDate explícita
// (que este sembrado no pone), y un "sin salir" caería en el horizonte
// plegado en vez de en la cola normal, rompiendo la comparación de orden.
const UP_NEXT_SEED: SeedGame[] = [
  {
    title: 'E2E Plan Alpha',
    planned: true,
    pinnedAt: new Date('2026-01-01T00:00:00.000Z'),
    releaseYear: 2015,
    playthroughs: [
      {
        events: [
          { type: 'plan_to_play', at: new Date('2025-12-01T00:00:00.000Z'), precision: 'day' },
        ],
      },
    ],
  },
  {
    title: 'E2E Plan Beta',
    planned: true,
    pinnedAt: new Date('2026-01-02T00:00:00.000Z'),
    releaseYear: 2016,
    playthroughs: [
      {
        events: [
          { type: 'plan_to_play', at: new Date('2025-12-02T00:00:00.000Z'), precision: 'day' },
        ],
      },
    ],
  },
  {
    title: 'E2E Plan Gamma',
    planned: true,
    releaseYear: 2017,
    playthroughs: [
      {
        events: [
          { type: 'plan_to_play', at: new Date('2025-12-03T00:00:00.000Z'), precision: 'day' },
        ],
      },
    ],
  },
];

// PLN-H2: la lente elegida se quedaba en «Longest waiting» al volver al Plan.
test.describe('Plan to play — lens', () => {
  test('the chosen lens stays after leaving the Plan and coming back', async () => {
    const { app, window: page, sandbox } = await launchAfterplay({ games: UP_NEXT_SEED });
    try {
      await goTo(page, '/plan');
      const lenses = page.getByRole('group', { name: 'Sort the queue' });
      await lenses.getByRole('button', { name: 'Best rated' }).click();
      await expect(lenses.getByRole('button', { name: 'Best rated' })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await goTo(page, '/games');
      await goTo(page, '/plan');
      await expect(
        page
          .getByRole('group', { name: 'Sort the queue' })
          .getByRole('button', { name: 'Best rated' }),
      ).toHaveAttribute('aria-pressed', 'true');
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

test.describe('Plan to play — Up next', () => {
  test('los fijados salen arriba y ordenados por cuándo se fijaron; el que no está fijado se queda en la cola', async () => {
    const { app, window: page, sandbox } = await launchAfterplay({ games: UP_NEXT_SEED });
    try {
      await goTo(page, '/plan');

      // Dos secciones reales de la pantalla (PlanToPlay.tsx), con su nombre
      // accesible: "Up next" y, con al menos un fijado, la cola se rotula
      // "The rest".
      const upNextSection = page.getByRole('region', { name: 'Up next', exact: true });
      const queueSection = page.getByRole('region', { name: 'The rest', exact: true });

      await expect(upNextSection.getByText('E2E Plan Alpha', { exact: true })).toBeVisible();
      await expect(upNextSection.getByText('E2E Plan Beta', { exact: true })).toBeVisible();
      // El no fijado NO está en Up next — la propia sección no lo contiene.
      await expect(upNextSection.getByText('E2E Plan Gamma', { exact: true })).toHaveCount(0);

      // Y sí está en la cola, no fijado tampoco ahí.
      await expect(queueSection.getByText('E2E Plan Gamma', { exact: true })).toBeVisible();
      await expect(queueSection.getByText('E2E Plan Alpha', { exact: true })).toHaveCount(0);

      // Orden DENTRO de Up next: Alpha se fijó el 1-ene, Beta el 2-ene —
      // splitPlanSections (lib/plan.ts) ordena por planPinnedAt ascendente,
      // así que Alpha tiene que pintarse más arriba que Beta.
      const alphaBox = await upNextSection
        .getByText('E2E Plan Alpha', { exact: true })
        .boundingBox();
      const betaBox = await upNextSection.getByText('E2E Plan Beta', { exact: true }).boundingBox();
      expect(alphaBox).not.toBeNull();
      expect(betaBox).not.toBeNull();
      expect(alphaBox!.y).toBeLessThan(betaBox!.y);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });

  test('fijar o soltar un pin desde la fila mueve el juego de estantería y cambia el orden', async () => {
    const { app, window: page, sandbox } = await launchAfterplay({ games: UP_NEXT_SEED });
    try {
      await goTo(page, '/plan');

      const upNextSection = page.getByRole('region', { name: 'Up next', exact: true });
      const queueSection = page.getByRole('region', { name: 'The rest', exact: true });
      // La fila entera de un juego: el único elemento ".group" de PlanRow
      // (mismo hook de Tailwind que usan sus botones fantasma para
      // group-hover) que contiene el título exacto — así el botón de pin, que
      // vive DENTRO de esa fila, queda acotado a ESE juego y no al primero
      // que aparezca con ese nombre de botón en toda la pantalla.
      const rowFor = (title: string): Locator => page.locator('.group').filter({ hasText: title });

      // Fijar Gamma desde la cola. En este momento es el ÚNICO planeado sin
      // fijar, así que "Pin to Up next" (el aria-label de PinButton) es un
      // botón sin ambigüedad en toda la pantalla.
      await rowFor('E2E Plan Gamma').getByRole('button', { name: 'Pin to Up next' }).click();

      await expect(upNextSection.getByText('E2E Plan Gamma', { exact: true })).toBeVisible();
      await expect(queueSection.getByText('E2E Plan Gamma', { exact: true })).toHaveCount(0);

      // Aterriza el ÚLTIMO de los tres: un pin nuevo lleva la marca de AHORA
      // (useSetPlanPinned, hooks/games.ts), la más reciente de las tres.
      const betaBox1 = await upNextSection
        .getByText('E2E Plan Beta', { exact: true })
        .boundingBox();
      const gammaBox1 = await upNextSection
        .getByText('E2E Plan Gamma', { exact: true })
        .boundingBox();
      expect(betaBox1!.y).toBeLessThan(gammaBox1!.y);

      // Soltar Alpha (el primero de los tres fijados ahora): sale de Up next
      // y cae en la cola; Beta y Gamma mantienen su orden relativo.
      await rowFor('E2E Plan Alpha').getByRole('button', { name: 'Remove from Up next' }).click();

      await expect(upNextSection.getByText('E2E Plan Alpha', { exact: true })).toHaveCount(0);
      await expect(queueSection.getByText('E2E Plan Alpha', { exact: true })).toBeVisible();

      const betaBox2 = await upNextSection
        .getByText('E2E Plan Beta', { exact: true })
        .boundingBox();
      const gammaBox2 = await upNextSection
        .getByText('E2E Plan Gamma', { exact: true })
        .boundingBox();
      expect(betaBox2!.y).toBeLessThan(gammaBox2!.y);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
    }
  });
});

// Todos los campos que promotePlannedGame.ts necesita más allá de `gameId` —
// el mismo Omit<CreateGameWithDetailsInput,'source'> que manda el modal de
// "Add to library" (AddGameModal.tsx), pero llamado directo por `api` en vez
// de rellenar el formulario: el modal en modo promote salta a la búsqueda si
// el planeado no tiene igdbId (y el seed no lo pone — ver sandbox.ts), así
// que ejercitar el formulario de verdad exigiría antes buscar en IGDB, que es
// justo la parte que este test NO quiere probar. La cadena renderer->preload
// ->IPC->main sigue siendo la de verdad; lo que se salta es solo el relleno a
// golpe de ratón de un formulario de catorce campos.
const PROMOTE_INPUT: Omit<PromotePlannedGameInput, 'gameId'> = {
  endless: false,
  isEmulated: false,
  iteration: { playedPlatform: 'PC (Microsoft Windows)', origin: 'Purchased', format: 'digital' },
  hoursPlayed: null,
  started: null,
  finished: null,
  initialStatus: null,
  note: null,
  gameNotes: null,
  moneySpent: null,
  moneySpentDate: null,
  executablePath: null,
  coverUrl: null,
  heroUrl: null,
  steamGridDbId: null,
  installDirectory: null,
  installSizeBytes: null,
};

test.describe('Plan to play — promocionar', () => {
  test('promocionar un planeado lo saca del Plan, lo mete en la biblioteca y conserva su historial', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;

    const target = await page.evaluate(async () => {
      const planned = await globalThis.api.games.getPlanned();
      const game = planned.find((candidate) => candidate.title === 'Octopath Traveler');
      if (!game) throw new Error('el seed por defecto no trae "Octopath Traveler"');
      return { id: game.id };
    });

    // ANTES: está en el Plan y NO en la biblioteca — el contraste que hace
    // que "después" signifique algo.
    const before = await page.evaluate(async (gameId) => {
      const [planned, library] = await Promise.all([
        globalThis.api.games.getPlanned(),
        globalThis.api.games.getAll(),
      ]);
      return {
        inPlan: planned.some((game) => game.id === gameId),
        inLibrary: library.some((game) => game.id === gameId),
      };
    }, target.id);
    expect(before.inPlan).toBe(true);
    expect(before.inLibrary).toBe(false);

    const promoted = await page.evaluate(
      async ({ gameId, input }) => {
        return globalThis.api.games.promote({ gameId, ...input });
      },
      { gameId: target.id, input: PROMOTE_INPUT },
    );
    // El id NO cambia (promotePlannedGame.ts actualiza la fila, no la
    // recrea) — es la garantía de que lo de abajo mide el MISMO juego.
    expect(promoted.id).toBe(target.id);
    expect(promoted.planned).toBe(false);

    const after = await page.evaluate(async (gameId) => {
      const [planned, library, detail] = await Promise.all([
        globalThis.api.games.getPlanned(),
        globalThis.api.games.getAll(),
        globalThis.api.games.getById(gameId),
      ]);
      return {
        inPlan: planned.some((game) => game.id === gameId),
        inLibrary: library.some((game) => game.id === gameId),
        // games:getAll ya filtra planned=false en el propio SQL
        // (getGames.ts) — estar en esta lista ES la prueba de planned=false,
        // sin que el canal tenga que traer el campo.
        // La 2.0 ya no guarda un evento 'plan_to_play': el paso por el Plan
        // queda en planHistory, con su salida sellada al promocionar.
        planHistory: detail?.planHistory ?? null,
        stateTypes: detail?.stateHistory.map((event) => event.type) ?? [],
      };
    }, target.id);

    expect(after.inPlan).toBe(false);
    expect(after.inLibrary).toBe(true);
    expect(after.planHistory, 'promocionar borró el paso por el Plan').not.toBeNull();
    expect(after.planHistory?.leftAt, 'la salida del Plan no quedó sellada').not.toBeNull();
    expect(after.stateTypes).not.toContain('plan_to_play');
  });
});

test('un Unplayed comprado vuelve al Plan desde su ficha; uno jugado no ofrece el gesto', async () => {
  const originalAddedAt = new Date('2024-04-10T12:00:00.000Z');
  const {
    app,
    window: page,
    sandbox,
  } = await launchAfterplay({
    games: [
      { title: 'E2E Nunca jugado', addedAt: originalAddedAt, releaseYear: 2020 },
      {
        title: 'E2E Ya jugado',
        releaseYear: 2020,
        playthroughs: [{ events: [{ type: 'started', at: new Date('2026-01-01T10:00:00Z') }] }],
      },
    ],
  });
  try {
    const ids = await page.evaluate(async () => {
      const games = await globalThis.api.games.getAll();
      return {
        unplayed: games.find((game) => game.title === 'E2E Nunca jugado')?.id,
        played: games.find((game) => game.title === 'E2E Ya jugado')?.id,
      };
    });
    if (!ids.unplayed || !ids.played) throw new Error('Faltan juegos del fixture');

    await goTo(page, `/games/${ids.played}`);
    await expect(page.getByRole('button', { name: 'Move to Plan' })).toHaveCount(0);

    await page.evaluate(async (gameId) => {
      await globalThis.api.spend.add({
        gameId,
        type: 'purchase',
        amount: 19.99,
        occurredAt: new Date('2025-02-01T00:00:00Z'),
        datePrecision: 'day',
        note: null,
      });
    }, ids.unplayed);
    await goTo(page, `/games/${ids.unplayed}`);
    const firstPlanAt = Date.now();
    await page.getByRole('button', { name: 'Move to Plan' }).click();
    await page.waitForFunction((id) => globalThis.location.hash === `#/plan/${id}`, ids.unplayed);
    await expect(page.getByText('E2E Nunca jugado', { exact: true }).first()).toBeVisible();

    const result = await page.evaluate(async (gameId) => {
      const [detail, planned, library] = await Promise.all([
        globalThis.api.games.getById(gameId),
        globalThis.api.games.getPlanned(),
        globalThis.api.games.getAll(),
      ]);
      return {
        detail,
        plannedAt: planned.find((game) => game.id === gameId)?.addedAt,
        stillInLibrary: library.some((game) => game.id === gameId),
      };
    }, ids.unplayed);
    if (!result.detail || !result.plannedAt) throw new Error('El juego no llegó al Plan');
    expect(result.detail.addedAt).toEqual(originalAddedAt);
    expect(result.detail.spendHistory.map((spend) => spend.type)).toEqual(['purchase']);
    expect(result.detail.stateHistory).toEqual([]);
    expect(result.detail.planHistory?.plannedAt.getTime()).toBe(result.plannedAt.getTime());
    expect(result.detail.planHistory?.leftAt ?? null).toBeNull();
    expect(result.plannedAt.getTime()).toBeGreaterThanOrEqual(firstPlanAt);
    expect(result.plannedAt.getTime()).toBeLessThanOrEqual(Date.now());
    expect(result.stillInLibrary).toBe(false);
  } finally {
    await app.close().catch(() => {});
    sandbox.cleanup();
  }
});

// ── AJUSTES ──────────────────────────────────────────────────────────────
//
// LO QUE BLINDA: que la sección de credenciales (CredentialsSection.tsx) no
// es un formulario mudo — guardar desde la UI llega de verdad a
// credentials.json (settings:setCredentials) y exportar/importar hace un
// viaje de ida y vuelta real por un fichero en disco, no solo "el botón no
// revienta".
//
// Se usa Anthropic como campo de pruebas (una sola clave, opcional, y NO
// está entre las garantizadas de .env.test — CREDENCIALES GARANTIZADAS del
// encargo): así el valor de partida es indiferente, el test escribe su
// propio marcador y comprueba que ESE marcador es el que vuelve.
// Ajustes es una página (Fósforo): el engranaje de la barra superior es un
// enlace a /settings y las claves viven en la sección Integrations.
const openIntegrations = async (page: Page): Promise<Locator> => {
  await page.getByRole('link', { name: 'Settings', exact: true }).click();
  const settings = page.getByTestId('settings-page');
  await expect(settings).toBeVisible();
  await settings.getByRole('link', { name: 'Integrations', exact: true }).click();
  await expect(settings.getByRole('heading', { name: 'Integrations' })).toBeVisible();
  return settings;
};

test.describe('Ajustes — integraciones', () => {
  test('la sección Integrations enseña el estado de un servicio ya configurado', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;

    const dialog = await openIntegrations(page);

    // El sandbox SIEMPRE deja algo en twitchClientId/Secret — reales de
    // .env.test si existe, o el relleno de PLACEHOLDER_CREDENTIALS si no
    // (sandbox.ts) — así que la fila de IGDB tiene que leer "Configured" sin
    // condicionar el test a que exista .env.test.
    const igdbRow = dialog.getByRole('button', { name: /IGDB/ });
    await expect(igdbRow.getByText('Configured', { exact: true })).toBeVisible();
  });

  test('guardar una credencial nueva desde el formulario se aplica de verdad (settings.getCredentials)', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;
    const marker = `e2e-anthropic-${Date.now()}`;

    const dialog = await openIntegrations(page);

    // Anthropic empieza cerrado (el acordeón solo abre uno a la vez, y
    // ninguno arranca abierto sin el spotlight de IGDB del primer arranque) —
    // al abrirlo, su input de API key es el ÚNICO <input> de la página.
    await dialog.getByRole('button', { name: 'Anthropic' }).click();
    const input = dialog.locator('input');
    await expect(input).toHaveCount(1);
    await input.fill(marker);

    await dialog.getByRole('button', { name: 'Save keys' }).click();
    await expect(dialog.getByText('Saved — applied immediately')).toBeVisible();

    // La prueba de verdad NO es el toast: es leer la credencial por el
    // mismo canal (settings:getCredentials) que usa cualquier otra parte de
    // la app, sin pasar por la caché de React Query del formulario.
    const saved = await page.evaluate(() => globalThis.api.settings.getCredentials());
    expect(saved.anthropicApiKey).toBe(marker);
  });
});

test.describe('Ajustes — exportar / importar claves', () => {
  test('exportar a una carpeta e importar desde el fichero hace un round-trip completo', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;
    // Sin diálogo nativo (Playwright no puede pilotar el picker del SO): se
    // llama a settings.exportCredentials/importCredentials directos, tal
    // como pide el encargo — son los mismos dos canales IPC que
    // CredentialsSection.tsx usa tras la elección de carpeta/fichero.
    const exportDir = mkdtempSync(join(tmpdir(), 'afterplay-e2e-keys-'));
    try {
      const marker = `e2e-roundtrip-${Date.now()}`;

      const before = await page.evaluate(() => globalThis.api.settings.getCredentials());
      // Se manda el objeto ENTERO (spread de `before`) y no solo el campo
      // tocado: settings:setCredentials (main/config/credentials.ts) REEMPLAZA
      // las catorce claves con lo que reciba — un campo que falte en el
      // input se guarda como null. Mandar solo { anthropicApiKey } habría
      // borrado sin querer el resto de credenciales del sandbox (incluidas
      // las de IGDB, reales si hay .env.test).
      const withMarker: CredentialsValues = { ...before, anthropicApiKey: marker };
      await page.evaluate((input) => globalThis.api.settings.setCredentials(input), withMarker);

      const confirmedSet = await page.evaluate(() => globalThis.api.settings.getCredentials());
      expect(confirmedSet.anthropicApiKey).toBe(marker);

      const exportedPath = await page.evaluate(
        (dir) => globalThis.api.settings.exportCredentials(dir),
        exportDir,
      );

      // El fichero en disco lleva el marcador, con el nombre de variable de
      // entorno que ENV_BY_CREDENTIAL_KEY dice (credentialKeys.ts) — la
      // forma exacta que exportCredentialsTo escribe.
      const onDisk = JSON.parse(readFileSync(exportedPath, 'utf-8')) as {
        keys: Record<string, string>;
      };
      expect(onDisk.keys.ANTHROPIC_API_KEY).toBe(marker);

      // Se BORRA el marcador antes de importar — si no, "el import trajo el
      // valor correcto" podría ser en realidad "nunca se había ido".
      const withoutMarker: CredentialsValues = { ...before, anthropicApiKey: null };
      await page.evaluate((input) => globalThis.api.settings.setCredentials(input), withoutMarker);
      const cleared = await page.evaluate(() => globalThis.api.settings.getCredentials());
      expect(cleared.anthropicApiKey).toBeNull();

      const importResult = await page.evaluate(
        (path) => globalThis.api.settings.importCredentials(path),
        exportedPath,
      );
      expect(importResult.imported).toBeGreaterThan(0);
      expect(importResult.values.anthropicApiKey).toBe(marker);

      // Y el canal normal de lectura lo confirma — el round-trip completo:
      // guardado -> exportado -> borrado -> importado -> de vuelta.
      const after = await page.evaluate(() => globalThis.api.settings.getCredentials());
      expect(after.anthropicApiKey).toBe(marker);
    } finally {
      rmSync(exportDir, { recursive: true, force: true });
    }
  });
});

// ── Hallazgos del capítulo 25 (Ajustes) ─────────────────────────────────────

const goHash = async (page: Page, hash: string): Promise<void> => {
  await page.evaluate((target) => {
    globalThis.location.hash = `#${target}`;
  }, hash);
  await page.waitForFunction((target) => globalThis.location.hash === `#${target}`, hash);
};

// Un PNG de 1×1, servido por un servidor local del propio test: la caché de
// imágenes lo baja como bajaría una carátula de verdad, sin salir a la red.
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64',
);

const servePixels = async (): Promise<{ base: string; close: () => Promise<void> }> => {
  const server = createServer((_request, response) => {
    response.writeHead(200, { 'Content-Type': 'image/png' });
    response.end(PIXEL);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  return {
    base: `http://127.0.0.1:${port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
};

/** El fichero de la caché de una URL (images/cache.ts: sha256 de la URL y su extensión). */
const cachedFile = (userDataDir: string, url: string): string =>
  join(userDataDir, 'covers', `${createHash('sha256').update(url).digest('hex')}.png`);

test.describe('Ajustes — capítulo 25', () => {
  test('the overlay shortcut refuses Shift with a typing key and says why (AJU-H1)', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;
    await page.evaluate(() => globalThis.api.settings.setOverlayEnabled(true));
    await goHash(page, '/settings/general');
    await page.getByRole('button', { name: 'Ctrl + Shift + Space' }).click();
    await page.keyboard.press('Shift+KeyA');
    await expect(page.locator('[data-shortcut-refused]')).toContainText('Shift alone is typing');
    expect(await page.evaluate(() => globalThis.api.settings.getOverlayShortcut())).toBe(
      'CommandOrControl+Shift+Space',
    );
    // Sigue grabando: el combo bueno se guarda y el aviso se va.
    await page.keyboard.press('Control+Alt+KeyO');
    await expect
      .poll(() => page.evaluate(() => globalThis.api.settings.getOverlayShortcut()))
      .toBe('CommandOrControl+Alt+O');
    await expect(page.locator('[data-shortcut-refused]')).toHaveCount(0);
    // El main tampoco guarda uno malo que llegue por otro camino.
    await page.evaluate(() => globalThis.api.settings.setOverlayShortcut('Shift+A'));
    expect(await page.evaluate(() => globalThis.api.settings.getOverlayShortcut())).toBe(
      'CommandOrControl+Alt+O',
    );
  });

  test('the overlay shortcut refuses Shift+Space and Windows combos, and says what is needed while recording (AJU-H7, AJU-H8)', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;
    await page.evaluate(() => globalThis.api.settings.setOverlayEnabled(true));
    await goHash(page, '/settings/general');
    await page.getByRole('button', { name: 'Ctrl + Shift + Space' }).click();
    // While recording, what is needed is on screen before any key.
    await expect(page.locator('[data-shortcut-hint]')).toHaveText(
      'Use Ctrl, Alt or Win with a letter, a number, Space or F1 to F24. Esc cancels.',
    );
    await page.keyboard.press('Shift+Space');
    await expect(page.locator('[data-shortcut-refused]')).toContainText(
      'Shift + Space was not saved. Shift alone is typing',
    );
    await page.keyboard.press('Meta+KeyL');
    await expect(page.locator('[data-shortcut-refused]')).toContainText(
      'Win + L was not saved. Windows keeps Win with a single key for itself (this one locks the PC). Add Ctrl or Alt to it.',
    );
    // Neither reached the main, nor would Alt+F4 or F9 on its own.
    for (const bad of ['Shift+Space', 'Alt+F4', 'F9', 'Super+L']) {
      await page.evaluate((value) => globalThis.api.settings.setOverlayShortcut(value), bad);
    }
    expect(await page.evaluate(() => globalThis.api.settings.getOverlayShortcut())).toBe(
      'CommandOrControl+Shift+Space',
    );
  });

  test('the Anthropic key names everything it powers (INT-H1)', async ({ afterplay }) => {
    const { window: page } = afterplay;
    await goHash(page, '/settings/integrations');
    const settings = page.getByTestId('settings-page');
    await expect(
      settings.getByText('Talk, Ask your library, player DNA, trivia · optional'),
    ).toBeVisible();
    await expect(
      settings.getByText(
        'Talk, Ask your library, your player DNA, game trivia, and the monthly and yearly stories',
      ),
    ).toBeVisible();
  });

  test('the time format sample is a labelled example, not a stopped clock (AJU-H6)', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;
    await page.evaluate(() => globalThis.api.settings.setTimeFormat('24h'));
    await goHash(page, '/settings/general');
    await expect(page.locator('[data-time-sample]')).toHaveText(/^e\.g\. 21:30$/);
  });

  test('«How often» is really disabled while automatic backups are off, with the reason (AJU-H9)', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;
    await page.evaluate(() => globalThis.api.settings.setBackupCount(0));
    await goHash(page, '/settings/backups');
    const interval = page.locator('[data-backup-interval] button').first();
    await expect(interval).toBeDisabled();
    await expect(page.locator('#settings-backup-interval-off')).toContainText(
      'Automatic backups are turned off',
    );
    await expect(interval).toHaveAttribute('aria-describedby', 'settings-backup-interval-off');
  });

  test('Backups says how to go back to a copy by hand, with the folder a click away (DAT-H1)', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;
    await goHash(page, '/settings/backups');
    const steps = page.locator('[data-backup-restore-steps]');
    await expect(steps).toContainText('quit Afterplay from its tray icon (Quit)');
    await expect(steps).toContainText('replace Afterplay2.db with the copy you want');
    await expect(steps).toContainText('Delete Afterplay2.db-wal and Afterplay2.db-shm');
    await expect(page.getByRole('button', { name: 'Open backups folder' })).toBeVisible();
  });

  test('an emulator with a missing path is refused with the reason, and removing one asks first (EMU-H1, AJU-H2, AJU-H3, EMU-H4)', async ({
    afterplay,
  }) => {
    const { window: page, sandbox } = afterplay;
    await goHash(page, '/settings/emulators');
    const add = page.getByRole('button', { name: 'Add emulator' });
    // EMU-H4: a disabled button says what it is waiting for.
    await expect(add).toBeDisabled();
    await expect(page.locator('#settings-emulator-waiting')).toHaveText(
      // «.exe» is the word only where programs are .exe files (shared/platformWords.ts).
      `Add a name and the emulator’s ${process.platform === 'win32' ? '.exe' : 'executable'} to add it.`,
    );
    await page.getByPlaceholder('e.g. DuckStation, RetroArch…').fill('Ghost Emu');
    await page.locator('#settings-emulator-path').fill('C:\\NoExiste\\Nada.exe');
    await expect(page.locator('[data-emulator-path-warning]')).toContainText(
      "There's no file at this path on this PC",
    );
    await expect(add).toBeDisabled();
    // The main refuses it too, whatever the screen does.
    const refused = await page.evaluate(() =>
      globalThis.api.emulators
        .create({ name: 'Ghost Emu', executablePath: 'C:\\NoExiste\\Nada.exe' })
        .then(
          () => 'added',
          (error: Error) => error.message,
        ),
    );
    expect(refused).toContain("There's no file at this path on this PC");

    // A real file is accepted.
    const exe = join(sandbox.userDataDir, 'GhostEmu.exe');
    writeFileSync(exe, 'MZ');
    await page.locator('#settings-emulator-path').fill(exe);
    await expect(page.locator('[data-emulator-path-warning]')).toHaveCount(0);
    await add.click();
    const remove = page.getByRole('button', { name: 'Remove Ghost Emu' });
    await expect(remove).toBeVisible();
    // EMU-H4: the action says «Remove» in text, not only in an icon.
    await expect(remove).toHaveText('Remove');

    await remove.click();
    const dialog = page.getByRole('alertdialog');
    await expect(dialog).toContainText('Remove Ghost Emu?');
    await expect(dialog).toContainText('no sessions waiting for a game');
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(remove).toBeVisible();

    await remove.click();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Remove emulator' }).click();
    await expect(remove).toHaveCount(0);
  });

  test('Clean up says what it deletes, keeps what the Plan still shows, and a missing cached cover comes back (AJU-H3, AJU-H5)', async () => {
    const pixels = await servePixels();
    const coverUrl = `${pixels.base}/lamp-street.png`;
    const radarUrl = `${pixels.base}/lamp-street-2.png`;
    const {
      app,
      window: page,
      sandbox,
    } = await launchAfterplay({
      games: [{ title: 'Lamp Street' }],
      afterSeed: (ctx, ids) => {
        ctx.store.patch('games', ids.get('Lamp Street') as string, { coverOverride: coverUrl });
        ctx.store.create('radar_games', {
          igdbId: 424242,
          title: 'Lamp Street 2',
          coverUrl: radarUrl,
          discoveredAt: new Date(),
        });
      },
    });
    try {
      // Las dos en la caché, y un fichero que nada señala.
      await page.evaluate(
        async ([a, b]) => {
          await globalThis.api.images.getSrc(a as string, 'covers');
          await globalThis.api.images.getSrc(b as string, 'covers');
        },
        [coverUrl, radarUrl],
      );
      const orphan = join(sandbox.userDataDir, 'covers', 'orphan.png');
      writeFileSync(orphan, PIXEL);
      expect(existsSync(cachedFile(sandbox.userDataDir, radarUrl))).toBe(true);

      await goHash(page, '/settings/library');
      await expect(page.locator('[data-clean-up-summary]')).toContainText(
        'Clean up deletes 1 file',
      );
      await page.getByRole('button', { name: 'Clean up' }).click();
      await expect(page.getByText(/Freed .*, 1 file/)).toBeVisible();
      expect(existsSync(orphan)).toBe(false);
      // La carátula del radar (Plan › Upcoming) sigue en uso: no se borra.
      expect(existsSync(cachedFile(sandbox.userDataDir, radarUrl))).toBe(true);

      // Una carátula ya pintada cuyo fichero desaparece vuelve sola.
      await goHash(page, '/games');
      const naturalWidth = (): Promise<number> =>
        page
          .locator('[data-game-card] img')
          .first()
          .evaluate((image) => (image as HTMLImageElement).naturalWidth);
      await expect.poll(naturalWidth).toBeGreaterThan(0);
      rmSync(cachedFile(sandbox.userDataDir, coverUrl));
      await goHash(page, '/sessions');
      await goHash(page, '/games');
      await expect.poll(naturalWidth).toBeGreaterThan(0);
    } finally {
      await app.close().catch(() => {});
      sandbox.cleanup();
      await pixels.close();
    }
  });

  test('the Library title filter, kept while the app is open, is visible and clearable at a glance (AJU-H4)', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;
    await goHash(page, '/games');
    const firstTitle = (await page.locator('[data-game-card]').first().innerText()).trim();
    const word = firstTitle.split(/\s+/)[0] as string;
    await page.getByPlaceholder('Filter by title…').fill(word);
    await goHash(page, '/sessions');
    await goHash(page, '/games');
    const filter = page.locator('[data-library-title-filter]');
    await expect(filter).toContainText(word);
    await filter.getByRole('button', { name: 'Show all' }).click();
    await expect(filter).toHaveCount(0);
    await expect(page.getByPlaceholder('Filter by title…')).toHaveValue('');
  });
});
