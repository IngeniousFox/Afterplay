import { Gamepad2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { JourneyEntrySummary } from '../../../../../shared/domain/journeyEntries';
import type { JourneyMonthGame } from '../../../../../shared/memory/journeyMonths';
import { useImageSrc } from '../../../hooks/useImageSrc';
import { formatHours } from '../../../lib/format';
import { getGameStatusMeta } from '../../../lib/gameStatus';
import { cn } from '../../../lib/utils';
import { nearestIndex, hoverDim } from '../kit/chartHoverMath';
import type { GameArt } from './useGameArt';

// El mosaico de portadas del mes (J2): cada juego ocupa un ancho
// proporcional a sus horas (o a sus eventos y logros, si el mes no tiene
// horas, que es lo normal antes de julio de 2026). Las teselas anchas
// enseñan el arte de fondo; las estrechas, la portada.

const MAX_TILES = 6;

const MosaicTile = ({
  index,
  game,
  art,
  share,
  entry,
  dimmed,
  faded,
  hovered,
  onOpen,
  onFocusTile,
  onBlurTile,
}: {
  index: number;
  game: JourneyMonthGame;
  art: GameArt | undefined;
  share: number;
  entry: JourneyEntrySummary | undefined;
  dimmed: boolean;
  /** Hay otra tesela señalada: esta se apaga. */
  faded: boolean;
  hovered: boolean;
  onOpen: () => void;
  onFocusTile?: (anchor: DOMRect) => void;
  onBlurTile?: () => void;
}): React.JSX.Element => {
  const wide = share >= 0.3;
  const coverSrc = useImageSrc(art?.coverUrl ?? entry?.coverUrl ?? null, 'covers');
  const heroSrc = useImageSrc(wide ? (art?.heroUrl ?? entry?.heroUrl ?? null) : null, 'heroes');
  const src = wide ? (heroSrc ?? coverSrc) : coverSrc;
  const status = entry?.state ? getGameStatusMeta(entry.state) : null;
  const title = art?.title ?? game.title;
  return (
    <button
      type="button"
      aria-label={`Open ${title}`}
      data-hover-mark={onFocusTile ? index : undefined}
      onClick={onOpen}
      onFocus={(event) => onFocusTile?.(event.currentTarget.getBoundingClientRect())}
      onBlur={() => onBlurTile?.()}
      style={{ flexGrow: Math.max(0.55, share * 10), flexBasis: 0 }}
      className={cn(
        'group/tile relative min-w-16 cursor-pointer overflow-hidden rounded-sm border bg-raised text-left',
        'transition-[border-color,box-shadow,opacity] duration-200 ease-out motion-reduce:transition-none',
        'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
        // El hover común de Stats: la tesela señalada en fósforo, sin moverse.
        hovered ? 'border-phosphor shadow-glow-bar' : 'border-line hover:border-line-strong',
        dimmed && 'opacity-40',
        faded && hoverDim,
      )}
    >
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <span className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 px-2 text-center">
          <Gamepad2 size={18} className="text-dust" />
        </span>
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-inset/90 via-inset/50 to-transparent px-2.5 pt-8 pb-2">
        {/* El título siempre: en las teselas estrechas, más pequeño y en
            varias líneas si hace falta (nunca cortado). */}
        <span
          className={cn(
            'block leading-tight font-semibold break-words text-bone drop-shadow-[0_1px_2px_rgba(3,6,7,.8)]',
            wide ? 'text-small' : 'text-micro',
          )}
        >
          {title}
        </span>
        {game.hours > 0 && (
          <span className="block text-micro font-semibold text-bone tabular-nums drop-shadow-[0_1px_2px_rgba(3,6,7,.8)]">
            {formatHours(game.hours)}
          </span>
        )}
      </span>
      {status && (
        <span
          aria-hidden
          className="absolute top-1.5 right-1.5 size-2.5 rounded-full border border-cabinet"
          style={{ background: status.color, boxShadow: `0 0 6px ${status.color}` }}
        />
      )}
    </button>
  );
};

export const MonthMosaic = ({
  games,
  entries,
  art,
  onOpenGame,
  focusGameId,
  height = 'h-44',
  onHoverEntry,
}: {
  games: JourneyMonthGame[];
  entries: JourneyEntrySummary[];
  art: ReadonlyMap<string, GameArt>;
  onOpenGame: (gameId: string) => void;
  focusGameId?: string | null;
  height?: string;
  onHoverEntry?: (entry: JourneyEntrySummary | null, anchor: DOMRect | null) => void;
}): React.JSX.Element | null => {
  // Los juegos de las entradas que no aparezcan en los hechos (un
  // playthrough sin horas ni eventos en el mes) también salen.
  const tiles = useMemo(() => {
    const list = [...games];
    for (const entry of entries) {
      if (!list.some((game) => game.gameId === entry.gameId)) {
        list.push({
          gameId: entry.gameId,
          title: entry.title,
          hours: entry.hours,
          weight: Math.max(1, entry.hours),
        });
      }
    }
    return list.slice(0, MAX_TILES);
  }, [games, entries]);
  const [hovered, setHovered] = useState<number | null>(null);
  if (tiles.length === 0) return null;
  const anyHours = tiles.some((tile) => tile.hours > 0);
  const weightOf = (tile: JourneyMonthGame): number => (anyHours ? tile.hours : tile.weight) || 0.5;
  const total = tiles.reduce((sum, tile) => sum + weightOf(tile), 0) || 1;
  const entryFor = (gameId: string): JourneyEntrySummary | undefined =>
    entries.find((entry) => entry.gameId === gameId);
  const show = (index: number | null, anchor: DOMRect | null): void => {
    setHovered(index);
    const entry = index !== null ? entryFor(tiles[index].gameId) : undefined;
    onHoverEntry?.(entry && anchor ? entry : null, entry ? anchor : null);
  };
  // El hover común de Stats: la tesela más cercana al puntero (los huecos
  // entre teselas no apagan la ficha), y solo las que tienen ficha que abrir.
  const pick = (event: React.MouseEvent<HTMLDivElement>): void => {
    if (!onHoverEntry) return;
    const marks = [...event.currentTarget.querySelectorAll<HTMLElement>('[data-hover-mark]')];
    const index = nearestIndex(
      marks.map((mark) => {
        const box = mark.getBoundingClientRect();
        return box.left + box.width / 2;
      }),
      event.clientX,
    );
    const mark = index !== null ? marks[index] : null;
    const tile = mark ? Number(mark.dataset.hoverMark) : null;
    if (tile === hovered) return;
    show(tile, mark?.getBoundingClientRect() ?? null);
  };
  return (
    <div
      className={cn('flex gap-1.5', height)}
      onMouseMove={pick}
      onMouseLeave={() => hovered !== null && show(null, null)}
    >
      {tiles.map((tile, index) => {
        const entry = entryFor(tile.gameId);
        const pointable = Boolean(onHoverEntry && entry);
        return (
          <MosaicTile
            key={tile.gameId}
            index={index}
            game={tile}
            art={art.get(tile.gameId)}
            share={tiles.length === 1 ? 1 : weightOf(tile) / total}
            entry={entry}
            dimmed={Boolean(focusGameId) && focusGameId !== tile.gameId}
            faded={hovered !== null && hovered !== index}
            hovered={hovered === index}
            onOpen={() => onOpenGame(tile.gameId)}
            onFocusTile={pointable ? (anchor) => show(index, anchor) : undefined}
            onBlurTile={pointable ? () => show(null, null) : undefined}
          />
        );
      })}
    </div>
  );
};
