import { useMemo } from 'react';
import { usePersonalModel } from '../../hooks/personalInsights';
import { gameForYouLines } from '../../lib/personalInsights';
import { ForYouPanel } from './ForYouPanel';

// «For you» de la ficha de un juego de la biblioteca: de 2 a 4 frases sobre
// ESE juego (probabilidad de terminarlo, tu tiempo, tu tasa en su tipo, su
// sitio en la saga, su €/h). Con menos de dos frases con muestra, nada.

export const GameForYou = ({ gameId }: { gameId: string }): React.JSX.Element | null => {
  const model = usePersonalModel();
  const lines = useMemo(() => (model ? gameForYouLines(model, gameId) : []), [model, gameId]);
  if (lines.length === 0) return null;
  return <ForYouPanel scope="game" items={lines} link={lines[0]!.link} />;
};
