// HOME 2.0: LA VIDA DE LA VENTANA. Lo que pasa, de vez en cuando y sin prisa,
// delante de la ciudad: una estrella fugaz, un avión que llega, una barca con
// su farol cruzando el agua y una nube fina que pasa por delante de la luna.
// Nunca dos a la vez: un solo turno (`nextSkyCue`) decide qué toca y cuánto se
// espera antes, y cada cosa dura lo suyo (`skyMoment`). Además, qué grúas
// trabajan (`craneWorks`).
//
// Cada detalle dice algo, no solo adorna:
// - El avión trae lo que está en camino: lo que sale en los próximos días
//   (lo encargado y lo fijado sin salir, con día conocido). Cuanto más cerca
//   su día, más bajo vuela; el día que sale, baja detrás de la ciudad. Sin nada
//   en camino, una pasada alta y rara.
// - La grúa de una obra gira el brazo solo si ese juego se jugó estos días (o
//   hay una sesión en vivo): lo que tiene tu atención se está construyendo.
//
// Puro: sin React ni DOM, con el azar y `now` inyectados para que todo sea
// determinista en los tests.

import type { Shelf, ShelfHand } from './shelf';
import { mulberry32 } from './sky';

export type SkyMomentKind = 'star' | 'plane' | 'boat' | 'cloud';

// ── El avión: lo que está en camino ─────────────────────────────────────────

/** Lo más lejos que mira el avión (días): lo mismo que «encargado». */
export const PLANE_WINDOW_DAYS = 90;

export type PlaneCourse =
  { kind: 'over' } | { kind: 'coming'; daysLeft: number } | { kind: 'landing' };

/**
 * El rumbo del avión: aterriza si algo sale hoy; si no, llega con lo más
 * cercano que salga en los próximos `PLANE_WINDOW_DAYS` días (lo encargado y
 * lo fijado sin salir, con día); sin nada, pasa alto.
 */
export const planeCourseOf = (
  shelf: Pick<Shelf, 'now' | 'door' | 'order' | 'pile'>,
): PlaneCourse => {
  // Días de calendario hasta un día de salida (medianoche local), como
  // `calendarDays`: aquí a mano para no sacar homeCommon del arranque a un
  // trozo compartido con la ventana.
  const today = new Date(shelf.now);
  today.setHours(0, 0, 0, 0);
  const daysTo = (day: number): number => Math.round((day - today.getTime()) / 86_400_000);
  const days = [
    ...shelf.door.filter((parcel) => parcel.daysOut === 0).map(() => 0),
    ...shelf.order.map((order) => order.daysLeft),
    ...shelf.pile.slabs
      .filter((slab) => slab.releaseDay !== null)
      .map((slab) => daysTo(slab.releaseDay as number)),
  ].filter((value) => value >= 0 && value <= PLANE_WINDOW_DAYS);
  if (days.length === 0) return { kind: 'over' };
  const nearest = Math.min(...days);
  return nearest === 0 ? { kind: 'landing' } : { kind: 'coming', daysLeft: nearest };
};

/** La altura de una pasada alta (fracción del cielo sobre el horizonte). */
export const PLANE_HIGH = 0.8;
/** La altura con lo que sale mañana... */
export const PLANE_LOW = 0.3;
/** ...y con lo que sale dentro de `PLANE_WINDOW_DAYS` días. */
export const PLANE_FAR = 0.68;

/** A qué altura entra el avión, como fracción del cielo sobre el horizonte. */
export const planeAltitude = (course: PlaneCourse): number => {
  if (course.kind === 'over') return PLANE_HIGH;
  if (course.kind === 'landing') return 0.44;
  const share =
    (Math.min(PLANE_WINDOW_DAYS, Math.max(1, course.daysLeft)) - 1) / (PLANE_WINDOW_DAYS - 1);
  return Math.round((PLANE_LOW + (PLANE_FAR - PLANE_LOW) * share) * 1000) / 1000;
};

/** Un punto del vuelo: `x` en fracción del ancho y `altitude` en fracción del cielo. */
export type FlightPoint = { x: number; altitude: number };

export type PlaneFlight = {
  course: PlaneCourse;
  from: FlightPoint;
  to: FlightPoint;
  duration: number;
};

/**
 * Por dónde pasa el avión. Una pasada cruza la ventana entera, de un lado o
 * del otro, bajando apenas si llega; el día que algo sale, entra por la
 * izquierda y baja hasta por debajo del horizonte, detrás de la ciudad.
 */
export const planeFlight = (course: PlaneCourse, random: () => number): PlaneFlight => {
  const altitude = planeAltitude(course);
  if (course.kind === 'landing') {
    return {
      course,
      from: { x: -0.03, altitude },
      to: { x: 0.78 + random() * 0.06, altitude: -0.08 },
      duration: 52_000,
    };
  }
  const ltr = random() < 0.5;
  const drop = course.kind === 'coming' ? 0.05 : 0;
  const ends = [
    { x: -0.03, altitude },
    { x: 1.03, altitude: altitude - drop },
  ] as const;
  return {
    course,
    from: ltr ? ends[0] : { x: ends[1].x, altitude },
    to: ltr ? ends[1] : { x: ends[0].x, altitude: altitude - drop },
    // Lo alto parece ir más despacio.
    duration: course.kind === 'over' ? 78_000 : 60_000,
  };
};

// ── La barca, la nube y la estrella ─────────────────────────────────────────

export type BoatPass = {
  /** De izquierda a derecha. */
  ltr: boolean;
  /** Dónde va en la franja de agua cercana al horizonte (0, arriba; 1, abajo). */
  lane: number;
  duration: number;
};

export const boatPass = (random: () => number): BoatPass => ({
  ltr: random() < 0.5,
  lane: Math.round(random() * 100) / 100,
  duration: Math.round(95_000 + random() * 30_000),
});

export type Cloud = {
  /** Desde el centro de la luna, en tamaños de luna (la primera la cruza). */
  lane: number;
  /** Tamaño frente a la primera. */
  scale: number;
  /** Cuándo sale, como fracción de la pasada. */
  delay: number;
};

export type CloudPass = { clouds: Cloud[]; duration: number };

/** Una nube que cruza la luna y, a veces, otra más pequeña algo más arriba. */
export const cloudPass = (random: () => number): CloudPass => {
  const clouds: Cloud[] = [{ lane: Math.round((random() - 0.5) * 30) / 100, scale: 1, delay: 0 }];
  if (random() < 0.45) {
    clouds.push({
      lane: -(1.4 + Math.round(random() * 60) / 100),
      scale: 0.62,
      delay: Math.round((0.12 + random() * 0.12) * 100) / 100,
    });
  }
  return { clouds, duration: Math.round(170_000 + random() * 50_000) };
};

/**
 * Cuándo tapa la nube la luna, en fracciones de su pasada: la nube cruza de
 * `-cloudWidth` a `width` (px) y la luna está en `moonX` (su centro, px).
 * Devuelve el principio y lo que dura la sombra, dentro de [0, 1].
 */
export const moonShade = (
  width: number,
  cloudWidth: number,
  moonX: number,
): { start: number; length: number } => {
  const travel = Math.max(1, width + cloudWidth);
  const middle = (moonX + cloudWidth / 2) / travel;
  const half = (cloudWidth * 0.36) / travel;
  const start = Math.max(0, middle - half);
  const end = Math.min(1, middle + half);
  return {
    start: Math.round(start * 10_000) / 10_000,
    length: Math.round((end - start) * 10_000) / 10_000,
  };
};

export type StarFall = { left: number; top: number; duration: number };

export const starFall = (random: () => number): StarFall => ({
  left: Math.round((0.4 + random() * 0.4) * 100) / 100,
  top: Math.round((0.06 + random() * 0.16) * 100) / 100,
  duration: 1_400,
});

export type SkyMoment =
  | { kind: 'star'; seed: number; duration: number; star: StarFall }
  | { kind: 'plane'; seed: number; duration: number; flight: PlaneFlight }
  | { kind: 'boat'; seed: number; duration: number; boat: BoatPass }
  | { kind: 'cloud'; seed: number; duration: number; cloud: CloudPass };

/** Todo lo de un momento sale de su semilla (y del rumbo del avión). */
export const skyMoment = (kind: SkyMomentKind, seed: number, course: PlaneCourse): SkyMoment => {
  const random = mulberry32(seed);
  switch (kind) {
    case 'star': {
      const star = starFall(random);
      return { kind, seed, duration: star.duration, star };
    }
    case 'plane': {
      const flight = planeFlight(course, random);
      return { kind, seed, duration: flight.duration, flight };
    }
    case 'boat': {
      const boat = boatPass(random);
      return { kind, seed, duration: boat.duration, boat };
    }
    case 'cloud': {
      const cloud = cloudPass(random);
      return { kind, seed, duration: cloud.duration, cloud };
    }
  }
};

// ── El turno: nunca dos a la vez ────────────────────────────────────────────

/** La espera antes del primero (ms), al llegar a Home... */
export const SKY_FIRST_WAIT: readonly [number, number] = [20_000, 55_000];
/** ...y entre el final de uno y el principio del siguiente. */
export const SKY_GAP: readonly [number, number] = [35_000, 100_000];

/**
 * Cuánto pesa cada cosa al sortear la siguiente. El avión pesa más si algo
 * está en camino: sin nada, su pasada alta es rara.
 */
export const skyWeights = (course: PlaneCourse): Record<SkyMomentKind, number> => ({
  star: 2,
  plane: course.kind === 'over' ? 0.7 : 2.2,
  boat: 1.6,
  cloud: 1.2,
});

export type SkyCue = { kind: SkyMomentKind; wait: number; seed: number };

/**
 * La siguiente cosa que pasará en la ventana, cuánto se espera antes (ms,
 * desde que acabó la anterior, o desde que se abrió Home si es la primera) y
 * su semilla. Nunca la misma dos veces seguidas.
 */
export const nextSkyCue = (
  random: () => number,
  previous: SkyMomentKind | null,
  course: PlaneCourse,
): SkyCue => {
  const [low, high] = previous === null ? SKY_FIRST_WAIT : SKY_GAP;
  const wait = Math.round(low + random() * (high - low));
  const weights = Object.entries(skyWeights(course)).filter(([kind]) => kind !== previous) as [
    SkyMomentKind,
    number,
  ][];
  const total = weights.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = random() * total;
  let kind = weights[weights.length - 1]?.[0] ?? 'star';
  for (const [candidate, weight] of weights) {
    roll -= weight;
    if (roll < 0) {
      kind = candidate;
      break;
    }
  }
  return { kind, wait, seed: Math.floor(random() * 0xffffffff) };
};

// ── Las grúas que trabajan ──────────────────────────────────────────────────

/** Una grúa trabaja si su juego se jugó en los últimos días... */
export const CRANE_WORK_DAYS = 3;

/** ...o si hay una sesión en vivo. */
export const craneWorks = (hand: Pick<ShelfHand, 'daysSinceLast' | 'live'>): boolean =>
  hand.live !== null || (hand.daysSinceLast !== null && hand.daysSinceLast <= CRANE_WORK_DAYS);

/** Los juegos en tus manos cuya grúa trabaja. */
export const workingSites = (
  hands: readonly Pick<ShelfHand, 'id' | 'daysSinceLast' | 'live'>[],
): ReadonlySet<string> => new Set(hands.filter(craneWorks).map((hand) => hand.id));
