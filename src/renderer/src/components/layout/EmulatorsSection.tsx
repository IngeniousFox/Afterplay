import { AlertTriangle, FolderOpen, Gamepad2, Info, Plus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { cn } from '@/lib/utils';
import { useCreateEmulator, useDeleteEmulator, useEmulators } from '../../hooks/emulators';
import { useExecutablePathCheck, useResolveShortcut } from '../../hooks/executableCheck';
import { usePendingSessions } from '../../hooks/sessions';
import { shortcutReplacedNote } from '../../lib/executableCheck';
import { plainIpcError } from '../../lib/ipcError';
import { appPlatform, programFileWord } from '../../lib/platform';
import { fieldLabelClass, textInputClass } from '../library/add-game/styles';
import {
  buttonSize,
  liveButtonClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '../shell/controls';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogTitle,
} from '../ui/alert-dialog';
import { SettingsCard, StatusLine } from './SettingsCard';

// EMULADORES.md §8 — "UI sencilla para registrar un emulador (nombre + ruta
// del .exe)", viviendo en Ajustes. El watcher los vigila con el mismo
// barrido que los juegos nativos; al detectar uno, la sesión cae en la
// bandeja Pending de la vista de Sesiones.
export const EmulatorsSection = (): React.JSX.Element => {
  const { data: emulators = [] } = useEmulators();
  const createEmulator = useCreateEmulator();
  const deleteEmulator = useDeleteEmulator();
  const [name, setName] = useState('');
  const [executablePath, setExecutablePath] = useState('');
  // Quitar un emulador se pregunta antes (AJU-H3): se lleva sus sesiones sin
  // asignar, y eso no se puede deshacer.
  const [removing, setRemoving] = useState<{ id: string; name: string } | null>(null);
  const { data: pending = [] } = usePendingSessions();
  const waitingFor = removing
    ? pending.filter((session) => session.emulatorId === removing.id).length
    : 0;
  const closeRemove = (): void => {
    if (deleteEmulator.isPending) return;
    deleteEmulator.reset();
    setRemoving(null);
  };
  const confirmRemove = async (): Promise<void> => {
    if (!removing) return;
    await deleteEmulator.mutateAsync(removing.id);
    setRemoving(null);
  };

  // Un acceso directo (.lnk) no es el programa que el vigilante ve arrancar:
  // se cambia por su destino o no se acepta (ALT-24), como en Add/Edit game.
  const executableCheck = useExecutablePathCheck(executablePath);
  const [replacedShortcut, setReplacedShortcut] = useState<{
    shortcut: string;
    target: string;
  } | null>(null);
  useResolveShortcut(executablePath, (shortcut, target) => {
    setReplacedShortcut({ shortcut, target });
    setExecutablePath(target);
  });

  // EMU-H1 / AJU-H2: a path with no file is refused, not just warned about —
  // Afterplay could never see it running. The main refuses it too.
  const missing = executableCheck.problem === null && executableCheck.check?.kind === 'missing';
  const canAdd =
    name.trim() !== '' &&
    executablePath.trim() !== '' &&
    !executableCheck.blocks &&
    !missing &&
    !createEmulator.isPending;
  // EMU-H4: a disabled "Add emulator" says what it is waiting for.
  // «.exe» on Windows, «executable» on Linux (shared/platformWords.ts).
  const program = programFileWord(appPlatform());
  const addHint =
    name.trim() === '' && executablePath.trim() === ''
      ? `Add a name and the emulator’s ${program} to add it.`
      : name.trim() === ''
        ? 'Add a name to add it.'
        : executablePath.trim() === ''
          ? `Pick the emulator’s ${program} to add it.`
          : null;

  const handleBrowse = async (): Promise<void> => {
    const path = await window.api.dialog.pickExecutable();
    if (path) setExecutablePath(path);
  };

  const handleAdd = async (): Promise<void> => {
    if (!canAdd) return;
    await createEmulator.mutateAsync({
      name: name.trim(),
      executablePath: executablePath.trim(),
    });
    setName('');
    setExecutablePath('');
  };

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
      <SettingsCard
        title="Emulators"
        description="Add your emulators and Afterplay watches them like any other game. Time played in one lands in Sessions as pending, for you to assign to the right game. The path is this PC's."
        extra={
          // El borrado no se miraba en ningún sitio: si el DELETE se rechaza
          // (un fallo de IPC), la fila sigue donde estaba, idéntico a no
          // haber pulsado. Quitar algo tiene la obligación de decir que no
          // se hizo.
          deleteEmulator.isError && (
            <StatusLine tone="error">
              Couldn&apos;t remove the emulator: {plainIpcError(deleteEmulator.error)}
            </StatusLine>
          )
        }
        flush
      >
        {emulators.length === 0 ? (
          <div className="px-5 py-4 text-small text-dust">
            No emulators yet. Add the first one with the form.
          </div>
        ) : (
          <ul>
            {emulators.map((emulator) => (
              <li
                key={emulator.id}
                className="flex items-center gap-3.5 border-t border-line px-5 py-3 first:border-t-0"
              >
                <span className="flex size-9 flex-none items-center justify-center rounded-sm bg-raised text-phosphor">
                  <Gamepad2 aria-hidden size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-body font-semibold text-bone">{emulator.name}</div>
                  <div className="font-mono text-micro break-all text-dust">
                    {emulator.executablePath}
                  </div>
                </div>
                {/* EMU-H4: the action says what it does in visible text, not
                    only in an icon and its accessible name. */}
                <button
                  type="button"
                  onClick={() => setRemoving({ id: emulator.id, name: emulator.name })}
                  disabled={deleteEmulator.isPending}
                  aria-label={`Remove ${emulator.name}`}
                  className={cn(secondaryButtonClass, buttonSize.sm, 'flex-none hover:text-live')}
                >
                  <X aria-hidden size={14} />
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </SettingsCard>

      <div className="flex min-w-0 flex-col gap-5">
        <SettingsCard title="Add emulator" description="Pick the program that launches your games.">
          <form
            className="flex flex-col gap-3.5"
            onSubmit={(event) => {
              event.preventDefault();
              handleAdd().catch(() => undefined);
            }}
          >
            <label className="block">
              <div className={fieldLabelClass}>Name</div>
              <input
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. DuckStation, RetroArch…"
                className={textInputClass}
              />
            </label>
            <div>
              <label htmlFor="settings-emulator-path" className={cn(fieldLabelClass, 'block')}>
                Executable
              </label>
              <div className="flex gap-2">
                <input
                  id="settings-emulator-path"
                  value={executablePath}
                  onChange={(event) => setExecutablePath(event.target.value)}
                  placeholder={`Path to the emulator's ${program}`}
                  aria-invalid={executableCheck.problem !== null || undefined}
                  aria-describedby={
                    executableCheck.problem !== null ? 'settings-emulator-path-problem' : undefined
                  }
                  className={cn(
                    textInputClass,
                    'min-w-0 flex-1 font-mono aria-invalid:border-destructive',
                  )}
                />
                <button
                  type="button"
                  onClick={handleBrowse}
                  className={cn(secondaryButtonClass, buttonSize.md, 'h-auto')}
                >
                  <FolderOpen aria-hidden size={15} />
                  Browse
                </button>
              </div>
              {/* Una ruta que no existe en este PC no se acepta (EMU-H1,
                  AJU-H2): el emulador no se detectaría nunca y nadie se
                  enteraría. */}
              {missing && (
                <p
                  role="alert"
                  data-emulator-path-warning
                  className="mt-1.5 flex items-start gap-1.5 text-[12px] text-phosphor"
                >
                  <AlertTriangle aria-hidden size={13} className="mt-0.5 flex-none" />
                  There&apos;s no file at this path on this PC, so Afterplay could never see it
                  running. Check the path, or pick the emulator&apos;s {program} with Browse.
                </p>
              )}
              {executableCheck.problem !== null ? (
                <p
                  id="settings-emulator-path-problem"
                  role="alert"
                  className="mt-1.5 text-[12px] text-destructive"
                >
                  {executableCheck.problem}
                </p>
              ) : (
                replacedShortcut !== null &&
                replacedShortcut.target === executablePath.trim() && (
                  <p
                    role="status"
                    className="mt-1.5 flex items-start gap-1.5 text-[12px] text-muted-foreground"
                  >
                    <Info aria-hidden size={13} className="mt-0.5 flex-none" />
                    {shortcutReplacedNote(replacedShortcut.shortcut)}
                  </p>
                )
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <button
                type="submit"
                disabled={!canAdd}
                aria-describedby={addHint ? 'settings-emulator-waiting' : undefined}
                className={cn(primaryButtonClass, buttonSize.md, 'self-start')}
              >
                <Plus aria-hidden size={15} />
                {createEmulator.isPending ? 'Adding…' : 'Add emulator'}
              </button>
              {addHint && (
                <span id="settings-emulator-waiting" className="text-small text-dust">
                  {addHint}
                </span>
              )}
            </div>
            {createEmulator.isError && (
              <div role="alert" data-emulator-add-error className="text-small text-live">
                Couldn&apos;t add the emulator: {plainIpcError(createEmulator.error)}
              </div>
            )}
          </form>
        </SettingsCard>
        <PendingSessionsNotice />
      </div>

      <AlertDialog open={removing !== null} onOpenChange={(open) => !open && closeRemove()}>
        <AlertDialogContent className="w-full max-w-[440px] gap-0 overflow-hidden rounded-md border border-line-strong bg-overlay p-0 shadow-modal">
          <div className="flex items-center gap-3 border-b border-line px-5.5 py-4.5">
            <span className="flex size-9 flex-none items-center justify-center rounded-sm bg-live/12">
              <Trash2 aria-hidden size={17} className="text-live" />
            </span>
            <AlertDialogTitle className="font-display text-title font-bold text-bone">
              Remove {removing?.name}?
            </AlertDialogTitle>
          </div>
          <div className="flex flex-col gap-2 px-5.5 py-5 text-body text-bone">
            <p>
              Afterplay stops watching it on every PC. Sessions you already assigned to a game stay
              with that game.
            </p>
            <p>
              {waitingFor > 0
                ? `Its ${waitingFor === 1 ? 'session' : `${waitingFor} sessions`} still waiting for a game will be deleted.`
                : 'It has no sessions waiting for a game.'}{' '}
              <span className="text-dust">This can&apos;t be undone.</span>
            </p>
            {deleteEmulator.isError && (
              <p role="alert" className="text-small text-live">
                Couldn&apos;t remove the emulator: {plainIpcError(deleteEmulator.error)}
              </p>
            )}
          </div>
          <AlertDialogFooter className="!mx-0 !mb-0 flex-row justify-end gap-2.5 !border-t border-line !bg-transparent px-5.5 py-4">
            <button
              type="button"
              onClick={closeRemove}
              disabled={deleteEmulator.isPending}
              className={cn(secondaryButtonClass, buttonSize.md)}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void confirmRemove().catch(() => undefined)}
              disabled={deleteEmulator.isPending}
              className={cn(liveButtonClass, buttonSize.md)}
            >
              <Trash2 aria-hidden size={15} />
              {deleteEmulator.isPending ? 'Removing…' : 'Remove emulator'}
            </button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

// Las sesiones de emulador que esperan juego (también de otros PCs): el
// mismo recuento que la cifra ámbar de la pestaña Sessions, con el acceso.
const PendingSessionsNotice = (): React.JSX.Element | null => {
  const { data: pending = [] } = usePendingSessions();
  if (pending.length === 0) return null;
  return (
    <SettingsCard
      tone="notice"
      title={`${pending.length} ${pending.length === 1 ? 'session' : 'sessions'} waiting`}
      description="Emulator time with no game yet. Assign each one to the game you played."
      action={
        <Link to="/sessions" className={cn(secondaryButtonClass, buttonSize.md)}>
          Open Sessions
        </Link>
      }
    />
  );
};
