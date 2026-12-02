import { cn } from '@/lib/utils';
import { finishedTotal, type HomeDistance } from '../../lib/homeDistance';
import type { ShelfYear } from '../../../../shared/domain/home/shelf';
import { focusRing } from '../shell/controls';

// EL MANDO DE «STEP BACK»: tres paradas siempre a la vista y siempre en el
// mismo sitio, arriba a la derecha de Home (sobre el cielo de la ventana en la
// escena, sobre la cabecera en el mueble). Esta noche, el mueble en sus baldas
// con el total y el mueble en torres. Botones con `aria-pressed`: el de las
// baldas conserva `data-step-back` y su nombre con el total y el año de
// inicio. Escape vuelve una parada (lo escucha Home).
//
// Sin partidas terminadas no se muestra (Home lo enseña igual si llegaste al
// mueble desde Ctrl K, para poder volver).

const stopClass = cn(
  'rounded-[3px] border border-transparent px-2.5 py-1.75 text-[13px] leading-none font-semibold whitespace-nowrap text-bone',
  'transition-[background-color,color,border-color] duration-150 motion-reduce:transition-none',
  'hover:bg-bone/6 hover:text-phosphor',
  'aria-pressed:border-phosphor/50 aria-pressed:bg-phosphor/13 aria-pressed:text-phosphor',
  focusRing,
);

export const StepDial = ({
  distance,
  years,
  onGo,
  ref,
}: {
  distance: HomeDistance;
  years: readonly ShelfYear[];
  onGo: (next: HomeDistance) => void;
  ref?: React.Ref<HTMLDivElement>;
}): React.JSX.Element => {
  const total = finishedTotal(years);
  const first = years[0]?.year;
  const stop = (
    to: HomeDistance,
  ): Pick<React.ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'aria-pressed' | 'onClick'> & {
    'data-stop': HomeDistance;
  } => ({
    type: 'button',
    'aria-pressed': distance === to,
    'data-stop': to,
    onClick: () => onGo(to),
  });
  return (
    <div
      ref={ref}
      role="group"
      aria-labelledby="step-dial-label"
      data-step-dial
      className={cn(
        'flex max-w-full flex-wrap items-center justify-end gap-x-1.5 gap-y-1 rounded-[5px] border border-line-strong py-1.25 pr-1.5 pl-2.75',
        'bg-[rgb(10_13_15/0.82)] shadow-[0_6px_18px_rgb(0_0_0/0.45)]',
      )}
    >
      <span
        id="step-dial-label"
        className="mr-1 text-[13px] leading-none font-medium whitespace-nowrap text-dust"
      >
        Step back
      </span>
      <button {...stop('tonight')} className={stopClass}>
        Tonight
      </button>
      <button
        {...stop('shelves')}
        data-step-back
        // La cifra son CAJAS (una por partida terminada, como las baldas del
        // mueble), no juegos: un juego acabado dos veces son dos cajas. Así lo
        // dice, para no contradecir a Stats, que cuenta juegos.
        aria-label={`On the shelves · all ${total} finished playthroughs${first ? ` since ${first}` : ''}`}
        className={stopClass}
      >
        On the shelves · all {total}
      </button>
      <button {...stop('towers')} className={stopClass}>
        In towers
      </button>
      {/* La pista de Escape, como en la maqueta. Esta noche no hay parada
          más cerca: se calla, pero guarda su sitio para que los botones no
          se muevan bajo el puntero. */}
      <kbd
        aria-hidden
        className={cn(
          'ml-0.5 rounded-[3px] border border-line-strong px-1.25 py-[3px] font-sans text-[11.5px] leading-none font-medium text-dust',
          distance === 'tonight' && 'invisible',
        )}
      >
        Esc
      </kbd>
    </div>
  );
};
