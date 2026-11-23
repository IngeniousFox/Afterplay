import { Sparkle } from 'lucide-react';
import type { NotableSession } from '../../lib/personalInsights';

// La línea del aviso de sesión cerrada cuando la sesión es notable (ver
// useNotableSession). `data-session-notable` es contrato de los e2e.

export const SessionNotableLine = ({
  notable,
}: {
  notable: NotableSession | null;
}): React.JSX.Element | null => {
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
