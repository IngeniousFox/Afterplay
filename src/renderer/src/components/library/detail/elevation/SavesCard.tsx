import { Loader2 } from 'lucide-react';
import type { GameId } from '../../../../../../shared/entityIds';
import { useGameSaves, useSavesStatus } from '../../../../hooks/saves';
import { formatBytes, formatDayMonthYear, pluralize } from '../../../../lib/format';
import { textLinkClass } from '../../../shell/controls';
import { goToSection } from '../sections';
import { SavesSummaryLine } from '../SavesSection';
import { RailCard } from './OverviewParts';

// «SAVES» EN EL CARRIL (maqueta C): si las partidas están a salvo, en la misma
// frase que la parte «Saves» de la página, y de cuándo y de qué PC es la
// última copia. Gestionarlas (versiones, carpetas, restaurar, copiar ahora) se
// hace en esa parte, más abajo: «Manage saves» lleva a ella. Las consultas
// son las mismas que pide la página (react-query las comparte).

export const SavesCard = ({ gameId }: { gameId: GameId }): React.JSX.Element | null => {
  const { data: status } = useSavesStatus();
  const { data: state, isLoading } = useGameSaves(gameId, Boolean(status));
  if (!status) return null;

  const latest = state?.cloud[0] ?? null;
  const body = !status.ready ? (
    <p className="text-body text-dust">
      Save backups are off.{' '}
      {status.binaryAvailable === false
        ? 'The save-backup engine is missing in this install.'
        : 'They need cloud save credentials in Settings, Integrations.'}
    </p>
  ) : isLoading ? (
    <p className="flex items-center gap-2 text-body text-dust">
      <Loader2 aria-hidden size={14} className="animate-spin motion-reduce:animate-none" />
      Checking…
    </p>
  ) : !state?.ludusaviName ? (
    <p className="text-body text-dust">
      Afterplay doesn&apos;t know where this game keeps its saves yet.
    </p>
  ) : (
    <SavesSummaryLine state={state} />
  );

  return (
    <RailCard
      id="saves-card"
      title="Saves"
      data-saves-card=""
      link={
        <button type="button" onClick={() => goToSection('saves')} className={textLinkClass}>
          Manage saves
        </button>
      }
    >
      {body}
      {latest && state && (
        <p className="mt-1 text-small text-dust">
          {`Latest backup ${formatDayMonthYear(latest.createdAt)}, from ${latest.machineName}. ${pluralize(state.cloud.length, 'version')} kept, ${formatBytes(state.cloud.reduce((sum, row) => sum + row.sizeBytes, 0))}.`}
        </p>
      )}
    </RailCard>
  );
};
