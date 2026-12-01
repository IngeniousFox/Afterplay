import { cn } from '@/lib/utils';
import { UPCOMING_PLATFORMS, type UpcomingPlatform } from '../../../../../shared/upcoming';
import { Tip } from '../../ui/tip';
import { platformLabel } from './upcomingView';

// Los filtros de Upcoming: una chip por plataforma (todas encendidas de serie;
// la última no se deja apagar) y dos interruptores, «For you» y «Hide ports».

const chipClass = (on: boolean, toggle: boolean): string =>
  cn(
    'h-8 rounded-full border px-3.25 text-small font-semibold whitespace-nowrap transition-[background-color,border-color,color] duration-150',
    'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
    'disabled:cursor-not-allowed',
    on
      ? toggle
        ? 'border-phosphor bg-phosphor text-ink hover:bg-phosphor-hi'
        : 'border-bone bg-raised text-bone hover:bg-raised-hover'
      : 'border-line-strong text-dust hover:border-line-hover hover:text-bone',
  );

export const UpcomingFilters = ({
  platforms,
  onPlatforms,
  forYou,
  onForYou,
  showForYou,
  hidePorts,
  onHidePorts,
}: {
  platforms: readonly UpcomingPlatform[];
  onPlatforms: (next: UpcomingPlatform[]) => void;
  forYou: boolean;
  onForYou: (next: boolean) => void;
  /** Sin muestra para la huella de etiquetas, «For you» no se ofrece. */
  showForYou: boolean;
  hidePorts: boolean;
  onHidePorts: (next: boolean) => void;
}): React.JSX.Element => {
  const toggle = (platform: UpcomingPlatform): void => {
    const on = platforms.includes(platform);
    if (on && platforms.length === 1) return;
    onPlatforms(
      on
        ? platforms.filter((p) => p !== platform)
        : UPCOMING_PLATFORMS.filter((p) => p === platform || platforms.includes(p)),
    );
  };
  return (
    <div role="group" aria-label="Filters" className="flex flex-wrap items-center gap-2">
      {UPCOMING_PLATFORMS.map((platform) => {
        const on = platforms.includes(platform);
        const last = on && platforms.length === 1;
        return (
          <Tip key={platform} label={last ? 'At least one platform stays on' : undefined}>
            <button
              type="button"
              aria-pressed={on}
              aria-disabled={last || undefined}
              onClick={() => toggle(platform)}
              className={chipClass(on, false)}
            >
              {platformLabel(platform)}
            </button>
          </Tip>
        );
      })}
      <span aria-hidden className="w-3" />
      {showForYou && (
        <Tip label="Fade what shares none of the tags that weigh most in your hours">
          <button
            type="button"
            aria-pressed={forYou}
            onClick={() => onForYou(!forYou)}
            className={chipClass(forYou, true)}
          >
            For you
          </button>
        </Tip>
      )}
      <button
        type="button"
        aria-pressed={hidePorts}
        onClick={() => onHidePorts(!hidePorts)}
        className={chipClass(hidePorts, true)}
      >
        Hide ports
      </button>
    </div>
  );
};
