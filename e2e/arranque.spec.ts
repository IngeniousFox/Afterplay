import { DatabaseSync } from 'node:sqlite';
import { expect, goTo, test } from './fixtures';

// EL ARRANQUE, DE VERDAD Y ENTERO.
//
// Este es el test que ningún test de unidad puede hacer: main + preload +
// renderer + SQLite + los tres relojes del splash, todo junto, en el binario
// que se instala. Lo que blinda es la cadena completa — que la app abra una
// base sembrada desde fuera, la sirva por IPC y la pinte — porque cada
// eslabón de esa cadena se ha roto alguna vez por separado (el gate de
// contenido dejando la ventana negra, el bundle partido, un canal de IPC
// renombrado en un lado y no en el otro).

test.describe('arranque de la app', () => {
  test('la ventana aparece con la biblioteca sembrada dentro', async ({ afterplay }) => {
    const { window } = afterplay;

    // Los tres juegos del sandbox, pintados por la app de verdad. Que sus
    // títulos estén ahí demuestra la cadena entera: la base que sembramos
    // desde fuera se abrió, cruzó el IPC y llegó al DOM. La app arranca en
    // Home, la estantería, con el fijado de Up next encima de la pila (el
    // sembrado no tiene nada en Playing); los demás se buscan en Library, que
    // los tiene todos.
    await expect(
      window.getByRole('region', { name: 'The shelf', exact: true }).getByRole('button', {
        name: 'Octopath Traveler, first on the pile',
      }),
    ).toBeVisible();
    await goTo(window, '/games');
    await expect(window.getByText("Assassin's Creed II").first()).toBeVisible();
    await expect(window.getByText('Terraria').first()).toBeVisible();
    await expect(window.getByText('Alan Wake').first()).toBeVisible();
  });

  test('la ventana se enseña SOLO cuando ya hay contenido, no en negro', async ({ afterplay }) => {
    const { app, window } = afterplay;

    // El tercer reloj del arranque (useStartupContentSignal + el gate de
    // main/index.ts): la ventana nace oculta y no se revela hasta que la
    // biblioteca tiene datos. La regresión que esto vigila es la de agosto —
    // la partición del bundle dejó el primer frame en una TitleBar sobre
    // fondo negro y la ventana se enseñaba así.
    //
    // Se comprueba en el orden en que importa: cuando la ventana está
    // visible, el contenido YA tiene que estar.
    await expect(window.getByText('Octopath Traveler').first()).toBeVisible();

    const visible = await app.evaluate(({ BrowserWindow }) => {
      const windows = BrowserWindow.getAllWindows();
      const main = windows.find((candidate) =>
        candidate.webContents.getURL().includes('index.html'),
      );
      return main?.isVisible() ?? false;
    });
    expect(visible).toBe(true);
  });

  test('arranca con el cuaderno del compañero en la base y Talk apagado', async ({ afterplay }) => {
    const { window, sandbox } = afterplay;

    // El ajuste por PC: de serie apagado, y así lo devuelve el main por IPC.
    const talk = await window.evaluate(() => globalThis.api.settings.getTalk());
    expect(talk).toEqual({
      enabled: false,
      engine: 'local-claude',
      apiModel: 'claude-opus-5-5',
      localModel: 'default',
      webSearch: true,
      actions: true,
    });

    // Y con Talk apagado los canales de conversación lo rechazan todo, sin
    // buscar siquiera un Claude Code en este PC.
    const talkOff = await window.evaluate(async () => ({
      status: await globalThis.api.talk.status(),
      list: await globalThis.api.talk.listConversations(),
      start: await globalThis.api.talk.startTurn({ conversationId: null, text: 'hello' }),
    }));
    expect(talkOff.status.enabled).toBe(false);
    expect(talkOff.status.localClaude).toBeNull();
    expect(talkOff.list).toMatchObject({ ok: false, reason: 'talk_off' });
    expect(talkOff.start).toMatchObject({ ok: false, reason: 'talk_off' });

    // La base que la app tiene abierta lleva el esquema 3: las tablas del
    // cuaderno (vacías) y las conversaciones locales. Se lee en paralelo, en
    // solo lectura, sin tocar nada.
    const db = new DatabaseSync(sandbox.dbPath, { readOnly: true });
    try {
      const tables = db
        .prepare("SELECT name FROM sqlite_master WHERE type = 'table'")
        .all()
        .map((row) => String(row.name));
      for (const name of [
        'notebook_notes',
        'notebook_calls',
        'local_talk_conversations',
        'local_talk_messages',
      ]) {
        expect(tables).toContain(name);
        expect(db.prepare(`SELECT count(*) AS n FROM "${name}"`).get()?.n).toBe(0);
      }
    } finally {
      db.close();
    }
  });

  test('no se queda ningún error sin gestionar en el arranque', async ({ afterplay }) => {
    const { window } = afterplay;

    // Los errores del renderer que nadie captura acaban aquí. Un arranque
    // limpio no tiene ninguno — y si alguno aparece, este test dice cuál en
    // vez de dejar que se manifieste como una pantalla rara tres tests más
    // allá.
    const errors: string[] = [];
    window.on('pageerror', (error) => errors.push(error.message));
    window.on('console', (message) => {
      if (message.type() === 'error') errors.push(message.text());
    });

    await expect(window.getByText('Octopath Traveler').first()).toBeVisible();
    // Un margen para que lo que se dispara tras el primer pintado (avisos,
    // suscripciones, precarga de carátulas) tenga tiempo de fallar si va a
    // fallar.
    await window.waitForTimeout(1_500);

    expect(errors).toEqual([]);
  });
});
