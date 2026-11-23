import { usePlanForYou } from '../../hooks/personalInsights';
import { roundHours, type StatsChapterLink } from '../../lib/personalInsights';
import { ForYouPanel, type ForYouItem } from './ForYouPanel';

// «For you» de la ficha de un juego del Plan: tu tiempo estimado con tu ratio
// HLTB por género y, si su tramo de duración tiene muestra, cuántos de esa
// duración terminas. Sin tiempos de espera del Plan ni acierto de Up next
// (decisión del usuario). Sin estimación, nada.

const FINISH: StatsChapterLink = { tab: 'you', chapter: 'how-you-finish' };

export const PlanForYouPanel = ({ gameId }: { gameId: string }): React.JSX.Element | null => {
  const forYou = usePlanForYou().get(gameId);
  if (!forYou) return null;
  const items: ForYouItem[] = [
    {
      id: 'estimate',
      text: { before: 'About ', emphasis: roundHours(forYou.estimate.hours), after: ' for you.' },
      detail: forYou.detail,
    },
  ];
  if (forYou.finish)
    items.push({
      id: 'finish-rate',
      text: forYou.finish,
      detail:
        'Finished ÷ (finished + dropped), by HowLongToBeat main story length. Endless games are left out.',
    });
  return <ForYouPanel scope="plan" items={items} link={FINISH} />;
};
