import { Route, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { cn } from '../../../lib/utils';
import { journeyGameHref } from './format';

// J6, seguir a un juego: `?follow=<id>` (no `?game=`, que Stats ya usa para la ficha de estadísticas de un juego) deja en el Journey solo los meses de
// ese juego. El chip lo quita; la ficha enlaza aquí con «See in Journey».

export const GameFilterChip = ({
  title,
  months,
  onClear,
}: {
  title: string;
  months: number;
  onClear: () => void;
}): React.JSX.Element => (
  <div className="mb-6 flex flex-wrap items-center gap-3">
    <span className="inline-flex items-center gap-2 rounded-sm border border-phosphor/50 bg-phosphor-tint py-1 pr-1 pl-3 text-small text-bone">
      <Route aria-hidden size={14} className="text-phosphor" />
      Following <strong className="font-semibold">{title}</strong>
      <button
        type="button"
        aria-label={`Stop following ${title}`}
        onClick={onClear}
        className="ml-1 inline-flex size-6 items-center justify-center rounded-sm text-dust transition-colors duration-150 hover:bg-raised hover:text-bone outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor"
      >
        <X aria-hidden size={14} />
      </button>
    </span>
    <span className="text-small text-dust">
      {months === 1 ? '1 month with this game' : `${months} months with this game`}
    </span>
  </div>
);

// Una línea en la ficha del juego.
export const SeeInJourneyLink = ({
  gameId,
  className,
}: {
  gameId: string;
  className?: string;
}): React.JSX.Element => {
  const navigate = useNavigate();
  return (
    <button
      type="button"
      onClick={() => navigate(journeyGameHref(gameId))}
      className={cn(
        'inline-flex items-center gap-1.5 self-start text-small font-semibold text-dust transition-colors duration-150 hover:text-phosphor',
        'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor',
        className,
      )}
    >
      <Route aria-hidden size={14} />
      See in Journey
    </button>
  );
};
