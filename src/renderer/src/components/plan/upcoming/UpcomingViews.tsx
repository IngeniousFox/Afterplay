import { cn } from '@/lib/utils';
import { upcomingTier, type UpcomingRelease } from '../../../../../shared/upcoming';
import { MetaLine, PlatformLine, UpcomingCover } from './UpcomingCover';
import {
  activeDates,
  bestFutureDate,
  formatDayHeading,
  formatShortDay,
  hasScore,
  interestLabel,
  platformList,
  relativeDay,
  scoreBand,
  TIER_WIDTH,
  type Affinity,
  type DayRow,
  type Ownership,
} from './upcomingView';
import type { UpcomingPlatform } from '../../../../../shared/upcoming';

// Las tres vistas de la columna central: «These weeks» (filas por día), un mes
// pasado (rejilla por valoraciones) y «Further out» (rejilla por hype).

export type CoverContext = {
  selectedId: string | null;
  onSelect: (id: string) => void;
  forYouOn: boolean;
  affinityOf: (release: UpcomingRelease) => Affinity;
  ownershipOf: (release: UpcomingRelease) => Ownership;
  active: ReadonlySet<UpcomingPlatform>;
};

const coverProps = (
  release: UpcomingRelease,
  context: CoverContext,
): {
  release: UpcomingRelease;
  selected: boolean;
  dimmed: boolean;
  ownership: Ownership;
  forYou: boolean;
  saga: boolean;
  onSelect: () => void;
} => {
  const affinity = context.affinityOf(release);
  const forYou = affinity.tagHits.length > 0;
  return {
    release,
    selected: context.selectedId === release.id,
    dimmed: context.forYouOn && !forYou && !affinity.saga,
    ownership: context.ownershipOf(release),
    forYou,
    saga: affinity.saga,
    onSelect: () => context.onSelect(release.id),
  };
};

export const ViewHeading = ({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}): React.JSX.Element => (
  <div className="mt-5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
    <h2 className="font-display text-[38px] leading-none font-extrabold text-bone">{title}</h2>
    <p className="text-body text-dust">{subtitle}</p>
  </div>
);

const MoreButton = ({
  onClick,
  children,
}: {
  onClick: () => void;
  children: React.ReactNode;
}): React.JSX.Element => (
  <button
    type="button"
    onClick={onClick}
    className="mt-4.5 rounded-xs text-body font-semibold text-tube outline-hidden hover:text-tube-hi hover:underline focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor"
  >
    {children}
  </button>
);

const Empty = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <p className="mt-4 text-body text-dust">{children}</p>
);

// ── These weeks ─────────────────────────────────────────────────────────────

export const TheseWeeks = ({
  days,
  earlier,
  ahead,
  onEarlier,
  onAhead,
  onToday,
  context,
}: {
  days: DayRow[];
  earlier: boolean;
  ahead: boolean;
  onEarlier: () => void;
  onAhead: () => void;
  onToday: () => void;
  context: CoverContext;
}): React.JSX.Element => (
  <section aria-label="These weeks">
    <ViewHeading title="These weeks" subtitle="Releases with a firm day, on your platforms" />
    {!earlier && <MoreButton onClick={onEarlier}>Show the last three weeks</MoreButton>}
    {/* Con las semanas pasadas abiertas, hoy queda lejos al subir: el botón
        se queda pegado arriba para volver de un clic. */}
    {earlier && (
      <div className="pointer-events-none sticky top-2 z-10 mt-3 flex justify-end">
        <button
          type="button"
          onClick={onToday}
          data-upcoming-today
          className="pointer-events-auto rounded-full border border-phosphor bg-cabinet px-3.5 py-1.5 text-small font-semibold text-phosphor shadow-lift outline-hidden transition-colors hover:bg-phosphor hover:text-cabinet focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor"
        >
          Back to today
        </button>
      </div>
    )}
    {days.length === 0 && <Empty>Nothing on these platforms in this window.</Empty>}
    {days.map((row) => (
      <DaySection key={row.day} row={row} context={context} />
    ))}
    {!ahead && <MoreButton onClick={onAhead}>Show three more weeks</MoreButton>}
  </section>
);

const DaySection = ({
  row,
  context,
}: {
  row: DayRow;
  context: CoverContext;
}): React.JSX.Element => {
  const today = row.offset === 0;
  const past = row.offset < 0;
  const heading = formatDayHeading(row.day);
  return (
    <section
      aria-label={heading}
      data-upcoming-day={row.offset}
      className={cn('mt-5.5 scroll-mt-4', past && 'opacity-70')}
    >
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 border-b border-line pb-1.5">
        <h3
          className={cn(
            'font-display text-[24px] leading-none font-bold',
            today ? 'text-phosphor' : past ? 'text-dust' : 'text-bone',
          )}
        >
          {heading}
        </h3>
        <span className={cn('text-small', today ? 'font-semibold text-phosphor' : 'text-dust')}>
          {relativeDay(row.offset)}
        </span>
        <span className="ml-auto text-micro text-dust tabular-nums">
          {row.total > row.items.length
            ? `${row.items.length} of ${row.total} with interest`
            : `${row.items.length} shown`}
        </span>
      </div>
      <div className="mt-3.5 flex flex-wrap items-end gap-3.5">
        {row.items.map((item) => {
          const tier = upcomingTier(item.release.interest);
          const scored = past && hasScore(item.release);
          return (
            <UpcomingCover
              key={item.release.id}
              {...coverProps(item.release, context)}
              port={item.port}
              small={tier === 3}
              className={TIER_WIDTH[tier]}
            >
              <PlatformLine>{platformList(item.platforms)}</PlatformLine>
              <MetaLine>
                {scored ? `Scored ${item.release.rating}` : interestLabel(item.release)}
              </MetaLine>
            </UpcomingCover>
          );
        })}
      </div>
    </section>
  );
};

// ── Mes pasado ──────────────────────────────────────────────────────────────

const SCORE_CLASS = {
  high: 'text-success',
  mid: 'text-phosphor',
  low: 'text-live',
} as const;

const Shelf = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(118px,1fr))] items-start gap-x-3.5 gap-y-5">
    {children}
  </div>
);

export const MonthShelf = ({
  title,
  releases,
  context,
}: {
  title: string;
  releases: UpcomingRelease[];
  context: CoverContext;
}): React.JSX.Element => (
  <section aria-label={title}>
    <ViewHeading title={title} subtitle="What came out, by how many people rated it" />
    {releases.length === 0 ? (
      <Empty>Nothing on these platforms that month.</Empty>
    ) : (
      <Shelf>
        {releases.map((release) => (
          <UpcomingCover key={release.id} {...coverProps(release, context)}>
            {hasScore(release) && (
              <span
                className={cn(
                  'mt-1 block font-display text-figure font-bold tabular-nums',
                  SCORE_CLASS[scoreBand(release.rating)],
                )}
              >
                {release.rating}
              </span>
            )}
            <PlatformLine>
              {platformList(activeDates(release, context.active).map((d) => d.platform))}
            </PlatformLine>
            <MetaLine>
              {[
                release.firstReleaseAt !== null ? formatShortDay(release.firstReleaseAt) : null,
                release.ratingCount > 0 ? `${release.ratingCount} ratings` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </MetaLine>
          </UpcomingCover>
        ))}
      </Shelf>
    )}
  </section>
);

// ── Further out ─────────────────────────────────────────────────────────────

const WHEN_CLASS = {
  day: 'border-phosphor/50 text-phosphor',
  vague: 'border-tube/45 text-tube',
  tba: 'border-dashed border-line-strong text-dust',
} as const;

export const FurtherOut = ({
  releases,
  today,
  context,
}: {
  releases: UpcomingRelease[];
  today: number;
  context: CoverContext;
}): React.JSX.Element => (
  <section aria-label="Further out">
    <ViewHeading
      title="Further out"
      subtitle="The most awaited beyond these weeks, by hype, with whatever date they have"
    />
    {releases.length === 0 ? (
      <Empty>Nothing on these platforms.</Empty>
    ) : (
      <Shelf>
        {releases.map((release) => {
          const dates = activeDates(release, context.active);
          const when = bestFutureDate(dates, today);
          return (
            <UpcomingCover key={release.id} {...coverProps(release, context)}>
              <PlatformLine>{platformList(dates.map((d) => d.platform))}</PlatformLine>
              <span
                data-date-kind={when.kind}
                className={cn(
                  'mt-0.75 self-start rounded-xs border px-1.75 py-px text-micro font-bold tabular-nums',
                  WHEN_CLASS[when.kind],
                )}
              >
                {when.label}
              </span>
              {release.hype > 0 && <MetaLine>Hype {release.hype}</MetaLine>}
            </UpcomingCover>
          );
        })}
      </Shelf>
    )}
  </section>
);
