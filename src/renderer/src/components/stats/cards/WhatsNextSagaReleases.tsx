import { Gamepad2 } from 'lucide-react';
import { useImageSrc } from '../../../hooks/useImageSrc';
import { InsightCard, plural, useDrilldown, type DrilldownItem } from '../kit';
import type { UpcomingEntry } from './whatsNextAdapter';

// PRÓXIMAS ENTREGAS DE TUS SAGAS: lo que el radar (`radar_games`) ha visto
// anunciado en sagas de tu biblioteca, con lo que ya llevas de cada saga
// (B4, `insights/sagas.ts`). Es una noticia, no una tarea: borde punteado
// como en el Plan, porque estos juegos aún no son tuyos.

const VISIBLE_ROWS = 5;

const MONTH = new Intl.DateTimeFormat('en-GB', { month: 'short', year: 'numeric' });
const DAY = new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'short', year: 'numeric' });

/** «Out since Mar 2025», «Oct 14, 2027», «2027», «Date TBA». */
const releaseLabel = (entry: UpcomingEntry, now: number): string => {
  if (entry.releaseDate === null)
    return entry.releaseYear !== null ? String(entry.releaseYear) : 'Date TBA';
  if (entry.releaseDate <= now) return `Out since ${MONTH.format(entry.releaseDate)}`;
  if (entry.releaseDatePrecision === 'year')
    return String(new Date(entry.releaseDate).getFullYear());
  if (entry.releaseDatePrecision === 'month') return MONTH.format(entry.releaseDate);
  return DAY.format(entry.releaseDate);
};

const contextOf = (entry: UpcomingEntry): string => {
  const saga = entry.saga;
  if (saga) {
    const finished =
      saga.completed > 0
        ? `you finished ${saga.completed} of ${saga.entries.length}`
        : `you played ${saga.played} of ${saga.entries.length}`;
    return `${entry.collection} · ${finished}`;
  }
  return `${entry.collection} · ${plural(entry.ownedGameIds.length, 'game')} in your library`;
};

const Cover = ({ url, title }: { url: string | null; title: string }): React.JSX.Element => {
  const src = useImageSrc(url, 'covers');
  return (
    <span className="relative block h-14 w-10.5 flex-none overflow-hidden rounded-sm border border-dashed border-line-strong bg-raised">
      {src ? (
        <img
          src={src}
          loading="lazy"
          alt={title}
          className="h-full w-full object-cover brightness-90"
        />
      ) : (
        <span className="flex h-full w-full items-center justify-center">
          <Gamepad2 aria-hidden size={16} strokeWidth={1.5} className="text-dust/50" />
        </span>
      )}
    </span>
  );
};

export const WhatsNextSagaReleases = ({
  entries,
  libraryCovers,
  libraryTitles,
  now,
}: {
  entries: readonly UpcomingEntry[];
  libraryCovers: ReadonlyMap<string, string | null>;
  libraryTitles: ReadonlyMap<string, string>;
  now: number;
}): React.JSX.Element => {
  const drilldown = useDrilldown();
  const future = entries.filter((entry) => entry.releaseDate === null || entry.releaseDate > now);
  const out = entries.length - future.length;
  const next = future.find((entry) => entry.releaseDate !== null) ?? future[0] ?? entries[0];
  const visible = entries.slice(0, VISIBLE_ROWS);
  const ownedIds = [...new Set(entries.flatMap((entry) => entry.ownedGameIds))];

  const items: DrilldownItem[] = ownedIds.map((id) => ({
    key: id,
    gameId: id,
    title: libraryTitles.get(id) ?? id,
    coverUrl: libraryCovers.get(id) ?? null,
    detail: entries
      .filter((entry) => entry.ownedGameIds.includes(id))
      .map((entry) => entry.collection)
      .filter((collection, index, list) => list.indexOf(collection) === index)
      .join(', '),
  }));

  return (
    <InsightCard
      id="whats-next.saga-releases"
      title="Coming in your series"
      conclusion={
        next ? (
          <>
            {plural(entries.length, 'new game')} announced in series you own
            {out > 0 ? `, ${out} already out` : ''}. Next up: <b>{next.title}</b>,{' '}
            {releaseLabel(next, now)}.
          </>
        ) : null
      }
      sample={{ n: entries.length, unit: 'announced game', min: 1 }}
      insufficientText="No new games announced in your series right now."
      howCalculated={{
        formula: (
          <>
            Announced games in IGDB series you have games from, found by the weekly series radar.
            What you have played and finished comes from your own games in each series.
          </>
        ),
        exclusions: ['Games you dismissed from the radar.', 'Games you already own.'],
      }}
      onDrilldown={
        items.length > 0
          ? () => drilldown.open({ title: 'Your games in these series', items })
          : undefined
      }
      drilldownLabel="See your games"
    >
      <ul className="flex flex-col gap-2">
        {visible.map((entry) => (
          <li key={entry.key} className="flex items-center gap-3">
            <Cover url={entry.coverUrl} title={entry.title} />
            <span className="min-w-0 flex-1">
              <span className="block text-body font-semibold text-bone">{entry.title}</span>
              <span className="block text-small text-dust">{contextOf(entry)}</span>
            </span>
            <span className="flex-none rounded-sm border border-dashed border-tube/50 px-2 py-1 text-small font-semibold text-tube tabular-nums">
              {releaseLabel(entry, now)}
            </span>
          </li>
        ))}
      </ul>
      {entries.length > visible.length && (
        <p className="mt-2 text-small text-dust">
          And {entries.length - visible.length} more at the bottom of your Plan, in On the horizon.
        </p>
      )}
    </InsightCard>
  );
};
