import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
import {
  columnsThatFit,
  pileBatch,
  pileColumnCaption,
  pileColumns,
  pileWeekMarks,
  placePileTicks,
  slabPx,
  type PileColumn,
  type PileRulerTick,
} from '../../../../../shared/domain/home/pileColumns';
import {
  SHELF_PX_PER_HOUR,
  type ShelfOrder,
  type ShelfPace,
  type ShelfPile,
  type ShelfSlab,
} from '../../../../../shared/domain/home/shelf';
import { EmptyLine, PieceTip, whenLoadedClass } from './parts';
import { artStyle, pieceProps, useArt, type PieceHandlers } from './pieces';
import { hm, ordinal, shortDay } from './words';

// LA PILA, de pie en el suelo bajo el alféizar: lo fijado en tu orden, arriba
// lo primero, cada losa tan gruesa como sus horas para ti. Nunca pasa del
// alféizar: cuando no cabe, sigue en otra columna a la derecha (se lee como un
// texto; el reparto, en shared/domain/home/pileColumns.ts) y, si tampoco caben
// las columnas, las de detrás se pasan con un botón en el suelo.
//
// Cada columna lleva a la izquierda su regla en semanas de tus tardes (que
// continúa de una columna a la siguiente) con las muescas del día en que llega
// lo encargado; a la derecha, el nombre de las losas que no lo llevan dentro,
// con su línea guía. Con una sola columna, todo como siempre: losa ancha con el
// nombre dentro si cabe. Con varias, losas estrechas y todos los nombres al
// lado. Su nombre y su total van en el suelo (PileFoot).

const OFFSET = [0, 5, -3, 2, -2, 4, -4, 6, 0, -5, 3, -2, 4, -6, 2, -3, 5, 0, -4, 3];
/** El hueco entre dos nombres. */
const GAP = 4;
/** El aire entre el último nombre y el suelo de la pila. */
const FLOOR_AIR = 4;
/** Un título de más de esto se corta a dos renglones junto a la pila (P2-H8). */
const SIDE_TITLE_LONG = 60;
/** El aire de encima de la pila (para «now» y el «from 12 wk» de cada columna). */
const TOP = 26;
/** Half the height of a ruler label (12 px text, leading-none) plus a pixel. */
const RULER_LABEL_HALF = 7;
/** El hueco de la pila en una columna de página: su propio tramo, con tope. */
const SINGLE_ROOM = 320;
/** En dos columnas de página, la pila se ensancha hasta este tanto de la escena. */
const MOST_SHARE = 0.4;
/** Ancho de escena desde el que la página va en dos columnas (ShelfScene). */
const TWO_COLUMNS = 1220;
/** Los márgenes de la pila a los lados (`pl-3.5` + `pr-3`). */
const PAD = 26;
/** Una columna estrecha: regla, losas y nombres (`grid-cols-[52px_84px_140px]`). */
const COLUMN = 52 + 84 + 140;
/** Entre columnas (`gap-3.5`). */
const COLUMN_GAP = 14;

/** Lo que mide de verdad el sitio de la pila y lo que miden sus nombres. */
type Frame = {
  /** El hueco: del suelo al alféizar (en dos columnas de página) o el tramo propio. */
  room: number;
  /** El ancho de la pila ahora, y lo más que puede llegar a tener. */
  width: number;
  most: number;
  two: boolean;
  scene: number;
  tall: number;
  /** Alto de cada nombre (con su hueco) junto a una columna ancha y junto a una estrecha. */
  wide: Record<string, number>;
  narrow: Record<string, number>;
};

// El nombre va dentro de la losa si cabe entero (solo en una columna ancha):
// con 20 px, en un renglón (unas 18 letras junto a las horas); con 32, en dos.
// Si no, va al lado.
const isThick = (slab: ShelfSlab, height: number): boolean =>
  slab.kind === 'timed' && (height >= 32 || (height >= 20 && slab.title.length <= 18));

const hoursOf = (slab: ShelfSlab): number =>
  slab.kind === 'timed' && slab.yours !== null ? slab.yours : 0;

/** Lo que dice el nombre de al lado después del título. */
const sideHours = (slab: ShelfSlab, cut: boolean): string =>
  slab.kind === 'unreleased'
    ? 'not out yet'
    : slab.yours === null
      ? 'not timed'
      : cut
        ? `${Math.round(slab.yours)} h, taller than the room`
        : hm(slab.yours);

/** El texto de un nombre de al lado (también en la regla de medir). */
const SideText = ({
  slab,
  cut,
  live = false,
}: {
  slab: ShelfSlab;
  cut: boolean;
  live?: boolean;
}): React.JSX.Element => (
  <>
    <b
      className={cn(
        'font-medium',
        live && 'group-hover:text-phosphor group-focus-visible:text-phosphor',
        // P2-H8: un título de 300 letras no llena la columna de nombres; dos
        // renglones con «…». Entero, en la losa (su nombre accesible) y al abrirla.
        slab.title.length > SIDE_TITLE_LONG && 'line-clamp-2',
      )}
    >
      {slab.title}
    </b>{' '}
    <em
      className={cn('text-[12.5px] font-normal text-dust not-italic', !cut && 'whitespace-nowrap')}
    >
      {sideHours(slab, cut)}
    </em>
  </>
);

const sideTextClass =
  'text-left text-[12.5px] leading-[1.2] font-medium wrap-break-word text-bone [text-shadow:0_1px_6px_rgb(0_0_0/0.8)]';

// La losa recortada: el borde de arriba en zigzag (sigue más arriba de lo que
// cabe en el cuarto). El polígono sobresale por los lados y por abajo para no
// cortar el contorno del foco.
const cutClass =
  '[clip-path:polygon(-6px_8px,12%_0,25%_8px,38%_0,50%_8px,62%_0,75%_8px,88%_0,calc(100%+6px)_8px,calc(100%+6px)_calc(100%+6px),-6px_calc(100%+6px))]';

const Slab = ({
  slab,
  index,
  height,
  cut,
  wide,
  handlers,
}: {
  slab: ShelfSlab;
  index: number;
  height: number;
  cut: boolean;
  wide: boolean;
  handlers: PieceHandlers;
}): React.JSX.Element => {
  const art = useArt(slab.kind === 'timed' ? slab.coverUrl : null);
  const piece = { place: 'pile', item: slab, index } as const;
  const thick = wide && isThick(slab, height);
  return (
    <PieceTip piece={piece} shelf={handlers.shelf}>
      <button
        type="button"
        aria-label={`${slab.title}, ${ordinal(index + 1)} on the pile`}
        {...pieceProps(piece, handlers)}
        data-slab={slab.kind}
        data-pile-index={index}
        data-cut={cut ? '' : undefined}
        className={cn(
          'relative flex flex-none items-center justify-between gap-2 overflow-hidden rounded-[2px] border-0 pr-2.25 pl-3 text-left text-[13px] leading-[1.1] font-semibold text-bone',
          'transition-[translate] duration-160 ease-out hover:-translate-x-1.75 focus-visible:-translate-x-1.75 motion-reduce:transition-none',
          focusRing,
          slab.kind === 'timed' &&
            'bg-[#252d32] bg-cover bg-center bg-no-repeat shadow-[inset_0_1px_0_rgb(255_255_255/0.22),inset_0_-1px_0_rgb(0_0_0/0.65),inset_6px_0_0_rgb(0_0_0/0.3)]',
          slab.kind === 'timed' &&
            (thick
              ? 'before:absolute before:inset-0 before:bg-[linear-gradient(90deg,rgb(10_13_15/0.84),rgb(10_13_15/0.38)_66%,rgb(10_13_15/0.66))]'
              : 'before:absolute before:inset-0 before:bg-[rgb(10_13_15/0.4)]'),
          slab.kind === 'untimed' &&
            'bg-[repeating-linear-gradient(135deg,rgb(233_228_216/0.22)_0_3px,transparent_3px_7px)] shadow-[inset_0_0_0_1px_var(--color-line-strong)]',
          slab.kind === 'unreleased' && 'border border-dashed border-bone/42 bg-transparent',
          cut && cutClass,
          thick && cut && 'flex-col items-start justify-end py-2.5',
        )}
        style={{ height, left: OFFSET[index % OFFSET.length], ...artStyle(art) }}
      >
        {thick &&
          slab.yours !== null &&
          (cut ? (
            <>
              <b className="relative z-1 line-clamp-2 font-semibold">{slab.title}</b>
              <span className="relative z-1 text-[12.5px] font-normal">
                <em className="font-display text-[18px] leading-none font-bold tracking-[.02em] whitespace-nowrap text-phosphor not-italic">
                  {Math.round(slab.yours)} h
                </em>
                , taller than the room
              </span>
            </>
          ) : (
            <>
              <b className="relative z-1 line-clamp-2 font-semibold">{slab.title}</b>
              <em className="relative z-1 font-display text-[18px] leading-none font-bold tracking-[.02em] whitespace-nowrap text-phosphor not-italic">
                {Math.round(slab.yours)}h
              </em>
            </>
          ))}
      </button>
    </PieceTip>
  );
};

type Layout = {
  labels: Record<string, number>;
  labelsHeight: number;
  leads: string[];
  ticks: { y: number; text: string; flag: boolean }[];
  /** Dónde empieza la regla dentro de la columna (las muescas se miden desde ahí). */
  rulerTop: number;
  /** El tramo de la columna de nombres que ocupan, para el velo de detrás. */
  shade: { top: number; height: number } | null;
  /** Dónde empieza su primera losa (para el «from 12 wk» de encima). */
  firstTop: number;
};

const EMPTY_LAYOUT: Layout = {
  labels: {},
  labelsHeight: 0,
  leads: [],
  ticks: [],
  rulerTop: 0,
  shade: null,
  firstTop: 0,
};

/**
 * Una columna de la pila: su regla, sus losas apoyadas en el suelo y sus
 * nombres. `wide` es la columna única de siempre; si no, una estrecha.
 */
const PileStack = ({
  column,
  slabs,
  wide,
  last,
  caption,
  order,
  pace,
  handlers,
}: {
  column: PileColumn | null;
  slabs: ShelfSlab[];
  wide: boolean;
  /** Si es la última columna de la pila (se queda las muescas de su borde). */
  last: boolean;
  /** «from 12 wk» encima de una columna que continúa la anterior. */
  caption: string | null;
  order: ShelfOrder[];
  pace: ShelfPace;
  handlers: PieceHandlers;
}): React.JSX.Element => {
  const box = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const labelsBox = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout>(EMPTY_LAYOUT);
  const entries = useMemo(
    () =>
      (column?.slabs ?? []).flatMap((place) => {
        const slab = slabs[place.index];
        return slab ? [{ ...place, slab }] : [];
      }),
    [column, slabs],
  );
  const labelled = entries.filter((entry) => !(wide && isThick(entry.slab, entry.height)));

  // Los nombres de al lado, lo más cerca posible de su losa sin pisarse (se
  // agrupan los vecinos que chocarían y se centra cada grupo), y la regla:
  // semanas de tus tardes (o horas, sin ritmo) y las muescas de lo encargado a
  // la profundidad a la que llegarías ese día, las de esta columna.
  const measure = useCallback((): void => {
    const own = box.current;
    const list = stack.current;
    const labelsEl = labelsBox.current;
    if (!own || !list || !labelsEl || own.offsetWidth === 0) return;
    const w = own.getBoundingClientRect();
    const lr = labelsEl.getBoundingClientRect();
    const slabEls = [...list.querySelectorAll<HTMLElement>('[data-slab]')];
    const rectOf = (id: string): DOMRect | undefined =>
      slabEls.find((el) => el.dataset.piece === `pile:${id}`)?.getBoundingClientRect();

    const labelEls = [...labelsEl.querySelectorAll<HTMLElement>('[data-label-for]')];
    const labelsHeight = labelEls.reduce((sum, el) => sum + el.offsetHeight + GAP, 0);
    const rows = labelEls.map((el) => {
      const rect = rectOf(el.dataset.labelFor ?? '');
      return {
        id: el.dataset.labelFor ?? '',
        y: rect ? rect.top + rect.height / 2 - w.top : 0,
        x: rect ? rect.right - w.left : 0,
        h: el.offsetHeight,
        top: 0,
      };
    });
    const offs: number[] = [];
    rows.reduce((acc, row, index) => {
      offs[index] = acc;
      return acc + row.h + GAP;
    }, 0);
    const pools: { sum: number; n: number }[] = [];
    rows.forEach((row, index) => {
      pools.push({ sum: row.y - row.h / 2 - (offs[index] ?? 0), n: 1 });
      while (pools.length > 1) {
        const lastPool = pools[pools.length - 1] as { sum: number; n: number };
        const prev = pools[pools.length - 2] as { sum: number; n: number };
        if (prev.sum / prev.n <= lastPool.sum / lastPool.n) break;
        pools.pop();
        prev.sum += lastPool.sum;
        prev.n += lastPool.n;
      }
    });
    let k = 0;
    for (const pool of pools) {
      for (let j = 0; j < pool.n; j++, k++) {
        const row = rows[k];
        if (row) row.top = pool.sum / pool.n + (offs[k] ?? 0);
      }
    }
    // El suelo y el techo de la columna de nombres (que mide al menos lo que
    // ellos juntos: ver `labelsHeight` abajo).
    const height = Math.max(w.height, lr.top - w.top + labelsHeight);
    let floor = lr.top - w.top;
    for (const row of rows) {
      if (row.top < floor) row.top = floor;
      floor = row.top + row.h + GAP;
    }
    // Con aire sobre el suelo: con la pila llena, el último nombre se apoyaba
    // justo en el borde del suelo y lo tocaba.
    let ceiling = height - FLOOR_AIR;
    for (let i = rows.length - 1; i >= 0; i--) {
      const row = rows[i];
      if (!row) continue;
      if (row.top + row.h > ceiling) row.top = ceiling - row.h;
      ceiling = row.top - GAP;
    }
    const labels: Record<string, number> = {};
    const leads: string[] = [];
    for (const row of rows) {
      labels[row.id] = Math.round(row.top - (lr.top - w.top));
      const x2 = lr.left - w.left + (wide ? 12 : 8);
      const y2 = row.top + row.h / 2;
      leads.push(
        `M${Math.round(row.x + 3)} ${Math.round(row.y)} L${Math.round(row.x + (wide ? 10 : 6))} ${Math.round(row.y)} L${Math.round(x2 - (wide ? 7 : 4))} ${Math.round(y2)} L${Math.round(x2)} ${Math.round(y2)}`,
      );
    }

    // La regla de esta columna: solo las horas que caen en sus losas. En una
    // losa recortada, la escala vale desde abajo y lo de arriba no se ve.
    const timedEls = entries
      .filter(({ slab }) => slab.kind === 'timed' && slab.yours !== null && slab.yours > 0)
      .map(({ slab, cut }) => ({ slab, cut, rect: rectOf(slab.id) }));
    const from = timedEls[0]?.slab.fromHours ?? 0;
    const to = timedEls[timedEls.length - 1]?.slab.toHours ?? 0;
    const yAt = (hours: number): number | null => {
      if (hours < from || hours > to) return null;
      for (const { slab, cut, rect } of timedEls) {
        if (!rect || slab.yours === null) continue;
        if (hours <= slab.toHours) {
          if (cut) {
            const y = rect.bottom - w.top - (slab.toHours - hours) * SHELF_PX_PER_HOUR;
            // Nada pegado al zigzag: lo de arriba de la losa no se ve.
            return y >= rect.top - w.top + 16 ? y : null;
          }
          return rect.top - w.top + ((hours - slab.fromHours) / slab.yours) * rect.height;
        }
      }
      return null;
    };
    const flags: PileRulerTick[] = [];
    for (const item of order) {
      if (item.depthHours === null) continue;
      // Una fecha justo en el borde va en la columna que empieza ahí.
      if (item.depthHours === to && !last) continue;
      const y = yAt(item.depthHours);
      if (y !== null) flags.push({ y, text: shortDay(item.releaseDay), flag: true });
    }
    const marks: PileRulerTick[] = [];
    if (pace.weekHours !== null && pace.weekHours > 0) {
      // La regla sigue en cada columna, hasta el año: más allá una previsión
      // en semanas ya no dice nada honesto (pileWeekMarks).
      for (const mark of pileWeekMarks(from, to, pace.weekHours)) {
        const y = yAt(mark.hours);
        if (y !== null) marks.push({ y, text: mark.text, flag: false });
      }
    } else {
      const firstHours = Math.max(20, Math.ceil(from / 20) * 20);
      for (let hours = firstHours; hours <= firstHours + 20_000; hours += 20) {
        if (hours > to) break;
        const y = yAt(hours);
        if (y !== null) marks.push({ y, text: `${hours} h`, flag: false });
      }
    }
    const first = slabEls[0]?.getBoundingClientRect();
    const nowTick =
      first && entries[0]?.index === 0 ? { y: first.top - w.top, text: 'now', flag: false } : null;
    // V16-3: a label is centred on its mark, so one on the floor line sank
    // half under the floor («4 wk» cut by «The pile…»). Every label stays
    // whole above the floor; one pushed onto another is dropped by the
    // spacing rule below, as before.
    const lowest = w.height - RULER_LABEL_HALF;
    const above = (tick: PileRulerTick): PileRulerTick =>
      tick.y > lowest ? { ...tick, y: lowest } : tick;
    // Sin montarse: fechas, luego «now», luego las marcas (placePileTicks).
    const ticks: Layout['ticks'] = placePileTicks(
      flags.map(above),
      nowTick && above(nowTick),
      marks.map(above),
    );

    const rulerTop = Math.round(lr.top - w.top);
    const firstRow = rows[0];
    const lastRow = rows[rows.length - 1];
    const shade =
      firstRow && lastRow
        ? {
            top: Math.round(firstRow.top - (lr.top - w.top)),
            height: Math.round(lastRow.top + lastRow.h - firstRow.top),
          }
        : null;
    const firstTop = Math.round((first?.top ?? w.bottom) - w.top);
    const next: Layout = { labels, labelsHeight, leads, ticks, rulerTop, shade, firstTop };
    setLayout((previous) => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next));
  }, [entries, order, pace.weekHours, wide, last]);

  useLayoutEffect(() => {
    measure();
    const own = box.current;
    if (!own) return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(own);
    void document.fonts?.ready.then(() => measure());
    return () => observer.disconnect();
  }, [measure]);

  return (
    <div
      ref={box}
      data-pile-column
      data-pile-first={entries[0]?.index ?? 0}
      className={cn(
        'relative grid items-end',
        wide
          ? 'min-w-0 flex-1 grid-cols-[52px_minmax(120px,230px)_minmax(0,1fr)] @min-[1220px]:grid-cols-[52px_minmax(120px,178px)_minmax(0,1fr)]'
          : 'flex-none grid-cols-[52px_84px_140px]',
      )}
    >
      {caption !== null && (
        <span
          className="pointer-events-none absolute left-0 -translate-y-full pb-2 text-[11.5px] leading-none font-medium whitespace-nowrap text-dust"
          style={{ top: layout.firstTop }}
        >
          {caption}
        </span>
      )}
      {/* La regla, con un velo detrás: se lee también sobre la pared. */}
      <div
        aria-hidden
        className={cn(
          'relative mr-1.75 self-stretch border-r border-line-strong',
          'before:pointer-events-none before:absolute before:inset-y-0 before:-left-2 before:right-0',
          'before:bg-[linear-gradient(90deg,transparent,rgb(6_9_14/0.5)_40%,rgb(6_9_14/0.66))]',
          'before:[mask-image:linear-gradient(180deg,transparent,#000_28px)]',
        )}
      >
        {layout.ticks.map((tick) => (
          <span
            key={`${tick.text}-${Math.round(tick.y)}`}
            data-ruler-tick
            className={cn(
              'absolute right-1.75 -translate-y-1/2 text-[12px] leading-none font-medium whitespace-nowrap tabular-nums',
              'after:absolute after:top-1/2 after:left-[calc(100%+2px)] after:border-t',
              tick.flag
                ? 'font-semibold text-phosphor after:w-3.25 after:border-t-2'
                : 'text-dust after:w-1.25',
              'after:border-current',
            )}
            style={{ top: tick.y - layout.rulerTop }}
          >
            {tick.text}
          </span>
        ))}
      </div>
      {/* La torre arroja su sombra hacia atrás, sobre la pared: se ve de pie
          delante de ella, no suelta. */}
      <div
        ref={stack}
        data-pile-stack
        className="relative flex flex-col drop-shadow-[-7px_5px_9px_rgb(0_0_0/0.55)]"
      >
        {entries.length === 0 && (
          <EmptyLine className="pb-3 text-small">The pile is empty.</EmptyLine>
        )}
        {entries.map(({ slab, index, height, cut }) => (
          <Slab
            key={slab.id}
            slab={slab}
            index={index}
            height={height}
            cut={cut}
            wide={wide}
            handlers={handlers}
          />
        ))}
      </div>
      <div
        ref={labelsBox}
        className="relative self-stretch"
        style={{ minHeight: layout.labelsHeight }}
      >
        {/* El velo de los nombres: oscuro junto a la torre, que se va
            apagando hacia fuera, solo donde hay nombres. */}
        {layout.shade && (
          <span
            aria-hidden
            className="pointer-events-none absolute right-0 left-0.5 bg-[linear-gradient(90deg,rgb(6_9_14/0.7),rgb(6_9_14/0.5)_65%,transparent)] [mask-image:linear-gradient(180deg,transparent,#000_14px,#000_calc(100%-14px),transparent)]"
            style={{ top: layout.shade.top - 14, height: layout.shade.height + 28 }}
          />
        )}
        {labelled.map(({ slab, index, cut }) => {
          const piece = { place: 'pile', item: slab, index } as const;
          // El nombre aparte se pulsa con el ratón, pero no es otra parada
          // del teclado ni otro elemento para un lector (HOM-H12): la losa
          // ya es el control, con el título en su nombre accesible.
          return (
            <button
              key={slab.id}
              type="button"
              tabIndex={-1}
              aria-hidden
              data-label-for={slab.id}
              onClick={(event) => handlers.onPiece(piece, event.currentTarget)}
              className={cn(
                'group pointer-events-auto absolute right-0 border-0 bg-transparent p-0 outline-hidden',
                wide ? 'left-4' : 'left-3',
                sideTextClass,
              )}
              style={{ top: layout.labels[slab.id] ?? 0 }}
            >
              <SideText slab={slab} cut={cut} live />
            </button>
          );
        })}
      </div>
      <svg aria-hidden className="pointer-events-none absolute inset-0 size-full overflow-visible">
        {layout.leads.map((d, index) => (
          <path key={index} d={d} fill="none" stroke="rgb(233 228 216 / 0.32)" strokeWidth="1" />
        ))}
      </svg>
    </div>
  );
};

/** El total de la pila, en el suelo junto a su nombre. */
const capLine = (pile: ShelfPile, pace: ShelfPace): string => {
  const count = pile.slabs.length;
  if (count === 0) return 'nothing pinned yet';
  const { timed, hours } = pile.total;
  if (timed === 0) return `${count} pinned, none of them timed yet`;
  const whose = pace.ratioKnown ? 'for you' : 'at the usual length';
  return timed === count
    ? `${count} pinned, about ${Math.round(hours)} hours ${whose}`
    : `${count} pinned, ${timed} timed: about ${Math.round(hours)} hours ${whose}`;
};

/** «Behind: 9 more, 212 h»: los juegos y las horas de unas columnas. */
const turnText = (word: string, games: number, hours: number): string =>
  `${word}: ${games} more${hours >= 0.5 ? `, ${Math.round(hours)} h` : ''}`;

/**
 * El suelo bajo la pila: su nombre y su total, el botón que pasa las columnas
 * de detrás (si no caben todas) y la marca de escala (diez horas de alto, la
 * misma escala que todo el mueble).
 */
const PileFoot = ({
  pile,
  pace,
  turn,
  said,
}: {
  pile: ShelfPile;
  pace: ShelfPace;
  turn: { text: string; go: () => void } | null;
  /** Lo que se anuncia al pasar columnas. */
  said: string;
}): React.JSX.Element => (
  <div
    data-pile-foot
    className={cn(
      'relative z-2 flex min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 py-0.5 pr-3.5 pl-4 text-[13.5px] leading-none font-semibold text-bone',
      'bg-[repeating-linear-gradient(90deg,rgb(0_0_0/0.45)_0_1px,transparent_1px_152px),linear-gradient(180deg,#7a6850_0_1px,#473b2e_1px_4px,#2c251d_4px,#1e1914)]',
    )}
  >
    <span className="min-w-0">
      The pile{' '}
      <small
        className={cn(
          'ml-1.25 text-[13.5px] font-normal text-[#c0b39d]',
          pile.slabs.length === 0 && whenLoadedClass,
        )}
      >
        {capLine(pile, pace)}
      </small>
    </span>
    <span className="ml-auto flex flex-none items-center gap-3">
      {turn && (
        <button
          type="button"
          data-pile-turn
          onClick={turn.go}
          className={cn(
            'rounded-[3px] border border-bone/35 bg-[rgb(10_13_15/0.7)] px-2 py-1.5 text-[12.5px] leading-none font-semibold whitespace-nowrap text-bone',
            'hover:border-phosphor hover:text-phosphor',
            focusRing,
          )}
        >
          {turn.text}
        </button>
      )}
      <span
        className="flex flex-none items-center gap-1.5 text-[12.5px] font-normal whitespace-nowrap text-[#c0b39d]"
        aria-label={pace.ratioKnown ? 'This tall is 10 hours of yours' : 'This tall is 10 hours'}
      >
        <i
          aria-hidden
          className="w-2.25 border-y border-r-0 border-l-[3px] border-[#c0b39d]"
          style={{ height: Math.round(10 * SHELF_PX_PER_HOUR) }}
        />
        10 h
      </span>
    </span>
    <span className="sr-only" aria-live="polite">
      {said}
    </span>
  </div>
);

/**
 * La pila y su suelo: dos celdas de la rejilla de la escena (ShelfScene). La
 * pila no empuja el alto de las filas: mide el hueco que le dejan. `onNeed`
 * dice cuánto ancho le haría falta (0 = el de siempre) para que la escena la
 * ensanche a costa del aparador, hasta el 40 %.
 */
export const Pile = ({
  pile,
  order,
  pace,
  handlers,
  mark,
  onNeed,
}: {
  pile: ShelfPile;
  order: ShelfOrder[];
  pace: ShelfPace;
  handlers: PieceHandlers;
  /** La marca de inserción mientras se arrastra, medida dentro de la pila. */
  mark: { top: number; left: number; width: number } | null;
  onNeed: (px: number) => void;
}): React.JSX.Element => {
  const root = useRef<HTMLDivElement>(null);
  const wideRuler = useRef<HTMLDivElement>(null);
  const narrowRuler = useRef<HTMLDivElement>(null);
  const [frame, setFrame] = useState<Frame | null>(null);
  const [page, setPage] = useState(0);
  const [said, setSaid] = useState('');
  const { slabs } = pile;
  const room = frame?.room ?? Infinity;

  // Lo que mide el sitio: el hueco, el ancho y cada nombre en una columna
  // ancha y en una estrecha (en dos reglas invisibles con el mismo texto).
  const measure = useCallback((): void => {
    const el = root.current;
    const scene = el?.closest<HTMLElement>('[data-shelf]');
    if (!el || !scene || el.offsetWidth === 0) return;
    const two = scene.clientWidth >= TWO_COLUMNS;
    const heights = (ruler: HTMLDivElement | null): Record<string, number> => {
      const out: Record<string, number> = {};
      for (const item of ruler?.querySelectorAll<HTMLElement>('[data-measure]') ?? []) {
        out[item.dataset.measure ?? ''] = item.offsetHeight + GAP;
      }
      return out;
    };
    const next: Frame = {
      room: two ? Math.max(1, el.clientHeight - TOP) : SINGLE_ROOM,
      width: el.clientWidth,
      most: two ? Math.floor(scene.clientWidth * MOST_SHARE) : el.clientWidth,
      two,
      scene: scene.clientWidth,
      // El alto del scroll de Home (la escena va dentro de las capas del zoom).
      tall:
        (scene.closest<HTMLElement>('[data-home-scroller]') ?? scene.parentElement)?.clientHeight ??
        0,
      wide: heights(wideRuler.current),
      narrow: heights(narrowRuler.current),
    };
    setFrame((previous) =>
      previous && JSON.stringify(previous) === JSON.stringify(next) ? previous : next,
    );
  }, []);

  useLayoutEffect(() => {
    measure();
    const observer = new ResizeObserver(() => measure());
    for (const el of [root.current, wideRuler.current, narrowRuler.current]) {
      if (el) observer.observe(el);
    }
    void document.fonts?.ready.then(() => measure());
    return () => observer.disconnect();
  }, [measure]);

  // El reparto: primero como siempre (una columna ancha, con los nombres
  // dentro de las losas gruesas); si no cabe en una, en columnas estrechas con
  // todos los nombres al lado.
  const hours = useMemo(() => slabs.map(hoursOf), [slabs]);
  const { columns, wide } = useMemo(() => {
    const one = pileColumns(
      slabs.map((slab) => {
        const height = slabPx(slab);
        return {
          height,
          label: isThick(slab, Math.min(height, room)) ? 0 : (frame?.wide[slab.id] ?? 0),
        };
      }),
      room,
    );
    if (one.length <= 1) return { columns: one, wide: true };
    return {
      columns: pileColumns(
        slabs.map((slab) => ({ height: slabPx(slab), label: frame?.narrow[slab.id] ?? 0 })),
        room,
      ),
      wide: false,
    };
  }, [slabs, room, frame]);

  // El ancho: las columnas que pide, hasta el 40 % de la escena. Lo pedido
  // solo crece mientras no cambien la escena ni la pila: ensanchar la pila
  // estrecha el aparador, que puede crecer y cambiar el hueco; sin esto, la
  // pila y el aparador podrían turnarse.
  const fitMost = columnsThatFit((frame?.most ?? 0) - PAD, COLUMN, COLUMN_GAP);
  const asked =
    frame?.two && !wide
      ? PAD + Math.min(columns.length, fitMost) * (COLUMN + COLUMN_GAP) - COLUMN_GAP
      : 0;
  const signature = useMemo(
    () => slabs.map((slab) => `${slab.id}:${slabPx(slab)}`).join('|'),
    [slabs],
  );
  const held = useRef({ key: '', need: 0 });
  const key = `${frame?.scene ?? 0}|${frame?.tall ?? 0}|${signature}`;
  useLayoutEffect(() => {
    const need = key === held.current.key ? Math.max(held.current.need, asked) : asked;
    held.current = { key, need };
    onNeed(need);
  }, [key, asked, onNeed]);

  const perPage = wide ? 1 : columnsThatFit((frame?.width ?? 0) - PAD, COLUMN, COLUMN_GAP);
  const batch = pileBatch(columns, perPage, page, hours);
  const goTo = (next: number): void => {
    const shown = pileBatch(columns, perPage, next, hours);
    const all = shown.columns.flatMap((column) => column.slabs);
    setPage(shown.page);
    const firstShown = all[0];
    const lastShown = all[all.length - 1];
    if (firstShown && lastShown) {
      setSaid(
        `Showing games ${firstShown.index + 1} to ${lastShown.index + 1} of ${slabs.length} on the pile.`,
      );
    }
  };
  const turn =
    batch.pages <= 1
      ? null
      : batch.page < batch.pages - 1
        ? {
            text: turnText('Behind', batch.behind.games, batch.behind.hours),
            go: () => goTo(batch.page + 1),
          }
        : {
            text: turnText('In front', batch.front.games, batch.front.hours),
            go: () => goTo(0),
          };

  const captionOf = (column: PileColumn): string | null => {
    const first = column.slabs[0];
    const slab = first ? slabs[first.index] : undefined;
    if (!first || first.index === 0 || !slab) return null;
    return pileColumnCaption(slab.fromHours, pace.weekHours);
  };
  const lastIndex = slabs.length - 1;

  return (
    <>
      <div
        className={cn(
          'pointer-events-none relative z-3 col-[1/-1] row-[8/9] min-w-0',
          '@min-[1220px]:col-[4/5] @min-[1220px]:row-[4/7]',
        )}
      >
        <div
          ref={root}
          data-zone="pile"
          data-pile
          data-pile-columns={columns.length}
          className="group/pile pointer-events-none relative z-3 flex min-w-0 flex-col pt-6.5 @min-[1220px]:absolute @min-[1220px]:inset-0 @min-[1220px]:pt-0"
        >
          {/* El contorno de «se puede soltar en la pila»: todo su sitio, que
              ya nunca sube por delante de la ventana. */}
          <span
            aria-hidden
            data-pile-frame
            className={cn(
              'pointer-events-none absolute inset-0 z-4',
              'group-data-[can]/pile:outline-1 group-data-[can]/pile:outline-offset-[-7px] group-data-[can]/pile:outline-phosphor/55 group-data-[can]/pile:outline-dashed',
              'group-data-[over]/pile:shadow-[inset_0_0_0_2px_rgb(255_179_71/0.85)]',
            )}
          />
          <div
            data-pile-wrap
            className="pointer-events-auto relative mt-auto flex items-end gap-3.5 pt-6.5 pr-3 pl-3.5"
          >
            {batch.columns.length === 0 ? (
              <PileStack
                column={null}
                slabs={slabs}
                wide
                last
                caption={null}
                order={order}
                pace={pace}
                handlers={handlers}
              />
            ) : (
              batch.columns.map((column) => (
                <PileStack
                  key={column.slabs[0]?.index ?? 0}
                  column={column}
                  slabs={slabs}
                  wide={wide}
                  last={column.slabs[column.slabs.length - 1]?.index === lastIndex}
                  caption={captionOf(column)}
                  order={order}
                  pace={pace}
                  handlers={handlers}
                />
              ))
            )}
            {mark !== null && (
              <div
                aria-hidden
                data-pile-mark
                className="pointer-events-none absolute z-3 -mt-px h-0.5 bg-phosphor shadow-[0_0_8px_var(--color-phosphor)]"
                style={mark}
              />
            )}
          </div>
          {/* Las reglas de medir los nombres: invisibles y sin alto, con el
              mismo texto y el mismo ancho que junto a una columna ancha (la
              misma rejilla) y junto a una estrecha. */}
          <div
            aria-hidden
            className="pointer-events-none invisible absolute inset-x-0 top-0 h-0 overflow-hidden"
          >
            <div className="grid grid-cols-[52px_minmax(120px,230px)_minmax(0,1fr)] pr-3 pl-3.5 @min-[1220px]:grid-cols-[52px_minmax(120px,178px)_minmax(0,1fr)]">
              <span />
              <span />
              <div ref={wideRuler} className="flex flex-col pl-4">
                {slabs.map((slab) => (
                  <span key={slab.id} data-measure={slab.id} className={cn('block', sideTextClass)}>
                    <SideText slab={slab} cut={slabPx(slab) > room} />
                  </span>
                ))}
              </div>
            </div>
            <div ref={narrowRuler} className="flex w-[140px] flex-col pl-3">
              {slabs.map((slab) => (
                <span key={slab.id} data-measure={slab.id} className={cn('block', sideTextClass)}>
                  <SideText slab={slab} cut={slabPx(slab) > room} />
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>
      <div
        className={cn(
          'col-[1/-1] row-[9/10] grid',
          '@min-[1220px]:col-[4/5] @min-[1220px]:row-[7/8]',
        )}
      >
        <PileFoot pile={pile} pace={pace} turn={turn} said={said} />
      </div>
    </>
  );
};
