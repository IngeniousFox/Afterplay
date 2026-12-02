import { useQueryClient } from '@tanstack/react-query';
import { Hash } from 'lucide-react';
import { useId, useState } from 'react';
import { toast } from 'sonner';
import type { GameDetail } from '../../../../../shared/types';
import { queryKeys } from '../../../hooks/queryKeys';
import { AMBER } from '../../../lib/colors';
import { ModalFooter, ModalShell } from '../../ui/modal-shell';
import { FieldProblem } from '../add-game/FieldProblem';
import { parseSteamAppId } from '../add-game/fieldChecks';
import { steamAppIdSavedWords } from './steamAppIdWords';
import { fieldLabelClass, textInputClass, textInputFocusClass } from '../add-game/styles';

export const SteamAppIdEditor = ({
  game,
  onClose,
}: {
  game: GameDetail;
  onClose: () => void;
}): React.JSX.Element => {
  const queryClient = useQueryClient();
  const [value, setValue] = useState(game.steamAppId?.toString() ?? '');
  const [saving, setSaving] = useState(false);
  const problemId = useId();
  // BIB-H32: «012» decía que no valía pero «Save App ID» seguía activo y no
  // hacía nada, y vaciar el campo tampoco: no había forma de volver a «Not
  // set». Ahora lo que no vale apaga el botón, y vacío lo quita.
  const parsed = parseSteamAppId(value);
  const problem = parsed.ok ? null : parsed.problem;
  const clearing = parsed.ok && parsed.value === null;
  // Vaciar un juego que ya no tiene App ID no cambia nada.
  const unchanged = parsed.ok && parsed.value === game.steamAppId;

  const save = async (): Promise<void> => {
    if (!parsed.ok || unchanged || saving) return;
    setSaving(true);
    try {
      await window.api.games.setSteamAppId(game.id, parsed.value);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.games.all }),
        queryClient.invalidateQueries({ queryKey: queryKeys.achievements.all }),
      ]);
      onClose();
      if (clearing || parsed.value === null) {
        toast.success('Steam App ID removed');
        return;
      }
      // V19-5: saved, and then what the Steam store says about it — never a
      // plain «saved» while the lookup behind it failed.
      const appId = parsed.value;
      const pending = toast.loading('Steam App ID saved. Looking it up on Steam…');
      const lookup = await window.api.games
        .lookUpSteamAppId(appId)
        .catch(() => 'unreachable' as const);
      const words = steamAppIdSavedWords(appId, lookup);
      if (words.tone === 'success') toast.success(words.message, { id: pending });
      else toast.warning(words.message, { id: pending, duration: 10_000 });
    } catch (error) {
      console.error('[steam-app-id] failed to save:', error);
      toast.error("Couldn't save the Steam App ID.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open
      onClose={onClose}
      title="Steam App ID"
      icon={Hash}
      color={AMBER}
      widthClass="w-112"
      footer={
        <ModalFooter
          onCancel={onClose}
          onSubmit={() => void save()}
          submitting={saving}
          submitLabel={clearing && game.steamAppId !== null ? 'Remove App ID' : 'Save App ID'}
          submittingLabel="Saving…"
          submitDisabled={!parsed.ok || unchanged}
        />
      }
    >
      <label htmlFor="steam-app-id" className={fieldLabelClass}>
        Steam app ID
      </label>
      <input
        id="steam-app-id"
        inputMode="numeric"
        value={value}
        onChange={(event) => setValue(event.target.value)}
        placeholder="Enter the correct App ID"
        aria-invalid={problem !== null || undefined}
        aria-describedby={problem !== null ? problemId : undefined}
        className={`${textInputClass} ${textInputFocusClass} font-mono tabular-nums aria-invalid:border-destructive`}
      />
      <div className="mt-2 flex flex-col gap-1 empty:hidden">
        <FieldProblem id={problemId} problem={problem} />
      </div>
      <p className="mt-3 text-[12px] leading-relaxed text-muted-foreground">
        {clearing && game.steamAppId !== null
          ? 'Leaving it empty removes the App ID: the game goes back to Not set, and Afterplay may detect one again when it refreshes.'
          : 'Afterplay will use this ID and resync achievements from Steam and local game files.'}
      </p>
    </ModalShell>
  );
};
