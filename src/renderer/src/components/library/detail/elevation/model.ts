import { layoutAnnotations, type Annotation, type PlacedAnnotation } from './annotations';
import {
  HEADROOM,
  furtherUp,
  hltbMarks,
  placeMarks,
  scaleFor,
  ticksFor,
  type HltbMark,
  type HltbTimes,
  type PlacedMark,
  type Scale,
} from './scale';
import {
  dateByPrecision,
  dur,
  longDay,
  plural,
  shortDay,
  whenByPrecision,
  type Precision,
} from './words';

// EL EDIFICIO DE UN JUEGO QUE TIENES (B2), visto de frente. Tan alto como sus
// horas; cada franja es una sentada, las horas escritas a mano son la base
// rayada, una luz es un logro a la hora en que cayó, y varios playthroughs se
// apilan en orden con su junta. Arriba, la grúa si lo estás jugando, tejado y
// bandera si lo terminaste, y solo las esperas de hierro si no tiene final, si
// descansa o si lo dejaste. A la izquierda, cuánto tarda la gente; a la
// derecha, lo que pasó. Puro: entra la ficha ya resumida, sale el dibujo.

const HOUR_MS = 3_600_000;
const DAY_MS = 24 * HOUR_MS;
/** Una sentada de verdad: dos minutos o más. */
export const SITTING_SECONDS = 120;
/** Una nota se escribe junto al edificio solo si es corta (la entera está en «Your notes»). */
export const NOTE_MAX_CHARS = 140;
/** Logros en una sola sentada para contarlo. */
const BURST_MIN = 4;
/** Franjas: se dibujan si cada una mide de media al menos esto, y ninguna por debajo de 3 px. */
const BAND_MIN_AVG_PX = 5;
const BAND_MIN_PX = 3;
/** Un logro cae dentro de una sentada con este margen. */
const UNLOCK_GRACE_MS = 5 * 60_000;

export type ElevState = 'playing' | 'finished' | 'dropped' | 'resting';

export type ElevSession = {
  id: string;
  start: number;
  seconds: number;
  note: string | null;
  /** En marcha ahora: su franja crece. */
  live: boolean;
};

export type ElevEvent = {
  type: 'started' | 'completed' | 'dropped' | 'on_hold' | 'resting' | 'plan_to_play';
  at: number;
  precision: Precision;
  note: string | null;
};

export type ElevPlaythrough = {
  id: string;
  /** Horas escritas a mano (y sesiones sin hora del reloj): la base rayada. */
  handHours: number;
  /** Las sentadas con hora, en orden. */
  sessions: readonly ElevSession[];
  events: readonly ElevEvent[];
  rating: number | null;
  state: ElevEvent['type'] | null;
};

export type ElevUnlock = {
  name: string;
  at: number;
  percent: number | null;
};

export type ElevationInput = {
  now: number;
  endless: boolean;
  state: ElevState;
  hltb: HltbTimes;
  /** Tu ritmo (`shelf.pace.ratio`): tus horas por hora habitual. */
  ratio: number;
  playthroughs: readonly ElevPlaythrough[];
  /** Solo los de fecha fiable. */
  unlocks: readonly ElevUnlock[];
  /** El ancho de la columna de rótulos, para colocarlos. */
  labelWidth: number;
};

export type ElevBand = {
  id: string;
  playthroughId: string;
  from: number;
  to: number;
  start: number;
  seconds: number;
  note: string | null;
  live: boolean;
};

export type ElevBase = { playthroughId: string; from: number; to: number };
export type ElevLight = { hours: number; slot: number };
export type ElevCap = 'crane' | 'roof' | 'rebar';

export type Elevation = {
  scale: Scale;
  /** Horas del edificio (con la sentada en marcha). */
  hours: number;
  handHours: number;
  bases: ElevBase[];
  bands: ElevBand[];
  showBands: boolean;
  /** Las juntas entre playthroughs (horas). */
  joints: number[];
  lights: ElevLight[];
  marks: PlacedMark[];
  furtherUp: string | null;
  ticks: number[];
  cap: ElevCap;
  /** El contorno a rayas de lo que falta a tu ritmo. */
  ghost: { from: number; to: number } | null;
  annotations: PlacedAnnotation[];
  /** «One floor is an hour of play; a light is…». */
  caption: string;
};

type Segment = {
  playthrough: ElevPlaythrough;
  offset: number;
  handEnd: number;
  top: number;
  bands: ElevBand[];
};

/** Un hash pequeño y estable para repartir las luces en sus vanos. */
const seeded = (text: string): (() => number) => {
  let seed = 7;
  for (const ch of text) seed = (seed * 31 + ch.charCodeAt(0)) | 0;
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const segmentsOf = (playthroughs: readonly ElevPlaythrough[]): Segment[] => {
  const out: Segment[] = [];
  let at = 0;
  for (const playthrough of playthroughs) {
    const offset = at;
    const handEnd = offset + Math.max(0, playthrough.handHours);
    let cursor = handEnd;
    const bands: ElevBand[] = [...playthrough.sessions]
      .sort((a, b) => a.start - b.start)
      .map((session) => {
        const from = cursor;
        cursor += Math.max(0, session.seconds) / 3600;
        return {
          id: session.id,
          playthroughId: playthrough.id,
          from,
          to: cursor,
          start: session.start,
          seconds: session.seconds,
          note: session.note,
          live: session.live,
        };
      });
    out.push({ playthrough, offset, handEnd, top: cursor, bands });
    at = cursor;
  }
  return out;
};

/** Las horas acumuladas en un instante, dentro de un playthrough. */
const hoursAt = (segment: Segment, at: number): number => {
  let hours = segment.handEnd;
  for (const band of segment.bands) {
    if (band.start >= at) break;
    hours = band.from + Math.min(band.seconds, (at - band.start) / 1000) / 3600;
  }
  return hours;
};

/** Para un evento de día (sin hora), el final de ese día de juego. */
const eventInstant = (event: ElevEvent): number =>
  event.precision === 'datetime' ? event.at : event.at + DAY_MS + 6 * HOUR_MS;

/** La sentada (con hora) en la que cayó un instante, o null. */
const bandAt = (bands: readonly ElevBand[], at: number): ElevBand | null =>
  bands.find(
    (band) =>
      at >= band.start - UNLOCK_GRACE_MS &&
      at <= band.start + band.seconds * 1000 + UNLOCK_GRACE_MS,
  ) ?? null;

const quoteOf = (text: string | null): string | null => {
  const trimmed = text?.trim();
  return trimmed && trimmed.length <= NOTE_MAX_CHARS ? `“${trimmed}”` : null;
};

export const buildElevation = (input: ElevationInput): Elevation => {
  const { now, endless, state, hltb, ratio } = input;
  const segments = segmentsOf(input.playthroughs);
  const allBands = segments.flatMap((segment) => segment.bands);
  const hours = segments.at(-1)?.top ?? 0;
  const handHours = segments.reduce((sum, s) => sum + (s.handEnd - s.offset), 0);
  const main = hltb.main && hltb.main > 0 ? hltb.main : null;
  const open = state === 'playing' || state === 'resting';
  const yours = main && !endless ? main * ratio : null;
  // Con varios playthroughs, cuánto tarda la gente se mide desde la junta del
  // último: es esa partida la que va camino de su final, no la suma de todas.
  const base = endless ? 0 : (segments.at(-1)?.offset ?? 0);
  const current = hours - base;

  const top =
    Math.max(hours, main && !endless ? base + main : 0, open && yours ? base + yours : 0, 0.4) *
    HEADROOM;
  const scale = scaleFor(top);
  const px = (h: number): number => h * scale.pxPerHour;

  // Las marcas: ninguna para un juego sin final.
  const marks: HltbMark[] = endless ? [] : hltbMarks(hltb);
  if (open && yours !== null && yours > current)
    marks.push({ key: 'pace', label: 'At your pace', hours: yours, you: true });
  const { placed, above } = placeMarks(marks, scale, base);

  const showBands =
    allBands.length > 0 && px(hours - handHours) / allBands.length >= BAND_MIN_AVG_PX;
  const bands = showBands ? allBands.filter((band) => px(band.to - band.from) >= BAND_MIN_PX) : [];

  // Las luces: los logros que cayeron dentro de una sentada.
  const random = seeded(`${hours.toFixed(3)}:${allBands.length}`);
  const placedUnlocks: { unlock: ElevUnlock; band: ElevBand; hours: number }[] = [];
  for (const unlock of input.unlocks) {
    const band = bandAt(allBands, unlock.at);
    if (!band) continue;
    const into = Math.min(band.seconds, Math.max(0, (unlock.at - band.start) / 1000)) / 3600;
    placedUnlocks.push({ unlock, band, hours: band.from + into });
  }
  const lights = placedUnlocks
    .sort((a, b) => a.hours - b.hours)
    .map((entry) => ({ hours: entry.hours, slot: Math.floor(random() * 5) }));

  const joints = segments
    .slice(0, -1)
    .map((segment) => segment.top)
    .filter((h) => h > 0);

  const cap: ElevCap =
    state === 'finished' ? 'roof' : state === 'playing' && !endless ? 'crane' : 'rebar';
  const ghost =
    open && yours !== null && yours > current ? { from: hours, to: base + yours } : null;

  // ── Lo que pasó ──
  const notes: Annotation[] = [];
  const firstBand = allBands[0] ?? null;
  const lastIndex = segments.length - 1;
  segments.forEach((segment, index) => {
    const firstOwn = segment.bands[0] ?? null;
    const isLast = index === lastIndex;
    if (index === 0 && firstOwn) {
      notes.push({
        key: 'started',
        priority: 1,
        hours: segment.handEnd,
        title: `${segment.handEnd > segment.offset ? 'First timed' : 'Started'} on ${longDay(firstOwn.start, now)}`,
        detail: null,
        quote: false,
        day: { at: firstOwn.start, precision: 'datetime' },
      });
    } else if (index > 0) {
      const startEvent = segment.playthrough.events.find((event) => event.type === 'started');
      const at = firstOwn?.start ?? startEvent?.at ?? null;
      const precision: Precision = firstOwn ? 'day' : (startEvent?.precision ?? 'unknown');
      if (at !== null)
        notes.push({
          key: `again-${segment.playthrough.id}`,
          priority: 4,
          hours: segment.offset,
          title: `Started again${whenByPrecision(at, precision, now)}`,
          detail: null,
          quote: false,
          day: firstOwn ? { at, precision: 'datetime' } : { at, precision },
        });
    }
    const events = segment.playthrough.events.filter((event) => event.type !== 'plan_to_play');
    events.forEach((event, eventIndex) => {
      const lastEvent = eventIndex === events.length - 1;
      const at = lastEvent ? segment.top : hoursAt(segment, eventInstant(event));
      const said = dateByPrecision(event.at, event.precision, now);
      if (event.type === 'completed') {
        const rating =
          isLast && segment.playthrough.rating
            ? `You gave it ${segment.playthrough.rating} of 5.`
            : null;
        const detail = [rating, quoteOf(event.note)].filter(Boolean).join(' ');
        notes.push({
          key: `finished-${segment.playthrough.id}-${eventIndex}`,
          priority: isLast && lastEvent ? 0 : 3,
          hours: at,
          title: said ? `Finished${whenByPrecision(event.at, event.precision, now)}` : 'Finished',
          detail: detail || null,
          quote: false,
          day: { at: event.at, precision: event.precision },
        });
      } else if (event.type === 'dropped' && lastEvent) {
        notes.push({
          key: `dropped-${segment.playthrough.id}`,
          priority: isLast ? 0 : 3,
          hours: at,
          title: said ? `Put down${whenByPrecision(event.at, event.precision, now)}` : 'Put down',
          detail: quoteOf(event.note),
          quote: false,
          day: { at: event.at, precision: event.precision },
        });
      } else if ((event.type === 'resting' || event.type === 'on_hold') && lastEvent && isLast) {
        notes.push({
          key: 'resting',
          priority: 3,
          hours: at,
          title: said ? `Resting since ${said}` : 'Resting',
          detail: quoteOf(event.note),
          quote: false,
          day: { at: event.at, precision: event.precision },
        });
      } else if (
        event.type === 'started' &&
        eventIndex > 0 &&
        firstOwn !== null &&
        eventInstant(event) > firstOwn.start + DAY_MS
      ) {
        notes.push({
          key: `back-${segment.playthrough.id}-${eventIndex}`,
          priority: 7,
          hours: hoursAt(segment, event.at),
          title: `Picked up again${whenByPrecision(event.at, event.precision, now)}`,
          detail: null,
          quote: false,
          day: { at: event.at, precision: event.precision },
        });
      }
    });
  });

  if (handHours > 0) {
    const biggest = [...segments].sort((a, b) => b.handEnd - b.offset - (a.handEnd - a.offset))[0]!;
    notes.push({
      key: 'hand',
      priority: 2,
      hours: (biggest.offset + biggest.handEnd) / 2,
      title: `${Math.max(1, Math.round(handHours))} h written down by hand`,
      detail: 'From before the app timed it, so they have no days.',
      quote: false,
    });
  }

  const sittings = allBands.filter((band) => band.seconds >= SITTING_SECONDS);
  const lastSitting = sittings.at(-1) ?? allBands.at(-1) ?? null;
  if (lastSitting && (open || endless)) {
    notes.push({
      key: 'last',
      priority: 2,
      hours: lastSitting.to,
      title: `${lastSitting.live ? 'Sitting down now, since' : 'Last sat down on'} ${shortDay(lastSitting.start, now)}`,
      detail: dur(lastSitting.seconds),
      quote: false,
      day: { at: lastSitting.start, precision: 'datetime' },
    });
  }

  for (const band of [...allBands].reverse()) {
    const quote = quoteOf(band.note);
    if (!quote) continue;
    notes.push({
      key: `note-${band.id}`,
      priority: 3,
      hours: band.to,
      title: quote,
      detail: `Your note, ${shortDay(band.start, now)}`,
      quote: true,
      day: { at: band.start, precision: 'datetime' },
    });
  }

  const rarest = placedUnlocks
    .filter((entry) => entry.unlock.percent !== null)
    .sort((a, b) => (a.unlock.percent ?? 100) - (b.unlock.percent ?? 100))[0];
  if (rarest)
    notes.push({
      key: 'rarest',
      priority: 4,
      hours: rarest.hours,
      title: rarest.unlock.name,
      detail: `Only ${formatPercent(rarest.unlock.percent ?? 0)} of players have this achievement.`,
      quote: false,
      day: { at: rarest.band.start, precision: 'datetime' },
    });

  const lastHand = segments.at(-1) ? segments.at(-1)!.handEnd - base : 0;
  if (main && !endless && state !== 'finished' && current > main * 1.02 && lastHand < main) {
    const crossing = (segments.at(-1)?.bands ?? []).find(
      (band) => band.from <= base + main && band.to > base + main,
    );
    if (crossing)
      notes.push({
        key: 'passed',
        priority: 5,
        hours: base + main,
        title: `Passed the usual ending on ${shortDay(crossing.start, now)}`,
        detail: null,
        quote: false,
        day: { at: crossing.start, precision: 'datetime' },
      });
  }

  const perBand = new Map<string, { band: ElevBand; count: number }>();
  for (const entry of placedUnlocks) {
    const known = perBand.get(entry.band.id);
    perBand.set(entry.band.id, { band: entry.band, count: (known?.count ?? 0) + 1 });
  }
  const burst = [...perBand.values()]
    .filter((entry) => entry.count >= BURST_MIN)
    .sort((a, b) => b.count - a.count)[0];
  if (burst)
    notes.push({
      key: 'burst',
      priority: 6,
      hours: (burst.band.from + burst.band.to) / 2,
      title: `${burst.count} achievements in one sitting`,
      detail: longDay(burst.band.start, now),
      quote: false,
      day: { at: burst.band.start, precision: 'datetime' },
    });

  void firstBand;
  const annotations = layoutAnnotations(notes, {
    height: scale.height,
    width: input.labelWidth,
    toY: (h) => scale.height - px(Math.min(h, scale.axis)),
  });

  const caption = [
    `One floor is ${scale.unit === 1 ? 'an hour' : `${scale.unit} hours`} of play`,
    lights.length ? 'a light is an achievement, at the hour it fell' : null,
    showBands ? 'each band is one sitting' : null,
    handHours > 0 ? 'the hatched base is time written down by hand' : null,
    joints.length ? `the joints divide ${plural(segments.length, 'playthrough')}` : null,
  ]
    .filter(Boolean)
    .join('; ');

  return {
    scale,
    hours,
    handHours,
    bases: segments
      .filter((segment) => segment.handEnd > segment.offset)
      .map((segment) => ({
        playthroughId: segment.playthrough.id,
        from: segment.offset,
        to: segment.handEnd,
      })),
    bands,
    showBands,
    joints,
    lights,
    marks: placed,
    furtherUp: furtherUp(above),
    ticks: ticksFor(
      scale,
      placed.map((mark) => mark.hours),
    ),
    cap,
    ghost,
    annotations,
    caption: `${caption}.`,
  };
};

/** «6.8%», «12%». */
export const formatPercent = (value: number): string =>
  `${value < 10 ? Math.round(value * 10) / 10 : Math.round(value)}%`;
