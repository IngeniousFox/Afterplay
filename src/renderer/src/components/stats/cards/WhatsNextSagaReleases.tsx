import { formatDayMonthYear, formatMonthYear } from '../../../../../shared/format';
import { GameCover } from '../../GameCover';
import { InsightCard, plural, useDrilldown, type DrilldownItem } from '../kit';
import type { UpcomingEntry } from './whatsNextAdapter';

// PRÓXIMAS ENTREGAS DE TUS SAGAS: lo que el radar (`radar_games`) ha visto
// anunciado en sagas de tu biblioteca, con lo que ya llevas de cada saga
// (B4, `insights/sagas.ts`). Es una noticia, no una tarea: borde punteado
// como en el Plan, porque estos juegos aún no son tuyos.
//
// Sin caja (variant 'bare'): las portadas de los anuncios mandan, grandes,
// con la fecha debajo.

const VISIBLE_ROWS = 5;

// La fecha de la casa (shared/format.ts): en-GB escribía «Sept 2025».
const MONTH = { format: (at: number): string => formatMonthYear(new Date(at)) };
const DAY = { format: (at: number): string => formatDayMonthYear(new Date(at)) };

/** «Out since Mar 2025», «14 Oct 2027», «2027», «Date TBA». */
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

// La portada del anuncio, grande: por GameCover (el cargador con caché local),
// con borde punteado porque el juego aún no es tuyo. El kit no tiene este
// tamaño ni el borde punteado, así que lo pone la tarjeta.
const Cover = ({ url }: { url: string | null }): React.JSX.Element => (
  <GameCover
    url={url}
    className="h-[150px] w-[100px] flex-none overflow-hidden rounded-sm border border-dashed border-line-strong bg-raised"
    iconSize={22}
  />
);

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
      variant="bare"
      title="Coming in your series"
      conclusion={
        next ? (
          <>
            {plural(entries.length, 'new game')} announced in series you own
            {out > 0 ? `, ${out} already out` : ''}. Next to come out: <b>{next.title}</b>,{' '}
            {releaseLabel(next, now)}.
          </>
        ) : null
      }
      sample={{ n: entries.length, unit: 'announced game', min: 1 }}
      insufficientText="No new games announced in your series right now."
      howCalculated={{
        formula: (
          <>
            Announced games in IGDB series you have games from, found by Afterplay&apos;s weekly
            look at your series. What you have played and finished comes from your own games in each
            series.
          </>
        ),
        exclusions: ['Games you marked Not interested.', 'Games you already own.'],
      }}
      onDrilldown={
        items.length > 0
          ? () => drilldown.open({ title: 'Your games in these series', items })
          : undefined
      }
      drilldownLabel="See your games"
    >
      <ul className="flex flex-wrap gap-x-6 gap-y-6">
        {visible.map((entry) => (
          <li key={entry.key} className="flex w-[150px] flex-col items-start gap-2">
            <Cover url={entry.coverUrl} />
            <span className="rounded-sm border border-dashed border-tube/50 px-2 py-1 text-small font-semibold text-tube tabular-nums">
              {releaseLabel(entry, now)}
            </span>
            <span className="min-w-0">
              <span className="block text-body font-semibold break-words text-bone">
                {entry.title}
              </span>
              <span className="block text-small text-dust">{contextOf(entry)}</span>
            </span>
          </li>
        ))}
      </ul>
      {entries.length > visible.length && (
        <p className="mt-2 text-small text-dust">
          And {entries.length - visible.length} more at the bottom of your Plan, in Not out yet.
        </p>
      )}
    </InsightCard>
  );
};
