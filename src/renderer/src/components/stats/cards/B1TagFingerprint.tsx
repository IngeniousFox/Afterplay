import { useMemo } from 'react';
import {
  B1_MIN_TAG_GAMES,
  B1_UNPLAYED_HOURS,
  hoursByGame,
  startYearOf,
  tagFingerprint,
  type TagScore,
} from '../../../../../shared/domain/insights';
import { useStatsInsights } from '../../../hooks/stats';
import { formatHours, formatRatio, InsightCard, useDrilldown, type DrilldownItem } from '../kit';
import { gameIndexOf, toInsightLibrary, toInsightPlaythroughs } from './whatYouPlayedAdapter';
import { BarRows, type BarRowItem } from './whatYouPlayedRows';

// B1 «TU HUELLA DE ETIQUETAS» (sustituye al radar de géneros). Las etiquetas
// de Steam (con sus votos) o, sin ellas, los géneros de IGDB, ponderados por
// horas y comparados con su peso en tu biblioteca (lift): lo que sale es lo
// que juegas MÁS de lo que tu biblioteca haría esperar. Al lado, lo que
// compras y no juegas (comprados con menos de 2 h, de todo el historial).
// Cálculo: shared/domain/insights/tagFingerprint.ts.
//
// Year: solo las partidas que empezaron ese año. Device: solo las horas
// medidas en ese PC (lo tecleado no tiene dispositivo).

const ROWS = 6;

export const B1TagFingerprint = ({
  year,
  deviceId,
}: {
  year: number | 'all';
  deviceId: string | null;
}): React.JSX.Element => {
  const { insights } = useStatsInsights();
  const drilldown = useDrilldown();

  const { fingerprint, hours, index } = useMemo(() => {
    const playthroughs = toInsightPlaythroughs(insights, { deviceId });
    const scoped =
      year === 'all' ? playthroughs : playthroughs.filter((pt) => startYearOf(pt) === year);
    return {
      fingerprint: tagFingerprint(playthroughs, toInsightLibrary(insights), {
        year: year === 'all' ? null : year,
      }),
      hours: hoursByGame(scoped),
      index: gameIndexOf(insights),
    };
  }, [insights, year, deviceId]);

  const scopeLabel = year === 'all' ? 'your hours' : `the games you started in ${year}`;

  const openTag = (tag: TagScore, kind: 'played' | 'unplayed'): void => {
    const items: DrilldownItem[] = tag.gameIds
      .map((gameId) => {
        const game = index.get(gameId);
        const played = kind === 'played' ? (hours.get(gameId) ?? 0) : (game?.totalHours ?? 0);
        return { gameId, game, played };
      })
      .sort(
        (a, b) => b.played - a.played || (a.game?.title ?? '').localeCompare(b.game?.title ?? ''),
      )
      .map(({ gameId, game, played }) => ({
        key: gameId,
        gameId,
        title: game?.title ?? 'Unknown game',
        coverUrl: game?.coverUrl ?? null,
        value: formatHours(played),
        detail: kind === 'unplayed' ? 'Bought, barely played' : undefined,
      }));
    drilldown.open({
      title: kind === 'played' ? `${tag.tag} in ${scopeLabel}` : `${tag.tag}: bought, not played`,
      subtitle:
        kind === 'played'
          ? `${formatRatio(tag.lift)} its weight in your library · hours ${deviceId ? 'measured on this device' : 'measured and logged'}`
          : `Bought games with under ${B1_UNPLAYED_HOURS}h played, all time`,
      items,
    });
  };

  const rowsOf = (scores: readonly TagScore[], kind: 'played' | 'unplayed'): BarRowItem[] => {
    const top = scores.slice(0, ROWS);
    const max = Math.max(...top.map((score) => score.lift), 1);
    return top.map((score) => ({
      key: score.tag,
      label: score.tag,
      fraction: score.lift / max,
      value: formatRatio(score.lift),
      tone: kind === 'played' ? 'phosphor' : 'tube',
      ariaLabel: `${score.tag}: ${formatRatio(score.lift)} its weight in your library, ${score.gameIds.length} games. See the games`,
      onSelect: () => openTag(score, kind),
    }));
  };

  const top = fingerprint.top;
  return (
    <InsightCard
      id="what-you-played.tag-fingerprint"
      title="Your tag fingerprint"
      aside={year === 'all' ? 'All time' : `Started in ${year}`}
      sample={{
        n: fingerprint.sample.n,
        unit: 'played game with tags',
        unitPlural: 'played games with tags',
        min: fingerprint.sample.min,
      }}
      empty={fingerprint.sample.enough && !top}
      insufficientText={
        fingerprint.sample.enough && !top
          ? `No tag shows up in ${B1_MIN_TAG_GAMES} or more of the games you played.`
          : undefined
      }
      conclusion={
        top &&
        (year === 'all' ? (
          <>
            What defines you is <b>{top.tag}</b>: it weighs <b>{formatRatio(top.lift)}</b> more in
            your hours than in your library.
          </>
        ) : (
          <>
            Among the games you started in {year}, <b>{top.tag}</b> defined you: it weighs{' '}
            <b>{formatRatio(top.lift)}</b> more in their hours than in your library.
          </>
        ))
      }
      howCalculated={{
        formula: (
          <>
            Each Steam tag weighs its votes ÷ the votes of that game&apos;s top tag; games without
            Steam tags use their IGDB genres. A tag&apos;s share of your hours ÷ its share of your
            whole library is its lift: the bars show what you play more than your library would
            suggest.
          </>
        ),
        sample:
          year === 'all'
            ? 'Library games with hours and at least one tag or genre.'
            : `Playthroughs started in ${year} (any dated start), with hours and a tag or genre.`,
        exclusions: [
          `Tags found on fewer than ${B1_MIN_TAG_GAMES} games`,
          deviceId
            ? 'Hand-logged and imported hours: only time measured on this device counts'
            : 'Hand-logged hours count as weight: this is taste, not a timeline',
          `“Bought, not played”: purchased games with under ${B1_UNPLAYED_HOURS}h, counted by game, all time`,
        ],
      }}
      onDrilldown={top ? () => openTag(top, 'played') : undefined}
      drilldownLabel={top ? `See the ${top.tag} games` : undefined}
    >
      <div className="grid gap-x-8 gap-y-5 min-[880px]:grid-cols-2">
        <section aria-label="What you play">
          <h4 className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-small font-semibold text-bone">
            What you play
            <span className="font-normal text-dust">× its weight in your library</span>
          </h4>
          <BarRows items={rowsOf(fingerprint.played, 'played')} label="Tags you play most" />
        </section>
        <section aria-label="What you buy and don't play">
          <h4 className="mb-1.5 flex flex-wrap items-baseline justify-between gap-x-3 text-small font-semibold text-bone">
            What you buy and don&apos;t play
            <span className="font-normal text-dust">
              {fingerprint.unplayedGames} bought, under {B1_UNPLAYED_HOURS}h
            </span>
          </h4>
          {fingerprint.unplayed.length > 0 ? (
            <BarRows
              items={rowsOf(fingerprint.unplayed, 'unplayed')}
              label="Tags you buy and leave unplayed"
            />
          ) : (
            <p className="py-1.5 text-small text-dust">
              {fingerprint.unplayedGames === 0
                ? 'Every game you bought has at least a couple of hours in it.'
                : `No tag repeats across ${B1_MIN_TAG_GAMES} of the games you bought and left.`}
            </p>
          )}
        </section>
      </div>
    </InsightCard>
  );
};
