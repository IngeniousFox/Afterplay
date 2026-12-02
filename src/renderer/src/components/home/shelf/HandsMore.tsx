import { useCallback, useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { ShelfHand } from '../../../../../shared/domain/home/shelf';
import { useWidth } from '../../library/detail/elevation/useWidth';
import { focusRing, textLinkClass } from '../../shell/controls';
import { Popover, PopoverContent, PopoverTrigger } from '../../ui/popover';
import { HandCase } from './HandsBay';
import { whenLoadedClass } from './parts';
import type { PieceHandlers } from './pieces';
import { handsThatFit } from './spineSize';

// LO QUE «IN YOUR HANDS» AÑADE A LA CAJA DE DELANTE, aparte del arranque de
// Home (HandsBay lo pide en cuanto se carga): las demás cajas con su «+N» y,
// con las manos vacías, el juego que espera.

// Lo que solapa cada caja pequeña a la anterior (-ml-3.5) y lo que ocupa el «+N».
const OTHERS_OVERLAP_PX = 14;
const MORE_PX = 60;

/** El «+N»: las cajas que no caben, en una lista con el nombre entero de cada una. */
const More = ({
  hidden,
  handlers,
}: {
  hidden: ShelfHand[];
  handlers: PieceHandlers;
}): React.JSX.Element => (
  <Popover>
    <PopoverTrigger
      data-hands-more
      aria-label={`${hidden.length} more in your hands`}
      className={cn(
        'pointer-events-auto mb-2 ml-2 flex h-11 w-12 flex-none items-center justify-center rounded-sm border border-line-strong bg-overlay/80 font-display text-lead font-bold text-bone hover:border-line-hover',
        focusRing,
      )}
    >
      +{hidden.length}
    </PopoverTrigger>
    <PopoverContent side="top" align="end" className="w-64 gap-1 p-1.5">
      <p className="px-2 pt-1 text-small text-dust">Also in your hands</p>
      <ul className="m-0 flex list-none flex-col p-0">
        {hidden.map((hand) => (
          <li key={hand.id}>
            <button
              type="button"
              onClick={(event) =>
                handlers.onPiece({ place: 'hands', item: hand }, event.currentTarget)
              }
              className={cn(
                'w-full rounded-xs px-2 py-1.5 text-left text-body text-bone [overflow-wrap:anywhere] hover:bg-bone/[0.06]',
                focusRing,
              )}
            >
              {hand.title}
            </button>
          </li>
        ))}
      </ul>
    </PopoverContent>
  </Popover>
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
