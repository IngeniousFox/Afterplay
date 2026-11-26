// EL PASO DE LA ESCRITURA (sustituye al «cada trozo en 150 ms»). Lo pintado
// sigue a lo recibido como un búfer de fluctuación: a un paso propio, que
// cambia suave y crece con lo que queda por escribir.
//
// - Mientras llega: velocidad = lo pendiente / retraso objetivo, entre un
//   suelo (lo poco no se arrastra) y un techo (una ráfaga grande se sigue
//   leyendo como escrita). El retraso objetivo se adapta a cómo llega el
//   texto: ~300 ms si llega seguido, hasta ~900 ms si llega a golpes, para
//   no quedarse quieto entre golpe y golpe.
// - Al acabar: lo que quede se termina en PACE.endMs como mucho.
// - Nunca va por delante de lo recibido, nunca retrocede y nunca se para
//   mientras haya algo pendiente. Puro: se prueba solo.

export const PACE = {
  /** Retraso objetivo cuando el texto llega seguido. */
  lagMinMs: 300,
  /** Retraso objetivo cuando llega a golpes (pausas largas entre trozos). */
  lagMaxMs: 900,
  /** Velocidad mínima con algo pendiente, en caracteres por segundo. */
  floorCps: 45,
  /** Velocidad máxima mientras llega: 10 caracteres por fotograma a 60 Hz. */
  ceilCps: 600,
  /** Tras el último trozo, todo pintado en este tiempo como mucho. */
  endMs: 900,
  /** Velocidad máxima para cumplir ese final: 60 caracteres por fotograma. */
  endCeilCps: 3600,
  /** Cuánto tarda la velocidad en acercarse a la deseada (suavizado). */
  smoothMs: 120,
  /** Un fotograma más largo que esto (pestaña dormida) cuenta como esto. */
  maxFrameMs: 50,
} as const;

export type PaceState = {
  /** Caracteres pintados (con decimales: la cuenta va fina). */
  readonly painted: number;
  /** Caracteres recibidos. */
  readonly received: number;
  /** Velocidad actual, caracteres por segundo. */
  readonly speed: number;
  readonly lastArrivalAt: number | null;
  /** Separación reciente entre trozos (un máximo que se va olvidando). */
  readonly gapMs: number;
  /** Cuándo llegó el final del turno, o null si sigue llegando. */
  readonly endedAt: number | null;
};

/** Empieza con `length` caracteres ya pintados (lo que había al montar). */
export const paceStart = (length: number): PaceState => ({
  painted: length,
  received: length,
  speed: 0,
  lastArrivalAt: null,
  gapMs: 0,
  endedAt: null,
});

/** El texto mide ahora `length`. Si encogió (otro turno), empieza de cero. */
export function paceReceive(state: PaceState, length: number, now: number): PaceState {
  if (length < state.received) return { ...paceStart(0), received: length, lastArrivalAt: now };
  if (length === state.received) return state;
  const gap = state.lastArrivalAt === null ? 0 : now - state.lastArrivalAt;
  return {
    ...state,
    received: length,
    lastArrivalAt: now,
    // El hueco más largo de los últimos trozos, olvidándolo poco a poco.
    gapMs: Math.max(gap, state.gapMs * 0.75),
  };
}

/** Ya no llega más texto. */
export const paceEnd = (state: PaceState, now: number): PaceState =>
  state.endedAt === null ? { ...state, endedAt: now } : state;

/** El retraso objetivo según cómo llega el texto. */
export const targetLagMs = (gapMs: number): number =>
  Math.min(PACE.lagMaxMs, Math.max(PACE.lagMinMs, gapMs));

/** Avanza un fotograma de `dtMs` hasta el instante `now`. */
export function paceStep(state: PaceState, dtMs: number, now: number): PaceState {
  const backlog = state.received - state.painted;
  if (backlog <= 0) return state.speed === 0 ? state : { ...state, speed: 0 };
  const dt = Math.min(Math.max(dtMs, 0), PACE.maxFrameMs);
  if (state.endedAt !== null && now - state.endedAt >= PACE.endMs) {
    return { ...state, painted: state.received, speed: 0 };
  }
  const wanted = Math.min(
    PACE.ceilCps,
    Math.max(PACE.floorCps, (backlog * 1000) / targetLagMs(state.gapMs)),
  );
  // Suave: la velocidad se acerca a la deseada sin saltos de marcha.
  const blend = 1 - Math.exp(-dt / PACE.smoothMs);
  let speed = state.speed === 0 ? wanted : state.speed + (wanted - state.speed) * blend;
  speed = Math.max(PACE.floorCps, speed);
  let cap: number = PACE.ceilCps;
  if (state.endedAt !== null) {
    // Lo que falta, repartido en el tiempo que queda hasta el tope del final.
    const left = Math.max(PACE.endMs - (now - state.endedAt), dt, 1);
    speed = Math.max(speed, (backlog * 1000) / left);
    cap = PACE.endCeilCps;
  }
  speed = Math.min(speed, cap);
  const painted = Math.min(state.received, state.painted + (speed * dt) / 1000);
  return { ...state, painted, speed };
}

/**
 * Dónde cortar lo pintado para enseñarlo: en palabras enteras mientras se
 * escribe (sin media palabra colgando), salvo que la palabra sea muy larga.
 */
export function cutAtWord(text: string, painted: number, maxBack = 24): number {
  const at = Math.min(text.length, Math.max(0, Math.floor(painted)));
  if (at >= text.length || at === 0) return at;
  if (/\s/.test(text[at]!) || /\s/.test(text[at - 1]!)) return at;
  for (let i = at - 1; i >= Math.max(0, at - maxBack); i--) {
    if (/\s/.test(text[i]!)) return i + 1;
  }
  // La primera palabra del texto también espera a estar entera.
  return at <= maxBack ? 0 : at;
}
