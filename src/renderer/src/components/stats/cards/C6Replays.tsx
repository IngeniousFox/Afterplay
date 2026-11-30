import { C6_MIN_GAMES, type ReplayGame, type Replays } from '../../../../../shared/domain/insights';
import { CoverThumb, InsightCard, plural, useDrilldown, type DrilldownItem } from '../kit';
import { c6Ready, type HowYouFinishModel } from './howYouFinishAdapter';
import { hoursLabel } from './howYouFinishFormat';
import { CoverNote } from './howYouFinishParts';

// C6 «Rejugadas»: los juegos con dos partidas o más. Sin caja
// (`variant="bare"`): la casa (el más rejugado) con su portada grande y sus
// partidas año a año; al lado, los demás rejugados con su portada, cuántas
// partidas y en qué años.

const OTHERS = 6;

/** «2015 · 2019 · 2024» (las partidas sin fecha, al final como «undated»). */
const yearsOf = (game: ReplayGame): string =>
  game.runs.map((run) => (run.year === null ? 'undated' : String(run.year))).join(' · ');

const HomeGame = ({
  home,
  coverUrl,
}: {
  home: ReplayGame;
  coverUrl: string | null;
}): React.JSX.Element => (
  <div className="flex min-w-0 items-end gap-4">
    <CoverThumb item={{ title: home.title, coverUrl }} size="lg" />
    <div className="min-w-0 pb-1">
      <p className="font-display text-[44px] leading-none font-bold text-phosphor tabular-nums">
        ×{home.runs.length}
      </p>
      <ul className="mt-2 flex flex-col gap-0.5 text-small text-dust tabular-nums">
        {home.runs.map((run) => (
          <li key={run.playthroughId}>
            <span className="text-bone">{run.year ?? 'Undated'}</span> · {hoursLabel(run.hours)}
          </li>
        ))}
      </ul>
    </div>
  </div>
);

export const C6Replays = ({ model }: { model: HowYouFinishModel }): React.JSX.Element => {
  const r: Replays = model.c6;
  const drilldown = useDrilldown();
  const ready = c6Ready(r);
  const home = r.home;
  const others = r.games.filter((game) => game.gameId !== home?.gameId).slice(0, OTHERS);
  return (
    <InsightCard
      id="how-you-finish.replays"
      title="The games you come home to"
      variant="bare"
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
          'Games with two playthroughs or more, most playthroughs first (then most hours). Each playthrough is listed by the year it started, with its hours. Years between playthroughs need both starts known to the month or better.',
        sample: `${r.sample.n} games with more than one playthrough.`,
        exclusions: ['Starts with no known date show as undated'],
      }}
      onDrilldown={() => {
        const items: DrilldownItem[] = r.games.map((game) => ({
          key: game.gameId,
          gameId: game.gameId,
          title: game.title,
          coverUrl: model.games.get(game.gameId)?.coverUrl ?? null,
          value: plural(game.runs.length, 'playthrough'),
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
      {home && (
        <div className="flex flex-wrap items-end gap-x-12 gap-y-6">
          <HomeGame home={home} coverUrl={model.games.get(home.gameId)?.coverUrl ?? null} />
          {others.length > 0 && (
            <ul
              aria-label="Other games you replayed"
              className="grid min-w-0 flex-1 basis-[28rem] grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] gap-x-6 gap-y-4"
            >
              {others.map((game) => (
                <li key={game.gameId}>
                  <CoverNote
                    title={game.title}
                    coverUrl={model.games.get(game.gameId)?.coverUrl ?? null}
                    detail={`${plural(game.runs.length, 'playthrough')} · ${hoursLabel(game.hours)}`}
                    note={yearsOf(game)}
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </InsightCard>
  );
};
