import { AlertTriangle, Pencil } from 'lucide-react';
import { useMemo, useState, useSyncExternalStore } from 'react';
import { useHeldSessionDeletes } from '../lib/heldSessionDeletes';
import { withoutHeldSessions } from '../lib/heldSessionView';
import { CatalogLinkNotice } from '../components/library/detail/CatalogLinkNotice';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import { AchievementsSection } from '../components/library/detail/AchievementsSection';
import { NoAchievements } from '../components/library/detail/NoAchievements';
import {
  GameActionErrors,
  GameHeaderActions,
  GameUtilities,
  OwnLivePill,
  PlayButton,
  RemoteLivePill,
} from '../components/library/detail/ActionBar';
import { StatusControl } from '../components/library/detail/StatusControl';
import { secondaryButtonClass } from '../components/shell/controls';
import { notLinkedMessage } from '../components/library/detail/notLinked';
import {
  useGameActions,
  useNotInstalledHere,
  useRemoteStop,
} from '../components/library/detail/useGameActions';
import { ChangeCoverModal } from '../components/library/detail/ChangeCoverModal';
import { DeleteGameDialog } from '../components/library/detail/DeleteGameDialog';
import { DetailLayout, MetaSeparator } from '../components/library/detail/DetailHeader';
import { EditNotesModal } from '../components/library/detail/EditNotesModal';
import { GameOverview } from '../components/library/detail/elevation/GameOverview';
import { aboutLine } from '../components/library/detail/elevation/head';
import { usePace } from '../components/library/detail/elevation/usePlaceData';
import { HistoryList } from '../components/library/detail/HistoryList';
import { ExecutableMissingNotice } from '../components/library/detail/InstallNotice';
import { NotesSection, SessionNotesList } from '../components/library/detail/NotesSection';
import { SavesSection } from '../components/library/detail/SavesSection';
import { SessionsTab } from '../components/library/detail/SessionHistoryList';
import type { DayKey } from '../components/sessions/tower/towerTime';
import { EditGameModal } from '../components/library/EditGameModal';
import { QueryStatePlaceholder } from '../components/layout/QueryStatePlaceholder';
import type { TabItem } from '../components/ui/tabs';
import { useGameAchievements } from '../hooks/achievements';
import { useDeviceContext } from '../hooks/devices';
import { useGame, useMoveToPlan } from '../hooks/games';
import { useGameSaves, useSavesStatus } from '../hooks/saves';
import { getPendingSessionFlash, subscribeSessionFlash } from '../hooks/useSessionClosedToast';
import { getPendingAchievementFlash, subscribeAchievementFlash } from '../lib/achievementFlash';
import { lastIteration } from '../lib/iterations';
import { isOwnLiveSession } from '../../../shared/liveSession';
import { measuredSessionStarts } from '../../../shared/eventDay';
import type { GameDetail as GameDetailData, SaveSyncState } from '../../../shared/types';
import type { GameId, IterationId } from '../../../shared/entityIds';

type GameDetailProps = {
  gameId: GameId;
  onBack: () => void;
  onMovedToPlan: () => void;
  // Lo que se pinta si el juego resulta estar en el Plan (la ruta pasa una
  // redirección a su página del Plan).
  inPlan: React.ReactNode;
};

type DetailTab = 'overview' | 'sessions' | 'achievements' | 'saves' | 'notes';

// El punto de atención de la pestaña Saves (README-ficha.md): ámbar con cambios
// sin copiar, Tube si hay una versión más nueva o disponible, Live si
// divergieron. El resto de estados no piden nada.
const SAVES_ATTENTION: Partial<
  Record<SaveSyncState['status'], { className: string; label: string }>
> = {
  'local-changes': {
    className: 'bg-phosphor shadow-[0_0_8px_rgb(255_179_71/0.7)]',
    label: 'Saves have changes that are not backed up',
  },
  behind: {
    className: 'bg-tube shadow-[0_0_8px_rgb(95_211_224/0.7)]',
    label: 'A newer save is available',
  },
  available: {
    className: 'bg-tube shadow-[0_0_8px_rgb(95_211_224/0.7)]',
    label: 'A save from another PC is available',
  },
  diverged: {
    className: 'bg-live shadow-[0_0_8px_rgb(255_94_87/0.7)]',
    label: 'Saves have gone different ways',
  },
};

export const GameDetail = ({
  gameId,
  onBack,
  onMovedToPlan,
  inPlan,
}: GameDetailProps): React.JSX.Element => {
  const { data: game, isLoading, isError } = useGame(gameId);
  if (isLoading || isError || !game) {
    return (
      <QueryStatePlaceholder
        isLoading={isLoading}
        errorText="Couldn't load this game."
        backLabel="Back to library"
        onBack={onBack}
      />
    );
  }
  // Un juego del Plan no tiene página de biblioteca (BIB-H31): la ruta lo manda
  // a la suya en vez de pintarlo como si fuera tuyo (Play, Edit, Unplayed…).
  if (game.planned) return <>{inPlan}</>;
  return <GameDetailView key={game.id} game={game} onBack={onBack} onMovedToPlan={onMovedToPlan} />;
};

const GameDetailView = ({
  game: loadedGame,
  onBack,
  onMovedToPlan,
}: {
  game: GameDetailData;
  onBack: () => void;
  onMovedToPlan: () => void;
}): React.JSX.Element => {
  // V16-2: a session whose delete is held for its «Undo» is already gone from
  // every figure of the page, not only from its list; Undo brings it back.
  const heldDeletes = useHeldSessionDeletes();
  const game = useMemo(
    () => withoutHeldSessions(loadedGame, heldDeletes),
    [loadedGame, heldDeletes],
  );
  const gameId = game.id;
  const moveToPlan = useMoveToPlan();
  const { thisDeviceId, nameOf } = useDeviceContext();
  const [editOpen, setEditOpen] = useState(false);
  const [changeCoverOpen, setChangeCoverOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editNotesOpen, setEditNotesOpen] = useState(false);

  // Los aterrizajes (lib/achievementFlash, useSessionClosedToast): un trofeo
  // pulsado lleva a la pestaña Achievements y el aviso de cierre de sesión a
  // Sessions. Se lee como valor externo y la pestaña se ajusta durante el
  // render cuando llega una petición nueva.
  const pendingAchievement = useSyncExternalStore(
    subscribeAchievementFlash,
    getPendingAchievementFlash,
  );
  const pendingSession = useSyncExternalStore(subscribeSessionFlash, getPendingSessionFlash);
  const sessionIsMine =
    pendingSession !== null &&
    game.iterations.some((iteration) => iteration.sessions.some((s) => s.id === pendingSession));
  const [tab, setTab] = useState<DetailTab>(
    pendingAchievement !== null ? 'achievements' : sessionIsMine ? 'sessions' : 'overview',
  );
  // El día al que lleva una frase o un piso del Overview: la pestaña Sessions
  // lo elige y lo pone a la vista (acercando su temporada si estaba lejos).
  const [landOn, setLandOn] = useState<{ key: DayKey; at: number } | null>(null);
  const [seenAchievement, setSeenAchievement] = useState(pendingAchievement);
  if (pendingAchievement !== seenAchievement) {
    setSeenAchievement(pendingAchievement);
    if (pendingAchievement !== null) setTab('achievements');
  }
  const [seenSession, setSeenSession] = useState(sessionIsMine ? pendingSession : null);
  if (sessionIsMine && pendingSession !== seenSession) {
    setSeenSession(pendingSession);
    setTab('sessions');
  }

  // Qué playthrough está eligiendo el dropdown de PlaythroughPanel — vive
  // aquí porque HowLongToBeatCard también lo necesita, para mover su marcador
  // al cambiar de playthrough. Si aparece uno nuevo (el watcher lo creó con la
  // ficha abierta) la selección salta a él; elegir a mano uno anterior se
  // respeta.
  const newestId = lastIteration(game.iterations)?.id;
  const [selectedIterationId, setSelectedIterationId] = useState<IterationId | null>(
    newestId ?? null,
  );
  const [seenNewestId, setSeenNewestId] = useState(newestId);
  if (newestId !== seenNewestId) {
    setSeenNewestId(newestId);
    setSelectedIterationId(newestId ?? null);
  }

  const allSessions = game.iterations
    .flatMap((iteration) => iteration.sessions)
    .sort((a, b) => b.startedAt.getTime() - a.startedAt.getTime());
  // Sesiones abiertas (§10.8): la de ESTE PC es la que se puede parar y la que
  // deshabilita Play; la de otro PC se pinta "Playing on PC-A". Puede haber una
  // de cada (§10.4: una por dispositivo), y entonces mandan las dos.
  const openSessions = allSessions.filter((session) => session.endedAt === null);
  const ownLiveSession = openSessions.find((s) => isOwnLiveSession(s, thisDeviceId)) ?? null;
  const remoteLiveSession = openSessions.find((s) => !isOwnLiveSession(s, thisDeviceId)) ?? null;
  const selectedIteration =
    game.iterations.find((it) => it.id === selectedIterationId) ?? lastIteration(game.iterations);

  const actions = useGameActions(game, ownLiveSession?.id ?? null);
  // Tu ritmo, el mismo de la estantería de Home.
  const pace = usePace();
  const notInstalledHere = useNotInstalledHere(game);
  const remoteStop = useRemoteStop(remoteLiveSession, actions);

  // Las cifras de las pestañas. Las dos consultas son las mismas que piden sus
  // secciones: react-query las comparte.
  const { data: achievements } = useGameAchievements(gameId);
  const { data: savesStatus } = useSavesStatus();
  const { data: saves } = useGameSaves(gameId, Boolean(savesStatus));
  const unlocked = achievements?.entries.filter((entry) => entry.unlockedAt !== null).length ?? 0;
  const savesAttention = saves ? SAVES_ATTENTION[saves.sync.status] : undefined;

  const tabs: TabItem<DetailTab>[] = [
    { key: 'overview', label: 'Overview' },
    {
      key: 'sessions',
      label: 'Sessions',
      count: allSessions.length ? String(allSessions.length) : null,
    },
    {
      key: 'achievements',
      label: 'Achievements',
      count: achievements?.entries.length ? `${unlocked}/${achievements.entries.length}` : null,
    },
    {
      key: 'saves',
      label: 'Saves',
      count: saves?.cloud.length ? String(saves.cloud.length) : null,
      attentionClass: savesAttention?.className,
      attentionLabel: savesAttention?.label,
    },
    { key: 'notes', label: 'Notes' },
  ];

  const handleMoveToPlan = (): void => {
    void moveToPlan
      .mutateAsync(game.id)
      .then(() => {
        toast.success('Moved to your Plan');
        onMovedToPlan();
      })
      .catch(() => toast.error("Couldn't move this game to your Plan."));
  };

  const history = (
    <HistoryList
      stateHistory={game.stateHistory}
      spendHistory={game.spendHistory}
      addedAt={game.addedAt}
      planHistory={game.planHistory}
      sessionStarts={measuredSessionStarts(game.iterations.flatMap((it) => it.sessions))}
    />
  );
  const writeHours = (
    <button
      type="button"
      onClick={() => setEditOpen(true)}
      className={cn(secondaryButtonClass, 'h-9 px-4 text-body')}
    >
      <Pencil size={14} />
      Write down hours played before
    </button>
  );
  // Qué es, en una línea callada bajo el título: «Racing and Simulator, by
  // Northwind Garage, 2026».
  const about = aboutLine(game)?.replace(/\.$/, '') ?? null;

  return (
    <DetailLayout
      game={game}
      section="library"
      tabs={tabs}
      tab={tab}
      onTabChange={setTab}
      nightTab="overview"
      meta={
        <>
          {about && <span className="[overflow-wrap:anywhere]">{about}</span>}
          {notInstalledHere && (
            <>
              {about && <MetaSeparator />}
              <span className="flex items-center gap-1.5 font-semibold text-phosphor">
                <AlertTriangle size={14} className="flex-none" />
                Not installed on this PC
              </span>
            </>
          )}
        </>
      }
      live={
        remoteLiveSession && !ownLiveSession ? (
          <RemoteLivePill
            session={remoteLiveSession}
            deviceName={nameOf(remoteLiveSession.deviceId)}
            compact={false}
            onStop={remoteStop}
            stopping={actions.closeSession.isPending}
          />
        ) : ownLiveSession ? (
          <OwnLivePill since={ownLiveSession.startedAt} compact={false} />
        ) : null
      }
      actions={
        <GameHeaderActions
          game={game}
          state={actions}
          compact
          notInstalledHere={notInstalledHere}
          onEdit={() => setEditOpen(true)}
          movingToPlan={moveToPlan.isPending}
          onMoveToPlan={handleMoveToPlan}
          status={<StatusControl game={game} />}
        />
      }
      utilities={
        <GameUtilities
          game={game}
          state={actions}
          onChangeCover={() => setChangeCoverOpen(true)}
          onDelete={() => setDeleteOpen(true)}
        />
      }
      overlays={
        <>
          <EditGameModal game={game} open={editOpen} onOpenChange={setEditOpen} />
          <EditNotesModal game={game} open={editNotesOpen} onOpenChange={setEditNotesOpen} />
          <ChangeCoverModal game={game} open={changeCoverOpen} onOpenChange={setChangeCoverOpen} />
          <DeleteGameDialog
            game={game}
            open={deleteOpen}
            onOpenChange={setDeleteOpen}
            onDeleted={onBack}
          />
        </>
      }
    >
      <GameActionErrors state={actions} />
      <ExecutableMissingNotice gameId={gameId} />
      {/* REC-H14: sin ejecutable vinculado no se cuenta nada (ni Play ni un
          arranque desde fuera), y la ficha solo lo decía en el tooltip de Play. */}
      {notInstalledHere && (
        <p
          data-not-linked
          className="mb-5 flex items-start gap-2 rounded-sm border border-phosphor/35 bg-phosphor-tint px-4 py-2.5 text-body text-phosphor"
        >
          <AlertTriangle size={15} className="mt-0.5 flex-none" />
          {/* El arreglo es «Link installation», junto a Play en la cabecera:
              una sola puerta, nombrada aquí. */}
          <span>{notLinkedMessage(game.title)}</span>
        </p>
      )}
      {/* Con dos sesiones abiertas (aquí y en otro PC) la remota sigue a la
          vista aunque Stop ocupe el sitio de Play. */}
      {ownLiveSession && remoteLiveSession && (
        <div className="mb-5 flex">
          <RemoteLivePill
            session={remoteLiveSession}
            deviceName={nameOf(remoteLiveSession.deviceId)}
            compact
            onStop={remoteStop}
            stopping={actions.closeSession.isPending}
          />
        </div>
      )}

      {/* No catalog link (added by hand…): said once, with the way to fill it in. */}
      {tab === 'overview' && <CatalogLinkNotice game={game} />}
      {tab === 'overview' && (
        <GameOverview
          game={game}
          sessions={allSessions}
          achievements={achievements?.entries}
          pace={pace}
          // «Sitting down now» y su cronómetro son de una sentada AQUÍ: la de
          // otro PC tiene su aviso «Playing on…» y no corre con este reloj (P3-H2).
          liveSince={ownLiveSession?.startedAt ?? null}
          selectedIteration={selectedIteration ?? undefined}
          onSelectIteration={setSelectedIterationId}
          onEditNotes={() => setEditNotesOpen(true)}
          onOpenNotes={() => setTab('notes')}
          emptyActions={
            <>
              <PlayButton game={game} state={actions} compact />
              {writeHours}
            </>
          }
          writeHoursAction={writeHours}
          onGoToDay={(key) => {
            setLandOn({ key, at: Date.now() });
            setTab('sessions');
          }}
          onSeeAllSessions={() => {
            setLandOn(null);
            setTab('sessions');
          }}
          onOpenAchievements={() => setTab('achievements')}
        />
      )}

      {tab === 'sessions' && (
        <SessionsTab gameId={gameId} iterations={game.iterations} aside={history} landOn={landOn} />
      )}

      {tab === 'achievements' &&
        (achievements && achievements.entries.length === 0 ? (
          <NoAchievements steamAppId={game.steamAppId} />
        ) : (
          <AchievementsSection gameId={gameId} />
        ))}

      {/* PARTIDAS-GUARDADAS.md §10.4 — el único sitio de la app desde el que
          se restaura una partida. No hay restauración automática. */}
      {tab === 'saves' && (
        <SavesSection
          gameId={gameId}
          gameTitle={game.title}
          runningHere={ownLiveSession !== null}
        />
      )}

      {tab === 'notes' && (
        <div className="grid items-start gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1fr)_400px]">
          <NotesSection notes={game.notes} onEdit={() => setEditNotesOpen(true)} variant="full" />
          <aside>
            <SessionNotesList sessions={allSessions} />
          </aside>
        </div>
      )}
    </DetailLayout>
  );
};
