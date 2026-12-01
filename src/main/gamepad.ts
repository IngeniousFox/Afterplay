import type Sdl from '@kmamal/sdl';
import type { PadReader, PadState } from './controllerActivity/meter';
import { describeError } from './lib/safeLog';

// Lectura de mandos EN EL PROCESO MAIN (OVERLAY.md §6.1-bis) — la pieza que
// desbloquea el mando para el overlay, y la única forma de leerlo con la app
// en la bandeja: la Web Gamepad API del renderer solo entrega datos con la
// ventana enfocada, y jugando la ventana está oculta.
//
// Dos clientes, independientes entre sí (cada uno abre sus propias instancias
// de cada mando; @kmamal/sdl cuenta las instancias por dispositivo y solo
// cierra el mando de verdad al cerrar la última):
//   · el overlay (`startGuideWatcher`): botón Guía y B, con eventos;
//   · el medidor de tiempo con mando (`sdlPadReader`, AFTERPLAY-2.0.md §10.9):
//     muestrea el estado a ritmo lento mientras hay una sesión propia abierta.
//
// El hallazgo que lo hace posible sin conflicto: el XInputGetState público de
// Windows ENMASCARA el bit del botón Guía — un juego que lee XInput estándar
// NO PUEDE VER que lo has pulsado. SDL sí lo lee (usa la variante extendida
// por dentro), así que Guía es el único botón del mando del que podemos
// apropiarnos sin disputárselo al juego. Lo mismo vale para el botón PS y el
// Home del Pro Controller, que SDL también mapea a 'guide'.
//
// La B se lee AQUÍ TAMBIÉN, y no con la Web Gamepad API del renderer aunque
// ahí la ventana sí tenga el foco: Chromium solo expone un mando tras su
// propio "gesto de conexión" en la página, y ese baile no se completaba en
// una ventana recién enfocada — la B no llegaba nunca. SDL ya tiene el mando
// abierto: determinista.
//
// Lo que NO se puede hacer: suprimir Guía para los demás (§6.1-bis). Con
// Steam abierto, Guía abrirá su overlay Y el nuestro — Steam lo intercepta
// inyectándose, que es justo lo que aquí está prohibido (§2.3).
//
// CONSUMO. @kmamal/sdl sondea sus eventos con `setInterval(poll, 0)` (un
// temporizador de ~1 ms) mientras CUALQUIER emisor suyo tenga un oyente, y con
// uno lento (1 s, `unref`) si no. Por eso:
//   · el overlay suelta TODOS sus oyentes al parar, también `deviceAdd` y
//     `deviceRemove` (antes se quedaban puestos para siempre tras el primer
//     juego, y el sondeo rápido seguía con la app en reposo);
//   · el medidor NO pone oyentes: lee `axes`/`buttons` (que sondean al leerse)
//     cada medio segundo y detecta enchufes comparando la lista de mandos.
//
// FALLO TOLERADO POR DISEÑO (§11): si SDL no carga (binario que falta, una
// plataforma sin prebuild), el overlay se queda en teclado y ratón, el medidor
// no mide (`controllerSec` null) y todo lo demás intacto — un aviso en consola
// y a otra cosa, jamás un crash.
//
// RUIDO CONOCIDO en consola: "SDL silent error: Unexpected controller
// element crc". Lo imprime la capa NATIVA de @kmamal/sdl (un fprintf a
// stderr en controller.cpp) cuando SDL parsea una entrada de la base de
// mapeos de mandos con el campo `crc:`, más nuevo que su build. Es cosmético
// — el mando se abre igual y Guía/B funcionan — y no se puede silenciar
// desde JS. Se deja constancia para no volver a investigarlo.

type SdlModule = typeof Sdl;
type ControllerDevice = SdlModule['controller']['devices'][number];
type ControllerInstance = ReturnType<SdlModule['controller']['openDevice']>;

export type OverlayButton = 'guide' | 'b';

// ── Carga de SDL, compartida ─────────────────────────────────────────────────

let sdl: SdlModule | null = null;
let sdlFailed = false;
let sdlLoading: Promise<SdlModule | null> | null = null;

/**
 * El módulo SDL, cargado la primera vez que alguien lo pide, o null si no
 * carga en esta máquina (se recuerda: no se reintenta). Import dinámico y no
 * estático a propósito: SDL solo se paga (carga del binario nativo incluida)
 * cuando hay un juego en marcha, y si no existe binario el fallo queda aquí.
 */
const loadSdl = (): Promise<SdlModule | null> => {
  if (sdl) return Promise.resolve(sdl);
  if (sdlFailed) return Promise.resolve(null);
  sdlLoading ??= import('@kmamal/sdl')
    .then((module) => {
      sdl = module.default;
      return sdl;
    })
    .catch((error: unknown) => {
      sdlFailed = true;
      console.warn(
        '[gamepad] SDL no disponible: sin mando para el overlay ni medida de tiempo con mando (OVERLAY.md §11):',
        describeError(error),
      );
      return null;
    })
    .finally(() => {
      sdlLoading = null;
    });
  return sdlLoading;
};

const closeInstances = (instances: ControllerInstance[]): void => {
  for (const instance of instances) {
    try {
      instance.close();
    } catch {
      // Un mando desenchufado a mitad puede dejar la instancia ya muerta.
    }
  }
};

/** Abre cada mando conectado; uno que no se deja abrir no impide los demás. */
const openInstances = (
  module: SdlModule,
  devices: readonly ControllerDevice[],
  setup?: (instance: ControllerInstance) => void,
): ControllerInstance[] => {
  const opened: ControllerInstance[] = [];
  for (const device of devices) {
    try {
      const instance = module.controller.openDevice(device);
      setup?.(instance);
      opened.push(instance);
    } catch (error) {
      // Otro proceso lo tiene en exclusiva, o se desenchufó entre medias.
      console.warn('[gamepad] no pude abrir un mando (sigo con el resto):', describeError(error));
    }
  }
  return opened;
};

// ── Overlay: Guía y B ────────────────────────────────────────────────────────

let running = false;
let onButton: ((button: OverlayButton) => void) | null = null;
let instances: ControllerInstance[] = [];
let deviceListenersOn = false;

const openAll = (): void => {
  if (!sdl || !running) return;
  closeInstances(instances);
  instances = openInstances(sdl, sdl.controller.devices, (instance) => {
    instance.on('buttonDown', (event) => {
      if (!running) return;
      if (event.button === 'guide' || event.button === 'b') onButton?.(event.button);
    });
  });
};

// Los enchufes y desenchufes en caliente re-sincronizan TODO: más simple que
// llevar la cuenta de qué instancia era de qué device, y un mando de más o
// de menos es un evento raro — no un camino caliente que optimizar.
const handleDeviceChange = (): void => {
  if (running) openAll();
};

const setDeviceListeners = (on: boolean): void => {
  if (!sdl || on === deviceListenersOn) return;
  deviceListenersOn = on;
  if (on) {
    sdl.controller.on('deviceAdd', handleDeviceChange);
    sdl.controller.on('deviceRemove', handleDeviceChange);
  } else {
    // Es un EventEmitter de Node, aunque sus tipos solo declaren `on`.
    const emitter = sdl.controller as unknown as NodeJS.EventEmitter;
    emitter.removeListener('deviceAdd', handleDeviceChange);
    emitter.removeListener('deviceRemove', handleDeviceChange);
  }
};

export const startGuideWatcher = async (
  callback: (button: OverlayButton) => void,
): Promise<void> => {
  onButton = callback;
  if (running || sdlFailed) return;
  running = true;
  const module = await loadSdl();
  // stopGuideWatcher pudo llegar mientras el import estaba en vuelo.
  if (!module || !running) {
    if (!module) running = false;
    return;
  }
  setDeviceListeners(true);
  openAll();
};

export const stopGuideWatcher = (): void => {
  running = false;
  onButton = null;
  setDeviceListeners(false);
  closeInstances(instances);
  instances = [];
};

// ── Medidor de tiempo con mando: muestreo sin oyentes ────────────────────────

/** Ejes de un mando en el orden de `PadState.axes`. */
const AXES = [
  'leftStickX',
  'leftStickY',
  'rightStickX',
  'rightStickY',
  'leftTrigger',
  'rightTrigger',
] as const;

let padInstances: ControllerInstance[] = [];
let padDeviceIds = '';
let padActive = false;

const padSnapshot = (instance: ControllerInstance): PadState => {
  const axes = instance.axes;
  const buttons = instance.buttons;
  return {
    id: instance.device.id,
    axes: AXES.map((axis) => axes[axis] ?? 0),
    buttons: Object.values(buttons).map(Boolean),
  };
};

/**
 * El lector de mandos del medidor sobre SDL. `start` resuelve false si SDL no
 * carga. `sample` nunca lanza: un mando que falla al leerse no cuenta.
 */
export const sdlPadReader: PadReader = {
  start: async () => {
    padActive = true;
    const module = await loadSdl();
    if (!module) {
      padActive = false;
      return false;
    }
    return true;
  },
  stop: () => {
    padActive = false;
    closeInstances(padInstances);
    padInstances = [];
    padDeviceIds = '';
  },
  sample: () => {
    if (!padActive || !sdl) return [];
    try {
      // `devices` sondea SDL: así se ven los enchufes sin poner oyentes.
      const devices = sdl.controller.devices;
      const ids = devices.map((device) => device.id).join(',');
      if (ids !== padDeviceIds) {
        closeInstances(padInstances);
        padInstances = openInstances(sdl, devices);
        padDeviceIds = ids;
      }
      const states: PadState[] = [];
      for (const instance of padInstances) {
        try {
          if (!instance.closed) states.push(padSnapshot(instance));
        } catch {
          // Desenchufado entre la lista y la lectura: el siguiente muestreo lo ve.
        }
      }
      return states;
    } catch (error) {
      console.warn('[gamepad] no pude leer los mandos:', describeError(error));
      return [];
    }
  },
};
