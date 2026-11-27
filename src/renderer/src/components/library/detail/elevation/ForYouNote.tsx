import { useMemo } from 'react';
import { usePersonalModel, usePlanForYou } from '../../../../hooks/personalInsights';
import { gameForYouLines, type StatsChapterLink } from '../../../../lib/personalInsights';
import { Emphasis, SeeInStatsLink, type ForYouItem } from '../../../insights/ForYouPanel';
import { Tip } from '../../../ui/tip';

// «FOR YOU» EN LA FICHA, con la forma de la maqueta: una nota al margen con
// filete de fósforo bajo lo que dice el edificio, en vez de una tarjeta. Las
// frases son las mismas que calculan `GameForYou` y `PlanForYouPanel` (Stats),
// con su tooltip de dónde sale cada cifra y el enlace a su capítulo.
// `data-for-you` y `data-for-you-line` siguen siendo contrato de los e2e.

const FINISH: StatsChapterLink = { tab: 'you', chapter: 'how-you-finish' };

const Note = ({
  scope,
  items,
  link,
}: {
  scope: 'game' | 'plan';
  items: readonly ForYouItem[];
  link: StatsChapterLink;
}): React.JSX.Element | null => {
  if (items.length === 0) return null;
  return (
    <section
      aria-labelledby={`for-you-${scope}`}
      data-for-you={scope}
      className="mt-5.5 flex max-w-[56ch] animate-fade-in flex-col gap-1.5 border-l-2 border-phosphor pl-3.5"
    >
      <h2 id={`for-you-${scope}`} className="text-small font-normal text-dust">
        For you
      </h2>
      <ul className="flex flex-col gap-1.5">
        {items.map((item) => (
          <Tip key={item.id} label={item.detail} align="start">
            <li
              data-for-you-line={item.id}
              className="text-[15.5px] leading-[23px] text-bone/95 transition-colors duration-150 hover:text-bone motion-reduce:transition-none"
            >
              <Emphasis text={item.text} />
            </li>
          </Tip>
        ))}
      </ul>
      <SeeInStatsLink link={link} className="mt-1" />
    </section>
  );
};

export const GameForYouNote = ({
  gameId,
  skip = [],
}: {
  gameId: string;
  /** Líneas que la página ya dice de otra forma (la estimación a tu ritmo). */
  skip?: readonly string[];
}): React.JSX.Element | null => {
  const model = usePersonalModel();
  const skipped = skip.join();
  const lines = useMemo(
    () =>
      (model ? gameForYouLines(model, gameId) : []).filter(
        (line) => !skipped.split(',').includes(line.id),
      ),
    [model, gameId, skipped],
  );
  if (lines.length === 0) return null;
  return <Note scope="game" items={lines} link={lines[0]!.link} />;
};

export const PlanForYouNote = ({ gameId }: { gameId: string }): React.JSX.Element | null => {
  const forYou = usePlanForYou().get(gameId);
  if (!forYou) return null;
  // La estimación ya la dice el titular de la ficha (con el ritmo de Home):
  // aquí solo queda lo que no se dice en otro sitio.
  const items: ForYouItem[] = [];
  if (forYou.finish)
    items.push({
      id: 'finish-rate',
      text: forYou.finish,
      detail:
        'Finished ÷ (finished + dropped), by HowLongToBeat main story length. Endless games are left out.',
    });
  return <Note scope="plan" items={items} link={FINISH} />;
};
