import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, it, mock } from 'node:test';

// EL CONTADOR DE GENERACIÓN DEL OVERLAY (overlay.ts) — LA VENTANA RESUCITADA.
//
// createOverlayWindow() es async y `await`ea la carga de la SPA
// (loadFile/loadURL). En ese hueco la sesión puede morir (fin de partida,
// Win+L, overlay apagado en Ajustes) — destroyOverlay() solo sabía mirar
// `overlayWindow`, que sigue siendo null MIENTRAS la ventana está cargando,
// así que no destruía nada y la promesa acababa publicando una capa
// alwaysOnTop nivel screen-saver SIN sesión detrás. `windowGeneration` es el
// arreglo: se incrementa al cancelar, y la creación en vuelo compara su propia
// generación al terminar de cargar para saber si su mundo sigue existiendo.
//
// Lo que este fichero blinda: una ventana cancelada A MEDIA CARGA (1) se
// autodestruye sola en cuanto termina de cargar y (2) JAMÁS se convierte en
// la ventana vigente — sendToOverlay() después de eso no le llega nada. Y,
// como control de que el arnés de prueba de verdad ejercita el camino
// bueno: una ventana que termina de cargar SIN que nadie la cancele SÍ se
// convierte en la vigente y SÍ recibe lo que se le mande.
//
// QUÉ ES REAL Y QUÉ ES DOBLE: overlay.ts es el módulo de verdad. Todo lo que
// toca —electron (BrowserWindow/globalShortcut/ipcMain/screen),
// @electron-toolkit/utils (arrastra 'electron' por dentro, de ahí que el
// doble de electron tenga que cubrir también `session`), config/store y
// gamepad— está doblado: son fachada de Electron/IO, no la decisión que se
// prueba. El control de "cuándo termina de cargar la SPA" es justo lo que el
// doble de BrowserWindow.loadFile() expone a mano, cosa que Electron real no
// permite.

type Bounds = { x: number; y: number; width: number; height: number };

class FakeBrowserWindow {
  static instances: FakeBrowserWindow[] = [];

  destroyed = false;
  sentChannels: string[] = [];
  bounds: Bounds = { x: 0, y: 0, width: 1920, height: 1080 };
  private listeners: Record<string, Array<() => void>> = {};
  webContents = {
    on: (): void => {},
    send: (channel: string): void => {
      this.sentChannels.push(channel);
    },
  };
  /** Las opciones con que nació, y las llamadas de armado que recibió. */
  options: unknown;
  arming: unknown[][] = [];

  constructor(options: unknown) {
    this.options = options;
    FakeBrowserWindow.instances.push(this);
  }

  on(event: string, handler: () => void): void {
    (this.listeners[event] ??= []).push(handler);
  }

  loadFile(): Promise<void> {
    return new Promise<void>((resolve) => {
      pendingLoads.push(resolve);
    });
  }

  loadURL(): Promise<void> {
    return this.loadFile();
  }

  isDestroyed(): boolean {
    return this.destroyed;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    for (const handler of this.listeners['closed'] ?? []) handler();
  }

  setBounds(bounds: Bounds): void {
    this.bounds = bounds;
  }
  getBounds(): Bounds {
    return this.bounds;
  }

  // Arrow functions en vez de métodos: son las stubs que no le importan a
  // este test (posicionamiento, foco, click-through), y como propiedades de
  // instancia no chocan con no-empty-function (que sí marca un método vacío).
  setIgnoreMouseEvents = (): void => {};
  setAlwaysOnTop = (...args: unknown[]): void => {
    this.arming.push(['setAlwaysOnTop', ...args]);
  };
  setVisibleOnAllWorkspaces = (...args: unknown[]): void => {
    this.arming.push(['setVisibleOnAllWorkspaces', ...args]);
  };
  setFocusable = (): void => {};
  showCalls = 0;
  show = (): void => {
    this.showCalls += 1;
  };
  focusCalls = 0;
  focus = (): void => {
    this.focusCalls += 1;
  };
  moveTop = (): void => {};
  hide = (): void => {};
  /** Si Windows le dio el foco (OVL-H3: a veces no). */
  focused = true;
  isFocused = (): boolean => this.focused;
}

// Los atajos globales registrados ahora, con su función (OVL-H3).
const shortcuts = new Map<string, () => void>();

// Las resoluciones pendientes de loadFile/loadURL, en orden de creación —así
// el test decide EXACTAMENTE cuándo "termina de cargar" cada ventana, que es
// el instante que Electron de verdad nunca deja controlar desde fuera.
const pendingLoads: Array<() => void> = [];

// Los handlers de ipcMain.on por canal: el test hace de renderer y dice
// 'overlay:ready' cuando le toca.
const ipcListeners = new Map<string, (...args: unknown[]) => void>();
const rendererSaysReady = (): void => ipcListeners.get('overlay:ready')?.({});

let overlayEnabled = true;

mock.module('electron', {
  namedExports: {
    app: { isPackaged: true },
    session: {},
    BrowserWindow: FakeBrowserWindow,
    globalShortcut: {
      register: (accelerator: string, callback: () => void): boolean => {
        shortcuts.set(accelerator, callback);
        return true;
      },
      unregister: (accelerator: string): void => {
        shortcuts.delete(accelerator);
      },
    },
    ipcMain: {
      on: (channel: string, handler: (...args: unknown[]) => void): void => {
        ipcListeners.set(channel, handler);
      },
      handle: (): void => {},
    },
    screen: {
      getCursorScreenPoint: (): { x: number; y: number } => ({ x: 0, y: 0 }),
      getDisplayNearestPoint: (): { bounds: Bounds } => ({
        bounds: { x: 0, y: 0, width: 1920, height: 1080 },
      }),
    },
  },
});

mock.module('../../config/store', {
  namedExports: {
    getConfigValue: (key: string): unknown => {
      if (key === 'overlayEnabled') return overlayEnabled;
      if (key === 'overlayShortcut') return 'F13';
      return undefined;
    },
  },
});

mock.module('../../gamepad', {
  namedExports: {
    startGuideWatcher: async (): Promise<void> => {},
    stopGuideWatcher: (): void => {},
  },
});

let overlay: typeof import('../overlay');

before(async () => {
  overlay = await import('../overlay');
});

// gameLive es un booleano de módulo que sobrevive entre tests: notifyOverlay
// SessionStarted() no dispara ensureWindow() una segunda vez si gameLive ya
// era `true` (setGameLive corta con `if (live === gameLive) return`). Cada
// test necesita arrancar desde gameLive=false para poder disparar una
// creación de ventana con la que trabajar.
const reiniciarOverlay = (): void => {
  overlay.destroyOverlay(true); // desarma el timer del Play y cualquier ventana
  overlay.handleOverlayActiveGames(0); // gameLive -> false (el timer ya está desarmado)
};

beforeEach(() => {
  reiniciarOverlay();
  FakeBrowserWindow.instances.length = 0;
  pendingLoads.length = 0;
  overlayEnabled = true;
});

after(() => {
  reiniciarOverlay();
});

describe('el contador de generación frente a una ventana cancelada a media carga', () => {
  it('control: SIN cancelar, la ventana termina de cargar y se vuelve la vigente', async () => {
    overlay.notifyOverlaySessionStarted();
    assert.equal(FakeBrowserWindow.instances.length, 1);
    const creada = FakeBrowserWindow.instances[0];

    pendingLoads.shift()?.();
    await Promise.resolve();
    await Promise.resolve();

    assert.equal(creada.destroyed, false, 'nadie la canceló: sigue viva');
    overlay.sendToOverlay('overlay:state', true);
    assert.deepEqual(
      creada.sentChannels,
      ['overlay:state'],
      'es la ventana vigente: le llega lo que se manda',
    );
  });

  it('una ventana cancelada mientras cargaba se autodestruye y NUNCA se publica', async () => {
    overlay.notifyOverlaySessionStarted();
    assert.equal(FakeBrowserWindow.instances.length, 1, 'la ventana se crea SÍNCRONAMENTE');
    const creada = FakeBrowserWindow.instances[0];
    assert.equal(creada.destroyed, false);

    // Se cancela A MEDIA CARGA: fin de sesión, Win+L, overlay apagado desde
    // Ajustes — cualquiera de ellos pasa por aquí. windowGeneration++.
    overlay.destroyOverlay(true);

    // La SPA "termina de cargar" DESPUÉS de la cancelación — el hueco exacto
    // que windowGeneration existe para cerrar.
    pendingLoads.shift()?.();
    await Promise.resolve();
    await Promise.resolve();

    assert.equal(
      creada.destroyed,
      true,
      'la ventana huérfana se autodestruye sola al terminar de cargar',
    );

    overlay.sendToOverlay('overlay:state', true);
    assert.deepEqual(
      creada.sentChannels,
      [],
      'nunca llegó a ser la ventana vigente: nada se le manda jamás',
    );
  });

  it('tras la cancelación, la SIGUIENTE invocación crea una ventana NUEVA, no reutiliza la cancelada', async () => {
    overlay.notifyOverlaySessionStarted();
    const primera = FakeBrowserWindow.instances[0];
    overlay.destroyOverlay(true);
    pendingLoads.shift()?.();
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(primera.destroyed, true);

    reiniciarOverlay();
    FakeBrowserWindow.instances.length = 0;
    pendingLoads.length = 0;

    overlay.notifyOverlaySessionStarted();
    assert.equal(
      FakeBrowserWindow.instances.length,
      1,
      'una ventana fresca, no la vieja resucitada',
    );
    const segunda = FakeBrowserWindow.instances[0];
    assert.notEqual(segunda, primera);

    pendingLoads.shift()?.();
    await Promise.resolve();
    await Promise.resolve();
    overlay.sendToOverlay('overlay:state', false);
    assert.deepEqual(segunda.sentChannels, ['overlay:state'], 'esta sí es la vigente');
  });
});

describe('OVL-H3: la capa abierta sin foco', () => {
  /** Abre la capa con el atajo y deja pasar la espera del renderer y la de la gracia. */
  const openWithShortcut = async (): Promise<FakeBrowserWindow> => {
    overlay.notifyOverlaySessionStarted();
    const window = FakeBrowserWindow.instances[0]!;
    pendingLoads.shift()?.();
    for (let i = 0; i < 4; i++) await Promise.resolve();
    shortcuts.get('F13')?.();
    for (let i = 0; i < 4; i++) await Promise.resolve();
    // La espera del 'ready' del renderer (3 s como mucho) y los 32 ms del pintado.
    mock.timers.tick(3000);
    for (let i = 0; i < 4; i++) await Promise.resolve();
    mock.timers.tick(32);
    for (let i = 0; i < 4; i++) await Promise.resolve();
    return window;
  };

  beforeEach(() => {
    mock.timers.enable({ apis: ['setTimeout'] });
  });
  after(() => {
    mock.timers.reset();
  });

  it('si Windows no le da el foco, lo vuelve a pedir y Esc la cierra igual', async () => {
    const window = await openWithShortcut();
    window.focused = false;
    const before = window.focusCalls;
    mock.timers.tick(600);
    assert.ok(window.focusCalls > before, 'vuelve a pedir el foco pasada la gracia');
    assert.ok(shortcuts.has(overlay.OVERLAY_ESCAPE_ACCELERATOR), 'Esc se escucha sin foco');
    shortcuts.get(overlay.OVERLAY_ESCAPE_ACCELERATOR)?.();
    assert.equal(
      shortcuts.has(overlay.OVERLAY_ESCAPE_ACCELERATOR),
      false,
      'al cerrar, Esc vuelve a ser del juego',
    );
    mock.timers.reset();
  });

  it('Esc cierra aunque isFocused() diga que sí: en Windows puede mentir', async () => {
    const window = await openWithShortcut();
    window.focused = true;
    mock.timers.tick(600);
    assert.ok(shortcuts.has(overlay.OVERLAY_ESCAPE_ACCELERATOR), 'Esc es de la capa abierta');
    shortcuts.get(overlay.OVERLAY_ESCAPE_ACCELERATOR)?.();
    assert.equal(shortcuts.has(overlay.OVERLAY_ESCAPE_ACCELERATOR), false);
    mock.timers.reset();
  });
});

// OVL-H3, la causa: Windows solo deja quitarle el primer plano al juego
// mientras dura el permiso del WM_HOTKEY, así que show()+focus() tienen que
// ocurrir DENTRO del callback del atajo, sin un solo `await` ni temporizador
// en medio — y eso igual la primera vez que tras apagar y encender el ajuste.
describe('OVL-H3: el atajo abre y enfoca en su mismo tick, también tras re-armar', () => {
  const settle = async (): Promise<void> => {
    for (let i = 0; i < 6; i++) await Promise.resolve();
  };

  /** La ventana vigente termina de cargar y su renderer dice 'ready'. */
  const warmUp = async (): Promise<FakeBrowserWindow> => {
    const window = FakeBrowserWindow.instances.at(-1)!;
    pendingLoads.shift()?.();
    await settle();
    rendererSaysReady();
    await settle();
    return window;
  };

  /** Pulsa el atajo y mira lo que pasó SIN dejar correr nada asíncrono. */
  const pressShortcutSync = (window: FakeBrowserWindow): { shown: boolean; focused: boolean } => {
    const showBefore = window.showCalls;
    const focusBefore = window.focusCalls;
    const callback = shortcuts.get('F13');
    assert.ok(callback, 'el atajo está registrado');
    callback();
    return { shown: window.showCalls > showBefore, focused: window.focusCalls > focusBefore };
  };

  it('primera vez: show y focus síncronos dentro del callback del atajo', async () => {
    overlay.notifyOverlaySessionStarted();
    const window = await warmUp();
    const result = pressShortcutSync(window);
    assert.deepEqual(result, { shown: true, focused: true });
    assert.ok(shortcuts.has(overlay.OVERLAY_ESCAPE_ACCELERATOR), 'Esc ya cierra');
  });

  it('tras apagar y encender el ajuste: igual, sobre la ventana NUEVA y con las mismas opciones', async () => {
    overlay.notifyOverlaySessionStarted();
    const first = await warmUp();

    overlayEnabled = false;
    overlay.refreshOverlaySettings();
    assert.equal(first.destroyed, true, 'apagar destruye la ventana');
    assert.equal(shortcuts.has('F13'), false, 'y suelta el atajo');

    overlayEnabled = true;
    overlay.refreshOverlaySettings();
    assert.equal(FakeBrowserWindow.instances.length, 2, 'encender precalienta una ventana nueva');
    const second = await warmUp();
    assert.notEqual(second, first);
    assert.deepEqual(second.options, first.options, 'nace con las mismas opciones');
    assert.deepEqual(second.arming, first.arming, 'y con el mismo armado');

    const result = pressShortcutSync(second);
    assert.deepEqual(result, { shown: true, focused: true });
    assert.equal(first.showCalls, 0, 'la ventana vieja no se toca');
    assert.ok(shortcuts.has(overlay.OVERLAY_ESCAPE_ACCELERATOR), 'Esc ya cierra');

    // Cerrar con el atajo y volver a abrir: otra vez en el mismo tick.
    shortcuts.get('F13')?.();
    assert.equal(shortcuts.has(overlay.OVERLAY_ESCAPE_ACCELERATOR), false, 'Esc vuelve al juego');
    assert.deepEqual(pressShortcutSync(second), { shown: true, focused: true });
  });
});
