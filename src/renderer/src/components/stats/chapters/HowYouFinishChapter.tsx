import { useMemo } from 'react';
import { cn } from '@/lib/utils';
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
import { useAllSessions } from '../cards/useAllSessions';
import { ChapterSection } from './ChapterSection';

// CAPÍTULO 5 (YOU): «HOW YOU FINISH». ¿Dónde se rompe una partida? Todo el
// historial. Los juegos `endless` van aparte en las tasas de terminados y
// abandonos (regla de la obra).
//
// SLOTS, en orden de jerarquía (ver kit/README.md):
//   1. C1 «Curva de supervivencia»           pieza principal (feature), a lo ancho
//   2. C7 «¿Terminas los largos?»            sin caja ┐ una banda de cifras
//   3. C10 «¿Terminas más lo que pagas?»     sin caja ┘ grandes, fundidas
//   4. C9 «La resaca»                        sin caja, cifra enorme ┐ 1 / 1.6
//   5. C2 «Sprint o fuego lento»             tarjeta                ┘
//   6. C3 «HLTB por género y por tramo»      tarjeta                ┐ 1.6 / 1
//   7. A7 «Tu curva de enganche»             tarjeta; sesiones      ┘
//   Las secundarias («x» de la propuesta), en tercios:
//   8. A4 «Pausas y regresos»                sesiones medidas
//   9. C4 «Dónde abandonas»
//  10. C5 «Pausas que vuelven»
//  Y para cerrar, sin caja, a lo ancho:
//  11. C6 «Rejugadas»                        portadas
//
// Los cálculos salen de `cards/howYouFinishAdapter.ts` (DTO de
// `useStatsInsights` + las sesiones de la pantalla, `useAllSessions`, que el
// DTO no trae una a una). Maquetación: cada fila coloca sus tarjetas con
// datos; las que se quedan en una línea salen debajo de su fila, a lo ancho.
// Si en una fila solo queda una con datos, ocupa todo el ancho.

const EMPTY_SESSIONS: FinishSessionInput[] = [];

type Slot = { key: string; ready: boolean; node: React.ReactNode };

/** Columnas de una fila con dos tarjetas o más (clases literales para Tailwind). */
const ROW_COLUMNS = {
  'narrow-wide': 'min-[1180px]:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]',
  'wide-narrow': 'min-[1180px]:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]',
  thirds: cn(
    'min-[980px]:grid-cols-2 min-[1280px]:grid-cols-3',
    // Con tres en dos columnas, la tercera ocupa la fila entera.
    'min-[980px]:max-[1279px]:[&>*:nth-child(3):last-child]:col-span-2',
  ),
  // C7 y C10 sin caja, separadas por una línea vertical y cerradas arriba y
  // abajo por otra: una sola banda de cifras.
  band: cn(
    'min-[1180px]:grid-cols-2 min-[1180px]:gap-x-0',
    'min-[1180px]:[&>*:first-child:not(:last-child)]:pr-10',
    'min-[1180px]:[&>*+*]:border-l min-[1180px]:[&>*+*]:border-line min-[1180px]:[&>*+*]:pl-10',
    'max-[1179px]:[&>*+*]:border-t max-[1179px]:[&>*+*]:border-line max-[1179px]:[&>*+*]:pt-6',
  ),
} as const;

const Row = ({
  slots,
  columns,
  className,
}: {
  slots: readonly Slot[];
  columns?: keyof typeof ROW_COLUMNS;
  className?: string;
}): React.JSX.Element | null => {
  const ready = slots.filter((slot) => slot.ready);
  const lines = slots.filter((slot) => !slot.ready);
  if (slots.length === 0) return null;
  const layout =
    columns === 'thirds' && ready.length === 2 ? 'min-[980px]:grid-cols-2' : ROW_COLUMNS[columns!];
  return (
    <>
      {ready.length > 0 && (
        <div
          className={cn(
            'afterplay-stats-split grid gap-4',
            columns === 'band' && 'gap-6 border-y border-line py-6',
            ready.length > 1 && columns && layout,
            className,
          )}
        >
          {ready.map((slot) => slot.node)}
        </div>
      )}
      {lines.map((slot) => (
        <div key={slot.key}>{slot.node}</div>
      ))}
    </>
  );
};

export const HowYouFinishChapter = (): React.JSX.Element | null => {
  const { insights, isLoading } = useStatsInsights();
  // Sin DTO todavía, la hora del montaje (estable entre renders).
  const mountedAt = useNow(false);
  const now = insights.generatedAt > 0 ? insights.generatedAt : mountedAt;
  // A7 y A4 solo miran las sesiones medidas (el modelo deja fuera las
  // `legacy_manual`); sin ninguna medida no hace falta esperar a la lista.
  const anyMeasured = firstMeasuredAtOf(insights) !== null;
  const sessionsQuery = useAllSessions();
  const sessions = sessionsQuery.data ?? EMPTY_SESSIONS;
  const sessionsPending = anyMeasured && sessionsQuery.isLoading;
  const model = useMemo(
    () => howYouFinishModel(insights, sessions, now),
    [insights, sessions, now],
  );

  if (isLoading)
    return (
      <ChapterSection
        id="how-you-finish"
        title="How you finish"
        description="Where a playthrough holds and where it breaks, against the estimates."
        order={3}
      />
    );

  const slot = (key: string, ready: boolean, node: React.ReactNode): Slot => ({
    key,
    ready,
    node,
  });
  // A7 y A4 esperan a la lista de sesiones (sin ella saldrían en una línea).
  const measured = (key: string, ready: boolean, node: React.ReactNode): Slot[] =>
    sessionsPending ? [] : [slot(key, ready, node)];

  return (
    <ChapterSection
      id="how-you-finish"
      title="How you finish"
      description="Where a playthrough holds and where it breaks, against the estimates."
      order={3}
    >
      {/* 1. Hueco C1: la pieza principal. */}
      <Row
        key="c1"
        slots={[slot('c1', c1Ready(model.c1), <C1SurvivalCurve key="c1" model={model} />)]}
      />
      {/* 2-3. Huecos C7 y C10: una banda de cifras, sin caja. */}
      <Row
        key="c7-c10"
        columns="band"
        className="my-2"
        slots={[
          slot('c7', c7Ready(model.c7), <C7FinishByLength key="c7" model={model} />),
          slot('c10', c10Ready(model.c10), <C10FinishByPrice key="c10" model={model} />),
        ]}
      />
      {/* 4-5. Huecos C9 (cifra enorme, sin caja) y C2. */}
      <Row
        key="c9-c2"
        columns="narrow-wide"
        className="min-[1180px]:gap-x-10"
        slots={[
          slot('c9', c9Ready(model.c9), <C9Hangover key="c9" model={model} />),
          slot('c2', c2Ready(model.c2), <C2SprintOrSlow key="c2" model={model} />),
        ]}
      />
      {/* 6-7. Huecos C3 y A7. */}
      <Row
        key="c3-a7"
        columns="wide-narrow"
        slots={[
          slot('c3', c3Ready(model.c3), <C3HltbRatio key="c3" model={model} />),
          ...measured('a7', a7Ready(model.a7), <A7HookCurve key="a7" model={model} />),
        ]}
      />
      {/* 8-10. Huecos A4, C4 y C5: las secundarias, en tercios. */}
      <Row
        key="a4-c4-c5"
        columns="thirds"
        slots={[
          ...measured('a4', a4Ready(model.a4), <A4Returns key="a4" model={model} />),
          slot('c4', c4Ready(model.c4), <C4WhereYouDrop key="c4" model={model} />),
          slot('c5', c5Ready(model.c5), <C5PausesThatReturn key="c5" model={model} />),
        ]}
      />
      {/* 11. Hueco C6: las rejugadas, con sus portadas. */}
      <Row
        key="c6"
        className="mt-4"
        slots={[slot('c6', c6Ready(model.c6), <C6Replays key="c6" model={model} />)]}
      />
    </ChapterSection>
  );
};
