// EL MEDIDOR DE TIEMPO CON MANDO (AFTERPLAY-2.0.md §10.9, `sessions.controllerSec`).
//
// Mientras haya al menos una sesión PROPIA abierta en este PC (de juego o de
// emulador; los cronómetros no, son del dispositivo `web`), muestrea los mandos
// cada `SAMPLE_MS` y marca como «con mando» cada intervalo de `BUCKET_MS` en
// el que algún muestreo vio actividad:
//   · un botón pulsado, o un botón que cambió desde el muestreo anterior;
//   · un eje por encima de `AXIS_DEADZONE`: la deriva de un stick en reposo
//     (unas centésimas) no cuenta.
// Al cerrarse una sesión, sus segundos con mando son los intervalos marcados
// que caen dentro de ella, por `BUCKET_MS` cada uno (quien cierra los acota a
// `durationSec`). «Teclado y ratón» es el resto: el tiempo SIN actividad de
// mando, no una medida del teclado.
//
// Cuándo NO hay dato (null, y la sesión se queda «sin medir»):
//   · el lector no arranca (SDL no carga en este PC);
//   · la sesión no se siguió desde su inicio: se empezó a seguir más de
//     `START_GRACE_MS` después de `startedAt` (la app se cerró o murió a mitad
//     y al volver adoptó la sesión). Lo acumulado antes del corte vivía en
//     memoria y se perdió: mejor «sin dato» que un número a medias.
// Sin mandos conectados sí hay dato: 0 (medido y sin mando).
//
// Consumo: sin sesiones propias abiertas no hay temporizador ni lector. Con
// alguna, un temporizador de medio segundo y la lectura del estado de los
// mandos, sin oyentes de eventos (ver `gamepad.ts`).
//
// Puro: el lector, el reloj y el temporizador se inyectan. La lectura real con
// SDL está en `gamepad.ts` (`sdlPadReader`) y el enganche a la app en
// `appMeter.ts`.

/** El estado de un mando en un muestreo. `axes` y `buttons` en orden fijo por mando. */
export interface PadState {
  readonly id: number;
  /** Sticks en [-1, 1] y gatillos en [0, 1]. */
  readonly axes: readonly number[];
  readonly buttons: readonly boolean[];
}

export interface PadReader {
  /** Prepara la lectura. false = este PC no puede leer mandos. No lanza. */
  start(): Promise<boolean>;
  /** Suelta los mandos. Idempotente. */
  stop(): void;
  /** El estado de cada mando conectado ahora. No lanza. */
  sample(): readonly PadState[];
}

export interface MeterSession {
  readonly id: string;
  readonly startedAt: Date;
}

export interface ControllerMeterDeps {
  readonly reader: PadReader;
  /** Hora de pared en ms. */
  readonly now: () => number;
  /** `setInterval` inyectable (tests). Devuelve la función que lo para. */
  readonly every: (ms: number, fn: () => void) => () => void;
  readonly log?: (message: string) => void;
}

/** Cada cuánto se leen los mandos. Lento a propósito (consumo). */
export const SAMPLE_MS = 500;
/** El intervalo que cuenta entero si tuvo actividad. */
export const BUCKET_MS = 10_000;
/** Un eje cuenta por encima de esto (la deriva de un stick queda por debajo). */
export const AXIS_DEADZONE = 0.3;
/** Margen para empezar a seguir una sesión tras su inicio (Play, sondeo del watcher, carga de SDL). */
export const START_GRACE_MS = 60_000;

/** ¿Hubo actividad entre el muestreo anterior de un mando y este? */
export const padActivity = (current: PadState, previous: PadState | undefined): boolean => {
  if (current.axes.some((value) => Math.abs(value) > AXIS_DEADZONE)) return true;
  if (current.buttons.some(Boolean)) return true;
  if (!previous) return false;
  return current.buttons.some((pressed, index) => pressed !== (previous.buttons[index] ?? false));
};

type ReaderState = 'off' | 'starting' | 'on' | 'unavailable';

interface Tracked {
  readonly startedAt: number;
  /** Desde cuándo hay lectura de mandos para esta sesión, o null si aún no. */
  measuredSince: number | null;
}

export class ControllerMeter {
  private readonly deps: ControllerMeterDeps;
  private readonly tracked = new Map<string, Tracked>();
  /** Índices de intervalo (`floor(ms / BUCKET_MS)`) con actividad. */
  private readonly active = new Set<number>();
  private previous = new Map<number, PadState>();
  private reader: ReaderState = 'off';
  /** Sube al parar: un arranque en vuelo de una generación vieja no enciende nada. */
  private generation = 0;
  private stopTimer: (() => void) | null = null;

  constructor(deps: ControllerMeterDeps) {
    this.deps = deps;
  }

  /** ¿Puede este PC medir? null mientras no se ha intentado. */
  get available(): boolean | null {
    if (this.reader === 'unavailable') return false;
    if (this.reader === 'on') return true;
    return null;
  }

  /**
   * La foto de las sesiones propias abiertas. Empieza a seguir las nuevas,
   * olvida las que ya no están, y enciende o apaga la lectura. Idempotente:
   * se puede llamar tras cada cambio de datos.
   */
  setOpenSessions(sessions: readonly MeterSession[]): void {
    const now = this.deps.now();
    const ids = new Set(sessions.map((session) => session.id));
    for (const id of [...this.tracked.keys()]) if (!ids.has(id)) this.tracked.delete(id);
    for (const session of sessions) {
      if (this.tracked.has(session.id)) continue;
      this.tracked.set(session.id, {
        startedAt: session.startedAt.getTime(),
        measuredSince: this.reader === 'on' ? now : null,
      });
    }
    if (this.tracked.size === 0) {
      this.stopReading();
      this.active.clear();
      return;
    }
    this.prune();
    this.startReading();
  }

  /**
   * Segundos con actividad de mando de una sesión que se cierra en `endedAt`,
   * o null si no se midió (ver la cabecera). Sin acotar a la duración: lo
   * hace quien cierra. No olvida la sesión (lo hace `setOpenSessions`): leer
   * dos veces da lo mismo.
   */
  secondsFor(session: MeterSession, endedAt: Date): number | null {
    if (this.reader === 'unavailable') return null;
    const tracked = this.tracked.get(session.id);
    if (!tracked || tracked.measuredSince === null) return null;
    const startedAt = session.startedAt.getTime();
    if (tracked.measuredSince > startedAt + START_GRACE_MS) return null;
    const first = Math.floor(startedAt / BUCKET_MS);
    const end = endedAt.getTime();
    let buckets = 0;
    for (const bucket of this.active) {
      if (bucket >= first && bucket * BUCKET_MS < end) buckets += 1;
    }
    return (buckets * BUCKET_MS) / 1000;
  }

  /** Para todo (salida de la app). */
  dispose(): void {
    this.tracked.clear();
    this.active.clear();
    this.stopReading();
  }

  // ── Interno ─────────────────────────────────────────────────────────────

  private startReading(): void {
    if (this.reader !== 'off') return;
    this.reader = 'starting';
    const generation = this.generation;
    void this.deps.reader
      .start()
      .catch(() => false)
      .then((ok) => {
        if (generation !== this.generation) return;
        if (!ok) {
          this.reader = 'unavailable';
          this.deps.log?.('[controller] sin lectura de mandos: las sesiones quedan sin medir');
          return;
        }
        this.reader = 'on';
        const now = this.deps.now();
        for (const tracked of this.tracked.values()) tracked.measuredSince ??= now;
        this.stopTimer = this.deps.every(SAMPLE_MS, () => this.sample());
      });
  }

  private stopReading(): void {
    this.generation += 1;
    this.stopTimer?.();
    this.stopTimer = null;
    this.previous = new Map();
    // `unavailable` se recuerda: SDL no va a aparecer a mitad de la vida de la app.
    if (this.reader === 'unavailable') return;
    if (this.reader !== 'off') this.deps.reader.stop();
    this.reader = 'off';
  }

  private sample(): void {
    if (this.reader !== 'on') return;
    const states = this.deps.reader.sample();
    let activity = false;
    const next = new Map<number, PadState>();
    for (const state of states) {
      if (padActivity(state, this.previous.get(state.id))) activity = true;
      next.set(state.id, state);
    }
    this.previous = next;
    if (activity) this.active.add(Math.floor(this.deps.now() / BUCKET_MS));
  }

  /** Olvida los intervalos anteriores a la sesión seguida más antigua. */
  private prune(): void {
    let oldest = Infinity;
    for (const tracked of this.tracked.values()) oldest = Math.min(oldest, tracked.startedAt);
    const first = Math.floor(oldest / BUCKET_MS);
    for (const bucket of this.active) if (bucket < first) this.active.delete(bucket);
  }
}
