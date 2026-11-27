import { useMemo, useState } from 'react';
import type { AchievementEntry, GameDetail } from '../../../../../../shared/types';
import { LazyTalkGameEntry } from '../../../talk/LazyTalkGameEntry';
import { NotesSection } from '../NotesSection';
import { usePlannedGames } from '../../../../hooks/games';
import { HowLongToBeatCard } from '../HowLongToBeatCard';
import { SectionTitle, WhatItIs, WhatPeopleSay } from './AboutSections';
import { planFigures, upNextPlace } from './figures';
import { PanelFigures, type FigureItem } from './PanelFigures';
import { PlanForYouNote } from './ForYouNote';
import { releaseOf } from './fromGame';
import { Plot } from './Plot';
import { useSettledGameLight } from '../../../sessions/tower/useGameLights';
import {
  atYourPace,
  buildPlot,
  nextToYours,
  onYourPlan,
  pickNeighbours,
  planHeadline,
} from './lot';
import { Says, type SaysRow } from './Says';
import { mostPeopleTake } from './sentences';
import { useAfterFirstPaint, useFinishedGames, type Pace } from './usePlaceData';

// EL OVERVIEW DE UN JUEGO DEL PLAN (B3): el solar con el contorno de lo que
// sería a tu ritmo y, para dar escala, edificios tuyos de un tamaño parecido
// (cargados cuando el navegador queda libre, nunca en el primer pintado); a
// la derecha lo que dice; bajo el pliegue, tus notas, lo que es el juego, lo
// que dice la gente y su historial.

/** El solar, con sus vecinos. También lo usa un juego tuyo que aún no tiene horas. */
export const PlanPlotSection = ({
  game,
  ratio,
}: {
  game: GameDetail;
  ratio: number;
}): React.JSX.Element => {
  const ready = useAfterFirstPaint();
  const finished = useFinishedGames(ready);
  const release = releaseOf(game);
  const hltb = { main: game.hltbMain, extras: game.hltbMainExtras, full: game.hltbCompletionist };
  const plot = useMemo(() => {
    const yours = (game.hltbMain ?? 0) * ratio;
    return buildPlot({
      hltb,
      ratio,
      release,
      neighbours: finished && yours > 0 ? pickNeighbours(finished, yours, game.id) : [],
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finished, ratio, game]);
  const light = useSettledGameLight(game.id, game.coverUrl);
  return <Plot plot={plot} coverUrl={game.coverUrl} light={light} />;
};

export const PlanOverview = ({
  game,
  achievements,
  pace,
  onEditNotes,
  history,
  onOpenAchievements,
}: {
  game: GameDetail;
  achievements: readonly AchievementEntry[] | undefined;
  pace: Pace;
  onEditNotes: () => void;
  history: React.ReactNode;
  onOpenAchievements: () => void;
}): React.JSX.Element => {
  const [now] = useState(() => Date.now());
  const ready = useAfterFirstPaint();
  const finished = useFinishedGames(ready);
  const release = releaseOf(game);
  const main = game.hltbMain && game.hltbMain > 0 ? game.hltbMain : null;
  const yours = main ? main * pace.ratio : null;
  const [big, second] = planHeadline({ now, main, ratio: pace.ratio, release });

  const rows: SaysRow[] = [];
  if (yours && !release.unreleased)
    rows.push({ key: 'pace', label: 'At your pace', value: atYourPace(yours, pace) });
  const take = mostPeopleTake({
    main: game.hltbMain,
    extras: game.hltbMainExtras,
    full: game.hltbCompletionist,
  });
  if (take) rows.push({ key: 'take', label: 'Most people take', value: take });
  const next =
    yours && finished
      ? nextToYours(
          finished.filter((f) => f.gameId !== game.id),
          yours,
        )
      : null;
  if (next) rows.push({ key: 'next', label: 'Next to yours', value: next });
  rows.push({
    key: 'plan',
    label: 'On your Plan',
    value: onYourPlan(
      (game.planHistory?.plannedAt ?? game.addedAt).getTime(),
      game.planPinnedAt !== null,
      now,
    ),
  });
  if (achievements && achievements.length > 0) {
    const unlocked = achievements.filter((entry) => entry.unlockedAt !== null).length;
    rows.push({
      key: 'achievements',
      label: 'Achievements',
      value:
        unlocked > 0
          ? `${achievements.length - unlocked} of ${achievements.length} to earn`
          : `${achievements.length} to earn`,
    });
  }
  if (game.totalSpend > 0)
    rows.push({ key: 'spent', label: 'Already spent', value: `€${game.totalSpend.toFixed(2)}` });

  const { data: plannedList } = usePlannedGames();
  const place = upNextPlace(
    (plannedList ?? []).map((entry) => ({
      id: entry.id,
      pinnedAt: entry.planPinnedAt ? entry.planPinnedAt.getTime() : null,
    })),
    game.id,
  );
  const toEarn =
    achievements && achievements.length > 0
      ? achievements.filter((entry) => entry.unlockedAt === null).length
      : null;
  const figures: FigureItem[] = planFigures({
    now,
    plannedAt: (game.planHistory?.plannedAt ?? game.addedAt).getTime(),
    achievementsToEarn: toEarn,
    spent: game.totalSpend,
    place,
  }).map((figure) => ({
    key: figure.key,
    label: figure.label,
    value: figure.value,
    format: figure.format,
    sub: figure.sub,
    still: figure.key === 'waiting' || figure.key === 'place',
    action:
      figure.goes === 'achievements'
        ? { tip: 'Open its achievements', onPress: onOpenAchievements }
        : figure.goes === 'spend'
          ? { spendGameId: game.id }
          : undefined,
  }));
  // Lo que no tiene cifra de la que colgar (a tu ritmo en semanas, junto a
  // los tuyos), en una sola línea bajo las cifras.
  const aside = rows
    .filter((row) => row.key === 'pace' || row.key === 'next')
    .map((row) => `${String(row.value)}.`)
    .join(' ');

  return (
    <div className="flex flex-col">
      <div className="mt-3 grid grid-cols-1 items-start gap-x-12 gap-y-8 min-[1360px]:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
        <div className="min-w-0 overflow-x-auto pb-1">
          <PlanPlotSection game={game} ratio={pace.ratio} />
        </div>
        <div data-working-panel className="flex min-w-0 flex-col gap-5">
          <Says headline={big} second={second} rows={[]} tight />
          <div className="flex flex-col gap-2">
            <PanelFigures items={figures} />
            {aside && (
              <p data-fact="aside" className="max-w-[80ch] text-small text-dust">
                {aside}
              </p>
            )}
          </div>
          <div className="grid grid-cols-1 items-start gap-5 min-[1100px]:grid-cols-2">
            <div className="flex min-w-0 flex-col gap-5">
              <HowLongToBeatCard game={game} markerHours={0} markerScope="total" />
            </div>
            <div className="flex min-w-0 flex-col gap-5">
              <section aria-labelledby="your-notes" className="min-w-0">
                <h3 id="your-notes" className="mb-2 text-small font-semibold text-dust">
                  Your notes
                </h3>
                <NotesSection notes={game.notes} onEdit={onEditNotes} variant="margin" />
              </section>
              <PlanForYouNote gameId={game.id} />
              <LazyTalkGameEntry gameId={game.id} />
            </div>
          </div>
        </div>
      </div>

      <section aria-labelledby="every-change" className="mt-12 min-w-0">
        <SectionTitle id="every-change">History</SectionTitle>
        {history}
      </section>

      <div className="mt-12 grid grid-cols-1 items-start gap-x-14 gap-y-12 border-t border-line pt-8 min-[1200px]:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
        <WhatItIs game={game} owned={false} />
        <WhatPeopleSay game={game} />
      </div>
    </div>
  );
};
