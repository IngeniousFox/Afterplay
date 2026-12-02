import { useState } from 'react';
import type { PendingSession } from '../../../../shared/types';
import { useTimeFormat } from '../../hooks/settings';
import { formatSessionStart } from '../../lib/format';
import { houseDuration } from './tower/towerWords';
import { AddGameModal } from '../library/AddGameModal';
import { AssignSessionModal } from './AssignSessionModal';
import { DeleteSessionDialog } from './DeleteSessionDialog';

// EMULADORES.md §6 — LAS SESIONES DE EMULADOR SIN ASIGNAR. Desde el edificio de
// Sesiones se ven como una luz rayada y pálida en su piso, y al elegir el día
// cada una ofrece «Assign to a game» y «Delete». Aquí viven esas dos acciones
// con sus diálogos de siempre, para que quien las pinte solo diga cuál:
//
// · Assign abre el modal de asignar; su «+ Add new game» cierra ese y abre el
//   alta con «emulado» marcado, que al crear el juego le asigna la sesión.
// · Delete pasa por el MISMO diálogo de confirmación que las sesiones normales,
//   en modo pendiente (descarta con deletePending, sin tocar ningún juego).

export type PendingActions = {
  assign: (session: PendingSession) => void;
  discard: (session: PendingSession) => void;
  /** Los diálogos: se pintan una vez, donde sea. */
  dialogs: React.ReactNode;
};

export const usePendingActions = (): PendingActions => {
  const { data: timeFormat = '24h' } = useTimeFormat();
  const [assigning, setAssigning] = useState<PendingSession | null>(null);
  const [addingFor, setAddingFor] = useState<PendingSession | null>(null);
  const [discarding, setDiscarding] = useState<PendingSession | null>(null);

  const dialogs = (
    <>
      {assigning && (
        <AssignSessionModal
          session={assigning}
          open
          onOpenChange={(next) => {
            if (!next) setAssigning(null);
          }}
          onAddNewGame={() => {
            setAddingFor(assigning);
            setAssigning(null);
          }}
        />
      )}
      {addingFor && (
        <AddGameModal
          open
          onOpenChange={(next) => {
            if (!next) setAddingFor(null);
          }}
          defaultEmulated
          assignSessionId={addingFor.id}
        />
      )}
      <DeleteSessionDialog
        session={
          discarding
            ? {
                id: discarding.id,
                label: `${discarding.emulatorName} — ${formatSessionStart(
                  { startedAt: discarding.startedAt, datePrecision: 'datetime' },
                  timeFormat,
                )} · ${houseDuration(discarding.durationSec ?? 0)}`,
              }
            : null
        }
        onClose={() => setDiscarding(null)}
        pending
      />
    </>
  );

  return { assign: setAssigning, discard: setDiscarding, dialogs };
};
