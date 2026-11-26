import { useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { Tip } from '../ui/tip';
import { focusRing } from '../shell/controls';
import { GameBox } from './GameBox';

// LO QUE MIRÓ, A LA VISTA (fase 4): las carátulas de los juegos que tocaron
// sus herramientas salen de la estantería una a una mientras trabaja (entran
// desde la izquierda, 70 ms una de otra) y se quedan, en fila, junto a la
// línea de «Looked at…»; cada una lleva a su juego. Seis como mucho, y luego
// «+3». Guardada, la misma fila, quieta.

export const LOOKED_MAX = 6;

export const LookedCovers = ({
  games,
  animate,
}: {
  games: readonly { id: string; title: string }[];
  /** En vivo: lo que llega entra; lo que ya estaba, no se mueve. */
  animate: boolean;
}): React.JSX.Element | null => {
  // Cuántas había ya pintadas: las nuevas entran escalonadas desde ahí.
  const [track, setTrack] = useState(() => {
    const start = animate ? 0 : games.length;
    return { count: start, base: start };
  });
  if (games.length !== track.count) setTrack({ count: games.length, base: track.count });
  const before = track.base;
  if (games.length === 0) return null;
  const shown = games.slice(0, LOOKED_MAX);
  const rest = games.length - shown.length;
  return (
    <ul
      data-looked-covers
      aria-label="Games it looked at"
      className="m-0 flex flex-none list-none items-end gap-1.5 p-0"
    >
      {shown.map((game, index) => (
        <li
          key={game.id}
          data-looked-game={game.id}
          style={
            animate && index >= before
              ? { transitionDelay: `${(index - before) * 70}ms` }
              : undefined
          }
          className={cn(
            animate &&
              'transition-[opacity,translate] duration-240 ease-out starting:-translate-x-5 starting:opacity-0 motion-reduce:transition-none',
          )}
        >
          <Tip label={game.title}>
            <Link
              to={`/games/${game.id}`}
              aria-label={game.title}
              className={cn(
                'block rounded-[2px] transition-[translate] duration-150 ease-out hover:-translate-y-0.5',
                focusRing,
              )}
            >
              <GameBox
                gameId={game.id}
                title={game.title}
                print="xs"
                className="w-9 shadow-[0_5px_8px_-3px_rgb(0_0_0/0.7)]"
              />
            </Link>
          </Tip>
        </li>
      ))}
      {rest > 0 && (
        <li
          style={
            animate && shown.length >= before
              ? { transitionDelay: `${(shown.length - before) * 70}ms` }
              : undefined
          }
          className={cn(
            'flex h-12 w-9 items-center justify-center rounded-[2px] border border-line-strong text-small font-semibold text-soft',
            animate &&
              'transition-opacity duration-240 ease-out starting:opacity-0 motion-reduce:transition-none',
          )}
        >
          +{rest}
        </li>
      )}
    </ul>
  );
};
