import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { TalkShownGame } from '../../../../shared/companion';
import { focusRing, primaryButtonClass, secondaryButtonClass } from '../shell/controls';
import type { OutsideGame } from './sand';
import { SandCover } from './shore/SandCover';

// LOS JUEGOS QUE PONE DELANTE (`show_games`), dentro de la respuesta: fichas
// de juego en rejilla, una por juego, en su orden. Portada, título, año y
// géneros en una línea callada, las cifras que la app ya tiene de él (lo
// jugado, lo que dura, si va en Up next), la razón para ti y, abajo, dónde
// está y su acción SIEMPRE a la vista: «Open» (biblioteca o Plan) o «Add to
// Plan» (fuera). Pulsar la portada o el título de uno de fuera abre su ficha
// corta sin salir de la charla. Dónde está se mira AHORA (un juego añadido
// después deja de ofrecerse).

/** Una cifra de la ficha: su nombre y su valor, en una línea. */
export type ShownFigure = { label: string; value: string };

/** Dónde está hoy un juego puesto delante, con lo que hace falta para pintarlo. */
export type ShownPlace =
  | {
      where: 'library' | 'plan';
      href: string;
      coverUrl: string | null;
      /** Las cifras de la app sobre él (vacío si las listas aún no han llegado). */
      figures?: readonly ShownFigure[];
    }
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
      className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(min(100%,250px),1fr))] gap-2.5 p-0"
    >
      {games.map((game, index) => {
        const place = placeOf(game);
        const outside = place.where === 'outside' ? place.game : null;
        const canOpen = outside !== null && outside.igdbId !== null;
        const line = [game.year, game.genres.slice(0, 3).join(', ')].filter(Boolean).join(' · ');
        const figures = place.where === 'outside' ? [] : (place.figures ?? []);
        return (
          <li
            key={game.externalId ?? game.gameId ?? game.title}
            data-shown-game={place.where}
            className={cn(
              'grid grid-cols-[54px_minmax(0,1fr)] content-start gap-x-3 gap-y-2.5 rounded-[9px] border border-[#2e3f5e] bg-[rgb(9_15_26/0.66)] p-2.5',
              enter &&
                'transition-[opacity,translate] duration-300 ease-out starting:translate-y-2 starting:opacity-0 motion-reduce:transition-none motion-reduce:starting:translate-y-0',
            )}
            style={enter ? { transitionDelay: `${index * 60}ms` } : undefined}
          >
            {canOpen ? (
              <button
                type="button"
                tabIndex={-1}
                aria-hidden
                onClick={() => onOpenOutside(outside)}
                className="cursor-pointer self-start rounded-sm outline-hidden"
              >
                <SandCover
                  coverUrl={outside.coverUrl}
                  title={game.title}
                  outside
                  className="w-[54px] rotate-0"
                />
              </button>
            ) : (
              <SandCover
                coverUrl={
                  outside ? outside.coverUrl : place.where !== 'outside' ? place.coverUrl : null
                }
                title={game.title}
                outside={outside !== null}
                className="w-[54px] rotate-0 self-start"
              />
            )}
            <div className="flex min-w-0 flex-col gap-0.5">
              {canOpen ? (
                <button
                  type="button"
                  data-shown-open
                  onClick={() => onOpenOutside(outside)}
                  className={cn(
                    'self-start rounded-xs text-left font-display text-[20px] leading-[21px] font-bold text-bone underline decoration-bone/25 underline-offset-[3px] [overflow-wrap:anywhere] hover:decoration-bone/70',
                    focusRing,
                  )}
                >
                  {game.title}
                </button>
              ) : (
                <p className="m-0 font-display text-[20px] leading-[21px] font-bold text-bone [overflow-wrap:anywhere]">
                  {game.title}
                </p>
              )}
              {line && <p className="m-0 text-small text-dust">{line}</p>}
              {figures.length > 0 && (
                <dl
                  data-shown-figures
                  className="m-0 mt-1 grid grid-cols-[auto_minmax(0,1fr)] gap-x-2.5 gap-y-px text-small"
                >
                  {figures.map((figure) => (
                    <div key={figure.label} className="contents">
                      <dt className="text-dust">{figure.label}</dt>
                      <dd className="m-0 text-bone [overflow-wrap:anywhere]">{figure.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
            {game.why && (
              <p
                data-shown-why
                className="col-span-2 m-0 text-[15px] leading-[21px] text-bone/90 [overflow-wrap:anywhere]"
              >
                {game.why}
              </p>
            )}
            <div className="col-span-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 border-t border-[rgb(255_255_255/0.08)] pt-2">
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
