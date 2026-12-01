import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { focusRing } from '../../shell/controls';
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

// LA PILA, de pie en el suelo delante de la vista: lo fijado en tu orden,
// arriba lo primero, cada losa tan gruesa como sus horas para ti. A la
// izquierda la regla en semanas de tus tardes con las muescas del día en que
// llega lo encargado; a la derecha, el nombre de las losas demasiado finas
// para llevarlo, con su línea guía. Sin columna de texto: su nombre y su total
// van en el suelo (PileFoot). La torre deja pasar el ratón a la ventana donde
// no hay pila.

const OFFSET = [0, 5, -3, 2, -2, 4, -4, 6, 0, -5, 3, -2, 4, -6, 2, -3, 5, 0, -4, 3];
const GAP = 4;
/** Alto de una losa sin duración conocida (sin cronometrar o sin salir). */
const FLAT = 12;

const slabHeight = (slab: ShelfSlab): number =>
  slab.kind === 'timed' && slab.yours !== null
    ? Math.max(3, Math.round(slab.yours * SHELF_PX_PER_HOUR))
    : FLAT;

// El nombre va dentro de la losa si cabe entero: con 20 px, en un renglón
// (unas 18 letras junto a las horas); con 32, en dos. Si no, va al lado.
const isThick = (slab: ShelfSlab): boolean => {
  if (slab.kind !== 'timed') return false;
  const height = slabHeight(slab);
  return height >= 32 || (height >= 20 && slab.title.length <= 18);
};

const Slab = ({
  slab,
  index,
  handlers,
}: {
  slab: ShelfSlab;
  index: number;
  handlers: PieceHandlers;
}): React.JSX.Element => {
  const art = useArt(slab.kind === 'timed' ? slab.coverUrl : null);
  const piece = { place: 'pile', item: slab, index } as const;
  const thick = isThick(slab);
  return (
    <PieceTip piece={piece} shelf={handlers.shelf}>
      <button
        type="button"
        aria-label={`${slab.title}, ${ordinal(index + 1)} on the pile`}
        {...pieceProps(piece, handlers)}
        data-slab={slab.kind}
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
        )}
        style={{ height: slabHeight(slab), left: OFFSET[index % OFFSET.length], ...artStyle(art) }}
      >
        {thick && slab.yours !== null && (
          <>
            <b className="relative z-1 font-semibold">{slab.title}</b>
            <em className="relative z-1 font-display text-[18px] leading-none font-bold tracking-[.02em] whitespace-nowrap text-phosphor not-italic">
              {Math.round(slab.yours)}h
            </em>
          </>
        )}
      </button>
    </PieceTip>
  );
};

type Layout = {
  labels: Record<string, number>;
  labelsHeight: number;
  leads: string[];
  ticks: { y: number; text: string; flag: boolean }[];
  /** Dónde empieza la regla dentro de la pila (las muescas se miden desde ahí). */
  rulerTop: number;
  /** El tramo de la columna de nombres que ocupan, para el velo de detrás. */
  shade: { top: number; height: number } | null;
};

const EMPTY_LAYOUT: Layout = {
  labels: {},
  labelsHeight: 0,
  leads: [],
  ticks: [],
  rulerTop: 0,
  shade: null,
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

/**
 * El suelo bajo la pila: su nombre y su total, y la marca de escala (diez
 * horas de alto, la misma escala que todo el mueble).
 */
export const PileFoot = ({
  pile,
  pace,
}: {
  pile: ShelfPile;
  pace: ShelfPace;
}): React.JSX.Element => (
  <div
    data-pile-foot
    className={cn(
      'relative z-2 flex min-w-0 items-center justify-between gap-3 pr-3.5 pl-4 text-[13.5px] leading-none font-semibold text-bone',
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
  </div>
);

export const PileTower = ({
  pile,
  order,
  pace,
  handlers,
  mark,
}: {
  pile: ShelfPile;
  order: ShelfOrder[];
  pace: ShelfPace;
  handlers: PieceHandlers;
  /** La marca de inserción mientras se arrastra, medida dentro de la pila. */
  mark: { top: number; left: number; width: number } | null;
}): React.JSX.Element => {
  const root = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const labelsBox = useRef<HTMLDivElement>(null);
  const [layout, setLayout] = useState<Layout>(EMPTY_LAYOUT);
  const { slabs } = pile;
  const labelled = slabs.filter((slab) => !isThick(slab));

  // Los nombres de las losas finas, lo más cerca posible de su losa sin
  // pisarse (se agrupan las vecinas que chocarían y se centra cada grupo), y
  // la regla: semanas de tus tardes (o horas, sin ritmo) y las muescas de lo
  // encargado a la profundidad a la que llegarías ese día.
  const measure = useCallback((): void => {
    const box = wrap.current;
    const list = stack.current;
    const labelsEl = labelsBox.current;
    if (!box || !list || !labelsEl || box.offsetWidth === 0) return;
    const w = box.getBoundingClientRect();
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
        const last = pools[pools.length - 1] as { sum: number; n: number };
        const prev = pools[pools.length - 2] as { sum: number; n: number };
        if (prev.sum / prev.n <= last.sum / last.n) break;
        pools.pop();
        prev.sum += last.sum;
        prev.n += last.n;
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
    let ceiling = height;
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
      const x2 = lr.left - w.left + 12;
      const y2 = row.top + row.h / 2;
      leads.push(
        `M${Math.round(row.x + 3)} ${Math.round(row.y)} L${Math.round(row.x + 10)} ${Math.round(row.y)} L${Math.round(x2 - 7)} ${Math.round(y2)} L${Math.round(x2)} ${Math.round(y2)}`,
      );
    }

    // La regla.
    const timedEls = slabs
      .filter((slab) => slab.kind === 'timed' && slab.yours !== null)
      .map((slab) => ({ slab, rect: rectOf(slab.id) }));
    const yAt = (hours: number): number | null => {
      for (const { slab, rect } of timedEls) {
        if (!rect || slab.yours === null) continue;
        if (hours <= slab.toHours) {
          return rect.top - w.top + ((hours - slab.fromHours) / slab.yours) * rect.height;
        }
      }
      return null;
    };
    const ticks: Layout['ticks'] = [];
    const near = (y: number): boolean => ticks.some((tick) => Math.abs(tick.y - y) < 15);
    for (const item of order) {
      if (item.depthHours === null) continue;
      const y = yAt(item.depthHours);
      if (y !== null && !ticks.some((tick) => tick.flag && Math.abs(tick.y - y) < 1)) {
        ticks.push({ y, text: shortDay(item.releaseDay), flag: true });
      }
    }
    if (pace.weekHours !== null && pace.weekHours > 0) {
      for (let week = 4; week <= 104; week += 4) {
        const y = yAt(week * pace.weekHours);
        if (y === null) break;
        if (!near(y)) ticks.push({ y, text: `${week} wk`, flag: false });
      }
    } else {
      for (let hours = 20; hours <= 2000; hours += 20) {
        const y = yAt(hours);
        if (y === null) break;
        if (!near(y)) ticks.push({ y, text: `${hours} h`, flag: false });
      }
    }
    const first = slabEls[0]?.getBoundingClientRect();
    if (first && !near(first.top - w.top))
      ticks.push({ y: first.top - w.top, text: 'now', flag: false });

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
    const next: Layout = { labels, labelsHeight, leads, ticks, rulerTop, shade };
    setLayout((previous) => (JSON.stringify(previous) === JSON.stringify(next) ? previous : next));
  }, [slabs, order, pace.weekHours]);

  useLayoutEffect(() => {
    measure();
    const box = wrap.current;
    if (!box) return;
    const observer = new ResizeObserver(() => measure());
    observer.observe(box);
    void document.fonts?.ready.then(() => measure());
    return () => observer.disconnect();
  }, [measure]);

  // El contorno de «se puede soltar en la pila» dice la verdad: rodea solo lo
  // que recibe la suelta (la pared de debajo del alféizar y, si sube más, las
  // losas), nunca el cielo de la columna, donde soltar es empezar el juego.
  const [frameTop, setFrameTop] = useState(0);
  useLayoutEffect(() => {
    const tower = root.current;
    const box = wrap.current;
    if (!tower || !box) return;
    const place = (): void => {
      const wall = tower.closest('[data-shelf]')?.querySelector('[data-pile-wall]');
      const top = tower.getBoundingClientRect().top;
      const from = Math.min(
        box.getBoundingClientRect().top,
        wall ? wall.getBoundingClientRect().top : Infinity,
      );
      const next = Math.max(0, Math.round(from - top));
      setFrameTop((previous) => (previous === next ? previous : next));
    };
    place();
    const observer = new ResizeObserver(place);
    observer.observe(tower);
    observer.observe(box);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={root}
      data-zone="pile"
      data-pile
      className="group/pile pointer-events-none relative z-3 flex h-full min-w-0 flex-col pt-6.5 @min-[1220px]:pt-0"
    >
      <span
        aria-hidden
        data-pile-frame
        className={cn(
          'pointer-events-none absolute inset-x-0 bottom-0 z-4',
          'group-data-[can]/pile:outline-1 group-data-[can]/pile:outline-offset-[-7px] group-data-[can]/pile:outline-phosphor/55 group-data-[can]/pile:outline-dashed',
          'group-data-[over]/pile:shadow-[inset_0_0_0_2px_rgb(255_179_71/0.85)]',
        )}
        style={{ top: frameTop }}
      />
      <div
        ref={wrap}
        data-pile-wrap
        className="pointer-events-auto relative mt-auto grid grid-cols-[52px_minmax(120px,230px)_minmax(0,1fr)] items-end pt-6.5 pr-3 pl-3.5 @min-[1220px]:grid-cols-[52px_minmax(120px,178px)_minmax(0,1fr)]"
      >
        {/* La regla, con un velo detrás: se lee también sobre el alféizar y
            el agua cuando la pila sube por delante de la ventana. */}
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
        {/* La torre arroja su sombra hacia atrás, sobre la pared y el
            alféizar: se ve de pie delante de ellos, no suelta. */}
        <div
          ref={stack}
          className="relative flex flex-col drop-shadow-[-7px_5px_9px_rgb(0_0_0/0.55)]"
        >
          {slabs.length === 0 && (
            <EmptyLine className="pb-3 text-small">The pile is empty.</EmptyLine>
          )}
          {slabs.map((slab, index) => (
            <Slab key={slab.id} slab={slab} index={index} handlers={handlers} />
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
          {labelled.map((slab) => {
            const index = slabs.indexOf(slab);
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
                className="group pointer-events-auto absolute right-0 left-4 border-0 bg-transparent p-0 text-left text-[12.5px] leading-[1.2] font-medium text-bone outline-hidden [text-shadow:0_1px_6px_rgb(0_0_0/0.8)]"
                style={{ top: layout.labels[slab.id] ?? 0 }}
              >
                <b className="font-medium group-hover:text-phosphor">{slab.title}</b>{' '}
                <em className="text-[12.5px] font-normal whitespace-nowrap text-dust not-italic">
                  {slab.kind === 'unreleased'
                    ? 'not out yet'
                    : slab.yours !== null
                      ? hm(slab.yours)
                      : 'not timed'}
                </em>
              </button>
            );
          })}
        </div>
        <svg
          aria-hidden
          className="pointer-events-none absolute inset-0 size-full overflow-visible"
        >
          {layout.leads.map((d, index) => (
            <path key={index} d={d} fill="none" stroke="rgb(233 228 216 / 0.32)" strokeWidth="1" />
          ))}
        </svg>
        {mark !== null && (
          <div
            aria-hidden
            data-pile-mark
            className="pointer-events-none absolute z-3 -mt-px h-0.5 bg-phosphor shadow-[0_0_8px_var(--color-phosphor)]"
            style={mark}
          />
        )}
      </div>
    </div>
  );
};
