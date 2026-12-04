import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTalkSettings } from '../../hooks/settings';
import { isRefusal, useLatestCallForGame, useRemoveCall } from '../../hooks/talk';
import { buttonSize, ghostButtonClass, primaryButtonClass } from '../shell/controls';
import { longDay } from './words';

// HABLAR DE UN JUEGO DESDE SU CAJA O SU FICHA (fase 3, maqueta «Entry»): si el
// compañero ya dijo algo de él, la frase con su fecha, a la luz de su farolillo; y «Talk about
// this game», que abre Talk con ese juego (no manda nada: el primer mensaje
// lo escribe la persona). Solo con Talk encendido.

export const TalkGameEntry = ({
  gameId,
  onLeave,
  className,
}: {
  gameId: string;
  /** Antes de ir a Talk (cerrar la caja). */
  onLeave?: () => void;
  className?: string;
}): React.JSX.Element | null => {
  const { data: settings } = useTalkSettings();
  const enabled = settings?.enabled === true;
  const { data } = useLatestCallForGame(gameId, enabled);
  const navigate = useNavigate();
  const remove = useRemoveCall();
  // El pronóstico al que se le preguntó «¿lo borro?» (al cambiar de pronóstico, la pregunta se va).
  const [asking, setAsking] = useState<string | null>(null);
  if (!enabled) return null;
  const call = data && !isRefusal(data) ? data : null;
  const failed = remove.isError || (remove.data !== undefined && remove.data !== true);
  return (
    <div data-talk-entry className={cn('flex flex-col gap-3.5', className)}>
      {call && (
        <div className="flex flex-col gap-1.5 rounded-[10px] border border-[rgb(255_190_110/0.22)] bg-[linear-gradient(180deg,rgb(255_190_110/0.08),rgb(8_12_22/0.5))] px-4 py-3.5">
          <p className="m-0 text-micro text-dust">What it told you, {longDay(call.madeAt)}</p>
          <p className="m-0 text-[17px] leading-[23px] text-bone italic">{call.statement}</p>
          <p className="m-0 text-small text-dust">
            {call.resolution === 'open'
              ? call.notPlayedSince
                ? `Not played since ${longDay(call.madeAt)}.`
                : 'It will check this against what you play.'
              : call.resolution === 'right'
                ? `It was right${call.resolutionText ? `: ${call.resolutionText}` : '.'}`
                : `It was wrong${call.resolutionText ? `: ${call.resolutionText}` : '.'}`}
          </p>
          {asking === call.id ? (
            <div
              role="group"
              aria-label="Remove this prediction?"
              className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-small text-bone"
            >
              <span>Remove this prediction? It won&apos;t count as right or wrong anymore.</span>
              <button
                type="button"
                data-call-remove-confirm
                className={cn(ghostButtonClass, buttonSize.sm, 'text-bone')}
                disabled={remove.isPending}
                onClick={() => remove.mutate(call.id, { onSuccess: () => setAsking(null) })}
              >
                Remove
              </button>
              <button
                type="button"
                className={cn(ghostButtonClass, buttonSize.sm)}
                onClick={() => setAsking(null)}
              >
                Keep
              </button>
            </div>
          ) : (
            <button
              type="button"
              data-call-remove
              className={cn(ghostButtonClass, buttonSize.sm, 'mt-1 gap-1.5 self-start')}
              onClick={() => setAsking(call.id)}
            >
              <Trash2 size={13} aria-hidden />
              Remove this prediction
            </button>
          )}
          {failed && (
            <p role="alert" className="m-0 text-small font-semibold text-[#ff8f89]">
              That didn&apos;t save. Try again.
            </p>
          )}
        </div>
      )}
      <button
        type="button"
        onClick={() => {
          onLeave?.();
          void navigate(`/talk?game=${encodeURIComponent(gameId)}`);
        }}
        className={cn(primaryButtonClass, buttonSize.md, 'h-11 self-start')}
      >
        Talk about this game
      </button>
    </div>
  );
};

export default TalkGameEntry;
