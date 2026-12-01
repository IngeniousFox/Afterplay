import { cn } from '@/lib/utils';
import type { UpcomingRelease } from '../../../../../shared/upcoming';
import { GameCover } from '../../GameCover';
import type { Ownership } from './upcomingView';

// Una portada de Upcoming: la carátula SOBRE EL FONDO (sin caja), con sus
// marcas, y debajo lo que toque en cada vista. Pulsarla la abre en el panel de
// la derecha. El tamaño lo pone quien la usa: en el calendario, por interés
// (`upcomingTier`); en las rejillas, la celda.

export const UpcomingCover = ({
  release,
  selected,
  dimmed,
  ownership,
  forYou,
  saga,
  port = false,
  className,
  small = false,
  onSelect,
  children,
}: {
  release: UpcomingRelease;
  selected: boolean;
  /** «For you» encendido y este no es para ti. */
  dimmed: boolean;
  ownership: Ownership;
  forYou: boolean;
  saga: boolean;
  port?: boolean;
  className?: string;
  /** La portada pequeña: título a 13 px. */
  small?: boolean;
  onSelect: () => void;
  children?: React.ReactNode;
}): React.JSX.Element => (
  <button
    type="button"
    aria-pressed={selected}
    data-upcoming-release={release.id}
    onClick={onSelect}
    className={cn(
      'group/cover flex min-w-0 flex-col items-stretch rounded-sm text-left',
      'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-4 focus-visible:outline-phosphor',
      'transition-opacity duration-200 motion-reduce:transition-none',
      dimmed && 'opacity-30 hover:opacity-80 focus-visible:opacity-100',
      className,
    )}
  >
    <span
      className={cn(
        'relative block aspect-3/4 overflow-hidden rounded-sm border bg-raised',
        'transition-[translate,border-color,box-shadow] duration-150 ease-out motion-reduce:transition-none',
        'group-hover/cover:-translate-y-0.75 motion-reduce:group-hover/cover:translate-y-0',
        selected
          ? 'border-phosphor shadow-[0_0_0_1px_var(--color-phosphor)]'
          : 'border-line-strong group-hover/cover:border-bone',
      )}
    >
      <GameCover url={release.coverUrl} className="h-full w-full" iconSize={small ? 18 : 24} />
      <CoverBadges ownership={ownership} forYou={forYou} saga={saga} />
      {port ? (
        <Badge className="top-auto bottom-1.5 text-dust">Port</Badge>
      ) : release.hasDemo ? (
        <Badge className="top-auto bottom-1.5 border-tube text-tube">Demo</Badge>
      ) : null}
    </span>
    <span
      className={cn(
        'mt-1.75 block leading-tight font-semibold text-bone',
        small ? 'text-small' : 'text-body',
      )}
    >
      {release.title}
    </span>
    {children}
  </button>
);

const CoverBadges = ({
  ownership,
  forYou,
  saga,
}: {
  ownership: Ownership;
  forYou: boolean;
  saga: boolean;
}): React.JSX.Element | null => {
  if (ownership === 'plan')
    return <Badge className="border-phosphor bg-phosphor text-ink">In your Plan</Badge>;
  if (ownership === 'library')
    return <Badge className="border-bone bg-bone text-ink">In your library</Badge>;
  if (saga) return <Badge className="border-phosphor text-phosphor">Your saga</Badge>;
  if (forYou) return <Badge className="border-phosphor text-phosphor">For you</Badge>;
  return null;
};

const Badge = ({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}): React.JSX.Element => (
  <span
    className={cn(
      'absolute top-1.5 left-1.5 rounded-full border border-line-strong bg-cabinet/90 px-1.75 py-px text-micro leading-4 font-bold whitespace-nowrap',
      className,
    )}
  >
    {children}
  </span>
);

/** La línea de plataformas en cian. */
export const PlatformLine = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <span className="mt-0.5 block text-micro font-bold text-tube">{children}</span>
);

/** Una línea secundaria en gris. */
export const MetaLine = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <span className="mt-0.5 block text-micro text-dust tabular-nums">{children}</span>
);
