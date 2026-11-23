import { Sparkle } from 'lucide-react';
import { useMemo } from 'react';
import type { DhSession } from '../../../../shared/domain/insights/dh/types';
import type { SessionClosedEvent } from '../../../../shared/types';
import { useNow } from '../../hooks/useNow';
import { useAllSessionsList as useAllSessions } from '../stats/cards/whatYouPlayedData';
import { toDhSessions } from '../stats/cards/yourHistoryAdapter';
import { notableSession } from '../../lib/personalInsights';

// UNA línea opcional del aviso de sesión cerrada cuando la sesión es notable
// frente a TODO tu historial medido: la más larga de siempre o del año, tu
// día más grande o una racha de días nueva (`notableSession`). Solo lee: las
// sesiones son la consulta de todo el historial que ya comparte Stats. Si la
// recién cerrada aún no ha llegado a esa caché (la invalidación de
// `data:changed` va por detrás del aviso), entra con lo que trae el propio
// aviso: acaba ahora y dura `durationSec`.
//
// `data-session-notable` es contrato de los e2e.

export const SessionNotableLine = ({
  event,
}: {
  event: SessionClosedEvent;
}): React.JSX.Element | null => {
  const sessions = useAllSessions();
  // La hora del montaje (el aviso vive unos segundos): fija, sin intervalo.
  const now = useNow(false);
  const notable = useMemo(() => {
    // Si la caché la tenía aún abierta (sin duración), vale la del aviso.
    const list: DhSession[] = toDhSessions(sessions).map((session) =>
      session.id === event.sessionId ? { ...session, durationSec: event.durationSec } : session,
    );
    if (!list.some((session) => session.id === event.sessionId))
      list.push({
        id: event.sessionId,
        gameId: event.gameId,
        gameTitle: event.gameTitle,
        playthroughId: event.iterationId,
        startedAt: new Date(now - event.durationSec * 1000),
        durationSec: event.durationSec,
        deviceId: '',
        deviceName: '',
        deviceKind: 'desktop',
        measured: true,
      });
    return notableSession(list, event.sessionId, now);
  }, [sessions, event, now]);
  if (!notable) return null;
  return (
    <p
      data-session-notable={notable.kind}
      className="mt-1 flex animate-fade-in items-center gap-1.5 text-small font-semibold text-phosphor"
    >
      <Sparkle aria-hidden size={12} className="flex-none" />
      {notable.text}
    </p>
  );
};
