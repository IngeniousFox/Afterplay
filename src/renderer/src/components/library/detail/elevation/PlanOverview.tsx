import { Plus } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cn } from '@/lib/utils';
import type { AchievementEntry, GameDetail } from '../../../../../../shared/types';
import { usePlannedGames } from '../../../../hooks/games';
import { useTimeFormat } from '../../../../hooks/settings';
import { useDayNow } from '../../../../hooks/useDayNow';
import { textLinkClass } from '../../../shell/controls';
import { AchievementsSection } from '../AchievementsSection';
import { goToSection } from '../sections';
import { NoAchievements } from '../NoAchievements';
import { NotesSection } from '../NotesSection';
import { SagaSection } from '../SagaSection';
import { useSettledGameLight } from '../../../sessions/tower/useGameLights';
import { SectionTitle, ThingsAboutIt, WhatItIs, WhatPeopleSay } from './AboutSections';
import { AddSpendPopover } from '../AddSpendPopover';
import { upNextPlace, planFigures } from './figures';
import { PlanForYouNote } from './ForYouNote';
import { releaseOf } from './fromGame';
import { SmallTalkEntry } from './GameOverview';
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
import { Deferred, OverviewGrid, PageSection, RailCard, StreetColumn } from './OverviewParts';
import { PanelFigures, type FigureItem } from './PanelFigures';
import { Says } from './Says';
import { Scene } from './Scene';
import type { LengthKey } from './sentences';
import { useAfterFirstPaint, useFinishedGames, type Pace } from './usePlaceData';
import { dayMonthShort } from './words';

// LA PÁGINA DE UN JUEGO DEL PLAN, ENTERA (maqueta C): la misma forma que la de
// un juego de la biblioteca, sin lo que un planeado no tiene (sesiones,
// playthroughs, guardados).
//   · El carril: su solar en la calle de noche, las duraciones como líneas y
//     sus botones, a los lados dos juegos tuyos terminados de un tamaño
//     parecido (cargados cuando el navegador queda libre), y su sitio en el
//     Plan.
//   · Arriba a la derecha, el titular, lo que dice la gente y Talk en una
//     línea, las cifras y la frase de tu ritmo; y «Why you planned it».
//   · Las listas: los logros por ganar | tus notas.
//   · Debajo: lo que es (con el arte al final), For you, la historia y la saga.

export const PlanOverview = ({
  game,
  achievements,
  pace,
  onEditNotes,
  forceAchievements,
}: {
  game: GameDetail;
  achievements: readonly AchievementEntry[] | undefined;
  pace: Pace;
  onEditNotes: () => void;
  /** Montar ya los logros (un aterrizaje en uno de ellos). */
  forceAchievements: boolean;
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
        ? { tip: 'See its achievements', onPress: () => goToSection('achievements') }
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

  // Su sitio en Up next, para su tarjeta.
  const { data: plannedList } = usePlannedGames();
  const place = upNextPlace(
    (plannedList ?? []).map((entry) => ({
      id: entry.id,
      pinnedAt: entry.planPinnedAt ? entry.planPinnedAt.getTime() : null,
    })),
    game.id,
  );
  // Sin salir, el titular ya dice cuándo sale: la tarjeta solo la da de uno ya salido.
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
  // Por qué lo apuntaste: hasta ahora solo era la nota de una fila del historial.
  const why = game.planHistory?.note?.trim() || null;
  const unlocked = achievements?.filter((entry) => entry.unlockedAt !== null).length ?? 0;
  const achievementCount =
    achievements && achievements.length > 0 ? `${unlocked} of ${achievements.length}` : null;

  return (
    <div className="flex flex-col">
      <OverviewGrid>
        {/* ── El carril: cuánto sería y su sitio en el Plan ── */}
        <StreetColumn
          label="How long it would be"
          street={
            <>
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
            </>
          }
        >
          <RailCard id="on-your-plan" title="On your Plan" data-panel-plan="">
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
          </RailCard>
        </StreetColumn>

        {/* ── La página ── */}
        <div className="flex min-w-0 flex-col gap-10">
          <div data-overview-centre className="@container/top min-w-0">
            <div className="grid items-start gap-x-8 gap-y-5 @min-[820px]/top:grid-cols-[minmax(0,1fr)_minmax(280px,380px)]">
              <div className="flex min-w-0 flex-col gap-3">
                <Says headline={big} second={second} rows={[]} tight />
                <WhatPeopleSay game={game}>
                  <SmallTalkEntry gameId={game.id} />
                </WhatPeopleSay>
                <div className="flex flex-col gap-2">
                  <PanelFigures items={figures} dense />
                  {aside && (
                    <p data-fact="aside" className="max-w-[80ch] text-small text-dust">
                      {aside}
                    </p>
                  )}
                </div>
              </div>
              {why && (
                <RailCard
                  id="why-planned"
                  title="Why you planned it"
                  data-plan-why=""
                  link={
                    <button
                      type="button"
                      onClick={() => goToSection('history')}
                      className={textLinkClass}
                    >
                      Edit it in History
                    </button>
                  }
                >
                  <p className="border-l-2 border-phosphor pl-3 text-[15px] leading-[22px] whitespace-pre-line text-bone italic [overflow-wrap:anywhere]">
                    {why}
                  </p>
                  <p className="mt-1.5 text-small text-dust">
                    Written when you added it, {dayMonthShort(plannedAt, now)}.
                  </p>
                </RailCard>
              )}
            </div>
          </div>

          <div className="@container/lists min-w-0">
            <div className="grid items-start gap-x-10 gap-y-12 @min-[860px]/lists:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
              {/* Sí, también en un planeado: el catálogo de Steam responde
                  tengas el juego o no. */}
              <PageSection anchor="achievements" title="Achievements" count={achievementCount}>
                <Deferred
                  mode="idle"
                  force={forceAchievements}
                  placeholderClassName="min-h-[420px]"
                >
                  {achievements && achievements.length === 0 ? (
                    <NoAchievements steamAppId={game.steamAppId} />
                  ) : (
                    <AchievementsSection gameId={game.id} />
                  )}
                </Deferred>
              </PageSection>
              <PageSection anchor="notes" title="Your notes">
                <NotesSection notes={game.notes} onEdit={onEditNotes} variant="margin" />
              </PageSection>
            </div>
          </div>
        </div>
      </OverviewGrid>

      {/* ── A todo el ancho: lo que es, For you, su historia y la saga ── */}
      <div
        data-overview-second
        className="mt-16 flex flex-col gap-16 border-t border-line pt-10 [&>section+section]:border-t [&>section+section]:border-line [&>section+section]:pt-10"
      >
        <PageSection anchor="about" title="About">
          <div className="flex flex-col gap-10">
            <WhatItIs
              game={game}
              owned={false}
              hideTimes
              hideRelease
              withSaga={false}
              wide
              titled={false}
            />
            <ThingsAboutIt gameId={game.id} />
          </div>
        </PageSection>

        <PageSection anchor="for-you" title="For you">
          <PlanForYouNote
            gameId={game.id}
            inPanel
            empty={
              <p className="text-body text-dust">
                Nothing to say about it yet. It needs a few more finished games like it.
              </p>
            }
          />
        </PageSection>

        <HistorySection game={game} now={now} owned={false} />

        {series > 0 && (
          <section aria-label="The saga" className="empty:hidden">
            <SagaSection
              game={game}
              heading={<SectionTitle className="mb-0">The saga</SectionTitle>}
            />
          </section>
        )}
      </div>
    </div>
  );
};
