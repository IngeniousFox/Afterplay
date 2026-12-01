import { Tooltip as TooltipPrimitive } from '@base-ui/react/tooltip';
import { Flame, Hourglass, Medal, Sparkles, Undo2, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Moment } from '../../../../../shared/memory/moments';
import { humanizeSpan } from '../../../lib/dateMath';
import { focusRing } from '../../shell/controls';

// LO QUE COMPARTEN LAS PIEZAS DEL EDIFICIO y no es un componente: los
// materiales, las columnas, el tooltip de las luces, las flechas entre pisos,
// el botón pequeño y cómo se dice lo especial de una sesión.

/** Los materiales del edificio, como variables en su raíz. */
export const towerVars = {
  '--wall': '#1e282e',
  '--wall-hi': '#27333a',
  '--wall-lo': '#172024',
  '--slab': '#232e34',
  '--ledge': '#36444d',
  '--glass': '#070b0f',
  '--mast': '#3a474e',
} as React.CSSProperties;

/** Las columnas del edificio: la fecha, el cristal y el total del día. */
export const towerGridClass =
  'grid grid-cols-[var(--lw)_minmax(0,1fr)_var(--rw)] [--lw:var(--tower-lw,62px)] [--rw:var(--tower-rw,96px)] min-[1700px]:[--lw:var(--tower-lw,70px)] min-[1700px]:[--rw:var(--tower-rw,110px)]';

export type LightTipPayload = { title: string; detail: string };

/** Un solo tooltip para todas las luces (cada luz es un disparador con su texto). */
export const lightTipHandle = TooltipPrimitive.createHandle<LightTipPayload>();

// ── Ir de piso en piso con el teclado ───────────────────────────────────────

/**
 * Las flechas dentro de un edificio: arriba y abajo cambian de piso (y lo
 * eligen), derecha entra en sus luces y las recorre, izquierda vuelve atrás;
 * desde una luz, arriba, abajo o Escape vuelven a su piso.
 */
export const onTowerKeyDown = (event: React.KeyboardEvent<HTMLElement>): void => {
  const target = event.target as HTMLElement;
  const container = event.currentTarget;
  const row = target.closest<HTMLElement>('[data-floor]');
  if (!row) return;
  const floorButton = row.querySelector<HTMLButtonElement>('[data-floor-button]');
  const lights = [...row.querySelectorAll<HTMLElement>('[data-hand],[data-light]')];
  const isFloor = target.hasAttribute('data-floor-button');
  const move = (element: HTMLElement | null | undefined): void => {
    if (!element) return;
    event.preventDefault();
    element.focus();
  };
  if (isFloor && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
    const all = [...container.querySelectorAll<HTMLButtonElement>('[data-floor-button]')];
    const next =
      all[all.indexOf(target as HTMLButtonElement) + (event.key === 'ArrowDown' ? 1 : -1)];
    if (next) {
      move(next);
      next.click();
      next.scrollIntoView({ block: 'nearest' });
    }
    return;
  }
  if (isFloor && event.key === 'ArrowRight') {
    move(lights[0]);
    return;
  }
  if (!isFloor) {
    const index = lights.indexOf(target);
    if (event.key === 'ArrowRight') move(lights[index + 1]);
    else if (event.key === 'ArrowLeft') move(index > 0 ? lights[index - 1] : floorButton);
    // Escape ya lo lleva al piso `escapeToFloor`, antes que el tooltip.
    else if (event.key === 'ArrowUp' || event.key === 'ArrowDown' || event.key === 'Escape') {
      move(floorButton);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      floorButton?.click();
    }
  }
};

// Escape desde una luz vuelve a su piso a la PRIMERA (SES-H5). El tooltip de
// la luz se cierra con la misma tecla y se la quedaba antes de que llegara al
// onKeyDown del edificio, así que hacían falta dos. Este oyente va en la
// ventana y en captura, el primero de todos (como useCloseOnEscape), y no
// corta la tecla: el tooltip se cierra igual, y además el foco vuelve al piso.
const escapeToFloor = (event: KeyboardEvent): void => {
  if (event.key !== 'Escape' || event.isComposing) return;
  const active = document.activeElement;
  if (!(active instanceof HTMLElement)) return;
  if (!active.matches('[data-floor] [data-light], [data-floor] [data-hand]')) return;
  active
    .closest<HTMLElement>('[data-floor]')
    ?.querySelector<HTMLButtonElement>('[data-floor-button]')
    ?.focus();
};
if (typeof window !== 'undefined') window.addEventListener('keydown', escapeToFloor, true);

export const miniButtonClass = cn(
  'inline-flex h-9 flex-none cursor-pointer items-center gap-1.5 rounded-sm border border-line-strong bg-[rgb(12_16_18/0.6)] px-3 text-[13px] font-medium whitespace-nowrap text-bone',
  'transition-[border-color,color] duration-150 hover:border-phosphor',
  focusRing,
);

/** Lo que tuvo de especial una sesión, en una frase corta. */
export const momentWords = (moment: Moment): string => {
  switch (moment.type) {
    case 'first_session':
      return 'Its first session';
    case 'return':
      return `Back after ${humanizeSpan(moment.awayDays)}`;
    case 'longest_session':
      return 'Its longest session yet';
    case 'hours_milestone':
      return `Crossed ${moment.hours} h in all`;
    case 'sessions_milestone':
      return `Session number ${moment.count}`;
  }
};

/** Lo especial de una sesión, con su icono y su color (las de SessionRow de siempre). */
export const momentBadge = (
  moment: Moment,
): { Icon: LucideIcon; className: string; label: string } => {
  switch (moment.type) {
    case 'first_session':
      return {
        Icon: Sparkles,
        className: 'border-st-beaten/35 bg-st-beaten/8 text-st-beaten',
        label: 'First session',
      };
    case 'return':
      return {
        Icon: Undo2,
        className: 'border-tube/35 bg-tube/8 text-tube',
        label: `Back after ${humanizeSpan(moment.awayDays)}`,
      };
    case 'longest_session':
      return {
        Icon: Flame,
        className: 'border-phosphor/40 bg-phosphor-tint text-phosphor',
        label: 'Longest session yet',
      };
    case 'hours_milestone':
      return {
        Icon: Hourglass,
        className: 'border-phosphor/40 bg-phosphor-tint text-phosphor',
        label: `Crossed ${moment.hours}h total`,
      };
    case 'sessions_milestone':
      return {
        Icon: Medal,
        className: 'border-st-resting/35 bg-st-resting/8 text-st-resting',
        label: `Session #${moment.count}`,
      };
  }
};
