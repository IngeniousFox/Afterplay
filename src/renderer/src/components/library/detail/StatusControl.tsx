import { ChevronDown } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { GameDetail } from '../../../../../shared/types';
import { getGameStatusMeta } from '../../../lib/gameStatus';
import { useDayNow } from '../../../hooks/useDayNow';
import { StatusIcon } from '../../StatusIcon';
import { focusRing } from '../../shell/controls';
import { Popover, PopoverContent, PopoverTrigger } from '../../ui/popover';
import { StatusCard } from './StatusCard';
import { statusSince } from './statusSince';

// EL CONTROL DE ESTADO DE LA FICHA: el estado en su color y desde cuándo
// («Playing, since 22 Oct», «Beaten, on 24 Nov»). Pulsarlo abre AHÍ MISMO el
// formulario de cambio (StatusCard bare: elegir, nota, Save / Cancel). El mismo
// control en la cabecera y en el panel «This playthrough» del Overview.

export const StatusControl = ({
  game,
  size = 'header',
  className,
}: {
  game: GameDetail;
  /** En la cabecera (un botón más de la fila) o a todo el ancho en el panel. */
  size?: 'header' | 'panel';
  className?: string;
}): React.JSX.Element => {
  const [open, setOpen] = useState(false);
  // «Playing since 1 Dec»: el día cambia con la ficha abierta (REL-H1).
  const now = useDayNow('calendar');
  const status = getGameStatusMeta(game.currentState);
  const since = statusSince(game, now);
  const said = since ? `${status.label}, ${since}` : status.label;
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        data-status-control={size}
        aria-label={`${said}. Change status`}
        className={cn(
          'inline-flex flex-none items-center gap-2 rounded-sm border bg-raised/60 font-semibold whitespace-nowrap',
          'transition-[background-color,border-color] duration-150 ease-out hover:bg-raised-hover',
          size === 'header' ? 'h-9 px-3 text-body' : 'h-9 w-full px-3 text-body',
          focusRing,
          className,
        )}
        style={{ borderColor: `${status.color}80`, color: status.color }}
      >
        <StatusIcon meta={status} size={14} />
        <span>{status.label}</span>
        {/* En el panel, la fila «Started» de debajo ya dice desde cuándo. */}
        {since && size === 'header' && (
          <span className="text-small font-normal text-dust">{since}</span>
        )}
        <ChevronDown aria-hidden size={14} className="ml-auto flex-none text-dust" />
      </PopoverTrigger>
      <PopoverContent
        align={size === 'header' ? 'end' : 'start'}
        className="w-[300px] p-3"
        aria-label="Change status"
      >
        <StatusCard
          game={game}
          bare
          onSaved={() => setOpen(false)}
          onCancel={() => setOpen(false)}
        />
      </PopoverContent>
    </Popover>
  );
};
