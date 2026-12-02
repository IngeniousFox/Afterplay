import { useCallback, useLayoutEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { cutsText } from '../../../hooks/useIsClamped';
import type { ShelfHand } from '../../../../../shared/domain/home/shelf';
import { useWidth } from '../../library/detail/elevation/useWidth';
import { focusRing, textLinkClass } from '../../shell/controls';
import { Popover, PopoverContent, PopoverTrigger } from '../../ui/popover';
import { HandCase } from './HandsBay';
import { whenLoadedClass } from './parts';
import type { PieceHandlers } from './pieces';
import { handsThatFit } from './spineSize';
import { filterByTitle } from './words';

// LO QUE «IN YOUR HANDS» AÑADE A LA CAJA DE DELANTE, aparte del arranque de
// Home (HandsBay lo pide en cuanto se carga): las demás cajas con su «+N» y,
// con las manos vacías, el juego que espera.

// Lo que solapa cada caja pequeña a la anterior (-ml-3.5) y lo que ocupa el «+N».
const OTHERS_OVERLAP_PX = 14;
const MORE_PX = 60;

/**
 * «Full title» / «Read all» bajo un texto cortado a unos renglones (P2-H8,
 * P2-H13): mide el texto por su id y solo sale si de verdad corta algo (o ya
 * está abierto). Aquí, fuera del arranque de Home: el texto se pinta cortado
 * desde el principio y el botón llega con este módulo.
 */
export const ClampToggle = ({
  targetId,
  open,
  onToggle,
  more,
  less,
  className,
}: {
  targetId: string;
  open: boolean;
  onToggle: () => void;
  more: string;
  less: string;
  className?: string;
}): React.JSX.Element | null => {
  const [clamped, setClamped] = useState(false);
  useLayoutEffect(() => {
    const target = document.getElementById(targetId);
    if (!target) return;
    let alive = true;
    // Con un interlineado menor que la letra (el título de delante va a .92),
    // los rasgos de abajo asoman unos píxeles por debajo de la caja aunque no
    // falte nada: solo cuenta si falta al menos medio renglón.
    const measure = (): void => {
      if (!alive || target.clientHeight === 0) return;
      const line = parseFloat(getComputedStyle(target).lineHeight) || 0;
      setClamped(cutsText(target.scrollHeight, target.clientHeight + line / 2));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(target);
    void document.fonts?.ready.then(measure);
    return () => {
      alive = false;
      observer.disconnect();
    };
  }, [targetId, open]);
  if (!clamped && !open) return null;
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={targetId}
      onClick={onToggle}
      className={className}
    >
      {open ? less : more}
    </button>
  );
};

/** Con más de estos, la lista lleva un campo para buscar por nombre. */
const FILTER_FROM = 8;

/**
 * Una lista de piezas de Home que no caben a la vista (el «+N» de las manos,
 * los infinitos que no se juegan últimamente): un panel que cabe en la
 * ventana, con su propio scroll y, si es larga, un campo arriba para buscar
 * por nombre (P2-H9: con 63 líneas la lista se salía de la ventana por arriba y
 * por abajo, y no había forma de encontrar uno de 66 juegos).
 */
export const PieceList = ({
  trigger,
  triggerLabel,
  heading,
  findLabel,
  entries,
  onPick,
  triggerClassName,
  ...data
}: {
  trigger: React.ReactNode;
  triggerLabel: string;
  heading: string;
  /** Nombre accesible del campo de búsqueda («Find a game in your hands»). */
  findLabel: string;
  entries: readonly { id: string; title: string; detail?: string }[];
  onPick: (id: string, element: HTMLElement) => void;
  triggerClassName?: string;
} & Record<`data-${string}`, string | boolean | undefined>): React.JSX.Element => {
  const [query, setQuery] = useState('');
  const shown = filterByTitle(entries, query);
  return (
    <Popover onOpenChange={(open) => !open && setQuery('')}>
      <PopoverTrigger {...data} aria-label={triggerLabel} className={triggerClassName}>
        {trigger}
      </PopoverTrigger>
      <PopoverContent
        side="top"
        align="end"
        className="max-h-[min(var(--available-height),640px)] w-72 gap-1 p-1.5"
      >
        <p className="flex-none px-2 pt-1 text-small text-dust">{heading}</p>
        {entries.length > FILTER_FROM && (
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            aria-label={findLabel}
            placeholder="Find by name"
            className="mx-1 h-8 flex-none rounded-sm border border-edge bg-inset px-2.5 text-small text-bone outline-hidden placeholder:text-dust focus:border-phosphor focus:shadow-focus-field"
          />
        )}
        <ul
          data-piece-list
          className="m-0 flex min-h-0 list-none flex-col overflow-y-auto overscroll-contain p-0 [scrollbar-width:thin]"
        >
          {shown.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                onClick={(event) => onPick(entry.id, event.currentTarget)}
                className={cn(
                  'w-full rounded-xs px-2 py-1.5 text-left text-body text-bone [overflow-wrap:anywhere] hover:bg-bone/[0.06]',
                  focusRing,
                )}
              >
                {/* Tres renglones como mucho (P2-H8); entero al abrirlo. */}
                <span className="line-clamp-3">{entry.title}</span>
                {entry.detail && <span className="block text-small text-dust">{entry.detail}</span>}
              </button>
            </li>
          ))}
          {shown.length === 0 && (
            <li className="px-2 py-1.5 text-small text-dust">Nothing called “{query.trim()}”.</li>
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
};

const moreTriggerClass = cn(
  'pointer-events-auto mb-2 ml-2 flex h-11 w-12 flex-none items-center justify-center rounded-sm border border-line-strong bg-overlay/80 font-display text-lead font-bold text-bone hover:border-line-hover',
  focusRing,
);

/** El «+N»: las cajas que no caben, en una lista con el nombre entero de cada una. */
const More = ({
  hidden,
  handlers,
}: {
  hidden: ShelfHand[];
  handlers: PieceHandlers;
}): React.JSX.Element => (
  <PieceList
    data-hands-more
    trigger={`+${hidden.length}`}
    triggerLabel={`${hidden.length} more in your hands`}
    triggerClassName={moreTriggerClass}
    heading="Also in your hands"
    findLabel="Find a game in your hands"
    entries={hidden}
    onPick={(id, element) => {
      const hand = hidden.find((item) => item.id === id);
      if (hand) handlers.onPiece({ place: 'hands', item: hand }, element);
    }}
  />
);

/**
 * Las demás cajas, a su tamaño (nunca encogidas hasta no leerse: la lectura de
 * Home con once en las manos las vio a ~40 px, montadas y cortadas). Las que
 * no caben van a «+N», que abre su lista con el nombre entero de cada una.
 */
export const OthersStrip = ({
  others,
  handlers,
}: {
  others: ShelfHand[];
  handlers: PieceHandlers;
}): React.JSX.Element => {
  const [measure, available] = useWidth();
  const [caseWidth, setCaseWidth] = useState(100);
  const measureCase = useCallback((node: HTMLElement | null): void => {
    if (node) setCaseWidth(Math.round(node.getBoundingClientRect().width) || 100);
  }, []);
  const fit =
    available > 0
      ? handsThatFit({
          available,
          caseWidth,
          overlap: OTHERS_OVERLAP_PX,
          moreWidth: MORE_PX,
          total: others.length,
        })
      : others.length;
  const shown = others.slice(0, fit);
  const hidden = others.slice(fit);
  return (
    <div
      ref={measure}
      data-hands-others
      className="ml-auto flex min-w-0 flex-1 items-end justify-end overflow-x-clip"
    >
      {shown.map((hand, index) => (
        <HandCase
          key={hand.id}
          ref={index === 0 ? measureCase : undefined}
          hand={hand}
          handlers={handlers}
          label={`${hand.title}, in your hands. Bring it to the front`}
          className={cn(
            'w-[clamp(84px,10cqw,118px)] flex-none origin-bottom',
            index % 2 === 0 ? '-rotate-3' : 'rotate-[2.5deg]',
            index > 0 && '-ml-3.5',
          )}
        />
      ))}
      {hidden.length > 0 && <More hidden={hidden} handlers={handlers} />}
    </div>
  );
};

/**
 * VAC-H7: con las manos vacías, el juego que acabas de añadir (sin empezar,
 * así que sin sitio propio en Home: el sitio es el estado) se nombra, con su
 * puerta.
 */
export const Waiting = ({
  waiting,
}: {
  waiting: { id: string; title: string };
}): React.JSX.Element => (
  <p
    data-hands-waiting
    className={cn(
      'pointer-events-auto mb-9 max-w-[52ch] rounded-sm bg-overlay/75 px-4 py-3 text-body text-bone',
      whenLoadedClass,
    )}
  >
    <span className="[overflow-wrap:anywhere]">{waiting.title}</span> is in your library, not
    started yet. It comes here, in your hands, once you play it.{' '}
    <Link to={`/games/${waiting.id}`} className={textLinkClass}>
      Open {waiting.title}
    </Link>
  </p>
);
