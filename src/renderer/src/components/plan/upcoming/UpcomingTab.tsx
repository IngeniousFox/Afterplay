import { CircleAlert, KeyRound, RefreshCw } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { UpcomingFeed, UpcomingRelease } from '../../../../../shared/upcoming';
import { useGames, usePlannedGames } from '../../../hooks/games';
import {
  useRefreshUpcoming,
  useUpcomingFeed,
  useUpcomingPlatforms,
  useUpcomingStatus,
} from '../../../hooks/upcoming';
import { useNow } from '../../../hooks/useNow';
import { describeAgo } from '../../../lib/syncText';
import { AddGameModal } from '../../library/AddGameModal';
import { ScreenshotLightbox } from '../../library/detail/ScreenshotLightbox';
import { trailerPoster } from '../../library/detail/carouselSlides';
import { buttonSize, ghostButtonClass, secondaryButtonClass } from '../../shell/controls';
import { Tip } from '../../ui/tip';
import { UpcomingDetail } from './UpcomingDetail';
import { UpcomingFilters } from './UpcomingFilters';
import { UpcomingRail } from './UpcomingRail';
import { FurtherOut, MonthShelf, TheseWeeks, type CoverContext } from './UpcomingViews';
import {
  IGDB_PLATFORM_NAMES,
  affinityOf,
  buildDays,
  countUpcomingInPlan,
  defaultSelection,
  laterReleases,
  localTodayUtc,
  monthName,
  monthReleases,
  monthYear,
  ownershipIndex,
  ownershipOf,
  railYears,
  releaseIndex,
  sectionKey,
  type OwnershipIndex,
  type UpcomingSection,
} from './upcomingView';
import { useUpcomingTaste } from './useUpcomingTaste';

// Plan > Upcoming: el calendario de lanzamientos. Lo que salió (doce meses
// hacia atrás), lo que sale estas semanas (por días) y lo más esperado de más
// adelante. La pantalla pinta SIEMPRE la caché que guarda el main; la pasada
// que la rellena corre en segundo plano y aquí solo se pide con «Refresh».

/** Lo que ya tienes (Plan y biblioteca), para marcar portadas y el botón. */
const useOwnership = (): OwnershipIndex => {
  const { data: planned = [] } = usePlannedGames();
  const { data: library = [] } = useGames();
  return useMemo(() => ownershipIndex(planned, library), [planned, library]);
};

/** La línea de la cabecera del Plan en esta pestaña: cuántos lanzamientos sigues. */
export const UpcomingPlanCount = (): React.JSX.Element => {
  const { feed } = useUpcomingFeed();
  const ownership = useOwnership();
  const now = useNow(true, 60_000);
  const count = countUpcomingInPlan(feed, ownership, localTodayUtc(now));
  return (
    <span className="text-small text-dust tabular-nums">
      {count > 0 ? `${count} upcoming on your Plan` : 'Nothing followed yet'}
    </span>
  );
};

export const UpcomingTab = (): React.JSX.Element => {
  const navigate = useNavigate();
  const { feed, isLoading } = useUpcomingFeed();
  const { data: status } = useUpcomingStatus();
  const refresh = useRefreshUpcoming();
  const { platforms, setPlatforms } = useUpcomingPlatforms();
  const ownership = useOwnership();
  const taste = useUpcomingTaste();
  const now = useNow(true, 60_000);
  const today = localTodayUtc(now);

  const [section, setSection] = useState<UpcomingSection>({ kind: 'weeks' });
  const [range, setRange] = useState({ earlier: false, ahead: false });
  // «Hoy» es el ancla de «These weeks». Al abrir las semanas pasadas (que se
  // pintan ENCIMA) o al volver a la vista, la página se coloca en el primer
  // día de hoy en adelante, no al principio de lo pasado.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [todayJump, setTodayJump] = useState(0);
  const goToToday = (): void => {
    setSection({ kind: 'weeks' });
    setTodayJump((count) => count + 1);
  };
  useLayoutEffect(() => {
    if (section.kind !== 'weeks' || (!range.earlier && todayJump === 0)) return;
    const rows = rootRef.current?.querySelectorAll<HTMLElement>('[data-upcoming-day]') ?? [];
    const anchor = [...rows].find((row) => Number(row.dataset.upcomingDay) >= 0);
    anchor?.scrollIntoView({ block: 'start' });
  }, [section.kind, range.earlier, todayJump]);
  const [forYou, setForYou] = useState(false);
  const [hidePorts, setHidePorts] = useState(false);
  const [picked, setPicked] = useState<string | null>(null);
  const [adding, setAdding] = useState<UpcomingRelease | null>(null);
  const [trailer, setTrailer] = useState<UpcomingRelease | null>(null);

  const active = useMemo(() => new Set(platforms), [platforms]);
  const byId = releaseIndex(feed);
  const selectedId = picked !== null && byId.has(picked) ? picked : defaultSelection(feed, today);
  const selected = selectedId !== null ? (byId.get(selectedId) ?? null) : null;
  const showForYou = taste.tags.length > 0;

  const context: CoverContext = {
    selectedId,
    onSelect: setPicked,
    forYouOn: showForYou && forYou,
    affinityOf: (release) => affinityOf(release, taste.tagSet, taste.sagaIds),
    ownershipOf: (release) => ownershipOf(release, ownership),
    active,
  };

  const runRefresh = (): void => {
    refresh.mutate(undefined, { onError: () => toast.error("Couldn't start the refresh.") });
  };

  const running = status?.state === 'running' || refresh.isPending;
  const lastLoad = status?.lastSuccessAt ?? feed.generatedAt;
  const noCache = feed.generatedAt === null;

  const toolbar = (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      {feed.releases.length > 0 ? (
        <UpcomingFilters
          platforms={platforms}
          onPlatforms={setPlatforms}
          forYou={forYou}
          onForYou={setForYou}
          showForYou={showForYou}
          hidePorts={hidePorts}
          onHidePorts={setHidePorts}
        />
      ) : (
        <span />
      )}
      {!status?.missingCredentials && (
        <Tip label="Ask IGDB and the Steam store again">
          <button
            type="button"
            onClick={runRefresh}
            disabled={running}
            aria-busy={running}
            className={cn(ghostButtonClass, buttonSize.sm, 'disabled:opacity-100')}
          >
            <RefreshCw
              aria-hidden
              size={13}
              className={cn(running && 'animate-spin motion-reduce:animate-none')}
            />
            <span className="tabular-nums">
              {running
                ? 'Refreshing…'
                : lastLoad !== null
                  ? `Refresh · loaded ${describeAgo(lastLoad, now)}`
                  : 'Refresh'}
            </span>
          </button>
        </Tip>
      )}
    </div>
  );

  const notices = (
    <>
      {status?.missingCredentials && (
        <Notice icon={<KeyRound aria-hidden size={16} className="text-phosphor" />}>
          Upcoming needs your IGDB keys to load releases.{' '}
          <button
            type="button"
            onClick={() => void navigate('/settings/integrations')}
            className="rounded-xs font-semibold text-tube outline-hidden hover:text-tube-hi hover:underline focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-phosphor"
          >
            Add them in Settings → Integrations
          </button>
        </Notice>
      )}
      {status?.state === 'error' && status.error && (
        <Notice icon={<CircleAlert aria-hidden size={16} className="text-phosphor" />}>
          The last refresh failed: {status.error}
          {!noCache &&
            lastLoad !== null &&
            ` Showing what was saved ${describeAgo(lastLoad, now)}.`}
        </Notice>
      )}
    </>
  );

  let body: React.ReactNode;
  if (isLoading) {
    body = <p className="mt-8 text-body text-dust">Loading releases…</p>;
  } else if (noCache) {
    body = status?.missingCredentials ? null : running ? (
      <div className="mt-8" role="status">
        <p className="font-display text-title font-bold text-bone">Loading releases…</p>
        <p className="mt-1 max-w-[60ch] text-body text-dust">
          Asking IGDB and the Steam store for twelve months back, these weeks and what comes later.
          The first load takes a minute or two; the next ones only add what changed.
        </p>
      </div>
    ) : (
      <EmptyState
        title="No releases loaded yet"
        body="The calendar fills in the background once a day. Load it now to see what came out, what's out these weeks and what's coming."
        action={
          <button
            type="button"
            onClick={runRefresh}
            className={cn(secondaryButtonClass, buttonSize.md)}
          >
            <RefreshCw aria-hidden size={14} />
            Load releases
          </button>
        }
      />
    );
  } else if (feed.releases.length === 0) {
    body = (
      <EmptyState
        title="Nothing to show"
        body="The last load found no releases on these platforms. Try again later."
      />
    );
  } else {
    body = (
      <UpcomingBody
        feed={feed}
        today={today}
        section={section}
        onSection={(next) => (next.kind === 'weeks' ? goToToday() : setSection(next))}
        onToday={goToToday}
        range={range}
        onRange={setRange}
        hidePorts={hidePorts}
        context={context}
        selected={selected}
        taste={taste}
        ownership={ownership}
        onAdd={setAdding}
        onTrailer={setTrailer}
      />
    );
  }

  return (
    <div ref={rootRef} className="flex flex-col gap-3">
      {toolbar}
      {notices}
      {body}

      {adding && (
        <AddGameModal
          open
          onOpenChange={(next) => {
            if (!next) setAdding(null);
          }}
          mode="plan"
          preselected={{
            source:
              adding.igdbId !== null
                ? { igdbId: adding.igdbId }
                : { steamAppId: adding.steamAppId ?? 0 },
            title: adding.title,
            coverUrl: adding.coverUrl,
            releaseYear:
              adding.firstReleaseAt !== null
                ? new Date(adding.firstReleaseAt).getUTCFullYear()
                : null,
            platforms: adding.dates.map((date) => IGDB_PLATFORM_NAMES[date.platform]),
            genres: adding.genres,
            summary: adding.summary,
          }}
          onCreated={(_, where) => {
            toast.success(
              where === 'plan'
                ? `${adding.title} is on your Plan.`
                : `${adding.title} is in your library.`,
            );
            setAdding(null);
          }}
        />
      )}
      {/* En un portal: el visor es `fixed`, y dentro de la vista (que entra con
          una animación con transform) se colocaría respecto a toda la altura
          de la página y quedaría fuera de la pantalla. */}
      {trailer?.trailerVideoId &&
        createPortal(
          <ScreenshotLightbox
            slides={[
              {
                kind: 'trailer',
                videoId: trailer.trailerVideoId,
                name: `${trailer.title} trailer`,
                poster: trailerPoster(trailer.trailerVideoId),
              },
            ]}
            index={0}
            onIndexChange={() => {}}
            onClose={() => setTrailer(null)}
          />,
          document.body,
        )}
    </div>
  );
};

const UpcomingBody = ({
  feed,
  today,
  section,
  onSection,
  onToday,
  range,
  onRange,
  hidePorts,
  context,
  selected,
  taste,
  ownership,
  onAdd,
  onTrailer,
}: {
  feed: UpcomingFeed;
  today: number;
  section: UpcomingSection;
  onSection: (section: UpcomingSection) => void;
  onToday: () => void;
  range: { earlier: boolean; ahead: boolean };
  onRange: (range: { earlier: boolean; ahead: boolean }) => void;
  hidePorts: boolean;
  context: CoverContext;
  selected: UpcomingRelease | null;
  taste: ReturnType<typeof useUpcomingTaste>;
  ownership: OwnershipIndex;
  onAdd: (release: UpcomingRelease) => void;
  onTrailer: (release: UpcomingRelease) => void;
}): React.JSX.Element => {
  const years = useMemo(() => railYears(feed), [feed]);
  const { active } = context;

  let view: React.ReactNode;
  if (section.kind === 'weeks') {
    view = (
      <TheseWeeks
        days={buildDays(feed, { today, active, hidePorts, range })}
        earlier={range.earlier}
        ahead={range.ahead}
        onEarlier={() => onRange({ ...range, earlier: true })}
        onAhead={() => onRange({ ...range, ahead: true })}
        onToday={onToday}
        context={context}
      />
    );
  } else if (section.kind === 'later') {
    view = <FurtherOut releases={laterReleases(feed, active)} today={today} context={context} />;
  } else {
    view = (
      <MonthShelf
        title={`${monthName(section.month)} ${monthYear(section.month)}`}
        releases={monthReleases(feed, section.month, active)}
        context={context}
      />
    );
  }

  return (
    <div className="mt-1 grid grid-cols-[minmax(0,1fr)_300px] border-t border-line xl:grid-cols-[150px_minmax(0,1fr)_330px]">
      <div className="col-span-2 xl:col-span-1">
        <UpcomingRail years={years} current={section} onJump={onSection} />
      </div>
      <div
        key={sectionKey(section)}
        className="min-w-0 animate-screen-in pt-1.5 pr-5 pb-8 motion-reduce:animate-none xl:px-5.5"
      >
        {view}
      </div>
      <aside
        aria-label="Release details"
        className="sticky top-0 max-h-[calc(100vh-6rem)] self-start overflow-y-auto border-l border-line bg-panel p-5 [scrollbar-width:thin]"
      >
        {selected ? (
          <UpcomingDetail
            release={selected}
            today={today}
            affinity={affinityOf(selected, taste.tagSet, taste.sagaIds)}
            ownership={ownershipOf(selected, ownership)}
            canAdd={
              selected.igdbId === null && selected.steamAppId === null
                ? 'No IGDB or Steam entry to add it from yet.'
                : null
            }
            onAdd={() => onAdd(selected)}
            onTrailer={() => onTrailer(selected)}
          />
        ) : (
          <p className="text-body text-dust">Pick a release to see its details.</p>
        )}
      </aside>
    </div>
  );
};

const Notice = ({
  icon,
  children,
}: {
  icon: React.ReactNode;
  children: React.ReactNode;
}): React.JSX.Element => (
  <p
    role="status"
    className="flex items-start gap-2 rounded-sm border border-line-strong bg-panel px-3 py-2 text-body text-bone"
  >
    <span className="mt-0.5 flex-none">{icon}</span>
    <span>{children}</span>
  </p>
);

const EmptyState = ({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}): React.JSX.Element => (
  <div className="mt-4 flex flex-col items-center gap-3 rounded-md border border-dashed border-line-strong px-6 py-16 text-center">
    <p className="text-lead font-semibold text-bone">{title}</p>
    <p className="max-w-[56ch] text-small text-dust">{body}</p>
    {action}
  </div>
);
