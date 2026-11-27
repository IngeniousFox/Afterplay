import { useState } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { Notebook } from './Notebook';
import { Talk } from './Talk';

// LA ESCENA DE TALK Y SU CIELO (Talk «la orilla»). El cielo no es otra
// pantalla: es la misma escena mirada hacia arriba. Una sola ruta
// (/talk/:conversationId?) monta las dos capas; /talk/notebook es el cielo.
// Ir y volver es inclinar la cámara: la orilla baja y el cielo llega desde
// arriba (y al revés), en algo más de medio segundo; con menos movimiento, un
// corte. Talk no se desmonta mientras se mira el cielo: una charla que está
// contestando sigue contestando y, al volver, está como estaba (con la charla
// de antes, aunque la ruta del cielo no la nombre).

const SKY = 'notebook';

// La visibilidad solo se anima al irse (la capa sigue visible mientras se
// funde); al llegar es visible desde el primer fotograma, para que el foco que
// se le da al entrar (la caja de «Tell it why») no caiga en una capa oculta.
const layer =
  'absolute inset-0 transition-[opacity,translate] duration-550 ease-[cubic-bezier(.2,.7,.2,1)] motion-reduce:transition-none';
const away = 'invisible opacity-0 transition-[opacity,translate,visibility]';

export const TalkStage = (): React.JSX.Element => {
  const { conversationId = null } = useParams();
  const location = useLocation();
  const sky = conversationId === SKY;
  const here = `${location.pathname}${location.search}`;
  // La charla de la orilla y su dirección, para seguir en ella mirando el cielo y volver.
  const [shore, setShore] = useState<{ id: string | null; path: string }>(() => ({
    id: sky ? null : conversationId,
    path: sky ? '/talk' : here,
  }));
  if (!sky && (shore.id !== conversationId || shore.path !== here)) {
    setShore({ id: conversationId, path: here });
  }
  // El cielo se monta la primera vez que se mira y luego se queda (para volver inclinando).
  const [skySeen, setSkySeen] = useState(sky);
  if (sky && !skySeen) setSkySeen(true);

  return (
    <div
      data-talk-stage={sky ? 'sky' : 'shore'}
      className="relative isolate h-full overflow-hidden bg-[#04070d]"
    >
      <div
        inert={sky || undefined}
        aria-hidden={sky || undefined}
        className={cn(layer, sky && [away, 'translate-y-[9%]'])}
      >
        <Talk routeConversationId={sky ? shore.id : conversationId} />
      </div>
      {skySeen && (
        <div
          inert={!sky || undefined}
          aria-hidden={!sky || undefined}
          className={cn(
            layer,
            'starting:-translate-y-[7%] starting:opacity-0',
            !sky && [away, '-translate-y-[7%]'],
          )}
        >
          <Notebook shown={sky} backTo={shore.path} />
        </div>
      )}
    </div>
  );
};
