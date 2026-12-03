import { useId, useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import type { GameListItem } from '../../../../shared/types';
import type { GameId } from '../../../../shared/entityIds';
import { formatHours } from '../../lib/format';
import { isUntouched, statusKeyOf } from '../../lib/gameFilters';
import { STATUS_META } from '../../lib/gameStatus';
import { skylineOf, STATUS_TONE, towerHeight } from './libraryLook';

// LA FILA DE TORRES bajo la cabecera de Library: toda la rejilla de un
// vistazo, una torre por juego, tan alta como sus horas y del color de su
// estado, agrupadas por estado. Pulsar una lleva a su portada.
//
// TECLADO: una sola parada de tabulación (la última torre señalada); las
// flechas recorren las torres, Inicio y Fin van a los extremos, y Enter o
// Espacio saltan a la portada. Lo que se señala (ratón o foco) se dice en
// palabras a la derecha del pie, que si no explica cómo se usa.

const TALLEST = 62;

const wordsOf = (game: GameListItem): string =>
  `${game.title} · ${isUntouched(game.totalHours) ? 'not played' : formatHours(game.totalHours)} · ${STATUS_META[statusKeyOf(game)].label}`;

export const LibrarySkyline = ({
  games,
  whole,
  onJump,
}: {
  games: GameListItem[];
  // Sin búsqueda ni filtros: la biblioteca entera.
  whole: boolean;
  onJump: (id: GameId) => void;
}): React.JSX.Element => {
  const captionId = useId();
  const byId = useMemo(() => new Map(games.map((game) => [game.id as string, game])), [games]);
  const towers = useMemo(
    () =>
      skylineOf(
        games.map((game) => ({ id: game.id, status: statusKeyOf(game), hours: game.totalHours })),
      ),
    [games],
  );
  const maxHours = towers.reduce((max, tower) => Math.max(max, tower.hours), 0);
  const [stop, setStop] = useState<string | null>(null);
  const [pointed, setPointed] = useState<string | null>(null);
  const stopId = stop !== null && byId.has(stop) ? stop : (towers[0]?.id ?? null);
  const pointedGame = pointed !== null ? byId.get(pointed) : undefined;

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    const index = towers.findIndex((tower) => tower.id === stopId);
    if (index === -1) return;
    const target =
      event.key === 'ArrowRight' || event.key === 'ArrowDown'
        ? index + 1
        : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
          ? index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? towers.length - 1
              : null;
    if (target === null) return;
    event.preventDefault();
    const next = towers[Math.max(0, Math.min(towers.length - 1, target))];
    setStop(next.id);
    event.currentTarget
      .querySelector<HTMLElement>(`[data-skyline-tower="${next.id}"]`)
      ?.focus({ preventScroll: true });
  };

  return (
    <div data-library-skyline className="mb-4.5">
      <div
        role="group"
        aria-label="Skyline, one tower per game"
        aria-describedby={captionId}
        onKeyDown={onKeyDown}
        onMouseLeave={() => setPointed(null)}
        className={cn(
          'flex h-16.5 items-end border-b border-line-strong',
          // Con muchas torres el hueco de 1 px se comería la fila.
          towers.length > 400 ? 'gap-0' : 'gap-px',
        )}
      >
        {towers.map((tower) => {
          const game = byId.get(tower.id);
          if (!game) return null;
          const live = game.isLive;
          return (
            <button
              key={tower.id}
              type="button"
              data-skyline-tower={tower.id}
              tabIndex={tower.id === stopId ? 0 : -1}
              aria-label={`${wordsOf(game)}. Show it in the grid`}
              onClick={() => onJump(game.id)}
              onFocus={() => {
                setStop(tower.id);
                setPointed(tower.id);
              }}
              onBlur={() => setPointed(null)}
              onMouseEnter={() => setPointed(tower.id)}
              style={{ '--c': STATUS_TONE[tower.status] } as React.CSSProperties}
              className={cn(
                'group/tower relative flex h-full max-w-6 min-w-0 flex-1 items-end rounded-t-[1px] p-0',
                // Una torre mide uno o dos píxeles: el anillo va por fuera y la torre se enciende.
                'outline-hidden focus-visible:z-1 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-phosphor focus-visible:outline-solid',
              )}
            >
              <span
                aria-hidden
                className={cn(
                  'block w-full rounded-t-[1px] transition-opacity duration-150 motion-reduce:transition-none',
                  live
                    ? 'bg-live shadow-[0_0_12px_var(--color-live)]'
                    : 'bg-(--c) opacity-85 group-hover/tower:opacity-100 group-focus-visible/tower:bg-phosphor group-focus-visible/tower:opacity-100',
                )}
                style={{ height: towerHeight(tower.hours, maxHours, TALLEST) }}
              />
            </button>
          );
        })}
      </div>
      <p className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-micro text-dust">
        <span id={captionId}>
          <b className="font-semibold text-bone">
            {whole
              ? 'Your whole library, one tower per game.'
              : `${games.length === 1 ? 'This game' : `These ${games.length} games`}, one tower per game.`}
          </b>{' '}
          Height is hours played, colour is status, grouped by status.
        </span>
        <span data-skyline-pointed className="ml-auto text-right">
          {pointedGame ? wordsOf(pointedGame) : 'Press a tower to jump to its game'}
        </span>
      </p>
    </div>
  );
};
