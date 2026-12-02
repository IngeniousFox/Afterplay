import { RefreshCw, Sparkles, Square } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  useMemoriesActivity,
  useMemoriesStatus,
  useRegenerateStaleMemories,
  useRunMemoriesBackfill,
  useStopMemories,
} from '../../hooks/memories';
import { useCredentials } from '../../hooks/settings';
import { missingKeyHint } from '../../lib/settingsTabs';
import { buttonSize, secondaryButtonClass } from '../shell/controls';
import { RewritePanel, VoicePicker } from '../stats/journey/RewritePanel';
import { SettingsCard, StatusLine } from './SettingsCard';
import { plainIpcError } from '../../lib/ipcError';

// Ajustes → Your story (AFTERPLAY-LOOP.md §3.6): la tarjeta de los recaps,
// junto a la de curiosidades y con su misma gramática. Lo AUTOMÁTICO (el mes
// que acaba de cerrar) no necesita esta tarjeta para nada — aquí viven las
// decisiones que cuestan dinero y por eso son botones: el backfill del pasado
// histórico y regenerar lo que corregiste (§7.2). Nada se paga por sorpresa.

const buttonClass = cn(secondaryButtonClass, buttonSize.md);

export const MemoriesSection = (): React.JSX.Element => {
  const { data: creds } = useCredentials();
  const { data: status } = useMemoriesStatus();
  const runBackfill = useRunMemoriesBackfill();
  const regenerateStale = useRegenerateStaleMemories();
  const stopQueue = useStopMemories();
  const progress = useMemoriesActivity();

  const hasKey = Boolean(creds?.anthropicApiKey);
  // El evento en vivo manda sobre la query: la pasada puede llevar minutos y
  // el status solo se refetchea con cada invalidación.
  const running = progress?.running ?? status?.running ?? false;
  const missing = status?.missing ?? 0;
  const stale = status?.stale ?? 0;

  const statusLine = ((): string | null => {
    if (running && progress) {
      const which = progress.currentLabel ? ` · ${progress.currentLabel}` : '';
      return `Writing ${Math.min(progress.done + 1, progress.total)} of ${progress.total}${which}`;
    }
    if (!hasKey) return missingKeyHint('Anthropic key');
    if (progress && !progress.running && progress.failed > 0)
      return `Done — ${progress.failed} of ${progress.total} failed, they stay pending for the next run.`;
    if (!status) return null;
    const told = status.current + status.upgradable;
    if (missing === 0 && stale === 0) {
      if (status.upgradable > 0) return `${told} told · ${status.upgradable} in the older format`;
      return status.current > 0
        ? 'Every closed month and year has its story. New ones write themselves.'
        : 'When a month with play time closes, its story gets written on its own.';
    }
    const parts = [`${told} told`];
    if (missing > 0) parts.push(`${missing} waiting`);
    if (stale > 0) parts.push(`${stale} out of date`);
    return parts.join(' · ');
  })();

  return (
    <SettingsCard
      title="Journey stories"
      description="Each month and year of your playing, told back to you in a few lines, written when the period closes and kept in your Journey."
      extra={
        <>
          {statusLine && <StatusLine tone={running ? 'active' : 'muted'}>{statusLine}</StatusLine>}
          {/* Ni runBackfill.isError ni regenerateStale.isError se miraban
              antes: un rechazo previo al primer evento de progreso volvía el
              botón a su reposo sin decir nada de lo que había pasado. */}
          {(runBackfill.error ?? regenerateStale.error) && (
            <StatusLine tone="error">
              Couldn&apos;t start: {plainIpcError(runBackfill.error ?? regenerateStale.error)}
            </StatusLine>
          )}
        </>
      }
      action={
        running ? (
          <button type="button" onClick={() => stopQueue.mutate()} className={buttonClass}>
            <Square aria-hidden size={14} />
            Stop after this one
          </button>
        ) : (
          <>
            {stale > 0 && (
              <button
                type="button"
                onClick={() => regenerateStale.mutate()}
                disabled={!hasKey}
                className={buttonClass}
              >
                <RefreshCw aria-hidden size={14} />
                {`Refresh ${stale} outdated`}
              </button>
            )}
            <button
              type="button"
              onClick={() => runBackfill.mutate()}
              disabled={!hasKey || missing === 0}
              className={buttonClass}
            >
              <Sparkles aria-hidden size={15} />
              {missing > 0 ? `Write ${missing} ${missing === 1 ? 'story' : 'stories'}` : 'Write'}
            </button>
          </>
        )
      }
    >
      <div className="flex flex-col gap-5">
        <VoicePicker />
        <RewritePanel hasKey={hasKey} progress={progress} />
      </div>
    </SettingsCard>
  );
};
