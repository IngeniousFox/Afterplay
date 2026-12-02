import type { LucideIcon } from 'lucide-react';
import { ChevronLeft } from 'lucide-react';
import { useId, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import type { GameDetail } from '../../../../../shared/types';
import { useGames, usePlannedGames } from '../../../hooks/games';
import { useImageSrc } from '../../../hooks/useImageSrc';
import { useIsClamped } from '../../../hooks/useIsClamped';
import { backTargetFor, type GameSection } from '../../../lib/backLink';
import { useCrtReveal } from '../../fx/crt';
import { focusRing } from '../../shell/controls';
import { useShell } from '../../shell/shellContext';
import { Tabs, tabId, tabPanelId, type TabItem } from '../../ui/tabs';
import { Tip } from '../../ui/tip';
import { GameBoxArt } from './elevation/GameBoxArt';
import { GAME_TITLE_MAX } from '../../../../../shared/gameTitle';
import { NightStars, nightSkyClass } from './elevation/NightSky';

// LA CABECERA DE LA FICHA (de un juego de la biblioteca y de uno del Plan): una
// línea en todas las pestañas, pegada arriba al bajar. Caja pequeña, título,
// una línea callada de qué es y, a la derecha, las acciones de cada ficha, un
// separador y las utilidades de icono. Debajo, las pestañas, pegadas también.
// La pestaña `nightTab` (Overview) va sobre la noche.

type HeaderSlots = {
  // Lo de la derecha antes del separador (estado, Play, Add to library…).
  actions: React.ReactNode;
  // Utilidades de icono (carátula, carpeta, refrescar, borrar).
  utilities: React.ReactNode;
  // La línea callada bajo el título (avisos incluidos).
  meta: React.ReactNode;
  // Pastilla en vivo ("Playing on Living room PC 0:42:10") junto a los botones.
  live?: React.ReactNode;
};

type DetailLayoutProps<K extends string> = HeaderSlots & {
  game: GameDetail;
  // La sección del juego: a dónde vuelve el enlace de volver cuando no se
  // sabe de dónde se vino (Library o Plan).
  section: GameSection;
  tabs: TabItem<K>[];
  tab: K;
  onTabChange: (key: K) => void;
  // La pestaña que va sobre la noche (Overview).
  nightTab: K;
  // Avisos a todo el ancho entre la cabecera y la pestaña.
  notices?: React.ReactNode;
  children: React.ReactNode;
  // Diálogos y modales: fuera del scroller para no heredar su contexto.
  overlays?: React.ReactNode;
};

/** La página, a lo ancho: hasta 2400 px. */
const WIDTH_CLASS = 'max-w-[2400px]';

export const DetailLayout = <K extends string>({
  game,
  section,
  tabs,
  tab,
  onTabChange,
  nightTab,
  notices,
  children,
  overlays,
  ...slots
}: DetailLayoutProps<K>): React.JSX.Element => {
  const scrollerRef = useRef<HTMLDivElement>(null);
  const night = tab === nightTab;
  // Lo que mide la cabecera pegada (banda y pestañas): las columnas que se
  // quedan a la vista bajo ella lo leen en `--detail-sticky`.
  const [stickyHeight, setStickyHeight] = useState(0);
  const stickyObserver = useRef<ResizeObserver | null>(null);
  const stickyRef = (node: HTMLDivElement | null): void => {
    stickyObserver.current?.disconnect();
    stickyObserver.current = null;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) =>
      setStickyHeight(Math.round(entry.borderBoxSize[0]?.blockSize ?? node.offsetHeight)),
    );
    observer.observe(node);
    stickyObserver.current = observer;
  };
  const heroSrc = useImageSrc(game.heroUrl, 'heroes');

  // Cambiar de pestaña vuelve arriba: cada una es su propia página.
  const handleTabChange = (key: K): void => {
    onTabChange(key);
    scrollerRef.current?.scrollTo({ top: 0 });
  };

  // El panel de la pestaña "se enciende" al cambiar: solo brillo y opacidad
  // (variante screen, sin geometría), para que nada mida cajas a medio
  // escalar. Remonta por key, así que el hook arranca solo.
  const panelRef = useCrtReveal<HTMLDivElement>('screen', tab);

  return (
    <div
      ref={scrollerRef}
      className={cn(
        // Sin anclar el scroll: las cifras que cuentan y las carátulas que
        // llegan no deben mover la página.
        'h-full overflow-y-auto [overflow-anchor:none]',
        night && cn('relative isolate', nightSkyClass),
      )}
      style={{ '--detail-sticky': `${stickyHeight}px` } as React.CSSProperties}
    >
      {night && <NightStars className="-z-10" />}
      <div ref={stickyRef} className="sticky top-0 z-30">
        <LineBand game={game} section={section} heroSrc={heroSrc} {...slots} />
        <div className="border-b border-line bg-cabinet/95 backdrop-blur-sm">
          <div className={cn('mx-auto px-6', WIDTH_CLASS)}>
            <Tabs
              items={tabs}
              value={tab}
              onChange={handleTabChange}
              label="Game sections"
              idPrefix="game-detail"
              className="-mx-4.5"
              sliding
            />
          </div>
        </div>
      </div>
      {notices}

      <div
        key={`${game.id}-${tab}`}
        ref={panelRef}
        role="tabpanel"
        id={tabPanelId('game-detail', tab)}
        aria-labelledby={tabId('game-detail', tab)}
        className={cn('relative mx-auto px-6 pt-4 pb-28', WIDTH_CLASS)}
      >
        {children}
      </div>

      {overlays}
    </div>
  );
};

// El fondo de la banda: el arte del juego (o, sin él, los anillos de fósforo)
// con la protección de Fósforo encima. Quieto.
const HeaderArt = ({ heroSrc }: { heroSrc: string | null }): React.JSX.Element => (
  <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
    {heroSrc ? (
      <img
        src={heroSrc}
        alt=""
        className="absolute inset-0 h-full w-full object-cover object-[50%_30%] opacity-45"
      />
    ) : (
      <div className="absolute inset-0 bg-panel">
        <div className="absolute inset-0 bg-[repeating-radial-gradient(circle_at_50%_48%,rgb(255_179_71/0.16)_0_1px,transparent_1px_9px)] [mask-image:radial-gradient(closest-side_at_50%_48%,black,transparent)]" />
      </div>
    )}
    <div className="absolute inset-0 bg-(image:--scan) opacity-60" />
    <div className="absolute inset-0 bg-(image:--protect-side)" />
    <div className="absolute inset-0 bg-[linear-gradient(0deg,var(--color-cabinet)_0%,rgb(16_20_22/0.82)_60%,rgb(16_20_22/0.7)_100%)]" />
  </div>
);

// LA CABECERA DE UNA LÍNEA: caja pequeña, título, una línea callada de qué es
// y, a la derecha, las acciones, un separador y las utilidades.
// EL ENLACE DE VOLVER (lib/backLink.ts): dice a dónde vuelve —«Library»,
// «Plan», «Sessions», «Home»…— y vuelve por el historial, para que la pantalla
// de antes recupere sus filtros y su scroll. Abierta la página directamente,
// lleva a la lista natural del juego.
const BackLink = ({
  game,
  section,
}: {
  game: GameDetail;
  section: GameSection;
}): React.JSX.Element => {
  const navigate = useNavigate();
  const { cameFrom } = useShell();
  const { data: games = [] } = useGames();
  const { data: planned = [] } = usePlannedGames();
  const target = backTargetFor(
    cameFrom,
    { section, gameId: String(game.id) },
    (id) => [...games, ...planned].find((other) => String(other.id) === id)?.title ?? null,
  );
  return (
    <button
      type="button"
      data-detail-back
      aria-label={`Back to ${target.label}`}
      onClick={() =>
        target.kind === 'history'
          ? void navigate(-1)
          : void navigate(target.to, { viewTransition: true })
      }
      className={cn(
        // min-h y no h: el título de otro juego puede ocupar varias líneas y
        // el botón crece con él en vez de desbordar su banda (BIB-H19).
        'group/back -ml-2 flex min-h-9 max-w-[22ch] flex-none items-center gap-1 rounded-sm py-1 pr-2.5 pl-1 text-body font-semibold text-dust',
        'transition-colors duration-150 hover:bg-bone/6 hover:text-bone motion-reduce:transition-none',
        focusRing,
      )}
    >
      <ChevronLeft
        aria-hidden
        size={18}
        className="flex-none transition-transform duration-150 group-hover/back:-translate-x-0.5 motion-reduce:transition-none"
      />
      <span className="min-w-0 [overflow-wrap:anywhere] text-left leading-tight">
        {target.label}
      </span>
    </button>
  );
};

// El tamaño del título baja a escalones con su largo y con su palabra más
// larga, como el de la caja de delante en Home (HandsBay): un título de 150
// caracteres cabe entero en tres o cuatro líneas sin empujar la fila de
// acciones fuera de la pantalla.
const headerTitleSize = (title: string): 'normal' | 'long' | 'veryLong' => {
  const longestWord = Math.max(0, ...title.split(/\s+/).map((word) => word.length));
  if (title.length > 90 || longestWord > 22) return 'veryLong';
  if (title.length > 45 || longestWord > 16) return 'long';
  return 'normal';
};

/** Un título de más del tope de Edit game (guardado antes de que lo hubiera). */
const titleOverlong = (title: string): boolean => title.length > GAME_TITLE_MAX;

const HEADER_TITLE_SIZE = {
  normal: 'text-[clamp(28px,2.3vw,38px)]',
  long: 'text-[clamp(24px,1.9vw,32px)]',
  veryLong: 'text-[clamp(20px,1.5vw,26px)]',
} as const;

/**
 * El título de la ficha. Parte en los espacios (una palabra solo se corta si no
 * cabe sola en una línea) y se enseñan tres renglones como mucho, con «…» (P2-H8:
 * uno de 300 letras eran diez renglones que bajaban la ficha entera). Si se
 * corta, «Full title» lo abre aquí mismo y «Shorter title» lo recoge; el campo
 * Title de Edit también lo tiene entero. DAT-H2: uno guardado antes del tope
 * (miles de letras) dice además por qué y dónde arreglarlo.
 */
const HeaderTitle = ({ title }: { title: string }): React.JSX.Element => {
  const [open, setOpen] = useState(false);
  const [ref, clamped] = useIsClamped<HTMLHeadingElement>();
  const id = useId();
  return (
    <>
      <h1
        ref={ref}
        id={id}
        data-title-size={headerTitleSize(title)}
        data-detail-title={open ? 'open' : 'clamped'}
        className={cn(
          'm-0 font-display leading-[1.02] font-extrabold tracking-[0.3px] text-pretty wrap-break-word text-bone',
          HEADER_TITLE_SIZE[headerTitleSize(title)],
          !open && 'line-clamp-3',
        )}
      >
        {title}
      </h1>
      {(clamped || open) && (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((value) => !value)}
          className={cn(
            'mt-1 min-h-7 cursor-pointer rounded-xs text-small font-semibold text-dust underline underline-offset-3 hover:text-bone',
            focusRing,
          )}
        >
          {open ? 'Shorter title' : 'Full title'}
        </button>
      )}
    </>
  );
};

const LineBand = ({
  game,
  section,
  heroSrc,
  actions,
  utilities,
  meta,
  live,
}: HeaderSlots & {
  game: GameDetail;
  section: GameSection;
  heroSrc: string | null;
}): React.JSX.Element => (
  <div
    data-detail-header="line"
    className="relative overflow-hidden border-b border-line bg-cabinet"
  >
    <HeaderArt heroSrc={heroSrc} />
    <div
      className={cn(
        'relative mx-auto flex flex-wrap items-center gap-x-5 gap-y-2.5 px-6 py-3',
        WIDTH_CLASS,
      )}
    >
      <div className="flex min-w-0 flex-[1_1_300px] items-center gap-4">
        <div className="flex flex-none items-center gap-3">
          <BackLink game={game} section={section} />
          <span aria-hidden className="h-7 w-px bg-line-strong" />
        </div>
        <GameBoxArt
          coverUrl={game.coverUrl}
          title={game.title}
          printed={false}
          className="w-[42px] -rotate-[3deg]"
        />
        <div className="min-w-0">
          <HeaderTitle key={game.id} title={game.title} />
          {titleOverlong(game.title) && (
            <p data-title-overlong className="m-0 mt-1 text-small text-dust">
              This title is longer than {GAME_TITLE_MAX} characters, so only its start shows here.
              Shorten it in Edit.
            </p>
          )}
          <div
            data-detail-meta
            className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-small text-dust"
          >
            {meta}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        {live}
        {actions}
        <span aria-hidden className="mx-1 h-7 w-px bg-line-strong" />
        <div className="flex items-center gap-2">{utilities}</div>
      </div>
    </div>
  </div>
);

// Separador vertical de la línea de metadatos ("RPG | PC | 2025").
export const MetaSeparator = (): React.JSX.Element => (
  <span aria-hidden className="h-3.5 w-px flex-none bg-line-strong" />
);

// Botón de utilidad de la cabecera: icono de 34 px sobre cristal oscuro, con
// aria-label y el tooltip de la app (`title` si dice algo más que `label`,
// como por qué está deshabilitado). Deshabilitado, el botón no recibe el
// ratón: el disparador es un span que lo envuelve y sí lo recibe, para no
// perder la explicación (siempre el span: sin remontar el botón al cambiar).
// `danger` tiñe de Live al pasar el ratón.
export const HeaderUtilityButton = ({
  icon: Icon,
  label,
  onClick,
  disabled,
  danger,
  spinning,
  title,
  className,
  style,
}: {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
  spinning?: boolean;
  title?: string;
  className?: string;
  style?: React.CSSProperties;
}): React.JSX.Element => {
  const button = (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      style={style}
      className={cn(
        'flex size-8.5 flex-none items-center justify-center rounded-sm border border-line-strong bg-cabinet/70 text-bone backdrop-blur-sm',
        'transition-[background-color,border-color,color,transform,scale] duration-150 ease-out active:scale-[.97] motion-reduce:active:scale-100',
        'disabled:pointer-events-none disabled:opacity-40 disabled:active:scale-100',
        danger
          ? 'enabled:hover:border-live/60 enabled:hover:bg-live/14 enabled:hover:text-live'
          : 'enabled:hover:border-line-hover enabled:hover:bg-raised-hover',
        focusRing,
        className,
      )}
    >
      <Icon
        size={16}
        className={spinning ? 'animate-spin motion-reduce:animate-none' : undefined}
      />
    </button>
  );
  return (
    <Tip label={title ?? label}>
      <span className={cn('flex flex-none', disabled && 'cursor-not-allowed')}>{button}</span>
    </Tip>
  );
};

// "RPG, Turn-based | PC | 2025": la línea bajo el título de un juego del Plan.
export const DetailMeta = ({ game }: { game: GameDetail }): React.JSX.Element => {
  const parts = [
    game.genres?.length ? game.genres.join(', ') : null,
    game.officialPlatforms?.length ? game.officialPlatforms.join(', ') : null,
    game.releaseYear ? String(game.releaseYear) : null,
  ].filter((part): part is string => part !== null);
  return (
    <>
      {parts.map((part, index) => (
        <span key={part} className="contents">
          {index > 0 && <MetaSeparator />}
          <span className="[overflow-wrap:anywhere]">{part}</span>
        </span>
      ))}
    </>
  );
};
