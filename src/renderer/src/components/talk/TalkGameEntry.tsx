import { useNavigate } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useTalkSettings } from '../../hooks/settings';
import { isRefusal, useLatestCallForGame } from '../../hooks/talk';
import { buttonSize, primaryButtonClass } from '../shell/controls';
import { paperClass, tiltFor } from './paper';
import { longDay } from './words';

// HABLAR DE UN JUEGO DESDE SU CAJA O SU FICHA (fase 3, maqueta «Entry»): si el
// compañero ya dijo algo de él, la frase con su fecha en papel; y «Talk about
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
  if (!enabled) return null;
  const call = data && !isRefusal(data) ? data : null;
  return (
    <div data-talk-entry className={cn('flex flex-col gap-3.5', className)}>
      {call && (
        <div className={cn(paperClass, tiltFor(call.id), 'flex flex-col gap-1.5 px-4 py-3.5')}>
          <p className="m-0 text-micro text-[#5b4a2c]">What it told you, {longDay(call.madeAt)}</p>
          <p className="m-0 text-[17px] leading-[23px] italic">{call.statement}</p>
          <p className="m-0 text-small text-[#5b4a2c]">
            {call.resolution === 'open'
              ? call.notPlayedSince
                ? `Not played since ${longDay(call.madeAt)}.`
                : 'It will check this against what you play.'
              : call.resolution === 'right'
                ? `It was right${call.resolutionText ? `: ${call.resolutionText}` : '.'}`
                : `It was wrong${call.resolutionText ? `: ${call.resolutionText}` : '.'}`}
          </p>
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
