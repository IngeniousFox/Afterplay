import { ArrowRight, ImagePlus, ListX, Pin, PinOff, RefreshCw, Trash2 } from 'lucide-react';
import { planRemoveBlocked } from '../../../shared/planUndo';
import { RemoveFromPlanDialog } from '../components/plan/RemoveFromPlanDialog';
import { useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { AchievementsSection } from '../components/library/detail/AchievementsSection';
import { NoAchievements } from '../components/library/detail/NoAchievements';
import { ChangeCoverModal } from '../components/library/detail/ChangeCoverModal';
import { DeleteGameDialog } from '../components/library/detail/DeleteGameDialog';
import {
  DetailLayout,
  DetailMeta,
  HeaderUtilityButton,
} from '../components/library/detail/DetailHeader';
import { EditNotesModal } from '../components/library/detail/EditNotesModal';
import { planStanding } from '../components/library/detail/elevation/head';
import { PlanOverview } from '../components/library/detail/elevation/PlanOverview';
import { usePace } from '../components/library/detail/elevation/usePlaceData';
import { NotesSection } from '../components/library/detail/NotesSection';
import { StatusLed } from '../components/library/statusLed';
import { AddGameModal } from '../components/library/AddGameModal';
import { QueryStatePlaceholder } from '../components/layout/QueryStatePlaceholder';
import { PressButton } from '../components/fx/PressButton';
import { pressClass } from '../components/fx/press';
import { primaryButtonClass, secondaryButtonClass } from '../components/shell/controls';
import type { TabItem } from '../components/ui/tabs';
import { Tip } from '../components/ui/tip';
import { useGameAchievements } from '../hooks/achievements';
import { useGame, useSetPlanPinned } from '../hooks/games';
import { useRefreshGame } from '../hooks/useRefreshGame';
import { isUnreleased, releaseDaysAway } from '../lib/releaseDate';
import { useDayNow } from '../hooks/useDayNow';
import type { GameDetail as GameDetailData } from '../../../shared/types';
import type { GameId } from '../../../shared/entityIds';
import { CatalogLinkNotice } from '../components/library/detail/CatalogLinkNotice';

type PlanGameDetailProps = {
  gameId: GameId;
  onBack: () => void;
  // Tras pasar el juego a la biblioteca: su ficha ya no vive en /plan.
  onPromoted: () => void;
  // Lo que se pinta si el juego resulta estar en la biblioteca (la ruta pasa
  // una redirección a su página de la biblioteca).
  inLibrary: React.ReactNode;
};

type PlanTab = 'overview' | 'achievements' | 'notes';

// Ficha de un juego de Plan to Play: la misma cabecera de una línea que la de
// un juego de la biblioteca, quitando lo que un planeado no tiene por
// definición (ni estado, ni sesiones, ni playthroughs, ni partidas). Play se
// sustituye por "Add to library", que abre el modal normal de Add Game
// prellenado (modo promote).
export const PlanGameDetail = ({
  gameId,
  onBack,
  onPromoted,
  inLibrary,
}: PlanGameDetailProps): React.JSX.Element => {
  const { data: game, isLoading, isError } = useGame(gameId);
  if (isLoading || isError || !game) {
    return (
      <QueryStatePlaceholder
        isLoading={isLoading}
        errorText="Couldn't load this game."
        backLabel="Back to Plan"
        onBack={onBack}
      />
    );
  }
  // Un juego de la biblioteca no tiene página del Plan (BIB-H31): pintarla
  // ofrecía «Add to library» a un juego que ya lo está.
  if (!game.planned) return <>{inLibrary}</>;
  return <PlanGameDetailView key={game.id} game={game} onBack={onBack} onPromoted={onPromoted} />;
};

const PlanGameDetailView = ({
  game,
  onBack,
  onPromoted,
}: {
  game: GameDetailData;
  onBack: () => void;
  onPromoted: () => void;
}): React.JSX.Element => {
  const setPinned = useSetPlanPinned();
  const refreshGame = useRefreshGame(game.id, game.title);
  const { data: achievements } = useGameAchievements(game.id);
  const [tab, setTab] = useState<PlanTab>('overview');
  const [promoteOpen, setPromoteOpen] = useState(false);
  const [changeCoverOpen, setChangeCoverOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editNotesOpen, setEditNotesOpen] = useState(false);
  const [removeOpen, setRemoveOpen] = useState(false);
  const removable = planRemoveBlocked(game) === null;
  // Tu ritmo, el mismo de la estantería de Home.
  const pace = usePace();
  // Días en el Plan y si ya salió: cambian a medianoche con la ficha abierta (REL-H1).
  const openedAt = useDayNow('calendar');

  const unlocked = achievements?.entries.filter((entry) => entry.unlockedAt !== null).length ?? 0;
  const tabs: TabItem<PlanTab>[] = [
    { key: 'overview', label: 'Overview' },
    {
      key: 'achievements',
      label: 'Achievements',
      count: achievements?.entries.length ? `${unlocked}/${achievements.entries.length}` : null,
    },
    { key: 'notes', label: 'Notes' },
  ];

  const togglePinned = (): void => {
    const next = !game.planPinnedAt;
    setPinned.mutate(
      { id: game.id, pinned: next },
      {
        onSuccess: () => toast.success(next ? 'Pinned to Up next' : 'Removed from Up next'),
        onError: () => toast.error("Couldn't update Up next."),
      },
    );
  };

  const standing = planStanding({
    now: openedAt,
    plannedAt: (game.planHistory?.plannedAt ?? game.addedAt).getTime(),
    unreleased: isUnreleased(game, new Date(openedAt)),
    daysAway: releaseDaysAway(game, new Date(openedAt)),
  });

  return (
    <DetailLayout
      game={game}
      section="plan"
      tabs={tabs}
      tab={tab}
      onTabChange={setTab}
      nightTab="overview"
      meta={<DetailMeta game={game} />}
      actions={
        <>
          {/* Dónde está: texto con su LED, no un botón. Es el único sitio fijo
              que dice desde cuándo. */}
          <span
            data-plan-standing
            className="mr-1 flex items-center gap-2 text-body font-semibold text-bone"
          >
            <StatusLed status="plan" />
            {standing}
          </span>
          {/* La acción principal del Plan: se hunde y suelta el anillo ámbar. */}
          <PressButton
            burst="phosphor"
            onClick={() => setPromoteOpen(true)}
            className={cn(primaryButtonClass, 'h-9 px-4 text-body')}
          >
            Add to library
            <ArrowRight size={14} />
          </PressButton>
          {/* "Up next" (PLAN-TO-PLAY.md §2.2): el estado del botón ES la
              respuesta a "¿está en Up next?", así que va encendido (Tube, el
              color del Plan) mientras está fijado. Sin fijar, el rótulo ya
              dice «Pin to Up next»: el tooltip solo hace falta cuando el
              rótulo es el estado («Up next»). */}
          <Tip label={game.planPinnedAt ? 'Remove from Up next' : undefined}>
            <button
              type="button"
              onClick={togglePinned}
              disabled={setPinned.isPending}
              aria-pressed={Boolean(game.planPinnedAt)}
              className={cn(
                secondaryButtonClass,
                'h-9 px-4 text-body',
                game.planPinnedAt && 'border-tube/55 bg-tube/10 text-tube hover:border-tube',
                pressClass,
              )}
            >
              {game.planPinnedAt ? <PinOff size={14} /> : <Pin size={14} />}
              {game.planPinnedAt ? 'Up next' : 'Pin to Up next'}
            </button>
          </Tip>
          {/* REC-H5: lo apuntado por error sale del Plan sin el «Delete
              game» de escribir el nombre, si no tiene nada tuyo. */}
          {removable && (
            <button
              type="button"
              onClick={() => setRemoveOpen(true)}
              className={cn(secondaryButtonClass, 'h-9 px-4 text-body', pressClass)}
            >
              <ListX size={14} />
              Remove from Plan
            </button>
          )}
        </>
      }
      utilities={
        <>
          <HeaderUtilityButton
            icon={ImagePlus}
            label="Change cover / hero"
            onClick={() => setChangeCoverOpen(true)}
          />
          {/* Un planeado es justo el juego cuyos datos envejecen solos — sale,
              estrena fecha, acumula reseñas y entra por fin en Steam. */}
          <HeaderUtilityButton
            icon={RefreshCw}
            label="Refresh everything for this game"
            title="Refresh everything for this game — ratings, how long to beat, Steam tags and achievements"
            onClick={refreshGame.refresh}
            disabled={refreshGame.refreshing}
            spinning={refreshGame.refreshing}
          />
          <HeaderUtilityButton
            icon={Trash2}
            label="Delete game"
            onClick={() => setDeleteOpen(true)}
            danger
          />
        </>
      }
      overlays={
        <>
          {/* Montado solo al abrirse — el prellenado del modo promote vive en
              los inicializadores de estado del modal. */}
          {promoteOpen && (
            <AddGameModal
              open
              onOpenChange={(next) => {
                if (!next) setPromoteOpen(false);
              }}
              promoteGame={game}
              onPromoted={onPromoted}
            />
          )}
          <ChangeCoverModal game={game} open={changeCoverOpen} onOpenChange={setChangeCoverOpen} />
          <EditNotesModal game={game} open={editNotesOpen} onOpenChange={setEditNotesOpen} />
          <DeleteGameDialog
            game={game}
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            onDeleted={onBack}
          />
          <RemoveFromPlanDialog
            game={game}
            open={removeOpen}
            onOpenChange={setRemoveOpen}
            // The toast (with Undo, V16-4) comes from the held removal itself.
            onRemoved={onBack}
          />
        </>
      }
    >
      {tab === 'overview' && <CatalogLinkNotice game={game} />}
      {tab === 'overview' && (
        <PlanOverview
          game={game}
          achievements={achievements?.entries}
          pace={pace}
          onEditNotes={() => setEditNotesOpen(true)}
          onOpenNotes={() => setTab('notes')}
          onOpenAchievements={() => setTab('achievements')}
        />
      )}

      {/* Sí, también en un planeado: el catálogo de Steam responde tengas el
          juego o no. */}
      {tab === 'achievements' &&
        (achievements && achievements.entries.length === 0 ? (
          <NoAchievements steamAppId={game.steamAppId} />
        ) : (
          <AchievementsSection gameId={game.id} />
        ))}

      {tab === 'notes' && (
        <div className="max-w-240">
          <NotesSection notes={game.notes} onEdit={() => setEditNotesOpen(true)} variant="full" />
        </div>
      )}
    </DetailLayout>
  );
};
