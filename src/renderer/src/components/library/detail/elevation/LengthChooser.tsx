import { Hourglass, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { GameId } from '../../../../../../shared/entityIds';
import { useRefreshGameHltb } from '../../../../hooks/hltb';
import { focusRing, secondaryButtonClass } from '../../../shell/controls';
import { Tip } from '../../../ui/tip';
import type { LengthChoice } from './lengths';
import type { LengthKey } from './sentences';
import { roundH } from './words';

// LAS TRES DURACIONES, COMO BOTONES BAJO LA CALLE: eligen de cuál habla la
// página (su línea va sólida y la segunda frase del titular la sigue). Al lado,
// el refresco pequeño de HowLongToBeat. Sin ninguna duración, en su lugar, la
// acción de volver a buscarlas que tenía la tarjeta «How long to beat».

const useHltbRefresh = (gameId: GameId, found: boolean): { run: () => void; pending: boolean } => {
  const refresh = useRefreshGameHltb();
  return {
    pending: refresh.isPending,
    run: () =>
      refresh.mutate(gameId, {
        onSuccess: (times) => {
          if (times)
            toast.success(
              found ? 'Times updated from HowLongToBeat.' : 'Times found on HowLongToBeat.',
            );
          else
            toast.info(
              found
                ? 'HowLongToBeat has no confident match — times kept as they were.'
                : 'HowLongToBeat still has no confident match for this game.',
            );
        },
        onError: () => toast.error('Could not reach HowLongToBeat.'),
      }),
  };
};

export const LengthChooser = ({
  gameId,
  lengths,
  chosen,
  onChoose,
  subOf,
  emptyText,
}: {
  gameId: GameId;
  lengths: readonly LengthChoice[];
  chosen: LengthKey | null;
  onChoose: (key: LengthKey) => void;
  /** La línea pequeña de cada botón («passed 11 Nov», «5h 7m to go»). */
  subOf: (length: LengthChoice) => string;
  /** Sin duraciones, por qué (si no es la falta de coincidencia de siempre). */
  emptyText?: string;
}): React.JSX.Element => {
  const refresh = useHltbRefresh(gameId, lengths.length > 0);

  if (lengths.length === 0)
    return (
      <div
        data-lengths="none"
        className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-sm border border-dashed border-line-strong px-3.5 py-2.5"
      >
        <Hourglass aria-hidden size={15} className="flex-none text-dust" />
        <span className="min-w-0 flex-1 text-small text-dust">
          <b className="block font-semibold text-bone">How long to beat</b>
          {emptyText ?? 'No confident match yet, so the building has no lines.'}
        </span>
        <button
          type="button"
          onClick={refresh.run}
          disabled={refresh.pending}
          aria-label="Fetch times from HowLongToBeat"
          className={cn(secondaryButtonClass, 'h-9 px-3 text-small')}
        >
          <RefreshCw
            aria-hidden
            size={13}
            className={refresh.pending ? 'animate-spin motion-reduce:animate-none' : undefined}
          />
          Look it up again
        </button>
      </div>
    );

  return (
    <div className="flex items-stretch gap-1.5">
      <div
        role="group"
        aria-label="Which length the page talks about"
        className="grid min-w-0 flex-1 gap-1.5"
        style={{ gridTemplateColumns: `repeat(${lengths.length}, minmax(0, 1fr))` }}
      >
        {lengths.map((length) => {
          const on = length.key === chosen;
          return (
            <button
              key={length.key}
              type="button"
              data-length={length.key}
              aria-pressed={on}
              onClick={() => onChoose(length.key)}
              className={cn(
                'flex min-w-0 flex-col items-start rounded-sm border px-2.5 pt-1.5 pb-2 text-left text-micro leading-4 transition-colors duration-150',
                on
                  ? 'border-tube/65 bg-tube/[0.08] text-tube'
                  : 'border-line text-dust hover:border-line-strong hover:bg-bone/[0.03]',
                focusRing,
              )}
            >
              <b
                className={cn(
                  'font-display text-[20px] leading-[1.1] font-bold tabular-nums',
                  on ? 'text-tube' : 'text-bone',
                )}
              >
                {roundH(length.hours)}
              </b>
              <span className={cn('text-small', on ? 'text-tube' : 'text-bone')}>
                {length.label}
              </span>
              <span className="[overflow-wrap:anywhere]">{subOf(length)}</span>
            </button>
          );
        })}
      </div>
      <Tip label="Re-fetch times from HowLongToBeat">
        <button
          type="button"
          onClick={refresh.run}
          disabled={refresh.pending}
          aria-label="Refresh times"
          className={cn(
            'flex w-9 flex-none items-center justify-center rounded-sm border border-line text-dust transition-colors duration-150 hover:border-line-strong hover:text-bone disabled:cursor-default',
            focusRing,
          )}
        >
          <RefreshCw
            aria-hidden
            size={14}
            className={refresh.pending ? 'animate-spin motion-reduce:animate-none' : undefined}
          />
        </button>
      </Tip>
    </div>
  );
};
