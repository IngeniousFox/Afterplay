import { useMemo, useState } from 'react';
import type { AchievementEntry, GameDetail } from '../../../../../../shared/types';
import { LazyTalkGameEntry } from '../../../talk/LazyTalkGameEntry';
import { NotesSection } from '../NotesSection';
import { SectionTitle, WhatItIs, WhatPeopleSay } from './AboutSections';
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
}: {
  game: GameDetail;
  achievements: readonly AchievementEntry[] | undefined;
  pace: Pace;
  onEditNotes: () => void;
  history: React.ReactNode;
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

  return (
    <div className="flex flex-col">
      <div className="mt-4.5 grid grid-cols-1 items-start gap-x-14 gap-y-7 min-[1200px]:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)] min-[1200px]:items-end">
        <div className="min-w-0 overflow-x-auto pb-1">
          <PlanPlotSection game={game} ratio={pace.ratio} />
        </div>
        <Says headline={big} second={second} rows={rows}>
          <PlanForYouNote gameId={game.id} />
          <LazyTalkGameEntry gameId={game.id} className="mt-5" />
        </Says>
      </div>

      <div className="mt-14 grid grid-cols-1 items-start gap-x-14 gap-y-12 min-[1200px]:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
        <section aria-labelledby="your-notes" className="min-w-0">
          <SectionTitle id="your-notes">Your notes</SectionTitle>
          <NotesSection notes={game.notes} onEdit={onEditNotes} variant="margin" />
        </section>
        <section aria-labelledby="every-change" className="min-w-0">
          <SectionTitle id="every-change">History</SectionTitle>
          {history}
        </section>
      </div>

      <div className="mt-14 grid grid-cols-1 items-start gap-x-14 gap-y-12 border-t border-line pt-8 min-[1200px]:grid-cols-[minmax(0,1.12fr)_minmax(0,0.88fr)]">
        <WhatItIs game={game} owned={false} />
        <WhatPeopleSay game={game} />
      </div>
    </div>
  );
};
