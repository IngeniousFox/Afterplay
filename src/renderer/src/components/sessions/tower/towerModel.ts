import {
  addDaysTo,
  bayOfHour,
  coarseFits,
  dateOfKey,
  dayKeyOf,
  daysApart,
  floorDayOf,
  monthKeyOf,
  type DayKey,
} from './towerTime';

// EL EDIFICIO, MEDIDO (pestaña Sessions y «Its lights» de la ficha). Puro.
//
// De las sesiones a los pisos: cada sesión con hora va al piso de su día (la
// regla de las 06:00, towerTime.ts); una con solo el día cuenta en el total de
// ese piso y deja una marca rayada; una con solo el mes o el año va a una línea
// al pie de su mes. Los pisos se agrupan por mes (cada uno con su cornisa), los
// tres últimos meses se ven de cerca y los de antes de lejos. En la ficha, los
// días de un juego se agrupan en temporadas.

export type LightPrecision = 'datetime' | 'day' | 'month' | 'year';

/** Una sesión, tal como la pinta el edificio. */
export type TowerLight = {
  id: string;
  /** El juego; las de emulador sin asignar llevan el id de su emulador. */
  gameId: string;
  start: number;
  /**
   * Fin; si sigue abierta, «ahora» la de este PC y su última señal la de otro
   * (P3-H2, `openSessionEndMs`).
   */
  end: number;
  /** Lo que lleva o lo que duró. */
  seconds: number;
  precision: LightPrecision;
  /** Abierta ahora mismo. */
  live: boolean;
  /** Abierta en otro dispositivo. */
  remote: boolean;
  /** De emulador, todavía sin juego. */
  pending: boolean;
  note: boolean;
  /** El instante de cada logro que cayó en ella. */
  unlocks: number[];
  manual: boolean;
  /** El dispositivo dueño ('' en las de emulador sin asignar). */
  deviceId: string;
  /**
   * Horas apuntadas en un playthrough (Edit, «Hours played · outside the app»),
   * no una sesión: suman al tiempo del día, del mes o del periodo, pero no
   * cuentan como sesión ni salen en el diario como fila (SES-H12).
   */
  written?: boolean;
};

/** Un juego terminado ese día (el cartel de la fachada). */
export type FinishMark = { gameId: string; key: DayKey };

export type TowerFloor = {
  key: DayKey;
  /** Con hora, por orden de inicio. */
  lights: TowerLight[];
  /** Con solo el día: cuentan en el total y en la lista, sin sitio en el cristal. */
  hand: TowerLight[];
  /**
   * Lo jugado ese día: sesiones (las de emulador sin juego incluidas). Las horas
   * apuntadas en un playthrough (`written`) NO: no son de ese día, son una cifra
   * con una fecha (P3-H3); van aparte, en `handSeconds`.
   */
  seconds: number;
  /** Horas apuntadas a mano con la fecha de ese día (`written`): la marca rayada. */
  handSeconds: number;
  /** La parte de `seconds` de sesiones de emulador aún sin juego (P3-H4). */
  pendingSeconds: number;
  finished: FinishMark[];
};

/** Lo apuntado a mano con solo el mes o el año, al pie de un mes. */
export type CoarseNote = {
  /** «March» o «2024». */
  label: string;
  seconds: number;
  games: number;
  sessions: number;
};

export type TowerMonth = {
  /** 'YYYY-MM'. */
  key: string;
  year: number;
  month: number;
  /** El más nuevo arriba. */
  floors: TowerFloor[];
  /** Lo jugado en sesiones, como el mes de Stats (P3-H3): sin las horas apuntadas a mano. */
  seconds: number;
  /** Las horas apuntadas a mano con un día de este mes: se dicen aparte. */
  handSeconds: number;
  /** La parte de `seconds` de sesiones de emulador aún sin juego: se dice (P3-H4). */
  pendingSeconds: number;
  litDays: number;
  coarse: CoarseNote[];
};

export type Tower = {
  months: TowerMonth[];
  floors: ReadonlyMap<DayKey, TowerFloor>;
  /** El primer piso con una sesión con hora, o null. */
  firstTimed: DayKey | null;
  /** El piso de hoy. */
  today: DayKey;
};

export const isTimed = (light: TowerLight): boolean => light.precision === 'datetime';

/** El piso de una sesión: por la regla de las 06:00 con hora, por su fecha con solo el día. */
export const floorKeyOfLight = (light: TowerLight): DayKey =>
  light.precision === 'datetime'
    ? dayKeyOf(floorDayOf(light.start))
    : dayKeyOf(new Date(light.start));

const monthKeyOfDate = (date: Date): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

/**
 * El edificio entero: un piso por día desde el primero con algo hasta hoy (los
 * oscuros también: son la noche entre luces), agrupados por mes, el más nuevo
 * arriba. `now` decide qué es hoy.
 */
export function buildTower(
  lights: readonly TowerLight[],
  finished: readonly FinishMark[],
  now: number,
): Tower {
  const today = dayKeyOf(floorDayOf(now));
  const byKey = new Map<DayKey, TowerFloor>();
  const coarse = new Map<string, TowerLight[]>();
  let first: DayKey | null = null;
  let last: DayKey | null = null;
  let firstTimed: DayKey | null = null;

  for (const light of lights) {
    if (light.precision === 'month' || light.precision === 'year') {
      const date = new Date(light.start);
      const key = light.precision === 'month' ? monthKeyOfDate(date) : String(date.getFullYear());
      const list = coarse.get(key) ?? [];
      list.push(light);
      coarse.set(key, list);
      continue;
    }
    const key = floorKeyOfLight(light);
    if (first === null || key < first) first = key;
    if (last === null || key > last) last = key;
    if (isTimed(light) && (firstTimed === null || key < firstTimed)) firstTimed = key;
  }

  const months: TowerMonth[] = [];
  if (first !== null) {
    // Hasta hoy, o hasta la última si hay alguna con fecha de después (un
    // reloj adelantado): el diario la lista, así que el edificio la pinta y el
    // marcador la cuenta (SES-H16), en vez de que solo un sitio la vea.
    const newest = last !== null && last > today ? last : today;
    const top = newest > first ? newest : first;
    const start = dateOfKey(first);
    const span = daysApart(start, dateOfKey(top));
    for (let index = 0; index <= span; index++) {
      const key = dayKeyOf(addDaysTo(start, index));
      byKey.set(key, {
        key,
        lights: [],
        hand: [],
        seconds: 0,
        handSeconds: 0,
        pendingSeconds: 0,
        finished: [],
      });
    }
    for (const light of lights) {
      if (light.precision === 'month' || light.precision === 'year') continue;
      const floor = byKey.get(floorKeyOfLight(light));
      if (!floor) continue;
      (isTimed(light) ? floor.lights : floor.hand).push(light);
      if (light.written) floor.handSeconds += light.seconds;
      else floor.seconds += light.seconds;
      if (light.pending) floor.pendingSeconds += light.seconds;
    }
    for (const mark of finished) {
      const floor = byKey.get(mark.key);
      if (floor && !floor.finished.some((entry) => entry.gameId === mark.gameId)) {
        floor.finished.push(mark);
      }
    }
    const keys = [...byKey.keys()].reverse();
    for (const key of keys) {
      const floor = byKey.get(key) as TowerFloor;
      floor.lights.sort((a, b) => a.start - b.start);
      const monthKey = monthKeyOf(key);
      let month = months.at(-1);
      if (!month || month.key !== monthKey) {
        const date = dateOfKey(key);
        month = {
          key: monthKey,
          year: date.getFullYear(),
          month: date.getMonth(),
          floors: [],
          seconds: 0,
          handSeconds: 0,
          pendingSeconds: 0,
          litDays: 0,
          coarse: [],
        };
        months.push(month);
      }
      month.floors.push(floor);
      month.seconds += floor.seconds;
      month.handSeconds += floor.handSeconds;
      month.pendingSeconds += floor.pendingSeconds;
      if (floor.seconds > 0) month.litDays += 1;
    }
  }

  // Lo que solo tiene mes, al pie de ese mes; lo que solo tiene año, al pie del
  // mes más antiguo de ese año en el edificio (o del más antiguo de todos).
  for (const [key, list] of coarse) {
    const isYear = key.length === 4;
    const target = isYear
      ? ([...months].reverse().find((month) => String(month.year) === key) ?? months.at(-1))
      : (months.find((month) => month.key === key) ?? null);
    const note: CoarseNote = {
      label: isYear ? key : monthLabel(key),
      seconds: list.reduce((sum, light) => sum + light.seconds, 0),
      games: new Set(list.map((light) => light.gameId)).size,
      sessions: list.length,
    };
    if (target) target.coarse.push(note);
    else if (months.length > 0) (months.at(-1) as TowerMonth).coarse.push(note);
  }

  return { months, floors: byKey, firstTimed, today };
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** «March» o «March 2024»: lo decide quien pinta; aquí, el nombre a secas con año. */
const monthLabel = (key: string): string => {
  const [year, month] = key.split('-').map(Number);
  return `${MONTH_NAMES[(month as number) - 1]} ${year}`;
};

/** Cuántos meses se ven de cerca: el de hoy y los dos de antes. */
export const NEAR_MONTHS = 3;

/** ¿Este mes se ve de cerca? Los de los tres últimos meses de calendario, o el que se pidió mirar. */
export const isNearMonth = (monthKey: string, today: DayKey, opened: string | null): boolean => {
  if (monthKey === opened) return true;
  const [ty, tm] = today.split('-').map(Number);
  const [y, m] = monthKey.split('-').map(Number);
  const apart = ((ty as number) - (y as number)) * 12 + ((tm as number) - (m as number));
  return apart < NEAR_MONTHS;
};

// ── El alcance: un periodo y, si se eligió uno, un juego ────────────────────

export type Scope = {
  /** Los pisos que entran, [from, to) por clave; null = sin borde. */
  from: DayKey | null;
  to: DayKey | null;
  /** Solo las luces de este juego. */
  gameId: string | null;
};

export const inPeriod = (key: DayKey, scope: Pick<Scope, 'from' | 'to'>): boolean =>
  (scope.from === null || key >= scope.from) && (scope.to === null || key < scope.to);

/** ¿Se enciende esta luz con este alcance? */
export const lightIsOn = (light: TowerLight, key: DayKey, scope: Scope): boolean =>
  inPeriod(key, scope) && (scope.gameId === null || light.gameId === scope.gameId);

/**
 * Los pisos del alcance, del más antiguo al más nuevo, con lo que suman sus
 * luces encendidas. `seconds` es lo jugado ese día en sesiones; las horas
 * apuntadas a mano con esa fecha van en `handSeconds` (P3-H3): no encienden el
 * día ni hacen de él el más cargado.
 */
export type ScopedDay = {
  key: DayKey;
  seconds: number;
  handSeconds?: number;
  lights: TowerLight[];
};

/**
 * Lo apuntado con solo el mes o el año que pertenece al alcance: lo que cabe
 * entero en el periodo (towerTime, `coarseFits`) y es del juego elegido.
 */
export const scopedCoarse = (lights: readonly TowerLight[], scope: Scope): TowerLight[] =>
  lights.filter(
    (light) =>
      (light.precision === 'month' || light.precision === 'year') &&
      !light.pending &&
      (scope.gameId === null || light.gameId === scope.gameId) &&
      coarseFits(light.start, light.precision, scope),
  );

export function scopedDays(tower: Tower, scope: Scope): ScopedDay[] {
  const out: ScopedDay[] = [];
  for (const month of [...tower.months].reverse()) {
    for (const floor of [...month.floors].reverse()) {
      if (!inPeriod(floor.key, scope)) continue;
      const lights = [...floor.lights, ...floor.hand].filter(
        (light) => scope.gameId === null || light.gameId === scope.gameId,
      );
      let seconds = 0;
      let handSeconds = 0;
      for (const light of lights) {
        if (light.written) handSeconds += light.seconds;
        else seconds += light.seconds;
      }
      out.push({ key: floor.key, seconds, handSeconds, lights });
    }
  }
  return out;
}

// ── Lo que dicen las luces ──────────────────────────────────────────────────

/** Los tramos de duración de Stats (sessionStats): <30 min, 30-60, 1-2 h, 2-4 h, 4 h+. */
export const LENGTH_LIMITS_SEC = [1800, 3600, 7200, 14400] as const;
/** Una sentada de verdad: cinco minutos o más (la de costumbre se mide con estas). */
export const SITTING_MIN_SEC = 300;

export type TowerFacts = {
  /** La hora del reloj (0-23) con más luz, repartiendo cada sesión entre las horas que toca. */
  hour: number | null;
  run: { days: number; from: DayKey; to: DayKey } | null;
  /** La racha que sigue viva hoy (o ayer, si hoy aún no hay luz). */
  current: { days: number; from: DayKey } | null;
  longest: { light: TowerLight; key: DayKey } | null;
  brightest: { key: DayKey; seconds: number } | null;
  dark: { nights: number; from: DayKey; to: DayKey } | null;
  /**
   * Mediana y media de las sentadas de cinco minutos o más; si no hay
   * ninguna, de todas las sesiones cerradas, y `allShort` lo dice (SES-H15).
   */
  usual: number;
  average: number;
  allShort: boolean;
  /** Cuántas sentadas cerradas caen en cada tramo de duración. */
  lengths: number[];
  sittings: number;
  /** El juego con más luz, y su parte del total (0-1). */
  top: { gameId: string; seconds: number; share: number } | null;
  /**
   * Todo el tiempo del alcance: sesiones, horas apuntadas a mano con fecha
   * dentro (`handSeconds`) y sesiones de emulador aún sin juego
   * (`pendingSeconds`). El marcador dice esas dos partes (P3-H3, P3-H4).
   */
  seconds: number;
  handSeconds: number;
  pendingSeconds: number;
  /**
   * La parte de `seconds` de sesiones aún abiertas (la de este PC hasta ahora,
   * la de otro hasta su última señal). Stats, el Journey y el TV no les dan
   * tiempo hasta que se cierran: el marcador lo dice para que la distancia se
   * entienda («incl. 12m still being timed»).
   */
  liveSeconds: number;
  sessions: number;
  games: number;
  litDays: number;
};

const median = (values: number[]): number => {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1] as number;
};

/** Reparte una sesión entre las horas del reloj que toca: [hora, segundos][]. */
export function hourSlices(light: TowerLight): [number, number][] {
  const out: [number, number][] = [];
  for (let t = light.start; t < light.end;) {
    const at = new Date(t);
    const next = Math.min(light.end, new Date(at).setMinutes(60, 0, 0));
    out.push([at.getHours(), (next - t) / 1000]);
    t = next;
  }
  return out;
}

/**
 * Las frases de las luces sobre los pisos del alcance (del más antiguo al más
 * nuevo, oscuros incluidos), y la racha viva respecto a `today`.
 */
export function towerFacts(
  days: readonly ScopedDay[],
  today: DayKey,
  /** Lo de solo mes o año del alcance (`scopedCoarse`): suma tiempo, no días. */
  coarse: readonly TowerLight[] = [],
): TowerFacts {
  const byHour = Array.from({ length: 24 }, () => 0);
  const games = new Map<string, number>();
  let run: TowerFacts['run'] = null;
  let dark: TowerFacts['dark'] = null;
  let streak: { days: number; from: DayKey } | null = null;
  let gap: { nights: number; from: DayKey } | null = null;
  let longest: TowerFacts['longest'] = null;
  let brightest: TowerFacts['brightest'] = null;
  let seconds = 0;
  let handSeconds = 0;
  let pendingSeconds = 0;
  let liveSeconds = 0;
  let sessions = 0;
  let litDays = 0;
  const sittings: number[] = [];
  const closed: number[] = [];
  const lengths = Array.from({ length: LENGTH_LIMITS_SEC.length + 1 }, () => 0);

  const firstLit = days.findIndex((day) => day.seconds > 0);
  let lastLit = -1;
  for (let index = days.length - 1; index >= 0; index--) {
    if ((days[index] as ScopedDay).seconds > 0) {
      lastLit = index;
      break;
    }
  }

  for (let index = 0; index < days.length; index++) {
    const day = days[index] as ScopedDay;
    for (const light of day.lights) {
      // Una de emulador sin juego es tiempo jugado (el edificio la enciende):
      // cuenta en el total, dicho aparte, pero no en juegos ni en récords (P3-H4).
      if (light.pending) {
        seconds += light.seconds;
        pendingSeconds += light.seconds;
        continue;
      }
      if (light.written) handSeconds += light.seconds;
      else sessions += 1;
      if (light.live) liveSeconds += light.seconds;
      seconds += light.seconds;
      games.set(light.gameId, (games.get(light.gameId) ?? 0) + light.seconds);
      if (!isTimed(light)) continue;
      for (const [hour, part] of hourSlices(light)) byHour[hour] = (byHour[hour] as number) + part;
      if (light.live) continue;
      if (!longest || light.seconds > longest.light.seconds) longest = { light, key: day.key };
      closed.push(light.seconds);
      if (light.seconds >= SITTING_MIN_SEC) sittings.push(light.seconds);
      const bucket = LENGTH_LIMITS_SEC.findIndex((limit) => light.seconds < limit);
      const slot = bucket === -1 ? LENGTH_LIMITS_SEC.length : bucket;
      lengths[slot] = (lengths[slot] as number) + 1;
    }
    if (day.seconds > 0) {
      litDays += 1;
      if (!brightest || day.seconds > brightest.seconds) {
        brightest = { key: day.key, seconds: day.seconds };
      }
      streak = streak ? { days: streak.days + 1, from: streak.from } : { days: 1, from: day.key };
      if (!run || streak.days > run.days)
        run = { days: streak.days, from: streak.from, to: day.key };
      gap = null;
    } else {
      streak = null;
      if (index > firstLit && index < lastLit) {
        gap = gap ? { nights: gap.nights + 1, from: gap.from } : { nights: 1, from: day.key };
        if (!dark || gap.nights > dark.nights) {
          dark = { nights: gap.nights, from: gap.from, to: day.key };
        }
      }
    }
  }

  // La racha viva: la que llega hasta hoy, o hasta ayer si hoy aún está a oscuras.
  let current: TowerFacts['current'] = null;
  const last = days.at(-1);
  if (last) {
    const yesterday = dayKeyOf(addDaysTo(dateOfKey(today), -1));
    let end = days.length - 1;
    if (last.key === today && last.seconds === 0) end -= 1;
    const endDay = days[end];
    if (endDay && (endDay.key === today || endDay.key === yesterday) && endDay.seconds > 0) {
      let count = 0;
      let index = end;
      while (index >= 0 && (days[index] as ScopedDay).seconds > 0) {
        count += 1;
        index -= 1;
      }
      current = { days: count, from: (days[index + 1] as ScopedDay).key };
    }
  }

  for (const light of coarse) {
    if (light.written) handSeconds += light.seconds;
    else sessions += 1;
    seconds += light.seconds;
    games.set(light.gameId, (games.get(light.gameId) ?? 0) + light.seconds);
  }

  const hourMax = Math.max(...byHour);
  const allShort = sittings.length === 0 && closed.length > 0;
  const lengthsFrom = allShort ? closed : sittings;
  let top: TowerFacts['top'] = null;
  for (const [gameId, gameSeconds] of games) {
    if (gameSeconds > 0 && (!top || gameSeconds > top.seconds)) {
      top = { gameId, seconds: gameSeconds, share: seconds > 0 ? gameSeconds / seconds : 0 };
    }
  }

  return {
    hour: hourMax > 0 ? byHour.indexOf(hourMax) : null,
    run,
    current,
    longest,
    brightest,
    dark: dark && dark.nights > 1 ? dark : null,
    usual: median(lengthsFrom),
    average: lengthsFrom.length ? lengthsFrom.reduce((a, b) => a + b, 0) / lengthsFrom.length : 0,
    allShort,
    lengths,
    sittings: lengths.reduce((a, b) => a + b, 0),
    top,
    seconds,
    handSeconds,
    pendingSeconds,
    liveSeconds,
    sessions,
    games: [...games.values()].filter((value) => value > 0).length,
    litDays,
  };
}

// ── Una semana de costumbre ─────────────────────────────────────────────────

export type UsualWeek = {
  /** Siete filas (lunes primero) × 24 bahías (06:00 primero), en segundos. */
  grid: number[][];
  /** Segundos por día de la semana (lunes primero). */
  byWeekday: number[];
  /** El día de la semana con más luz (0 = lunes), o null. */
  brightest: number | null;
};

/** Cuánta luz hay de costumbre a cada hora de cada día de la semana (de su piso). */
export function usualWeek(days: readonly ScopedDay[]): UsualWeek {
  const grid = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  const byWeekday = Array.from({ length: 7 }, () => 0);
  for (const day of days) {
    const row = (dateOfKey(day.key).getDay() + 6) % 7;
    for (const light of day.lights) {
      if (!isTimed(light) || light.pending) continue;
      for (const [hour, part] of hourSlices(light)) {
        const cells = grid[row] as number[];
        const bay = bayOfHour(hour);
        cells[bay] = (cells[bay] as number) + part;
        byWeekday[row] = (byWeekday[row] as number) + part;
      }
    }
  }
  const max = Math.max(...byWeekday);
  return { grid, byWeekday, brightest: max > 0 ? byWeekday.indexOf(max) : null };
}

// ── Qué juego es cada luz ───────────────────────────────────────────────────

export type LegendGame = { gameId: string; seconds: number; sessions: number };

/** Los juegos del alcance por tiempo (sin las de emulador sin asignar). */
export function legendGames(
  days: readonly ScopedDay[],
  coarse: readonly TowerLight[] = [],
): LegendGame[] {
  const map = new Map<string, LegendGame>();
  const add = (light: TowerLight): void => {
    if (light.pending) return;
    const entry = map.get(light.gameId) ?? { gameId: light.gameId, seconds: 0, sessions: 0 };
    entry.seconds += light.seconds;
    if (!light.written) entry.sessions += 1;
    map.set(light.gameId, entry);
  };
  for (const day of days) for (const light of day.lights) add(light);
  for (const light of coarse) add(light);
  return [...map.values()]
    .filter((entry) => entry.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds || b.sessions - a.sessions);
}

// ── Lo que se lista de un día ───────────────────────────────────────────────

/** Por debajo de esto, un arranque sin nota ni logro se pliega en una línea. */
export const BLIP_SEC = 120;

export const isBlip = (
  light: Pick<TowerLight, 'seconds' | 'note' | 'unlocks' | 'live' | 'pending'>,
): boolean =>
  light.seconds < BLIP_SEC &&
  !light.note &&
  light.unlocks.length === 0 &&
  !light.live &&
  !light.pending;

/** El piso con el que se abre la pantalla: el último con una sentada de verdad (o con algo). */
export function openingFloor(tower: Tower): DayKey | null {
  let fallback: DayKey | null = null;
  for (const month of tower.months) {
    for (const floor of month.floors) {
      const all = [...floor.lights, ...floor.hand];
      if (all.some((light) => !light.pending && (light.live || light.seconds >= 3600))) {
        return floor.key;
      }
      if (fallback === null && all.length > 0) fallback = floor.key;
    }
  }
  if (fallback !== null) return fallback;
  return null;
}

// ── Las temporadas de un juego (su pestaña Sessions) ────────────────────────

/** Cuántas noches a oscuras caben dentro de una misma temporada. */
export const SPELL_MAX_DARK = 6;
/** Una temporada más larga que esto se corta por meses. */
export const SPELL_MAX_DAYS = 35;

export type Spell = {
  /** Índices (en los días del juego, del más antiguo al más nuevo), ambos incluidos. */
  from: number;
  to: number;
  litDays: number;
  seconds: number;
  /** Noches a oscuras desde la temporada anterior (0 si es un corte de mes de la misma). */
  darkBefore: number;
  /** Es la continuación, cortada por el mes, de la anterior. */
  continued: boolean;
};

/**
 * Las temporadas de un juego: tramos de días con luz separados por más de seis
 * noches a oscuras. Una temporada de más de un mes se corta al cambiar de mes,
 * para que la parte de cerca siempre tenga una altura sensata.
 */
export function spellsOf(days: readonly { key: DayKey; seconds: number }[]): Spell[] {
  const raw: Spell[] = [];
  let lastLit = -1;
  days.forEach((day, index) => {
    if (day.seconds <= 0) return;
    const current = raw.at(-1);
    if (!current || index - lastLit > SPELL_MAX_DARK + 1) {
      raw.push({
        from: index,
        to: index,
        litDays: 1,
        seconds: day.seconds,
        darkBefore: current ? index - lastLit - 1 : 0,
        continued: false,
      });
    } else {
      current.to = index;
      current.litDays += 1;
      current.seconds += day.seconds;
    }
    lastLit = index;
  });

  const out: Spell[] = [];
  for (const spell of raw) {
    if (spell.to - spell.from + 1 <= SPELL_MAX_DAYS) {
      out.push(spell);
      continue;
    }
    // Cada corte empieza en su primer día con luz de ese mes.
    let part: Spell | null = null;
    for (let index = spell.from; index <= spell.to; index++) {
      const day = days[index] as { key: DayKey; seconds: number };
      if (day.seconds <= 0) continue;
      const partMonth = part ? monthKeyOf((days[part.from] as { key: DayKey }).key) : null;
      if (part === null || monthKeyOf(day.key) !== partMonth) {
        part = {
          from: index,
          to: index,
          litDays: 0,
          seconds: 0,
          darkBefore: part === null ? spell.darkBefore : 0,
          continued: part !== null,
        };
        out.push(part);
      }
      part.to = index;
      part.litDays += 1;
      part.seconds += day.seconds;
    }
  }
  return out;
}

/** Los días de un juego, del primero al último con luz, oscuros incluidos. */
export function gameDays(
  lights: readonly TowerLight[],
): { key: DayKey; seconds: number; lights: TowerLight[] }[] {
  const dated = lights.filter(
    (light) => light.precision === 'datetime' || light.precision === 'day',
  );
  if (dated.length === 0) return [];
  const keys = dated.map(floorKeyOfLight).sort();
  const first = dateOfKey(keys[0] as DayKey);
  const span = daysApart(first, dateOfKey(keys.at(-1) as DayKey));
  const out = Array.from({ length: span + 1 }, (_, index) => ({
    key: dayKeyOf(addDaysTo(first, index)),
    seconds: 0,
    lights: [] as TowerLight[],
  }));
  for (const light of dated) {
    const day = out[daysApart(first, dateOfKey(floorKeyOfLight(light)))];
    if (!day) continue;
    day.lights.push(light);
    day.seconds += light.seconds;
  }
  for (const day of out) day.lights.sort((a, b) => a.start - b.start);
  return out;
}

// ── El diario: las sesiones por piso ────────────────────────────────────────

export type DiaryDay<S> = {
  /** La clave del piso ('YYYY-MM-DD'), o 'YYYY-MM' / 'YYYY' de lo apuntado sin día. */
  key: string;
  kind: 'day' | 'month' | 'year';
  /** La más nueva primero. */
  sessions: S[];
};

/**
 * Las sesiones del diario (de cualquier orden) agrupadas por su piso, el más
 * nuevo arriba: con hora, por la regla de las 06:00; con solo el día, por su
 * fecha; con solo el mes o el año, en un grupo propio al pie de ese mes o año.
 */
export function diaryDays<S extends { startedAt: Date; datePrecision: string }>(
  sessions: readonly S[],
): DiaryDay<S>[] {
  const groups = new Map<string, DiaryDay<S> & { sort: string }>();
  for (const session of sessions) {
    const at = session.startedAt;
    const month = `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}`;
    let key: string;
    let kind: DiaryDay<S>['kind'] = 'day';
    let sort: string;
    if (session.datePrecision === 'datetime') {
      key = dayKeyOf(floorDayOf(at.getTime()));
      sort = key;
    } else if (session.datePrecision === 'day') {
      key = dayKeyOf(at);
      sort = key;
    } else if (session.datePrecision === 'month') {
      key = month;
      kind = 'month';
      sort = `${month}-00`;
    } else {
      key = String(at.getFullYear());
      kind = 'year';
      sort = `${key}-00-00`;
    }
    const group = groups.get(key) ?? { key, kind, sessions: [], sort };
    group.sessions.push(session);
    groups.set(key, group);
  }
  return [...groups.values()]
    .sort((a, b) => (a.sort < b.sort ? 1 : a.sort > b.sort ? -1 : 0))
    .map((group) => ({
      key: group.key,
      kind: group.kind,
      sessions: [...group.sessions].sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime()),
    }));
}
