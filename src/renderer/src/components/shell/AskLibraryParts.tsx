import { AlertTriangle, ArrowRight, Sparkles, X, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { AskLibraryErrorKind } from '../../../../shared/askLibrary';
import type { QueryChip } from '../../lib/askLibrary';
import { ScanBeam, ScanLines } from '../fx/Backdrop';
import { Glitch } from '../fx/Glitch';
import { GlowText } from '../fx/GlowText';
import { Tip } from '../ui/tip';
import { buttonSize, focusRing, kbdClass, secondaryButtonClass, textLinkClass } from './controls';

// Las piezas de «Ask your library» dentro de la paleta de Ctrl K: la fila que
// lanza la pregunta, la espera (barrido de fósforo), el error y la cabecera de
// resultados con el filtro interpretado en chips quitables.

// La fila «Ask your library: "…"». Es una opción más del listbox: se elige
// con Enter (o Tab desde el campo) y con clic.
export const AskRow = ({
  id,
  index,
  text,
  active,
  onHover,
  onChoose,
}: {
  id: string;
  index: number;
  text: string;
  active: boolean;
  onHover: () => void;
  onChoose: () => void;
}): React.JSX.Element => (
  <div
    id={id}
    data-index={index}
    role="option"
    aria-selected={active}
    onMouseMove={active ? undefined : onHover}
    onClick={onChoose}
    className={cn(
      'relative flex min-h-12 cursor-pointer items-center gap-3 rounded-sm px-3 py-1.5',
      active &&
        'bg-phosphor-tint before:absolute before:inset-y-1.5 before:left-0 before:w-0.5 before:rounded-full before:bg-phosphor',
    )}
  >
    <span className="flex h-10 w-7.5 flex-none items-center justify-center rounded-xs bg-raised">
      <Sparkles aria-hidden size={15} className="text-phosphor" />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block text-body font-semibold text-bone">
        Ask your library: <span className="text-phosphor">“{text}”</span>
      </span>
      <span className="mt-0.5 block text-micro text-dust">
        Filters your Library and Plan from a plain-words request
      </span>
    </span>
    <kbd className={cn(kbdClass, 'flex-none')}>{active ? 'Enter' : 'Tab'}</kbd>
  </div>
);

// La espera: un panel con scanlines y un haz que lo barre rápido, mientras el
// modelo traduce la frase. Con reduced motion el haz no se pinta y queda el
// texto quieto.
export const AskLoading = ({ text }: { text: string }): React.JSX.Element => (
  <div
    role="status"
    aria-live="polite"
    className="relative m-1.5 flex min-h-28 flex-col justify-center gap-1 overflow-hidden rounded-sm border border-line bg-inset px-4.5 py-5"
  >
    <ScanLines crawl />
    <ScanBeam every={1.4} />
    <span className="relative flex items-center gap-2 text-body font-semibold text-bone">
      <Sparkles aria-hidden size={15} className="flex-none text-phosphor" />
      <GlowText tone="phosphor" breathe className="text-phosphor">
        Reading your request…
      </GlowText>
    </span>
    <span className="relative text-small text-dust">“{text}”</span>
  </div>
);

const ERROR_COPY: Record<AskLibraryErrorKind, { title: string; hint: string }> = {
  'no-key': {
    title: 'Ask your library needs an Anthropic API key.',
    hint: 'Add one in Settings → Integrations. Title search keeps working.',
  },
  auth: {
    title: 'Anthropic rejected the API key.',
    hint: 'Check the key in Settings → Integrations.',
  },
  network: {
    title: 'Couldn’t reach Anthropic.',
    hint: 'Check your connection and press Enter to try again.',
  },
  timeout: {
    title: 'That took too long.',
    hint: 'Press Enter to try again, or shorten the request.',
  },
  'rate-limit': {
    title: 'Anthropic is busy right now.',
    hint: 'Wait a moment and press Enter to try again.',
  },
  refused: {
    title: 'That request couldn’t be turned into a filter.',
    hint: 'Try describing the games in other words.',
  },
  invalid: {
    title: 'The answer didn’t make sense as a filter.',
    hint: 'Press Enter to try again, or rephrase the request.',
  },
  'too-long': {
    title: 'That’s too long to ask — keep it under 300 characters.',
    hint: 'Shorten the request and press Enter again. Title search keeps working.',
  },
  rejected: {
    title: 'That request couldn’t be sent.',
    hint: 'Press Enter to try again, or rephrase the request.',
  },
};

export const AskError = ({
  error,
  onOpenSettings,
}: {
  error: AskLibraryErrorKind;
  onOpenSettings: () => void;
}): React.JSX.Element => (
  <div role="alert" className="px-5.5 py-5">
    <p className="flex items-center gap-2 text-body font-semibold text-bone">
      {/* Un golpe de glitch al llegar el error, una vez (fx/Glitch). */}
      <Glitch active className="flex-none">
        <AlertTriangle aria-hidden size={15} className="text-phosphor" />
      </Glitch>
      {ERROR_COPY[error].title}
    </p>
    <p className="mt-1 text-small text-dust">{ERROR_COPY[error].hint}</p>
    {(error === 'no-key' || error === 'auth') && (
      <button
        type="button"
        onClick={onOpenSettings}
        className={cn(secondaryButtonClass, buttonSize.md, 'mt-4')}
      >
        Open Integrations
        <ArrowRight aria-hidden size={15} />
      </button>
    )}
  </div>
);

// Sin clave: una pista en el estado vacío, nunca una fila que no hace nada.
export const AskKeyHint = ({
  onOpenSettings,
}: {
  onOpenSettings: () => void;
}): React.JSX.Element => (
  <KeyHint icon={Sparkles} onOpenSettings={onOpenSettings}>
    Ask in plain words with an Anthropic key —
  </KeyHint>
);

// Una clave que falta, dicha en una línea con su botón a Settings ›
// Integrations. La forma única de la paleta: la de Anthropic (preguntar) y la
// de IGDB (los juegos del catálogo).
export const KeyHint = ({
  icon: Icon,
  onOpenSettings,
  children,
}: {
  icon: LucideIcon;
  onOpenSettings: () => void;
  children: React.ReactNode;
}): React.JSX.Element => (
  <p className="mt-3 flex flex-wrap items-center gap-x-1.5 text-small text-dust">
    <Icon aria-hidden size={13} className="flex-none text-dust" />
    {children}
    <button type="button" onClick={onOpenSettings} className={textLinkClass}>
      Settings → Integrations
    </button>
  </p>
);

const chipClass = cn(
  'inline-flex h-7 items-center gap-1 rounded-full border border-phosphor/35 bg-phosphor-tint pr-1 pl-2.5 text-small font-semibold text-bone',
);

const chipRemoveClass = cn(
  'flex size-5 items-center justify-center rounded-full text-dust transition-[background-color,color,scale] duration-150 ease-out hover:bg-bone/10 hover:text-bone active:scale-[.96] motion-reduce:active:scale-100',
  focusRing,
);

// La cabecera de resultados: lo que se entendió (chips), lo que no se pudo
// expresar, el recuento y los botones para llevarlo a su pantalla.
export const AskResultsHeader = ({
  text,
  chips,
  note,
  libraryCount,
  planCount,
  onRemoveChip,
  onOpenLibrary,
  onOpenPlan,
}: {
  text: string;
  chips: QueryChip[];
  note: string | null;
  libraryCount: number;
  planCount: number;
  onRemoveChip: (chip: QueryChip) => void;
  onOpenLibrary: (() => void) | null;
  onOpenPlan: (() => void) | null;
}): React.JSX.Element => {
  const total = libraryCount + planCount;
  return (
    <div className="flex flex-none flex-col gap-2.5 border-b border-line px-4.5 py-3.5">
      <div className="flex items-center gap-2 text-micro font-semibold text-dust">
        <Sparkles aria-hidden size={13} className="flex-none text-phosphor" />
        <span className="min-w-0">
          Filters from “<span className="text-bone">{text}</span>”
        </span>
      </div>
      {chips.length > 0 ? (
        <ul aria-label="Interpreted filters" className="flex flex-wrap gap-1.5">
          {chips.map((chip) => (
            <li key={chip.id} className={chipClass}>
              {chip.label}
              <Tip label={`Remove ${chip.label}`}>
                <button
                  type="button"
                  onClick={() => onRemoveChip(chip)}
                  aria-label={`Remove ${chip.label}`}
                  className={chipRemoveClass}
                >
                  <X aria-hidden size={12} />
                </button>
              </Tip>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-small text-dust">No filters left: showing everything.</p>
      )}
      {note && (
        <p className="flex items-start gap-1.5 text-small text-dust">
          <AlertTriangle aria-hidden size={13} className="mt-0.5 flex-none text-phosphor" />
          <span>Not filtered: {note}</span>
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <p className="text-small text-dust" aria-live="polite">
          <span className="font-semibold text-bone tabular-nums">{total}</span>{' '}
          {total === 1 ? 'game' : 'games'}
          {libraryCount > 0 && planCount > 0 ? (
            <>
              {' '}
              · <span className="tabular-nums">{libraryCount}</span> in Library ·{' '}
              <span className="tabular-nums">{planCount}</span> in Plan
            </>
          ) : libraryCount > 0 ? (
            ' in Library'
          ) : planCount > 0 ? (
            ' in Plan'
          ) : null}
        </p>
        {(onOpenLibrary || onOpenPlan) && (
          <div className="flex flex-wrap gap-2">
            {onOpenLibrary && (
              <button
                type="button"
                onClick={onOpenLibrary}
                className={cn(secondaryButtonClass, buttonSize.sm)}
              >
                Open in Library
                <ArrowRight aria-hidden size={13} />
              </button>
            )}
            {onOpenPlan && (
              <button
                type="button"
                onClick={onOpenPlan}
                className={cn(secondaryButtonClass, buttonSize.sm)}
              >
                Open in Plan
                <ArrowRight aria-hidden size={13} />
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
