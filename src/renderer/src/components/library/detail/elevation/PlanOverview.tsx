import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import type { AchievementEntry, GameDetail } from '../../../../../../shared/types';
import { usePlannedGames } from '../../../../hooks/games';
import { useTimeFormat } from '../../../../hooks/settings';
import { useDayNow } from '../../../../hooks/useDayNow';
import { textLinkClass } from '../../../shell/controls';
import { LazyTalkGameEntry } from '../../../talk/LazyTalkGameEntry';
import { NotesSection } from '../NotesSection';
import { SagaSection } from '../SagaSection';
import { useSettledGameLight } from '../../../sessions/tower/useGameLights';
import { SectionTitle, WhatItIs, WhatPeopleSay } from './AboutSections';
import { AddSpendPopover } from '../AddSpendPopover';
import { upNextPlace, planFigures } from './figures';
import { PlanForYouNote } from './ForYouNote';
import { releaseOf } from './fromGame';
import { HistorySection } from './HistorySection';
import { LengthChooser } from './LengthChooser';
import { defaultLength, lengthsOf, lengthSub } from './lengths';
import {
  atYourPace,
  finishedNeighbours,
  nextToYours,
  planHeadline,
  plotDaysAway,
  plotSign,
  releaseLine,
  upNextWords,
} from './lot';
import { finishedStreet } from './neighbours';
import { OverviewGrid, PanelHeading, StreetColumn, WorkingPanel } from './OverviewParts';
import { PanelFigures, type FigureItem } from './PanelFigures';
import { Says } from './Says';
import { Scene } from './Scene';
import type { LengthKey } from './sentences';
import { useAfterFirstPaint, useFinishedGames, type Pace } from './usePlaceData';

// EL OVERVIEW DE UN JUEGO DEL PLAN, PARA ESCRITORIO: las mismas tres zonas que
// el de un juego de la biblioteca.
//   · izquierda, cuánto sería: su solar en la calle de noche, las duraciones
//     como líneas y sus botones, y a los lados dos juegos tuyos terminados de
//     un tamaño parecido (cargados cuando el navegador queda libre);
//   · centro, lo que ayuda a decidir: el titular, las cifras, la frase de tu
//     ritmo, lo que es el juego con sus capturas y su historia;
//   · derecha, el panel: su sitio en el Plan, tus notas, For you y Talk, y lo
//     que dice la gente.
// Debajo, a todo el ancho, la saga, si la tiene.

export const PlanOverview = ({
  game,
  achievements,
  pace,
  onEditNotes,
  onOpenNotes,
  onOpenAchievements,
}: {
  game: GameDetail;
  achievements: readonly AchievementEntry[] | undefined;
  pace: Pace;
  onEditNotes: () => void;
  onOpenNotes: () => void;
  onOpenAchievements: () => void;
}): React.JSX.Element => {
  const { data: timeFormat = '24h' } = useTimeFormat();
  // El «hoy» de la fecha de salida: cambia a medianoche con la ficha abierta (REL-H1).
  const now = useDayNow('calendar');
  const ready = useAfterFirstPaint();
  const finished = useFinishedGames(ready);
  const light = useSettledGameLight(game.id, game.coverUrl);
  const release = releaseOf(game, new Date(now));
  const hltb = { main: game.hltbMain, extras: game.hltbMainExtras, full: game.hltbCompletionist };
  const main = game.hltbMain && game.hltbMain > 0 ? game.hltbMain : null;
  const yours = main ? main * pace.ratio : null;
  const [big, second] = planHeadline({ now, main, ratio: pace.ratio, release });
  const sign = plotSign(hltb, release, now);

  // Las duraciones y cuál se eligió (vista de esta ficha: no se guarda).
  const lengths = lengthsOf(hltb);
  const [picked, setPicked] = useState<LengthKey | null>(null);
  const chosenKey =
    picked && lengths.some((length) => length.key === picked) ? picked : defaultLength(lengths);
  const chosen = lengths.find((length) => length.key === chosenKey) ?? null;

  // Los vecinos: dos terminados tuyos de un tamaño parecido a lo que sería a tu ritmo.
  const target = chosen && !release.unreleased ? chosen.hours * pace.ratio : 0;
  const neighbours = useMemo(
    () =>
      finished && target > 0
        ? finishedStreet(finishedNeighbours(finished, target, game.id))
        : { prev: null, next: null },
    [finished, target, game.id],
  );

  // Las cifras, con lo que la frase de tu ritmo añade debajo.
  const toEarn =
    achievements && achievements.length > 0
      ? achievements.filter((entry) => entry.unlockedAt === null).length
      : null;
  const plannedAt = (game.planHistory?.plannedAt ?? game.addedAt).getTime();
  const figures: FigureItem[] = planFigures({
    now,
    plannedAt,
    achievementsToEarn: toEarn,
    spent: game.spentBy,
  }).map((figure) => ({
    key: figure.key,
    label: figure.label,
    value: figure.value,
    format: figure.format,
    sub: figure.sub,
    still: figure.key === 'waiting',
    action:
      figure.goes === 'achievements'
        ? { tip: 'Open its achievements', onPress: onOpenAchievements }
        : figure.goes === 'spend'
          ? { spendGameId: game.id }
          : undefined,
  }));
  const aside = [
    yours && !release.unreleased ? atYourPace(yours, pace) : null,
    yours && finished
      ? nextToYours(
          finished.filter((f) => f.gameId !== game.id),
          yours,
        )
      : null,
  ]
    .filter(Boolean)
    .map((line) => `${line as string}.`)
    .join(' ');

  // Su sitio en Up next, para el panel.
  const { data: plannedList } = usePlannedGames();
  const place = upNextPlace(
    (plannedList ?? []).map((entry) => ({
      id: entry.id,
      pinnedAt: entry.planPinnedAt ? entry.planPinnedAt.getTime() : null,
    })),
    game.id,
  );
  // Sin salir, el titular ya dice cuándo sale: el panel solo la da de uno ya salido.
  const released = release.unreleased ? null : releaseLine(release, now);

  // Una sola explicación bajo la calle: sin tiempos, la del recuadro de «How
  // long to beat» (que, sin salir, dice por qué); sin salir pero con tiempos,
  // la leyenda.
  const legend = [
    sign
      ? release.unreleased && lengths.length > 0
        ? sign.caption
        : null
      : 'The dashed outline is its plot, as tall as the length you picked.',
    neighbours.prev || neighbours.next
      ? 'The buildings beside it are games you finished that took you about as long.'
      : null,
  ]
    .filter(Boolean)
    .join(' ');

  const series = game.igdbCollections?.length ?? 0;

  return (
    <div className="flex flex-col">
      <OverviewGrid>
        {/* ── Izquierda: cuánto sería ── */}
        <StreetColumn label="How long it would be">
          <Scene
            title={game.title}
            coverUrl={game.coverUrl}
            light={light}
            now={now}
            timeFormat={timeFormat}
            elevation={null}
            plot={{ hltb, hours: chosen?.hours ?? null, sign: sign?.sign ?? null }}
            chosen={chosen?.key ?? null}
            neighbours={neighbours}
            hot={null}
            onHot={() => {}}
            onPickBand={() => {}}
          />
          <LengthChooser
            gameId={game.id}
            lengths={lengths}
            chosen={chosen?.key ?? null}
            onChoose={setPicked}
            subOf={(length) =>
              lengthSub({
                now,
                unplayed: true,
                finished: false,
                hours: 0,
                target: length.hours,
                crossing: null,
                ratio: pace.ratio,
              })
            }
            emptyText={
              release.unreleased
                ? plotDaysAway(release, now) === 0
                  ? 'It comes out today, so nobody has timed it yet and the plot has no lines.'
                  : 'It is not out yet, so nobody has timed it and the plot has no lines.'
                : undefined
            }
          />
          {legend && (
            <p data-overview-legend className="text-small text-dust">
              {legend}
            </p>
          )}
        </StreetColumn>

        {/* ── Centro: lo que ayuda a decidir ── */}
        <div data-overview-centre className="flex min-w-0 flex-col gap-3">
          <Says headline={big} second={second} rows={[]} tight />
          <div className="flex flex-col gap-2">
            <PanelFigures items={figures} dense />
            {aside && (
              <p data-fact="aside" className="max-w-[80ch] text-small text-dust">
                {aside}
              </p>
            )}
          </div>
          <div className="mt-5 flex flex-col gap-12">
            <WhatItIs game={game} owned={false} hideTimes hideRelease withSaga={false} wide />
            <HistorySection game={game} now={now} owned={false} />
          </div>
        </div>

        {/* ── Derecha: el panel ── */}
        <WorkingPanel label="On your Plan">
          <section aria-labelledby="on-your-plan" data-panel-plan className="min-w-0">
            <PanelHeading id="on-your-plan">On your Plan</PanelHeading>
            <dl className="m-0 grid grid-cols-[minmax(0,88px)_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2 text-[14px] leading-5">
              <dt className="text-small text-dust">Up next</dt>
              <dd data-panel-up-next className="m-0 text-bone">
                {upNextWords(place)}
              </dd>
              {released && (
                <>
                  <dt className="text-small text-dust">Release</dt>
                  <dd data-panel-release className="m-0 text-bone [overflow-wrap:anywhere]">
                    {released}
                  </dd>
                </>
              )}
            </dl>
            {/* Apuntar un gasto (una reserva, un pase de temporada) sin tenerlo aún. */}
            <AddSpendPopover
              gameId={game.id}
              triggerClassName={cn(textLinkClass, 'mt-2 inline-flex min-h-9 items-center gap-1.5')}
              trigger={
                <>
                  <Plus aria-hidden size={14} />
                  Add spend
                </>
              }
            />
          </section>

          <section aria-labelledby="your-notes" className="min-w-0">
            <PanelHeading
              id="your-notes"
              link={
                <button type="button" onClick={onOpenNotes} className={textLinkClass}>
                  Open Notes
                </button>
              }
            >
              Your notes
            </PanelHeading>
            <NotesSection notes={game.notes} onEdit={onEditNotes} variant="margin" />
          </section>

          <section aria-labelledby="for-you-panel" className="min-w-0">
            <PanelHeading id="for-you-panel">For you</PanelHeading>
            <PlanForYouNote
              gameId={game.id}
              inPanel
              empty={
                <p className="text-small text-dust">
                  Nothing to say about it yet. It needs a few more finished games like it.
                </p>
              }
            />
            <LazyTalkGameEntry gameId={game.id} className="mt-3" />
          </section>

          <section data-panel-ratings className="min-w-0">
            <WhatPeopleSay game={game} inPanel />
          </section>
        </WorkingPanel>
      </OverviewGrid>

      {/* ── La segunda pantalla: la saga, si la tiene ── */}
      {series > 0 && (
        <div data-overview-second className="mt-14 border-t border-line pt-2 empty:hidden">
          <SagaSection
            game={game}
            heading={<SectionTitle className="mb-0">The saga</SectionTitle>}
          />
        </div>
      )}
    </div>
  );
};
