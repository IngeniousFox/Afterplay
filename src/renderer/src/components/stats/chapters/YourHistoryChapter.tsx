import { A2TypicalYear } from '../cards/A2TypicalYear';
import { A6Eras } from '../cards/A6Eras';
import { A9ActivityYears } from '../cards/A9ActivityYears';
import { F1ShelfOverTime } from '../cards/F1ShelfOverTime';
import { F5EndlessGames } from '../cards/F5EndlessGames';
import { H2RecordLine } from '../cards/H2RecordLine';
import { useYourHistoryData } from '../cards/yourHistoryData';
import { cn } from '@/lib/utils';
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
// Jerarquía: A6 manda (feature, con las portadas de cada era); F5 va sin caja
// (cifra suelta y portadas); F1/A9 y A2/H2 son tarjetas con ejes, en filas
// de anchos alternos (1.6/1 y 1/1.6) para que no salgan gemelas.
//
// Los datos (hechos de Stats + todas las sesiones) se leen una vez aquí y se
// adaptan en cards/yourHistoryAdapter.ts. Mientras llegan, el capítulo no
// pinta nada (en vez de seis líneas de «faltan datos» que luego desaparecen).

export const YourHistoryChapter = (): React.JSX.Element | null => {
  const data = useYourHistoryData();
  if (!data.ready) return null;
  return (
    <ChapterSection
      id="your-history"
      title="Your history"
      description="Where you come from, across every year you have logged."
      order={1}
    >
      {/* 1. A6: la pieza que manda, de lado a lado y con portadas. */}
      <A6Eras data={data} />
      {/* 3-2. F1 (la gráfica ancha) y A9: tarjetas, 1.6 / 1. */}
      <ChapterRow layout="wide-narrow" className="[&>[data-insight-state=insufficient]]:self-start">
        <F1ShelfOverTime data={data} />
        <A9ActivityYears data={data} />
      </ChapterRow>
      {/* 4. F5: sin caja, la cifra y las portadas sobre el fondo. */}
      <div className="px-1 py-2">
        <F5EndlessGames data={data} />
      </div>
      {/* 5-6. A2 y H2: al revés que la fila de arriba, 1 / 1.6. */}
      <div
        className={cn(
          'afterplay-stats-split grid gap-4',
          'min-[1180px]:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]',
          '[&>[data-insight-state=insufficient]]:self-start',
        )}
      >
        <A2TypicalYear data={data} />
        <H2RecordLine data={data} />
      </div>
    </ChapterSection>
  );
};
