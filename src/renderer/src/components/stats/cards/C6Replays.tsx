import { cn } from '@/lib/utils';
import { C6_MIN_GAMES, type Replays } from '../../../../../shared/domain/insights';
import { chartGroup, chartPaused, useInView } from '../../fx/chart';
import { InsightCard, plural, useDrilldown, type DrilldownItem } from '../kit';
import { c6Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import { hoursLabel } from './howYouFinishFormat';

// C6 «Rejugadas»: los juegos con dos partidas o más, cada partida como un
// punto en su año de inicio (el tamaño, sus horas).

const ROWS = 6;

const ReplayRows = ({ r }: { r: Replays }): React.JSX.Element => {
  const { observe, inView } = useInView();
  const games = r.games.slice(0, ROWS);
  const years = games.flatMap((game) =>
    game.runs.flatMap((run) => (run.year === null ? [] : [run.year])),
  );
  const minYear = Math.min(...years);
  const maxYear = Math.max(minYear + 1, ...years);
  const maxHours = Math.max(1, ...games.flatMap((game) => game.runs.map((run) => run.hours)));
  const pos = (year: number): string => `${((year - minYear) / (maxYear - minYear)) * 100}%`;
  const size = (hours: number): number => 8 + Math.sqrt(hours / maxHours) * 12;
  return (
    <div>
      <ul
        ref={observe}
        data-inview={inView || undefined}
        aria-label="Playthroughs of each replayed game, by start year"
        className={cn(
          'grid grid-cols-[minmax(7rem,max-content)_minmax(8rem,1fr)] items-center gap-x-4 gap-y-3',
          chartGroup,
        )}
      >
        {games.map((game, row) => {
          const dated = game.runs.filter((run) => run.year !== null);
          return (
            <li key={game.gameId} className="col-span-2 grid grid-cols-subgrid items-center">
              <span className="min-w-0 text-small leading-tight text-bone">
                {game.title}
                <span className="block text-micro text-dust">
                  {plural(game.runs.length, 'playthrough')} · {hoursLabel(game.hours)}
                </span>
              </span>
              <span className="relative mx-3 h-6" aria-hidden>
                {dated.length > 1 && (
                  <span
                    className="absolute top-1/2 h-px bg-line-strong"
                    style={{
                      left: pos(dated[0]!.year!),
                      width: `calc(${pos(dated[dated.length - 1]!.year!)} - ${pos(dated[0]!.year!)})`,
                    }}
                  />
                )}
                {dated.map((run, index) => (
                  <span
                    key={run.playthroughId}
                    title={`${run.year}: ${hoursLabel(run.hours)}`}
                    className={cn(
                      'absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full',
                      index === dated.length - 1 ? 'bg-phosphor' : 'bg-phosphor/45',
                      'animate-pop-in',
                      chartPaused,
                    )}
                    style={{
                      left: pos(run.year!),
                      width: size(run.hours),
                      height: size(run.hours),
                      animationDelay: `${row * 60 + index * 40}ms`,
                    }}
                  />
                ))}
              </span>
            </li>
          );
        })}
      </ul>
      <div className="mt-2 grid grid-cols-[minmax(7rem,max-content)_minmax(8rem,1fr)] gap-x-4 text-micro text-dust">
        <span />
        <span className="mx-3 flex justify-between tabular-nums">
          <span>{minYear}</span>
          <span>{maxYear}</span>
        </span>
      </div>
    </div>
  );
};

export const C6Replays = ({ model }: { model: HowYouFinishModel }): React.JSX.Element => {
  const r = model.c6;
  const drilldown = useDrilldown();
  const ready = c6Ready(r);
  const home = r.home;
  const anyDated = r.games
    .slice(0, ROWS)
    .some((game) => game.runs.some((run) => run.year !== null));
  return (
    <InsightCard
      id="how-you-finish.replays"
      title="The games you come home to"
      sample={{
        n: r.sample.n,
        unit: 'game played more than once',
        unitPlural: 'games played more than once',
        min: C6_MIN_GAMES,
      }}
      conclusion={
        ready && home ? (
          <>
            <b>{home.title}</b> is your home: {plural(home.runs.length, 'playthrough')}
            {home.yearsBetween !== null && home.yearsBetween >= 1 && (
              <>, one every {plural(Math.round(home.yearsBetween), 'year')}</>
            )}
            .
          </>
        ) : undefined
      }
      howCalculated={{
        formula:
          'Games with two playthroughs or more, most playthroughs first (then most hours). Each dot is a playthrough in the year it started; its size is its hours. Years between runs need both starts known to the month or better.',
        sample: `${r.sample.n} games with more than one playthrough.`,
        exclusions: ['Starts with no known date are left off the year line'],
      }}
      onDrilldown={() => {
        const items: DrilldownItem[] = r.games.map((game) => ({
          key: game.gameId,
          gameId: game.gameId,
          title: game.title,
          coverUrl: model.games.get(game.gameId)?.coverUrl ?? null,
          value: plural(game.runs.length, 'run'),
          detail: game.runs
            .map((run) => `${run.year ?? 'undated'}: ${hoursLabel(run.hours)}`)
            .join(' · '),
        }));
        drilldown.open({
          title: 'Your replays',
          subtitle: 'Games with more than one playthrough',
          items,
        });
      }}
    >
      {anyDated ? (
        <ReplayRows r={r} />
      ) : (
        <p className="text-small text-dust">None of these playthroughs has a known start date.</p>
      )}
    </InsightCard>
  );
};
