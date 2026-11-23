import { useMemo } from 'react';
import type { GameId } from '../../../../../shared/entityIds';
import type { SessionStats } from '../../../../../shared/domain/sessionStats';
import type {
  GameListItem,
  SessionsRangeRequest,
  StateEventSummary,
} from '../../../../../shared/types';
import { useSessionsInRange } from '../../../hooks/sessions';
import { useStatsInsights } from '../../../hooks/stats';
import { useNow } from '../../../hooks/useNow';
import { A4Returns } from '../cards/A4Returns';
import { A7HookCurve } from '../cards/A7HookCurve';
import { C10FinishByPrice } from '../cards/C10FinishByPrice';
import { C1SurvivalCurve } from '../cards/C1SurvivalCurve';
import { C2SprintOrSlow } from '../cards/C2SprintOrSlow';
import { C3HltbRatio } from '../cards/C3HltbRatio';
import { C4WhereYouDrop } from '../cards/C4WhereYouDrop';
import { C5PausesThatReturn } from '../cards/C5PausesThatReturn';
import { C6Replays } from '../cards/C6Replays';
import { C7FinishByLength } from '../cards/C7FinishByLength';
import { C9Hangover } from '../cards/C9Hangover';
import {
  a4Ready,
  a7Ready,
  c10Ready,
  c1Ready,
  c2Ready,
  c3Ready,
  c4Ready,
  c5Ready,
  c6Ready,
  c7Ready,
  c9Ready,
  firstMeasuredAtOf,
  howYouFinishModel,
  type FinishSessionInput,
} from '../cards/howYouFinishAdapter';
import { ChapterRow, ChapterSection } from './ChapterSection';

// CAPÍTULO 5 (YOU): «HOW YOU FINISH». ¿Dónde se rompe una partida? Todo el
// historial. Los juegos `endless` van aparte en las tasas de terminados y
// abandonos (regla de la obra).
//
// SLOTS, en este orden (ver kit/README.md):
//   1. C7 «¿Terminas los largos?»                      [hecho]
//   2. C1 «Curva de supervivencia»                     [hecho]
//   3. C10 «¿Terminas más lo que pagas?»               [hecho]
//   4. C3 «HLTB por género y por tramo»                [hecho: sustituyó a «You vs HLTB»]
//   5. C2 «Sprint o fuego lento»                       [hecho]
//   6. C9 «La resaca»                                  [hecho]
//   7. A7 «Tu curva de enganche»                       [hecho; sesiones medidas]
//   Las opcionales («x» de la propuesta), al final:
//   8. A4 «Pausas y regresos»                          [hecho; sesiones medidas]
//   9. C4 «Dónde abandonas»                            [hecho]
//  10. C5 «Pausas que vuelven»                         [hecho]
//  11. C6 «Rejugadas»                                  [hecho]
//
// Los cálculos salen de `cards/howYouFinishAdapter.ts` (DTO de
// `useStatsInsights` + las sesiones medidas desde la primera, que el DTO no
// trae una a una). Maquetación: las tarjetas con datos van de dos en dos, en
// el orden de los slots; las que se quedan en una línea van a lo ancho.

export type HowYouFinishChapterProps = {
  // YouTab todavía los pasa (eran de «You vs HLTB»); las tarjetas leen los
  // hechos compartidos. Se pueden quitar cuando se toque YouTab.
  games?: GameListItem[];
  stateEvents?: StateEventSummary[];
  sessionStats?: Pick<SessionStats, 'iterationSeconds'>;
  onOpenGame?: (gameId: GameId) => void;
};

const DAY_MS = 24 * 60 * 60 * 1000;
const EMPTY_SESSIONS: FinishSessionInput[] = [];

/** De la primera sesión medida a mañana: lo que necesitan A7 y A4. */
const measuredRange = (first: number | null, today: number): SessionsRangeRequest | null => {
  if (first === null) return null;
  const from = new Date(first);
  const now = new Date(today);
  return {
    from: new Date(from.getFullYear(), from.getMonth(), from.getDate()),
    to: new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1),
  };
};

type Slot = { key: string; ready: boolean; node: React.ReactNode };

/** Las tarjetas listas, de dos en dos; las de una línea, a lo ancho y en su sitio. */
const layoutSlots = (slots: readonly Slot[]): React.ReactNode[] => {
  const out: React.ReactNode[] = [];
  let pending: Slot[] = [];
  const flush = (): void => {
    if (pending.length === 0) return;
    out.push(
      <ChapterRow key={pending.map((slot) => slot.key).join('+')} layout="halves">
        {pending.map((slot) => slot.node)}
      </ChapterRow>,
    );
    pending = [];
  };
  for (const slot of slots) {
    if (slot.ready) {
      pending.push(slot);
      if (pending.length === 2) flush();
    } else {
      flush();
      out.push(<div key={slot.key}>{slot.node}</div>);
    }
  }
  flush();
  return out;
};

export const HowYouFinishChapter = (
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- ver HowYouFinishChapterProps
  _props: HowYouFinishChapterProps,
): React.JSX.Element | null => {
  const { insights, isLoading } = useStatsInsights();
  // Sin DTO todavía, la hora del montaje (estable entre renders).
  const mountedAt = useNow(false);
  const now = insights.generatedAt > 0 ? insights.generatedAt : mountedAt;
  const first = firstMeasuredAtOf(insights);
  const dayKey = Math.floor(now / DAY_MS);
  const range = useMemo(() => measuredRange(first, dayKey * DAY_MS), [first, dayKey]);
  const sessionsQuery = useSessionsInRange(range);
  const sessions = sessionsQuery.data ?? EMPTY_SESSIONS;
  const sessionsPending = range !== null && sessionsQuery.isLoading;
  const model = useMemo(
    () => howYouFinishModel(insights, sessions, now),
    [insights, sessions, now],
  );

  const slots: Slot[] = isLoading
    ? []
    : [
        { key: 'c7', ready: c7Ready(model.c7), node: <C7FinishByLength key="c7" model={model} /> },
        { key: 'c1', ready: c1Ready(model.c1), node: <C1SurvivalCurve key="c1" model={model} /> },
        {
          key: 'c10',
          ready: c10Ready(model.c10),
          node: <C10FinishByPrice key="c10" model={model} />,
        },
        { key: 'c3', ready: c3Ready(model.c3), node: <C3HltbRatio key="c3" model={model} /> },
        { key: 'c2', ready: c2Ready(model.c2), node: <C2SprintOrSlow key="c2" model={model} /> },
        { key: 'c9', ready: c9Ready(model.c9), node: <C9Hangover key="c9" model={model} /> },
        ...(sessionsPending
          ? []
          : [
              { key: 'a7', ready: a7Ready(model.a7), node: <A7HookCurve key="a7" model={model} /> },
            ]),
        ...(sessionsPending
          ? []
          : [{ key: 'a4', ready: a4Ready(model.a4), node: <A4Returns key="a4" model={model} /> }]),
        { key: 'c4', ready: c4Ready(model.c4), node: <C4WhereYouDrop key="c4" model={model} /> },
        {
          key: 'c5',
          ready: c5Ready(model.c5),
          node: <C5PausesThatReturn key="c5" model={model} />,
        },
        { key: 'c6', ready: c6Ready(model.c6), node: <C6Replays key="c6" model={model} /> },
      ];

  return (
    <ChapterSection
      id="how-you-finish"
      title="How you finish"
      description="Where a playthrough holds and where it breaks, against the estimates."
      order={3}
    >
      {layoutSlots(slots)}
    </ChapterSection>
  );
};
