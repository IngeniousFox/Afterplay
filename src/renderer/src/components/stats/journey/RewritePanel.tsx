import { RefreshCw, Square } from 'lucide-react';
import type { RecapVoice } from '../../../../../shared/memory/payload';
import type {
  MemoriesRewritePlan,
  MemoryActivityEvent,
  RecapCostEstimate,
} from '../../../../../shared/types';
import {
  useMemoriesRewritePlan,
  useRunMemoriesRewrite,
  useStopMemories,
} from '../../../hooks/memories';
import { useRecapVoice, useSetRecapVoice } from '../../../hooks/settings';
import { cn } from '../../../lib/utils';
import { buttonSize, primaryButtonClass, secondaryButtonClass } from '../../shell/controls';
import { SegmentedControl } from '../../ui/segmented-control';
import { plural } from './format';

// Ajustes > Achievements > Your story: la voz del narrador (J8) y la vista de
// reescritura con el formato nuevo (v6). Nada se escribe solo: cada pasada es
// un botón, con su coste a la vista antes de pulsarlo, y se puede parar.

const VOICES: { value: RecapVoice; label: string; sample: string }[] = [
  {
    value: 'friend',
    label: 'Friend',
    sample: 'You finished Hollow Pines in nine days. That one clearly got under your skin.',
  },
  {
    value: 'chronicler',
    label: 'Chronicler',
    sample: 'Nine days. That is all the pines could hold you.',
  },
  {
    value: 'deadpan',
    label: 'Deadpan',
    sample: 'Nine days, every hiker found. The backlog remains unimpressed.',
  },
];

export const VoicePicker = (): React.JSX.Element => {
  const { data: voice = 'friend' } = useRecapVoice();
  const setVoice = useSetRecapVoice();
  const current = VOICES.find((option) => option.value === voice) ?? VOICES[0];
  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-body font-semibold text-bone">Narrator voice</div>
          <div className="text-small text-dust">
            Changes how new stories sound. Stories already written keep their voice.
          </div>
        </div>
        <SegmentedControl
          aria-label="Narrator voice"
          value={voice}
          options={VOICES.map((option) => ({ value: option.value, label: option.label }))}
          onChange={(value) => setVoice.mutate(value)}
        />
      </div>
      <p className="rounded-sm bg-inset px-3 py-2 text-small text-bone/85 italic">
        “{current.sample}”
      </p>
    </div>
  );
};

const usd = (value: number): string => (value >= 0.01 ? `$${value.toFixed(2)}` : 'under $0.01');

const perItem = (estimate: RecapCostEstimate): string =>
  estimate.usd >= 0.01 ? `$${estimate.usd.toFixed(3)}` : `$${estimate.usd.toFixed(4)}`;

const costSource = (plan: MemoriesRewritePlan): string => {
  const measured = [plan.cost.month, plan.cost.year, plan.cost.quiet].filter(
    (cost) => cost.source === 'measured',
  );
  if (measured.length === 0) {
    return 'Estimated from the size of a typical prompt and answer; it is replaced by the real token counts once stories are written in this session.';
  }
  const samples = measured.reduce((sum, cost) => sum + cost.samples, 0);
  return `Based on the real token counts of ${plural(samples, 'story', 'stories')} written in this session.`;
};

type Progress = Extract<MemoryActivityEvent, { kind: 'progress' }>;

export const RewritePanel = ({
  hasKey,
  progress,
}: {
  hasKey: boolean;
  progress: Progress | null;
}): React.JSX.Element | null => {
  const { data: plan } = useMemoriesRewritePlan();
  const rewrite = useRunMemoriesRewrite();
  const stop = useStopMemories();
  if (!plan) return null;
  const running = progress?.running ?? plan.running;
  const done = Math.min(progress?.done ?? 0, progress?.total ?? 0);
  const total = progress?.total ?? 0;
  return (
    <section aria-label="Rewrite stories" className="flex flex-col gap-3 border-t border-line pt-4">
      <div>
        <div className="text-body font-semibold text-bone">Rewrite with the new format</div>
        <p className="text-small text-dust">
          {plan.upgradable > 0
            ? `${plural(plan.upgradable, 'story', 'stories')} can be rewritten with more detail: what each game is about, purchases, your time against HowLongToBeat and how the month compares with the rest.`
            : 'Every written story already uses the new format.'}{' '}
          Older stories keep showing until you rewrite them. Nothing is rewritten on its own.
        </p>
      </div>

      <div className="grid grid-cols-3 gap-2 rounded-sm bg-inset px-3 py-2.5 text-small">
        <div>
          <div className="font-semibold text-bone tabular-nums">{perItem(plan.cost.month)}</div>
          <div className="text-dust">per month</div>
        </div>
        <div>
          <div className="font-semibold text-bone tabular-nums">{perItem(plan.cost.year)}</div>
          <div className="text-dust">per year</div>
        </div>
        <div>
          <div className="font-semibold text-bone tabular-nums">{perItem(plan.cost.quiet)}</div>
          <div className="text-dust">per quiet month</div>
        </div>
        <p className="col-span-3 text-micro text-dust">{costSource(plan)}</p>
      </div>

      {running && (
        <div className="flex flex-col gap-1.5" aria-live="polite">
          <div className="flex items-center justify-between gap-3 text-small">
            <span className="text-bone">
              Writing {Math.min(done + 1, Math.max(total, 1))} of {Math.max(total, 1)}
              {progress?.currentLabel ? ` · ${progress.currentLabel}` : ''}
            </span>
            <button
              type="button"
              onClick={() => stop.mutate()}
              className={cn(secondaryButtonClass, buttonSize.sm)}
            >
              <Square aria-hidden size={12} />
              Stop after this one
            </button>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-inset">
            <div
              className="h-full rounded-full bg-phosphor transition-[width] duration-300"
              style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }}
            />
          </div>
        </div>
      )}

      {plan.years.length > 0 ? (
        <ul className="divide-y divide-line border-y border-line">
          {plan.years.map((year) => {
            const parts: string[] = [];
            if (year.upgradable > 0) parts.push(`${plural(year.upgradable, 'month')} to rewrite`);
            if (year.missing > 0) parts.push(`${year.missing} unwritten`);
            if (year.stale > 0) parts.push(`${year.stale} out of date`);
            if (year.yearRecap) {
              parts.push(
                year.yearRecap === 'missing'
                  ? 'the year'
                  : year.yearRecap === 'stale'
                    ? 'the year (out of date)'
                    : 'the year (to rewrite)',
              );
            }
            if (year.quiet > 0) parts.push(plural(year.quiet, 'quiet month'));
            return (
              <li key={year.year} className="flex flex-wrap items-center gap-x-4 gap-y-1 py-2">
                <span className="w-12 font-display text-[20px] leading-none font-bold text-bone tabular-nums">
                  {year.year}
                </span>
                <span className="min-w-0 flex-1 text-small text-dust">{parts.join(' · ')}</span>
                <span className="text-small text-bone tabular-nums">~{usd(year.usd)}</span>
                <button
                  type="button"
                  disabled={!hasKey || running}
                  onClick={() => rewrite.mutate({ kind: 'year', year: year.year })}
                  className={cn(secondaryButtonClass, buttonSize.sm)}
                >
                  <RefreshCw aria-hidden size={12} />
                  {`Write ${year.year}`}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-small text-dust">Nothing to write or rewrite.</p>
      )}

      {plan.totalItems > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-small text-dust">
            Everything: {plural(plan.totalItems, 'story', 'stories')}, about{' '}
            <strong className="font-semibold text-bone">{usd(plan.totalUsd)}</strong>
          </span>
          <button
            type="button"
            disabled={!hasKey || running}
            onClick={() => rewrite.mutate({ kind: 'all' })}
            className={cn(primaryButtonClass, buttonSize.md)}
          >
            <RefreshCw aria-hidden size={14} />
            Write everything
          </button>
        </div>
      )}
    </section>
  );
};
