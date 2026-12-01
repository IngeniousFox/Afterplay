import { formatDayMonthYear, formatMonthYear } from '../../../../../shared/format';
import { useQuery } from '@tanstack/react-query';
import { cn } from '@/lib/utils';
import { formatHours } from '../../../../../shared/format';
import type { TalkCatalogCard } from '../../../../../shared/companion';
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '../../ui/dialog';
import { buttonSize, primaryButtonClass, secondaryButtonClass } from '../../shell/controls';
import type { OutsideGame } from '../sand';
import { SandCover } from './SandCover';

// LA FICHA CORTA DE UN JUEGO DE FUERA, sin salir de la charla: lo que dice el
// catálogo (el mismo IGDB del alta) y lo que tarda la gente (HowLongToBeat),
// con «Add to Plan» a la vista. Se pide al abrirla (lo pulsa la persona); sin
// claves o sin red, lo dice en una línea.

const releaseText = (card: TalkCatalogCard): string | null => {
  if (!card.release) return card.year === null ? null : String(card.year);
  const date = new Date(card.release.date);
  if (card.release.precision === 'year') return String(date.getUTCFullYear());
  // La fecha de la casa (shared/format.ts), leída en UTC como la guarda IGDB.
  const day = new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  if (card.release.precision === 'month') return formatMonthYear(day);
  return formatDayMonthYear(day);
};

const Fact = ({ label, value }: { label: string; value: string }): React.JSX.Element => (
  <div className="flex min-w-0 flex-col">
    <dt className="text-small text-dust">{label}</dt>
    <dd className="m-0 text-body text-bone [overflow-wrap:anywhere]">{value}</dd>
  </div>
);

const SheetBody = ({ card }: { card: TalkCatalogCard }): React.JSX.Element => {
  const released = releaseText(card);
  const ttb = card.timeToBeat;
  const times = ttb
    ? [
        ttb.main ? `${formatHours(ttb.main)} main story` : null,
        ttb.mainPlusExtras ? `${formatHours(ttb.mainPlusExtras)} with extras` : null,
        ttb.completionist ? `${formatHours(ttb.completionist)} for everything` : null,
      ].filter((part): part is string => part !== null)
    : [];
  const scores = [
    card.criticScore === null ? null : `Critics ${card.criticScore}/100`,
    card.userScore === null ? null : `Players ${card.userScore}/100`,
  ].filter((part): part is string => part !== null);
  return (
    <div className="flex flex-col gap-4">
      <dl className="m-0 grid grid-cols-2 gap-x-5 gap-y-3">
        {released && <Fact label="Released" value={released} />}
        {card.developer && <Fact label="Made by" value={card.developer} />}
        {times.length > 0 && <Fact label="How long people take" value={times.join(' · ')} />}
        {scores.length > 0 && <Fact label="Scores" value={scores.join(' · ')} />}
        {card.platforms.length > 0 && (
          <Fact label="Platforms" value={card.platforms.slice(0, 6).join(', ')} />
        )}
        {card.series.length > 0 && (
          <Fact label="Series" value={card.series.map((series) => series.name).join(', ')} />
        )}
      </dl>
      {card.summary && (
        <p data-catalog-summary className="m-0 text-[15px] leading-[23px] text-bone/90">
          {card.summary}
        </p>
      )}
      {card.similar.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="m-0 text-small text-dust">Similar, says the catalogue</p>
          <p className="m-0 text-body text-bone">
            {card.similar.map((game) => game.title).join(' · ')}
          </p>
        </div>
      )}
      <p className="m-0 text-micro text-dust">From IGDB and HowLongToBeat.</p>
    </div>
  );
};

export const CatalogSheet = ({
  game,
  onClose,
  onAddToPlan,
}: {
  /** El juego abierto (null: cerrada). */
  game: OutsideGame | null;
  onClose: () => void;
  onAddToPlan: (game: OutsideGame) => void;
}): React.JSX.Element => {
  const igdbId = game?.igdbId ?? null;
  const { data, isPending, isError } = useQuery({
    queryKey: ['talk', 'catalogGame', igdbId],
    queryFn: () => window.api.talk.catalogGame(igdbId as number),
    enabled: igdbId !== null,
    staleTime: 5 * 60 * 1000,
  });
  const card = data && data !== 'unavailable' ? data : null;
  return (
    <Dialog open={game !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        data-catalog-sheet={igdbId ?? undefined}
        className="max-h-[min(720px,calc(100%-4rem))] overflow-y-auto p-6 sm:max-w-[640px]"
      >
        {game && (
          <div className="flex flex-col gap-5">
            <div className="grid grid-cols-[88px_minmax(0,1fr)] items-start gap-5 pr-8">
              <SandCover
                coverUrl={card?.coverUrl ?? game.coverUrl}
                title={game.title}
                outside
                className="w-[88px] rotate-0"
              />
              <div className="flex min-w-0 flex-col gap-1">
                <DialogTitle className="text-[28px] leading-[30px] [overflow-wrap:anywhere]">
                  {card?.title ?? game.title}
                </DialogTitle>
                <DialogDescription>
                  {[card?.year ?? game.year, (card?.genres ?? game.genres).slice(0, 3).join(', ')]
                    .filter(Boolean)
                    .join(' · ') || 'Not in your library or your Plan.'}
                </DialogDescription>
                <p className="m-0 text-small text-dust">Not in your library or your Plan.</p>
              </div>
            </div>
            {card ? (
              <SheetBody card={card} />
            ) : (
              <p data-catalog-state className="m-0 text-body text-dust">
                {isPending
                  ? 'Looking it up in the catalogue…'
                  : data === 'unavailable' || isError
                    ? "The catalogue isn't available on this PC right now (no catalogue keys, or no connection)."
                    : 'The catalogue has nothing more on this game.'}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2 border-t border-line pt-4">
              <DialogClose className={cn(secondaryButtonClass, buttonSize.md)}>Close</DialogClose>
              <button
                type="button"
                data-catalog-add
                onClick={() => onAddToPlan(game)}
                className={cn(primaryButtonClass, buttonSize.md)}
              >
                Add to Plan
              </button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
};
