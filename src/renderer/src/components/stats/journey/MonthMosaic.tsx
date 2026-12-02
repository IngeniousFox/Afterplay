import { useEffect, useMemo, useRef, useState } from 'react';
import { InitialsPlate } from '../../InitialsPlate';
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
//
// STA-H1: un mes con más juegos de los que caben no se calla los demás. La
// fila enseña los primeros y una tesela «+N» dice cuántos faltan y los abre
// todos en una rejilla. Cuántos caben depende del ancho del mosaico (consulta
// de contenedor): con poco sitio, tres; con sitio, cinco; nunca una tesela tan
// estrecha que parta un título por la mitad de una palabra.

/** Teselas en la fila con sitio (`@min-[36rem]`) y sin él. */
const WIDE_TILES = 6;
const NARROW_TILES = 4;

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
  className,
}: {
  className?: string;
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
        // Ancho mínimo para que un título de una palabra larga quepa entero.
        'group/tile relative min-w-24 cursor-pointer overflow-hidden rounded-sm border bg-raised text-left',
        'transition-[border-color,box-shadow,opacity] duration-200 ease-out motion-reduce:transition-none',
        'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
        // El hover común de Stats: la tesela señalada en fósforo, sin moverse.
        hovered ? 'border-phosphor shadow-glow-bar' : 'border-line hover:border-line-strong',
        dimmed && 'opacity-40',
        faded && hoverDim,
        className,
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
        // V19-4: a game without a cover shows its initials (the shared
        // plate), as in Home, Library and TV — not a controller icon. Kept
        // clear of the title at the foot.
        <InitialsPlate
          title={title}
          className={cn('absolute inset-0 px-2 pb-10', wide ? 'text-[40px]' : 'text-[28px]')}
        />
      )}
      <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-inset/90 via-inset/50 to-transparent px-2.5 pt-8 pb-2">
        {/* El título siempre: en las teselas estrechas, más pequeño y en
            varias líneas si hace falta (nunca cortado). */}
        <span
          lang="en"
          className={cn(
            'block leading-tight font-semibold break-words hyphens-auto text-bone drop-shadow-[0_1px_2px_rgba(3,6,7,.8)]',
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
  // playthrough sin horas ni eventos en el mes) también salen, con 0 h EN EL
  // MES: las horas de la entrada son las de todo su playthrough, no las del mes
  // (P3-H1: una sesión abierta ponía «Elsewhere Live · 1h» en diciembre).
  const tiles = useMemo(() => {
    const list = [...games];
    for (const entry of entries) {
      if (!list.some((game) => game.gameId === entry.gameId)) {
        list.push({
          gameId: entry.gameId,
          title: entry.title,
          hours: 0,
          weight: 1,
        });
      }
    }
    return list;
  }, [games, entries]);
  const [hovered, setHovered] = useState<number | null>(null);
  const [expanded, setExpanded] = useState(false);
  // Al abrir los que faltaban, el foco pasa al primero de ellos (no se pierde
  // con el botón que desaparece).
  const focusIndex = useRef<number | null>(null);
  const gridRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!expanded || focusIndex.current === null) return;
    gridRef.current?.querySelectorAll<HTMLButtonElement>('button')[focusIndex.current]?.focus();
    focusIndex.current = null;
  }, [expanded]);
  if (tiles.length === 0) return null;
  // Con más juegos de los que caben, la última plaza de la fila es «+N».
  const wideShown = tiles.length > WIDE_TILES ? WIDE_TILES - 1 : tiles.length;
  const narrowShown = tiles.length > NARROW_TILES ? NARROW_TILES - 1 : tiles.length;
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
    // Solo las teselas que se ven (las que no caben en un mosaico estrecho no cuentan).
    const marks = [
      ...event.currentTarget.querySelectorAll<HTMLElement>('[data-hover-mark]'),
    ].filter((mark) => mark.getBoundingClientRect().width > 0);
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
  const tileFor = (
    tile: JourneyMonthGame,
    index: number,
    className?: string,
  ): React.JSX.Element => {
    const entry = entryFor(tile.gameId);
    const pointable = Boolean(onHoverEntry && entry);
    return (
      <MosaicTile
        key={tile.gameId}
        index={index}
        game={tile}
        art={art.get(tile.gameId)}
        share={expanded ? 0 : tiles.length === 1 ? 1 : weightOf(tile) / total}
        entry={entry}
        dimmed={Boolean(focusGameId) && focusGameId !== tile.gameId}
        faded={hovered !== null && hovered !== index}
        hovered={hovered === index}
        onOpen={() => onOpenGame(tile.gameId)}
        onFocusTile={pointable ? (anchor) => show(index, anchor) : undefined}
        onBlurTile={pointable ? () => show(null, null) : undefined}
        className={className}
      />
    );
  };
  const moreButton = (hidden: number, className: string): React.JSX.Element => (
    <button
      type="button"
      data-mosaic-more={hidden}
      aria-expanded={false}
      aria-label={`Show ${hidden} more ${hidden === 1 ? 'game' : 'games'} from this month`}
      onClick={() => {
        show(null, null);
        focusIndex.current = tiles.length - hidden;
        setExpanded(true);
      }}
      className={cn(
        'w-20 flex-none cursor-pointer flex-col items-center justify-center gap-1 rounded-sm border border-dashed border-line-strong bg-raised/60 text-center',
        'transition-[border-color,background-color] duration-200 hover:border-phosphor/60 hover:bg-raised motion-reduce:transition-none',
        'outline-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-phosphor',
        className,
      )}
    >
      <span className="font-display text-[26px] leading-none font-bold text-bone tabular-nums">
        +{hidden}
      </span>
      <span className="px-1 text-micro leading-tight text-dust">
        more {hidden === 1 ? 'game' : 'games'}
      </span>
    </button>
  );
  if (expanded) {
    // Todos, en una rejilla que se reparte por filas: ninguno se queda fuera.
    return (
      <div className="flex flex-col gap-2" data-mosaic-expanded>
        <div
          ref={gridRef}
          className="grid auto-rows-[10rem] grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-1.5"
          onMouseLeave={() => hovered !== null && show(null, null)}
        >
          {tiles.map((tile, index) => tileFor(tile, index))}
        </div>
        <button
          type="button"
          aria-expanded
          onClick={() => setExpanded(false)}
          className={cn(
            'self-start rounded-sm px-2 py-1 text-small font-semibold text-dust',
            'transition-colors duration-150 hover:bg-raised hover:text-bone motion-reduce:transition-none',
            'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor',
          )}
        >
          Show fewer
        </button>
      </div>
    );
  }
  return (
    <div className="@container">
      <div
        className={cn('flex gap-1.5', height)}
        onMouseMove={pick}
        onMouseLeave={() => hovered !== null && show(null, null)}
      >
        {tiles.map((tile, index) => {
          if (index >= wideShown) return null;
          // Las que solo caben con sitio se esconden en un mosaico estrecho.
          return tileFor(
            tile,
            index,
            index >= narrowShown ? 'hidden @min-[36rem]:block' : undefined,
          );
        })}
        {tiles.length > narrowShown &&
          moreButton(tiles.length - narrowShown, 'flex @min-[36rem]:hidden')}
        {tiles.length > wideShown &&
          moreButton(tiles.length - wideShown, 'hidden @min-[36rem]:flex')}
      </div>
    </div>
  );
};
