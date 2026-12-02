import { Power, Timer } from 'lucide-react';
import { tvQuitConfirmText } from '../../../shared/quitPrompt';
import { TV_MODAL_SWALLOW, useTvButtons } from './tvInput';
import { TvFocusLayer } from './focus';
import { TvButton } from './tvUi';

// «Quit Afterplay» del menú Start, confirmado (TV-H16). En TV se pregunta
// SIEMPRE: la entrada vive pegada a «Exit Big Picture», a una pulsación de
// distancia, y un mando no tiene Deshacer. Con un juego cronometrándose en
// este PC la pregunta además dice cuál y qué se pierde (shared/quitPrompt:
// las mismas frases que el diálogo nativo de la bandeja). «Keep Afterplay
// open» lleva el foco de salida: el A distraído no cierra nada. B también lo
// es (registrada en la pila de botones del layout).
export const TvQuitConfirm = ({
  timedTitles,
  onKeep,
  onQuit,
}: {
  timedTitles: readonly string[];
  onKeep: () => void;
  onQuit: () => void;
}): React.JSX.Element => {
  useTvButtons({ ...TV_MODAL_SWALLOW, b: onKeep });
  const { title, detail } = tvQuitConfirmText(timedTitles);

  return (
    <TvFocusLayer>
      <div className="absolute inset-0 z-30 flex items-center justify-center">
        <div
          className="absolute inset-0 animate-[fade-in_220ms_var(--ease-out)_both] bg-scrim"
          onClick={onKeep}
        />
        <div
          role="alertdialog"
          aria-labelledby="tv-quit-title"
          data-tv-quit-confirm
          className="relative flex w-[40em] max-w-[90vw] animate-dialog-in flex-col gap-[1em] rounded-md border border-line-strong bg-overlay px-[1.8em] py-[1.7em] shadow-modal"
        >
          <div className="flex items-center gap-[0.5em] text-[1.05em] text-dust">
            {detail ? <Timer className="size-[1em]" /> : <Power className="size-[1em]" />}
            Quit Afterplay
          </div>
          <div
            id="tv-quit-title"
            className="font-display text-[1.9em] leading-tight font-bold text-bone"
          >
            {title}
          </div>
          {detail && <p className="text-[1.08em] leading-snug text-bone">{detail}</p>}
          <div className="mt-[0.4em] flex flex-wrap items-center justify-end gap-[0.8em]">
            <TvButton
              label="Keep Afterplay open"
              variant="primary"
              autoFocus
              silent
              onSelect={onKeep}
            />
            <TvButton label="Quit Afterplay" variant="danger" onSelect={onQuit} />
          </div>
        </div>
      </div>
    </TvFocusLayer>
  );
};
