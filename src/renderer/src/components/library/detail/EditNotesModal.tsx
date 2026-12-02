import { NotebookPen, Save } from 'lucide-react';
import { useState } from 'react';
import type { GameDetail } from '../../../../../shared/types';
import { useUpdateGame } from '../../../hooks/games';
import { useResetOnOpen } from '../../../hooks/useResetOnOpen';
import { createDraftStore, showsDraftKept } from '../../../lib/formDrafts';
import { ModalFooter, ModalShell } from '../../ui/modal-shell';
import { NotesEditor } from './NotesEditor';
import { GRAY } from '../../../lib/colors';

type EditNotesModalProps = {
  game: GameDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// Lo escrito en «Edit notes» sobrevive a cerrarlo sin guardar (BIB-H4), como
// en Add game y Edit game: un borrador por juego, en memoria durante la sesión
// de la app. «Start over» lo tira y un guardado que sale bien, también.
const notesDrafts = createDraftStore<string>();

// La ficha de Plan to Play no tiene el EditGameModal grande (nada de
// plataforma/origen/exe/playthrough tiene sentido todavía para un juego que
// aún no se juega) — pero las notas en markdown sí, y NotesSection es
// puramente de lectura (ni siquiera se pinta si no hay nada que mostrar).
// Este modal es el equivalente mínimo: solo el textarea de notas, para
// añadirlas por primera vez o corregirlas.
export const EditNotesModal = ({
  game,
  open,
  onOpenChange,
}: EditNotesModalProps): React.JSX.Element => {
  const saved = game.notes ?? '';
  const [notes, setNotes] = useState(() => (open ? notesDrafts.read(game.id) : null) ?? saved);
  // Se abrió con el borrador de la vez anterior: «Draft kept» junto a «Start
  // over» (TRA-H4), como en Add game y Edit game.
  const [openedWithDraft, setOpenedWithDraft] = useState(
    () => open && notesDrafts.read(game.id) !== null,
  );
  // El editor lee su texto al montarse: «Start over» lo remonta con lo guardado.
  const [mount, setMount] = useState(0);
  const updateGame = useUpdateGame();

  // Al ABRIR (no en cada render mientras está abierto, o se perdería lo que se
  // está escribiendo) el texto es el borrador si quedó uno, o las notas reales.
  useResetOnOpen(open, () => {
    const draft = notesDrafts.read(game.id);
    setNotes(draft ?? saved);
    setOpenedWithDraft(draft !== null);
  });

  const hasChanges = notes !== saved;

  const handleClose = (): void => {
    if (updateGame.isPending) return;
    if (hasChanges) notesDrafts.keep(game.id, notes);
    else notesDrafts.clear(game.id);
    // El componente NO se desmonta al cerrar (solo su contenido, que vive en
    // el portal del Dialog), así que sin esto el banner de un guardado
    // fallido reaparecería tal cual en la próxima apertura.
    updateGame.reset();
    onOpenChange(false);
  };

  const startOver = (): void => {
    if (updateGame.isPending) return;
    notesDrafts.clear(game.id);
    setOpenedWithDraft(false);
    setNotes(saved);
    setMount((current) => current + 1);
  };

  const handleSave = async (): Promise<void> => {
    // Sin este try/catch la promesa rechazada se quedaba sin dueño
    // (ModalFooter.onSubmit está tipado `() => void`) y el fallo no se veía
    // por ningún sitio: el botón volvía de "Saving…" a "Save notes" como si
    // nada y una nota larga recién escrita se perdía al cerrar. Ahora el
    // rechazo se recoge y el banner de abajo lo cuenta.
    try {
      await updateGame.mutateAsync({ id: game.id, patch: { notes: notes.trim() || null } });
    } catch (error) {
      console.error('[edit-notes] fallo guardando las notas:', error);
      return;
    }
    notesDrafts.clear(game.id);
    onOpenChange(false);
  };

  return (
    <ModalShell
      open={open}
      onClose={handleClose}
      title="Edit notes"
      icon={NotebookPen}
      color={GRAY}
      widthClass="w-175"
      bodyClassName="px-5.5 py-5"
      footer={
        <ModalFooter
          onCancel={handleClose}
          onSubmit={handleSave}
          onStartOver={hasChanges ? startOver : undefined}
          draftKept={showsDraftKept(openedWithDraft, hasChanges)}
          submitting={updateGame.isPending}
          submitLabel="Save notes"
          submittingLabel="Saving…"
          icon={<Save size={16} />}
        />
      }
    >
      {/* El editor solo lee `value` al MONTAR (mientras vive, él es la fuente
          de verdad). El portal del Dialog ya desmonta su contenido al cerrar,
          así que cada apertura lo monta de cero con el texto que toca; el key
          lo garantiza aunque eso cambie, y «Start over» lo remonta. */}
      <NotesEditor key={open ? `open-${mount}` : 'closed'} value={notes} onChange={setNotes} />

      {updateGame.error && !updateGame.isPending && (
        <div className="mt-4 rounded-sm border border-destructive/40 bg-destructive/10 px-3.25 py-2.5 text-[12.5px] text-destructive">
          Couldn&apos;t save your notes — {updateGame.error.message}
        </div>
      )}
    </ModalShell>
  );
};
