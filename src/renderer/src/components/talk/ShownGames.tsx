import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { TalkShownGame } from '../../../../shared/companion';
import { focusRing, primaryButtonClass, secondaryButtonClass } from '../shell/controls';
import type { OutsideGame } from './sand';
import { SandCover } from './shore/SandCover';

// LOS JUEGOS QUE PONE DELANTE (`show_games`), bajo una respuesta: una lista de
// tarjetas que se lee de arriba abajo, una por juego. Portada, título, año y
// géneros en una línea callada, la razón para ti y, a la derecha, dónde está
// y su acción SIEMPRE a la vista: «Open» (biblioteca o Plan) o «Add to Plan»
// (fuera). Pulsar la portada o el título de uno de fuera abre su ficha corta
// sin salir de la charla. Dónde está se mira AHORA (un juego añadido después
// deja de ofrecerse).

/** Dónde está hoy un juego puesto delante, con lo que hace falta para pintarlo. */
export type ShownPlace =
  | { where: 'library' | 'plan'; href: string; coverUrl: string | null }
  | { where: 'outside'; game: OutsideGame };

const WHERE_LABEL = {
  library: 'In your library',
  plan: 'On your Plan',
  outside: 'Not in Afterplay',
} as const;

const button = 'h-[30px] px-3 text-small';

export const ShownGames = ({
  games,
  placeOf,
  onAddToPlan,
  onOpenOutside,
  enter = false,
}: {
  games: readonly TalkShownGame[];
  placeOf: (game: TalkShownGame) => ShownPlace;
  onAddToPlan: (game: OutsideGame) => void;
  onOpenOutside: (game: OutsideGame) => void;
  /** En vivo: entran con un fundido corto. */
  enter?: boolean;
}): React.JSX.Element | null => {
  if (games.length === 0) return null;
  return (
    <ul
      data-shown-games
      aria-label="Games it put in front of you"
      className="m-0 flex list-none flex-col divide-y divide-line border-y border-line p-0"
    >
      {games.map((game) => {
        const place = placeOf(game);
        const outside = place.where === 'outside' ? place.game : null;
        const canOpen = outside !== null && outside.igdbId !== null;
        const line = [game.year, game.genres.slice(0, 3).join(', ')].filter(Boolean).join(' · ');
        return (
          <li
            key={game.externalId ?? game.gameId ?? game.title}
            data-shown-game={place.where}
            className={cn(
              'grid grid-cols-[52px_minmax(0,1fr)] items-center gap-x-4 gap-y-2 py-3 min-[640px]:grid-cols-[52px_minmax(0,1fr)_auto]',
              enter &&
                'transition-[opacity,translate] duration-300 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none motion-reduce:starting:translate-y-0',
            )}
          >
            {canOpen ? (
              <button
                type="button"
                tabIndex={-1}
                aria-hidden
                onClick={() => onOpenOutside(outside)}
                className="cursor-pointer rounded-sm outline-hidden"
              >
                <SandCover coverUrl={outside.coverUrl} title={game.title} outside />
              </button>
            ) : (
              <SandCover
                coverUrl={
                  outside ? outside.coverUrl : place.where !== 'outside' ? place.coverUrl : null
                }
                title={game.title}
                outside={outside !== null}
              />
            )}
            <div className="flex min-w-0 flex-col gap-0.5">
              {canOpen ? (
                <button
                  type="button"
                  data-shown-open
                  onClick={() => onOpenOutside(outside)}
                  className={cn(
                    'self-start rounded-xs text-left text-[16px] leading-[21px] font-semibold text-bone underline decoration-bone/25 underline-offset-[3px] [overflow-wrap:anywhere] hover:decoration-bone/70',
                    focusRing,
                  )}
                >
                  {game.title}
                </button>
              ) : (
                <p className="m-0 text-[16px] leading-[21px] font-semibold text-bone [overflow-wrap:anywhere]">
                  {game.title}
                </p>
              )}
              {line && <p className="m-0 text-small text-dust">{line}</p>}
              {game.why && (
                <p
                  data-shown-why
                  className="m-0 text-[15px] leading-[21px] text-bone/90 [overflow-wrap:anywhere]"
                >
                  {game.why}
                </p>
              )}
            </div>
            <div className="col-span-2 flex items-center gap-3 min-[640px]:col-span-1 min-[640px]:flex-col min-[640px]:items-end">
              <span data-shown-where className="text-small text-dust">
                {WHERE_LABEL[place.where]}
              </span>
              {outside ? (
                <button
                  type="button"
                  data-shown-add
                  onClick={() => onAddToPlan(outside)}
                  className={cn(primaryButtonClass, button)}
                >
                  Add to Plan
                </button>
              ) : (
                place.where !== 'outside' && (
                  <Link
                    to={place.href}
                    aria-label={`Open ${game.title}`}
                    className={cn(secondaryButtonClass, button)}
                  >
                    Open
                  </Link>
                )
              )}
            </div>
          </li>
        );
      })}
    </ul>
  );
};
