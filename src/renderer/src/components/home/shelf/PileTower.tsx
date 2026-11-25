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
import { Board, EmptyLine, Label, PieceTip } from './parts';
import { artStyle, pieceProps, useArt, zoneClass, type PieceHandlers } from './pieces';
import { hm, longWord, ordinal, shortDay, weeksWord } from './words';

// LA PILA, a toda altura en la columna derecha: lo fijado en tu orden, arriba
// lo primero, cada losa tan gruesa como sus horas para ti. A la izquierda la
// regla en semanas de tus tardes con las muescas del día en que llega lo
// encargado; a la derecha, el nombre de las losas demasiado finas para
// llevarlo, con su línea guía.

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
            <em className="relative z-1 font-osd text-[19px] leading-none whitespace-nowrap text-phosphor not-italic">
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
};

const EMPTY_LAYOUT: Layout = { labels: {}, labelsHeight: 0, leads: [], ticks: [], rulerTop: 0 };

const capLine = (pile: ShelfPile, pace: ShelfPace): React.ReactNode => {
  const count = pile.slabs.length;
  const { timed, hours, weeks } = pile.total;
  if (timed === 0) {
    return (
      <>
        <b className="font-semibold text-bone">{count} pinned.</b> None of them has a known length
        yet.
      </>
    );
  }
  const whose = pace.ratioKnown ? 'for you' : 'at their usual length';
  const lead =
    timed === count
      ? `They come to about ${Math.round(hours)} hours ${whose}`
      : `The ${timed} with a known length come to about ${Math.round(hours)} hours ${whose}`;
  return (
    <>
      <b className="font-semibold text-bone">{count} pinned.</b> {lead}
      {weeks !== null
        ? `: ${weeksWord(weeks)} of evenings, one game after another.`
        : ', one game after another.'}
    </>
  );
};

const restLine = (pile: ShelfPile): string | null => {
  const { rest } = pile;
  if (rest.weeks === null || rest.timed === 0) return null;
  const how = longWord(rest.weeks);
  return rest.timed === rest.games
    ? `The other ${rest.games} games in your Plan would carry on below the floor for about ${how}.`
    : `The other ${rest.timed} games in your Plan with a known length would carry on below the floor for about ${how}.`;
};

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
    const next: Layout = { labels, labelsHeight, leads, ticks, rulerTop };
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

  const rest = restLine(pile);

  return (
    <div
      data-zone="pile"
      data-pile
      className={cn(
        'relative flex min-w-0 flex-col @min-[1220px]:absolute @min-[1220px]:inset-0',
        zoneClass,
      )}
    >
      <div className="flex-none pt-5.5 pr-5 pl-4.5">
        <h2 className="font-display text-[32px] leading-none font-bold text-bone">The pile</h2>
        {slabs.length > 0 ? (
          <p className="mt-2 text-[13.5px] leading-[1.45] text-dust">{capLine(pile, pace)}</p>
        ) : (
          <p className="mt-2 text-[13.5px] leading-[1.45] text-dust">
            Nothing pinned. Pin games in your Plan, or drag one here from the door, and they stack
            up in your order.
          </p>
        )}
        {rest && <p className="mt-2 text-[13.5px] leading-[1.45] text-[#70777b]">{rest}</p>}
        <div className="mt-2.5 flex items-center gap-2.25 font-osd text-[17px] leading-none text-dust">
          <i
            aria-hidden
            className="h-6 w-4.5 flex-none border-y border-r-0 border-l-[3px] border-dust"
          />
          {pace.ratioKnown
            ? 'this tall is 10 hours of yours, everywhere on the shelf'
            : 'this tall is 10 hours, everywhere on the shelf'}
        </div>
      </div>
      <div className="min-h-0 flex-1 @min-[1220px]:overflow-y-auto @min-[1220px]:[scrollbar-width:thin]">
        <div className="flex min-h-full flex-col justify-end">
          <div
            ref={wrap}
            data-pile-wrap
            className="relative mt-4.5 grid grid-cols-[50px_minmax(120px,230px)_minmax(0,1fr)] items-end pt-6.5 pr-3 pl-1.5 @min-[1220px]:mt-0 @min-[1220px]:grid-cols-[46px_minmax(120px,178px)_minmax(0,1fr)]"
          >
            <div aria-hidden className="relative mr-1.75 self-stretch border-r border-line-strong">
              {layout.ticks.map((tick) => (
                <span
                  key={`${tick.text}-${Math.round(tick.y)}`}
                  className={cn(
                    'absolute right-1.5 -translate-y-1/2 font-osd text-[15px] leading-none whitespace-nowrap',
                    'after:absolute after:top-1/2 after:left-[calc(100%+1px)] after:border-t',
                    tick.flag
                      ? 'text-phosphor after:w-3 after:border-t-2'
                      : 'text-dust after:w-1.25',
                    'after:border-current',
                  )}
                  style={{ top: tick.y - layout.rulerTop }}
                >
                  {tick.text}
                </span>
              ))}
            </div>
            <div ref={stack} className="relative flex flex-col">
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
              {labelled.map((slab) => {
                const index = slabs.indexOf(slab);
                const piece = { place: 'pile', item: slab, index } as const;
                return (
                  <button
                    key={slab.id}
                    type="button"
                    data-label-for={slab.id}
                    onClick={(event) => handlers.onPiece(piece, event.currentTarget)}
                    className="group absolute right-0 left-4 border-0 bg-transparent p-0 text-left text-[12px] leading-[1.2] font-medium text-bone outline-hidden focus-visible:outline-2 focus-visible:outline-phosphor"
                    style={{ top: layout.labels[slab.id] ?? 0 }}
                  >
                    <b className="font-medium group-hover:text-phosphor group-focus-visible:text-phosphor">
                      {slab.title}
                    </b>{' '}
                    <em className="font-osd text-[16px] leading-none whitespace-nowrap text-dust not-italic">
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
                <path
                  key={index}
                  d={d}
                  fill="none"
                  stroke="rgb(233 228 216 / 0.32)"
                  strokeWidth="1"
                />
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
      </div>
      <Board>
        <Label sub="your order, top first">The pile</Label>
      </Board>
    </div>
  );
};
