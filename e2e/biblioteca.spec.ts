import type { Locator, Page } from '@playwright/test';
import { expect, goTo, offlineCatalog, test } from './fixtures';
import type { GameId } from '../src/shared/entityIds';

// LOS GESTOS DE LA BIBLIOTECA, EN LA UI REAL.
//
// Lo que blindan estos ocho tests es la mitad de la app que más se toca:
// cambiar el estado de un juego (con su guarda contra duplicados en el log,
// la regla de SPEC 4.5 que existía por un bug real de "Playing" repetido),
// el botón Play que no debe ofrecer nada que no pueda cumplir, un borrado
// que exige teclear el nombre para no perder una biblioteca por un clic, el
// buscador y los filtros de Library, la paleta de Ctrl K, y que la ficha de un juego con dos
// playthroughs los enseñe los DOS — no solo el último, que es la trampa fácil
// de una vista "sencilla".
//
// REAL: la app entera (main + preload + renderer), el binario compilado
// (out/main), SQLite con las migraciones de verdad — cada clic pasa por el
// mismo camino que en la instalación del dueño. Cambiar de estado o borrar un
// juego se comprueba además con `globalThis.api.games.getById/getAll`, la
// misma llamada que hace la UI: si un canal de IPC se renombrara, esto se
// pondría rojo igual que un botón que dejara de responder.
//
// DOBLE: nada de red. Los ocho juegos de la biblioteca (los tres planeados
// viven aparte, en /plan) y su historial salen enteros de e2e/seed.ts, así
// que qué estado tiene cada uno ANTES de tocar nada es un dato conocido, no
// una suposición — está documentado ahí, no repetido de memoria aquí.
//
// Los ids no se dan por buenos por el orden de inserción: cada test busca el
// suyo por título con `idOf`, así que si el seed cambia de orden el test
// sigue encontrando el juego que le toca en vez de abrir el que ya no es.
const idOf = async (page: Page, title: string): Promise<GameId> => {
  const games = await page.evaluate(() => globalThis.api.games.getAll());
  const found = games.find((game) => game.title === title);
  if (!found) throw new Error(`el seed no trae "${title}" — revisa e2e/seed.ts`);
  return found.id;
};

test.describe('biblioteca', () => {
  test('cambiar de estado desde StatusCard escribe un evento nuevo en el log', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;

    // Halls of Torment es ENDLESS y su único evento sembrado es 'resting'
    // (ver seed.ts): un endless nunca "termina", así que pasar a Playing
    // reutiliza su único contenedor en vez de abrir un playthrough nuevo —
    // justo el camino de StatusCard que NO crea iteración (needsNewIteration
    // solo se dispara si el último es terminal Y el destino es 'playing', y
    // 'resting' no es terminal).
    const gameId = await idOf(page, 'Halls of Torment');
    await goTo(page, `/games/${gameId}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Halls of Torment' })).toBeVisible();

    // Estado de partida: el control de estado de la cabecera dice que
    // descansa y abre ahí mismo el formulario, con "Rest" (STATUS_ITEM_LABEL
    // de 'resting') ya elegido, que es lo que deja el evento sembrado.
    const status = page.locator('[data-status-control="header"]');
    await expect(status).toContainText('Resting');
    await status.click();
    const form = page.locator('[data-status-form]');
    await expect(form.getByRole('radio', { name: /^Rest/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    await form.getByRole('radio', { name: /Mark as Playing/ }).click();
    await form.getByRole('button', { name: 'Save status' }).click();

    // El control cambia solo cuando la mutation resolvió y react-query
    // refrescó `game` — esperar a ESE hecho, no a un tiempo inventado.
    await expect(status).toContainText('Playing');

    // Y lo que de verdad importa: el log CRECIÓ (append-only, SPEC 4.5), no
    // se sobrescribió el evento sembrado. Si StatusCard mutara el estado en
    // vez de añadir un evento, esto seguiría en 1.
    const detail = await page.evaluate(
      (id) => globalThis.api.games.getById(id).then((game) => (game ? game.stateHistory : null)),
      gameId,
    );
    expect(detail).not.toBeNull();
    const events = detail as { type: string }[];
    expect(events).toHaveLength(2);
    expect(events.map((event) => event.type)).toEqual(
      expect.arrayContaining(['resting', 'started']),
    );

    const refreshed = await page.evaluate((id) => globalThis.api.games.getById(id), gameId);
    expect(refreshed?.currentState).toBe('started');
  });

  test('guardar el mismo estado sin nota queda bloqueado (isNoOp)', async ({ afterplay }) => {
    const { window: page } = afterplay;

    // Alan Wake está 'dropped' (started y dropped el mismo día, seed.ts): el
    // dropdown nace con "Drop" ya elegido porque coincide con el estado
    // actual, así que sin tocar nada `pending === currentKey` y el botón
    // debe nacer bloqueado — el bug real que esta regla evita era pulsar
    // "Save status" varias veces sobre el mismo estado y llenar el log de
    // eventos idénticos.
    const gameId = await idOf(page, 'Alan Wake');
    await goTo(page, `/games/${gameId}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Alan Wake' })).toBeVisible();

    await page.locator('[data-status-control="header"]').click();
    // Con el mismo estado elegido y sin nota, Save nace bloqueado.
    const saveButton = page.getByRole('button', { name: 'Save status' });
    await expect(saveButton).toBeDisabled();

    // Con una nota SÍ hay algo que guardar (progreso, "seguí otro rato"),
    // aunque el estado elegido sea el mismo — es el contraste que demuestra
    // que el bloqueo es por "estado+nota", no solo por "estado".
    await page.getByPlaceholder('Add a note (e.g. Chapter 3)…').fill('lo he vuelto a intentar');
    await expect(saveButton).toBeEnabled();
  });

  test('el botón Play está deshabilitado sin executablePath', async ({ afterplay }) => {
    const { window: page } = afterplay;

    // Ningún juego del seed trae executablePath (llega solo por Edit o por
    // el escaneo de carpeta) — Terraria vale igual que cualquier otro, pero
    // es el que más horas manuales lleva, así que si algún día el seed le
    // pone un exe "por comodidad" este test lo nota.
    const gameId = await idOf(page, 'Terraria');
    await goTo(page, `/games/${gameId}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Terraria' })).toBeVisible();

    // La de la cabecera (sin sesiones, el Overview repite Play en su estado vacío).
    const playButton = page.getByRole('button', { name: 'Play', exact: true }).first();
    await expect(playButton).toBeDisabled();
    // El porqué va en el tooltip de la app: el botón deshabilitado no recibe
    // el ratón, así que el disparador es el span que lo envuelve. La cabecera
    // de una línea se recoloca (envuelve) cuando llegan las fuentes: si el
    // botón se mueve durante la espera del tooltip, el puntero ya no está
    // encima y no se abre. Se espera a las fuentes y a que el botón se quede
    // quieto antes de señalarlo.
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const trigger = playButton.locator('..');
    await expect
      .poll(async () => {
        const first = await trigger.boundingBox();
        await page.waitForTimeout(150);
        const second = await trigger.boundingBox();
        return JSON.stringify(first) === JSON.stringify(second);
      })
      .toBe(true);
    await trigger.hover();
    await expect(page.locator('[data-slot=tooltip-content]')).toHaveText(
      'Not installed on this PC',
    );
    // BIB-H25: the reason and the way to fix it are on the page, not only in
    // the tooltip.
    await page.mouse.move(2, 2);
    await expect(page.getByText('Not installed on this PC', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Link installation' })).toBeVisible();
  });

  test('borrar exige teclear el nombre exacto (sin distinguir mayúsculas) y el juego desaparece', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;

    const gameId = await idOf(page, '112 Operator');
    await goTo(page, `/games/${gameId}`);
    await expect(page.getByRole('heading', { level: 1, name: '112 Operator' })).toBeVisible();

    await page.getByRole('button', { name: 'Delete game' }).click();
    const confirmInput = page.getByPlaceholder('112 Operator');
    await expect(confirmInput).toBeVisible();

    const deleteButton = page.getByRole('button', { name: 'Delete forever' });

    // Cualquier otra cosa, incluido el nombre a medias, no vale.
    await confirmInput.fill('112 Operat');
    await expect(deleteButton).toBeDisabled();

    // canDelete compara en minúsculas (case-insensitive) pero no toca
    // espacios ni símbolos — este es justo el caso que lo demuestra: mismo
    // texto, mayúsculas distintas.
    await confirmInput.fill('112 operator');
    await expect(deleteButton).toBeEnabled();
    await deleteButton.click();

    // El borrado navega solo (onDeleted = onBack en GameDetailRoute) — se
    // espera al hash, no a un timeout.
    await page.waitForFunction(() => globalThis.location.hash === '#/games');

    const titles = await page.evaluate(() =>
      globalThis.api.games.getAll().then((games) => games.map((game) => game.title)),
    );
    expect(titles).not.toContain('112 Operator');
  });

  test('el buscador de Library filtra la rejilla por parte del título', async ({ afterplay }) => {
    const { window: page } = afterplay;
    await goTo(page, '/games');

    // Desde Fósforo la búsqueda y los filtros de la antigua columna viven en
    // la propia Library: las aserciones van ancladas a su rejilla.
    const grid = page.getByTestId('library-grid');
    await expect(grid.getByText('Terraria', { exact: true })).toBeVisible();

    // "torment" es un fragmento que solo aparece en un título de los ocho de
    // biblioteca (los tres planeados no viven aquí) — filterByTitle pliega
    // acentos y separa mayúsculas, así que basta con minúsculas.
    await page.getByPlaceholder('Filter by title…').fill('torment');

    await expect(grid.getByText('Halls of Torment', { exact: true })).toBeVisible();
    await expect(grid.getByText('Terraria', { exact: true })).toHaveCount(0);
    await expect(grid.getByText("Assassin's Creed II", { exact: true })).toHaveCount(0);

    // El recuento grande dice cuántos se ven de cuántos hay.
    await expect(page.getByText('of 8 games', { exact: true })).toBeVisible();
  });

  // BIB-H1: con «夜明け» o «!!!» la rejilla seguía enseñando los ocho juegos.
  test('el buscador encuentra un título no latino y no enseña nada para solo signos', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;
    const gameId = await idOf(page, 'Terraria');
    await page.evaluate(
      (id) => globalThis.api.games.update(id, { title: '夜明けの塔' }).then(() => undefined),
      gameId,
    );
    await goTo(page, '/games');
    const grid = page.getByTestId('library-grid');
    const search = page.getByPlaceholder('Filter by title…');

    await search.fill('夜明け');
    await expect(grid.getByText('夜明けの塔', { exact: true })).toBeVisible();
    await expect(grid.getByText('Alan Wake', { exact: true })).toHaveCount(0);
    await expect(page.getByText('of 8 games', { exact: true })).toBeVisible();

    await search.fill('!!!');
    await expect(page.getByText('No games match “!!!”.', { exact: true })).toBeVisible();
    await expect(grid.getByText('Alan Wake', { exact: true })).toHaveCount(0);
  });

  // BIB-H16: un enlace de las notas se llevaba la única ventana de la app a la web.
  test('un enlace de las notas se abre en el navegador del sistema y la app se queda', async ({
    afterplay,
  }) => {
    const { app, window: page } = afterplay;
    // shell.openExternal, doblado: se apunta lo que se abriría, sin abrir nada.
    await app.evaluate(({ shell }) => {
      const opened: string[] = [];
      (globalThis as { __opened?: string[] }).__opened = opened;
      shell.openExternal = async (url: string): Promise<void> => {
        opened.push(url);
      };
    });
    const opened = (): Promise<string[]> =>
      app.evaluate(() => [...((globalThis as { __opened?: string[] }).__opened ?? [])]);

    const gameId = await idOf(page, 'Alan Wake');
    await page.evaluate(
      (id) =>
        globalThis.api.games
          .update(id, { notes: 'See [the wiki](https://example.com/wiki) for the map.' })
          .then(() => undefined),
      gameId,
    );
    await goTo(page, `/games/${gameId}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Alan Wake' })).toBeVisible();
    const appUrl = page.url();

    await page.getByRole('link', { name: 'the wiki' }).click();
    await expect.poll(opened).toEqual(['https://example.com/wiki']);
    expect(page.url()).toBe(appUrl);
    await expect(page.getByRole('heading', { level: 1, name: 'Alan Wake' })).toBeVisible();

    // La red de debajo: una navegación de la propia ventana (sin target) tampoco
    // sale de la app, y un esquema que no es web no se abre en ningún sitio.
    await page.evaluate(() => {
      globalThis.location.href = 'https://example.com/elsewhere';
    });
    await expect
      .poll(opened)
      .toEqual(['https://example.com/wiki', 'https://example.com/elsewhere']);
    await page.evaluate(() => {
      globalThis.location.href = 'file:///C:/Windows/System32/calc.exe';
    });
    await page.waitForTimeout(300);
    expect(await opened()).toHaveLength(2);
    // (Sin esperar a la cabecera: Playwright da por pendiente la navegación
    // que la ventana canceló, aunque la página sigue intacta.)
    expect(page.url()).toBe(appUrl);
  });

  test('filtrar por estado reduce la rejilla a los juegos que corresponden', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;
    await goTo(page, '/games');
    const grid = page.getByTestId('library-grid');

    // Dropped, según el seed: Alan Wake (started+dropped el mismo día) y The
    // Legend of Zelda: Link's Awakening (started -> on_hold -> dropped, el
    // evento más reciente manda). Terraria y Assassin's Creed II no lo están.
    const filters = page.getByRole('complementary', { name: 'Filters' });
    await filters.getByRole('button', { name: /^Dropped \d/ }).click();

    await expect(grid.getByText('Alan Wake', { exact: true })).toBeVisible();
    await expect(
      grid.getByText("The Legend of Zelda: Link's Awakening", { exact: true }),
    ).toBeVisible();
    await expect(grid.getByText('Terraria', { exact: true })).toHaveCount(0);
    await expect(grid.getByText("Assassin's Creed II", { exact: true })).toHaveCount(0);

    // Los filtros sobreviven a abrir una ficha y volver: la vista vive en el
    // armazón, como antes vivía en la columna.
    await grid.getByText('Alan Wake', { exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Alan Wake' })).toBeVisible();
    await page.getByRole('link', { name: 'Library', exact: true }).click();
    await expect(grid.getByText('Terraria', { exact: true })).toHaveCount(0);
    await expect(grid.getByRole('button', { name: /^Alan Wake\./ })).toBeFocused();
  });

  // La Library «con más vida»: lo que dice cada portada, el reparto por estado
  // del panel y la fila de torres, que lleva a su portada con el teclado.
  test('las portadas dicen estado y camino, y la fila de torres salta a su juego', async ({
    afterplay,
  }) => {
    const { window: page } = afterplay;
    await goTo(page, '/games');
    const grid = page.getByTestId('library-grid');
    const card = (title: string): Locator =>
      grid.locator('[data-game-card]', { has: page.getByText(title, { exact: true }) });

    // Alan Wake (seed): Dropped con 1,5 h de unas 11 → va «NN% of the way».
    await expect(card('Alan Wake').locator('[data-card-status]')).toHaveText(
      /^Dropped · \d+% of the way$/,
    );
    await expect(card('Alan Wake').locator('[data-card-progress]')).toHaveCount(1);
    // Assassin's Creed II, terminado: la insignia ✓ y la barra llena, sin porcentaje.
    const beaten = card("Assassin's Creed II");
    await expect(beaten.locator('[data-beaten-badge]')).toHaveCount(1);
    await expect(beaten.locator('[data-card-status]')).toHaveText('Beaten');

    // El panel: el reparto de toda la biblioteca por estado, dicho en palabras.
    const filters = page.getByRole('complementary', { name: 'Filters' });
    await expect(filters.getByRole('img', { name: /^By status: / })).toBeVisible();

    // Una torre por juego, y una sola parada de tabulación.
    const skyline = page.getByRole('group', { name: 'Skyline, one tower per game' });
    const towers = skyline.locator('[data-skyline-tower]');
    await expect(towers).toHaveCount(8);
    await expect(skyline.locator('[tabindex="0"]')).toHaveCount(1);
    await expect(page.locator('[data-library-skyline]')).toContainText(
      'Your whole library, one tower per game.',
    );

    await skyline.locator('[tabindex="0"]').focus();
    await page.keyboard.press('ArrowRight');
    const target = await page.evaluate(() =>
      document.activeElement?.getAttribute('data-skyline-tower'),
    );
    expect(target).toBeTruthy();
    await page.keyboard.press('Enter');
    await expect(page.locator(`[data-game-card="${target}"]`)).toBeFocused();
  });

  test('Ctrl K abre la paleta y salta a la ficha de un juego', async ({ afterplay }) => {
    // La paleta pregunta también al catálogo al escribir: contesta vacío, sin red.
    await offlineCatalog(afterplay.app);
    const { window: page } = afterplay;

    await page.keyboard.press('Control+k');
    const palette = page.getByRole('dialog', { name: 'Search games, screens and actions' });
    await expect(palette).toBeVisible();
    await expect(palette.getByRole('combobox').or(palette.getByRole('textbox'))).toBeFocused();
    await page.keyboard.type('terra');
    await expect(palette.getByRole('option', { name: /Terraria/ })).toBeVisible();
    await page.keyboard.press('Enter');

    await expect(page.getByRole('heading', { level: 1, name: 'Terraria' })).toBeVisible();
    await expect(palette).toHaveCount(0);
  });

  test("la ficha de Assassin's Creed II pinta sus DOS playthroughs", async ({ afterplay }) => {
    const { window: page } = afterplay;

    // El caso que un sembrado de "un juego, un playthrough limpio" no puede
    // ejercitar: dos recorridos con horas manuales distintas (23h y 23h30m,
    // seed.ts) — si PlaythroughPanel solo enseñara el último, esto pasaría
    // igual con un juego de un solo playthrough, que es justo lo que no
    // queremos.
    const gameId = await idOf(page, "Assassin's Creed II");
    await goTo(page, `/games/${gameId}`);
    await expect(
      page.getByRole('heading', { level: 1, name: "Assassin's Creed II" }),
    ).toBeVisible();

    await expect(page.getByText('This playthrough', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /^#1\s+23h$/ })).toBeVisible();
    await expect(page.getByRole('button', { name: /^#2\s+23h 30m$/ })).toBeVisible();
  });
});
