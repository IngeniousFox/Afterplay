import { Check } from 'lucide-react';
import { useId } from 'react';
import { cn } from '@/lib/utils';
import { UPCOMING_PLATFORMS, type UpcomingPlatform } from '../../../../../shared/upcoming';
import { Tip } from '../../ui/tip';
import { platformLabel } from './upcomingView';

// Los filtros de Upcoming: una chip por plataforma (todas encendidas de serie;
// la última no se deja apagar) y dos interruptores, «For you» y «Hide ports».

// Tres estados que no se confunden (20-plan-plataformas): ENCENDIDA lleva la
// marca ✓, relleno claro y borde de hueso; el RATÓN sobre una apagada solo
// aclara su texto y su borde (sin relleno ni marca); el FOCO del teclado es el
// aro de fósforo de toda la app, por fuera de la chip.
const chipClass = (on: boolean, toggle: boolean): string =>
  cn(
    'inline-flex h-8 items-center gap-1.25 rounded-full border px-3.25 text-small font-semibold whitespace-nowrap transition-[background-color,border-color,color] duration-150 motion-reduce:transition-none',
    'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor',
    'disabled:cursor-not-allowed',
    on
      ? toggle
        ? 'border-phosphor bg-phosphor text-ink hover:bg-phosphor-hi focus-visible:shadow-[inset_0_0_0_2px_var(--color-ink)]'
        : 'border-bone bg-bone/14 text-bone hover:bg-bone/18'
      : 'border-line-strong text-dust hover:border-line-hover hover:text-bone/80',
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
  const lastPlatformId = useId();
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
          <button
            key={platform}
            type="button"
            aria-pressed={on}
            aria-disabled={last || undefined}
            aria-describedby={last ? lastPlatformId : undefined}
            onClick={() => toggle(platform)}
            className={chipClass(on, false)}
          >
            {on && <Check aria-hidden size={13} strokeWidth={2.75} className="-ml-0.5 flex-none" />}
            {platformLabel(platform)}
          </button>
        );
      })}
      {/* El porqué de que la última no se apague, a la vista y no solo al
          pasar el ratón (PLN-H5: el tooltip no llegaba a salir nunca). */}
      {platforms.length === 1 && (
        <span id={lastPlatformId} className="text-micro text-dust">
          At least one platform stays on
        </span>
      )}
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
