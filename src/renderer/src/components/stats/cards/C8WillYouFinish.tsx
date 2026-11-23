import { cn } from '@/lib/utils';
import {
  C8_IDLE_DAYS,
  C8_MIN_SIMILAR,
  type FinishChance,
  type FinishChances,
} from '../../../../../shared/domain/insights/survival';
import { CoverThumb, InsightCard, plural, useDrilldown } from '../kit';

// C8 · WILL YOU FINISH IT? De lo que estás jugando ahora, qué tiene pinta de
// acabar bien: para cada partida en marcha, cuántas veces terminas TÚ las que
// llegan a ese punto de la historia (C1) y, si lleva semanas parada, cuántas
// veces vuelves tras un parón así (A4). Con pocos juegos parecidos dice «not
// sure yet» en vez de dar una cifra.
//
// Sin caja (variant 'bare'): una fila de portadas de lo que juegas, cada una
// con su «8 in 10» debajo.

/** Filas a la vista: las partidas tocadas más recientemente. */
const VISIBLE_ROWS = 6;

const VERDICT = {
  likely: { dot: 'bg-st-beaten', label: 'Likely' },
  'toss-up': { dot: 'bg-phosphor', label: 'Could go either way' },
  unlikely: { dot: 'bg-st-dropped', label: 'Unlikely' },
  unknown: { dot: 'border border-dashed border-dust', label: 'Not sure yet' },
} as const;

const inTen = (chance: number): string => `${Math.round(chance * 10)} in 10`;

/** Lo mismo que `whereOf`, en corto para caber bajo la portada. */
const shortWhereOf = (item: FinishChance): string => {
  if (item.progress === null) return 'No HLTB time';
  const where = `${Math.round(item.progress)}% of the story`;
  if (item.idleDays !== null && item.idleDays >= C8_IDLE_DAYS)
    return `${where}, ${Math.floor(item.idleDays)} days away`;
  return where;
};

const whereOf = (item: FinishChance): string => {
  if (item.progress === null) return 'No HLTB time to measure how far you are';
  const where = `You're at ${Math.round(item.progress)}% of the story`;
  if (item.idleDays !== null && item.idleDays >= C8_IDLE_DAYS)
    return `${where} and ${Math.floor(item.idleDays)} days away`;
  return where;
};

export const C8WillYouFinish = ({
  result,
  lastActivity,
  covers,
}: {
  /** `finishChances` (survival.ts) con tus regresos (A4) de las sesiones medidas. */
  result: FinishChances;
  /** Última actividad por juego (sesión medida o estado fechado), para ordenar. */
  lastActivity: ReadonlyMap<string, number>;
  covers: ReadonlyMap<string, string | null>;
}): React.JSX.Element => {
  const drilldown = useDrilldown();

  // Lo tocado hace menos primero: es «lo que estás jugando» de verdad.
  const ordered = [...result.items].sort(
    (a, b) =>
      (lastActivity.get(b.gameId) ?? 0) - (lastActivity.get(a.gameId) ?? 0) ||
      a.title.localeCompare(b.title),
  );
  const visible = ordered.slice(0, VISIBLE_ROWS);
  const known = result.items.filter((item) => item.chance !== null);
  const likely = known.filter((item) => item.verdict === 'likely');
  const best = [...known].sort((a, b) => (b.chance ?? 0) - (a.chance ?? 0))[0];

  const conclusion =
    known.length === 0 ? (
      <>
        Too few games like these have ended yet to say how they will go. Each needs {C8_MIN_SIMILAR}{' '}
        similar ones you finished or dropped.
      </>
    ) : result.items.length === 1 ? (
      <>
        <b>{best.title}</b>: you finish <b>{inTen(best.chance ?? 0)}</b> of the games that get this
        far.
      </>
    ) : likely.length === result.items.length ? (
      <>
        All <b>{plural(likely.length, 'game')}</b> you are playing look set to end well. Best odds:{' '}
        <b>{best.title}</b>, {inTen(best.chance ?? 0)}.
      </>
    ) : likely.length > 0 ? (
      <>
        <b>
          {likely.length} of the {plural(result.items.length, 'game')}
        </b>{' '}
        you are playing {likely.length === 1 ? 'looks' : 'look'} set to end well. Best odds:{' '}
        <b>{best.title}</b>, {inTen(best.chance ?? 0)}.
      </>
    ) : (
      <>
        Best odds among what you are playing: <b>{best.title}</b>, {inTen(best.chance ?? 0)}. The
        rest is still open.
      </>
    );

  return (
    <InsightCard
      id="whats-next.will-you-finish"
      variant="bare"
      title="Will you finish it?"
      conclusion={conclusion}
      sample={{
        n: result.items.length,
        unit: 'game you are playing',
        unitPlural: 'games you are playing',
        min: 1,
      }}
      insufficientText="Start a game and this shows how likely you are to finish it."
      howCalculated={{
        formula: (
          <>
            For each game you are playing: of your games that reached the same share of their
            HowLongToBeat time, how many you finished (finished ÷ finished + dropped later). If you
            haven&apos;t played it in {C8_IDLE_DAYS} days or more, that is multiplied by how often
            you come back after a break that long, from your measured sessions.
          </>
        ),
        sample: `${plural(result.items.length, 'game')} you are playing, ${known.length} with enough similar games.`,
        exclusions: [
          'Endless games.',
          `Fewer than ${C8_MIN_SIMILAR} similar games: "not sure yet" instead of a number.`,
          'Hours include those logged by hand: this is how far you got, not when.',
        ],
      }}
      onDrilldown={() =>
        drilldown.open({
          title: 'What you are playing',
          subtitle: 'Your odds of finishing, from your own history',
          items: ordered.map((item) => ({
            key: item.playthroughId,
            gameId: item.gameId,
            title: item.title,
            coverUrl: covers.get(item.gameId) ?? null,
            value: item.chance !== null ? inTen(item.chance) : 'Not sure yet',
            detail: `${whereOf(item)} · ${plural(item.similar, 'similar game')}`,
          })),
        })
      }
    >
      <ul className="afterplay-c8-rows flex flex-wrap gap-x-5 gap-y-6">
        {visible.map((item) => (
          <li
            key={item.playthroughId}
            className="flex w-[124px] flex-col items-start gap-2"
            data-verdict={item.verdict}
          >
            <CoverThumb
              item={{ title: item.title, coverUrl: covers.get(item.gameId) ?? null }}
              size="lg"
              className={cn(item.chance === null && 'opacity-60')}
            />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span
                className={cn(
                  'font-display text-[30px] leading-none font-bold tabular-nums',
                  item.chance === null ? 'text-dust' : 'text-bone',
                )}
              >
                {item.chance !== null ? inTen(item.chance) : '?'}
              </span>
              <span className="flex items-center gap-1.5 text-small text-dust">
                <span
                  className={cn('size-2 flex-none rounded-full', VERDICT[item.verdict].dot)}
                  aria-hidden
                />
                {VERDICT[item.verdict].label}
              </span>
              <span className="mt-1 text-small font-semibold break-words text-bone">
                {item.title}
              </span>
              <span className="text-micro text-dust">{shortWhereOf(item)}</span>
            </span>
          </li>
        ))}
      </ul>
      {ordered.length > visible.length && (
        <p className="mt-2 text-small text-dust">
          Showing the {visible.length} you touched most recently, of{' '}
          {plural(ordered.length, 'game')} in progress.
        </p>
      )}
    </InsightCard>
  );
};
