import type { GameListItem, StateEventSummary } from '../../../../../shared/types';
import { A2TypicalYear } from '../cards/A2TypicalYear';
import { A6Eras } from '../cards/A6Eras';
import { A9ActivityYears } from '../cards/A9ActivityYears';
import { F1ShelfOverTime } from '../cards/F1ShelfOverTime';
import { F5EndlessGames } from '../cards/F5EndlessGames';
import { H2RecordLine } from '../cards/H2RecordLine';
import { useYourHistoryData } from '../cards/yourHistoryData';
import { ChapterRow, ChapterSection } from './ChapterSection';

// CAPÍTULO 3 (YOU): «YOUR HISTORY». De dónde vienes: todo el historial, no
// cambia con el año ni con el dispositivo.
//
// SLOTS, en este orden (ver kit/README.md):
//   1. A6 «Tus eras»                                   [hecho: cards/A6Eras]
//   2. A9 «Trece años de un vistazo»                   [hecho: cards/A9ActivityYears]
//   3. F1 «Tu estantería por estados»                  [hecho: cards/F1ShelfOverTime; sustituye al Backlog flow]
//   4. F5 «Tus juegos infinitos»                       [hecho: cards/F5EndlessGames]
//   5. A2 «Tu año tipo»                                [hecho: cards/A2TypicalYear]
//   6. H2 «Tus récords y cuándo los batiste»           [hecho: cards/H2RecordLine]
//
// Los datos (hechos de Stats + todas las sesiones) se leen una vez aquí y se
// adaptan en cards/yourHistoryAdapter.ts. Mientras llegan, el capítulo no
// pinta nada (en vez de seis líneas de «faltan datos» que luego desaparecen).

export type YourHistoryChapterProps = {
  // Los pasa la pestaña You; el capítulo ya no los usa desde que F1 sustituyó
  // al Backlog flow (lee los hechos compartidos de Stats).
  games?: GameListItem[];
  plannedGames?: GameListItem[];
  stateEvents?: StateEventSummary[];
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars -- props heredados de la pestaña You
export const YourHistoryChapter = (_props: YourHistoryChapterProps): React.JSX.Element | null => {
  const data = useYourHistoryData();
  if (!data.ready) return null;
  return (
    <ChapterSection
      id="your-history"
      title="Your history"
      description="Where you come from, across every year you have logged."
      order={1}
    >
      {/* 1. A6 */}
      <A6Eras data={data} />
      {/* 2-3. A9 y F1 */}
      <ChapterRow layout="halves">
        <A9ActivityYears data={data} />
        <F1ShelfOverTime data={data} />
      </ChapterRow>
      {/* 4-6. F5, A2 y H2 */}
      <ChapterRow layout="thirds">
        <F5EndlessGames data={data} />
        <A2TypicalYear data={data} />
        <H2RecordLine data={data} />
      </ChapterRow>
    </ChapterSection>
  );
};
