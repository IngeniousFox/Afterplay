import { lazy, Suspense } from 'react';
import { useTalkSettings } from '../../hooks/settings';

// La entrada a Talk desde un juego, cargada aparte: la caja de Home está en el
// arranque, y con Talk apagado no se descarga nada del compañero (solo se lee
// el ajuste).
const TalkGameEntry = lazy(() => import('./TalkGameEntry'));

export const LazyTalkGameEntry = (props: {
  gameId: string;
  onLeave?: () => void;
  className?: string;
}): React.JSX.Element | null => {
  const { data: settings } = useTalkSettings();
  if (settings?.enabled !== true) return null;
  return (
    <Suspense fallback={null}>
      <TalkGameEntry {...props} />
    </Suspense>
  );
};
