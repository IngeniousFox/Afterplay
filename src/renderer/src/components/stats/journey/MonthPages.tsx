import { ChevronRight, Radio } from 'lucide-react';
import { useState } from 'react';
import type { JourneyEntrySummary } from '../../../../../shared/domain/journeyEntries';
import type { JourneyMonth, JourneyYearOnly } from '../../../../../shared/memory/journeyMonths';
import { isQuietRecap, isRecapV6 } from '../../../../../shared/memory/payload';
import type { GeneratedMemorySummary } from '../../../../../shared/types';
import { formatHours } from '../../../lib/format';
import { cn } from '../../../lib/utils';
import { formatMoney, monthLong, monthShort, monthYearLabel, plural } from './format';
import { HoverPanel } from './HoverPanel';
import { EventChips, MonthStatsRow } from './MonthFacts';
import { MonthMosaic } from './MonthMosaic';
import type { GameArt } from './useGameArt';
import { MonthRecap, RewriteButton } from './RecapBlocks';
import { ShareButton, type ShareContent } from './ShareCard';

// Las tres formas de un mes en el Journey: la página completa (J2), la línea
// fina de un mes tranquilo (J3) y la página viva del mes en curso (J7).

// A month's hours are its facts' (`buildJourneyTimeline`), never the covers':
// a cover carries its playthrough's whole time, and a month that only holds a
// cover (an open session, a game placed by its latest activity) has played 0 h
// in it (P3-H1: «Elsewhere Live · 1h» in a December with no closed session).
const monthFigures = (month: JourneyMonth | null): string[] => {
  const figures: string[] = [];
  const hours = month?.hours ?? 0;
  if (hours > 0) figures.push(formatHours(hours));
  if (month && month.finishes > 0) figures.push(plural(month.finishes, 'finish', 'finishes'));
  if (month && month.achievements > 0) figures.push(plural(month.achievements, 'achievement'));
  return figures;
};

export const MonthPage = ({
  year,
  month,
  scopeKey,
  entries,
  facts,
  recap,
  art,
  closed,
  focusGameId,
  onOpenGame,
}: {
  year: number;
  month: number;
  scopeKey: string;
  entries: JourneyEntrySummary[];
  facts: JourneyMonth | null;
  recap: GeneratedMemorySummary | undefined;
  art: ReadonlyMap<string, GameArt>;
  closed: boolean;
  focusGameId: string | null;
  onOpenGame: (gameId: string) => void;
}): React.JSX.Element => {
  const [hover, setHover] = useState<{ entry: JourneyEntrySummary; anchor: DOMRect } | null>(null);
  const story = recap && !isQuietRecap(recap.payload) ? recap : undefined;
  const shareContent = (): ShareContent => {
    const payload = story?.payload;
    return {
      fileName: `Afterplay ${monthYearLabel(year, month)}`,
      title: monthYearLabel(year, month),
      headline: payload?.headline ?? null,
      standfirst:
        payload && isRecapV6(payload) && payload.kind === 'month'
          ? payload.standfirst || null
          : null,
      figures: monthFigures(facts),
      games:
        facts?.games ??
        entries.map((entry) => ({
          gameId: entry.gameId,
          title: entry.title,
          hours: 0,
          weight: 1,
        })),
    };
  };
  return (
    <div className="flex min-w-0 flex-col gap-4 pb-10">
      <div className="flex items-center gap-3">
        <span className="h-px flex-1 bg-line transition-colors duration-200 group-hover/month:bg-line-strong" />
        {entries.length > 1 && (
          <span className="text-small text-dust tabular-nums">{entries.length} playthroughs</span>
        )}
        <ShareButton content={shareContent} art={art} />
      </div>
      <MonthMosaic
        games={facts?.games ?? []}
        entries={entries}
        art={art}
        onOpenGame={onOpenGame}
        focusGameId={focusGameId}
        onHoverEntry={(entry, anchor) => setHover(entry && anchor ? { entry, anchor } : null)}
      />
      {hover && <HoverPanel entry={hover.entry} anchor={hover.anchor} />}
      {story ? (
        <MonthRecap recap={story} scopeKey={scopeKey} art={art} onOpenGame={onOpenGame} />
      ) : (
        closed &&
        facts?.narratable && (
          <div className="flex flex-wrap items-center gap-3 rounded-md border border-dashed border-line-strong px-4 py-2.5">
            <span className="text-small text-dust">
              This month&apos;s story has not been written yet.
            </span>
            <RewriteButton
              request={{ kind: 'scope', scope: 'month', key: scopeKey }}
              label="Write it"
            />
          </div>
        )
      )}
      {facts && <EventChips month={facts} onOpenGame={onOpenGame} focusGameId={focusGameId} />}
      {facts && <MonthStatsRow month={facts} />}
    </div>
  );
};

// Un mes tranquilo (J3): una línea fina que se despliega. Su texto es el mini
// resumen de Haiku si existe; si no, una frase determinista con los hechos.
export const QuietMonthRow = ({
  month,
  recap,
  onOpenGame,
}: {
  month: JourneyMonth;
  recap: GeneratedMemorySummary | undefined;
  onOpenGame: (gameId: string) => void;
}): React.JSX.Element => {
  const line = recap && isQuietRecap(recap.payload) ? recap.payload.line : null;
  const facts: string[] = [];
  for (const group of month.achievementGroups.slice(0, 2)) {
    facts.push(`${plural(group.count, 'achievement')} in ${group.title}`);
  }
  for (const event of month.events.filter((candidate) => candidate.kind === 'bought').slice(0, 2)) {
    facts.push(
      `Bought ${event.title}${event.amount ? ` (${formatMoney(event.amount, event.currency)})` : ''}`,
    );
  }
  return (
    <details className="group/quiet [&[open]]:pb-4">
      <summary
        className={cn(
          'grid cursor-pointer list-none grid-cols-[8.5rem_1fr] items-center gap-x-5 rounded-sm py-1.5 [&::-webkit-details-marker]:hidden',
          'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor',
        )}
      >
        <span className="relative border-r border-dashed border-line-strong pr-5 text-right text-small font-semibold text-dust">
          {monthLong(month.month)}
          <span
            aria-hidden
            className="absolute top-1/2 -right-[4px] size-1.75 -translate-y-1/2 rounded-full bg-line-strong"
          />
        </span>
        <span className="flex min-w-0 items-center gap-2 text-small text-dust">
          <ChevronRight
            aria-hidden
            size={13}
            className="flex-none transition-transform duration-150 group-open/quiet:rotate-90 motion-reduce:transition-none"
          />
          <span className="min-w-0">
            {line ? (
              <span className="text-bone/85">{line}</span>
            ) : (
              <span>A quiet month · {facts.join(' · ')}</span>
            )}
          </span>
        </span>
      </summary>
      <div className="mt-2 ml-[calc(8.5rem+1.25rem)] flex flex-col gap-2.5">
        <EventChips month={month} onOpenGame={onOpenGame} />
        {!line && (
          <RewriteButton
            request={{ kind: 'scope', scope: 'quiet', key: month.key }}
            label="Write a line for this month"
            className="self-start"
          />
        )}
      </div>
    </details>
  );
};

// What is dated only by its year (decision of 2026-12-02): shown under the
// year, never under the month its stored day happens to fall in. The play-
// throughs (with their hours) and the events, both from the facts.
export const YearOnlyRow = ({
  year,
  facts,
  entries,
  onOpenGame,
  focusGameId,
}: {
  year: number;
  facts: JourneyYearOnly | null;
  entries: JourneyEntrySummary[];
  onOpenGame: (gameId: string) => void;
  focusGameId?: string | null;
}): React.JSX.Element | null => {
  if (entries.length === 0 && (facts === null || facts.events.length === 0)) return null;
  return (
    <section
      data-year-only={year}
      aria-label={`Sometime in ${year}`}
      className="grid grid-cols-[8.5rem_1fr] gap-x-5 pb-5"
    >
      <span className="relative border-r border-dashed border-line-strong pr-5 text-right text-small font-semibold text-dust">
        Sometime in {year}
      </span>
      <div className="flex min-w-0 flex-col gap-2.5">
        <p className="text-small text-dust">Dated by the year only, so it sits under no month.</p>
        {entries.length > 0 && (
          <ul aria-label={`Played sometime in ${year}`} className="flex flex-wrap gap-1.5">
            {entries.map((entry) => (
              <li key={entry.key} className="max-w-full">
                <button
                  type="button"
                  onClick={() => onOpenGame(entry.gameId)}
                  className={cn(
                    'inline-flex max-w-full items-center gap-1.5 rounded-sm border border-line-strong bg-panel px-2.5 py-1 text-small text-bone transition-colors duration-150 hover:bg-raised',
                    'outline-hidden focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-phosphor',
                    focusGameId && focusGameId !== entry.gameId && 'opacity-45',
                  )}
                >
                  <span className="min-w-0 font-semibold">{entry.title}</span>
                  {entry.hours > 0 && (
                    <span className="text-dust tabular-nums">· {formatHours(entry.hours)}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        )}
        {facts && (
          <EventChips
            month={{ events: facts.events, achievementGroups: [] }}
            onOpenGame={onOpenGame}
            focusGameId={focusGameId}
            label={`What happened sometime in ${year}`}
          />
        )}
      </div>
    </section>
  );
};

// El mes en curso (J7): vivo, sin IA. El recap llega cuando el mes se cierra.
export const LiveMonth = ({
  facts,
  entries,
  art,
  onOpenGame,
  now,
}: {
  facts: JourneyMonth | null;
  entries: JourneyEntrySummary[];
  art: ReadonlyMap<string, GameArt>;
  onOpenGame: (gameId: string) => void;
  /** El día de juego de ahora (de 06:00 a 06:00), el de Journey: cambia con la pantalla abierta (REL-H2). */
  now: Date;
}): React.JSX.Element | null => {
  const [hover, setHover] = useState<{ entry: JourneyEntrySummary; anchor: DOMRect } | null>(null);
  const year = facts?.year ?? now.getFullYear();
  const month = facts?.month ?? now.getMonth();
  if (!facts && entries.length === 0) return null;
  return (
    <section
      aria-label={`${monthYearLabel(year, month)} so far`}
      data-live-month
      className="relative mb-10 overflow-hidden rounded-md border border-line-strong bg-panel px-6 py-5"
    >
      <span
        aria-hidden
        className="absolute inset-x-0 top-0 h-0.5 bg-[linear-gradient(90deg,var(--color-live),transparent_70%)]"
      />
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <div className="flex items-baseline gap-3">
          <h2 className="font-display text-[34px] leading-none font-bold text-bone">
            {monthLong(month)}
          </h2>
          <span className="inline-flex items-center gap-1.5 text-small font-semibold text-live">
            <Radio aria-hidden size={13} className="animate-led-live motion-reduce:animate-none" />
            So far, live
          </span>
        </div>
        <span className="text-small text-dust">
          The written story arrives when {monthShort(month)} closes.
        </span>
      </div>
      <div className="mt-4 flex flex-col gap-4">
        <MonthMosaic
          games={facts?.games ?? []}
          entries={entries}
          art={art}
          onOpenGame={onOpenGame}
          height="h-32"
          onHoverEntry={(entry, anchor) => setHover(entry && anchor ? { entry, anchor } : null)}
        />
        {hover && <HoverPanel entry={hover.entry} anchor={hover.anchor} />}
        {facts && <MonthStatsRow month={facts} />}
        {facts && <EventChips month={facts} onOpenGame={onOpenGame} />}
      </div>
    </section>
  );
};
