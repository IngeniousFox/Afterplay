import {
  Cpu,
  Gamepad2,
  Monitor,
  Infinity as InfinityIcon,
  Info,
  NotebookPen,
  Radio,
  Rocket,
  Save,
  SquarePen,
  ToggleLeft,
} from 'lucide-react';
import { useEffect, useId, useState } from 'react';
import { Controller, FormProvider, useForm, useWatch } from 'react-hook-form';
import type { GameDetail } from '../../../../shared/types';
import { useResetEndlessState, useSetLinuxLaunch, useUpdateGame } from '../../hooks/games';
import { useCreateIteration, useUpdateIteration } from '../../hooks/iterations';
import {
  useAddStateEvent,
  useDeleteStateEvent,
  useUpdateStateEvent,
} from '../../hooks/stateEvents';
import { activeOrLastIteration } from '../../lib/iterations';
import { useDeviceContext } from '../../hooks/devices';
import { BLUE, GRAY, GREEN, TEAL, VIOLET } from '../../lib/colors';
import {
  expandClass,
  primaryButtonClass,
  revealClass,
  revealStyle,
  secondaryButtonClass,
} from '../../lib/styles';
import { saveErrorMessage } from '../../lib/saveError';
import { cn } from '../../lib/utils';
import { createDraftStore, differsFrom, showsDraftKept } from '../../lib/formDrafts';
import { PressButton } from '../fx/PressButton';
import { pressClass } from '../fx/press';
import { ModalShell, StartOverButton } from '../ui/modal-shell';
import { Cell } from './detail/DetailsCard';
import { NotesEditor } from './detail/NotesEditor';
import { CheckboxRow } from './add-game/CheckboxRow';
import { ExecutablePathField } from './add-game/ExecutablePathField';
import { FieldProblem } from './add-game/FieldProblem';
import { hoursProblem } from './add-game/fieldChecks';
import { FormSection } from './add-game/FormSection';
import { InstallDirectoryField } from './add-game/InstallDirectoryField';
import { ScanAutofillRow } from './add-game/ScanAutofillRow';
import { fieldLabelClass, textInputClass, textInputFocusClass } from './add-game/styles';
import {
  finishedProblem,
  launchOptionsProblem,
  runningSessionNotice,
  titleProblem,
} from './edit-game/checks';
import { LinuxLaunchFields } from './edit-game/LinuxLaunchFields';
import { GAME_TITLE_MAX, titleLengthLine } from '../../../../shared/gameTitle';
import { draftKeptDetail } from './edit-game/draftKept';
import { EndlessSection } from './edit-game/EndlessSection';
import {
  saveBaseGamePatch,
  saveEndlessIteration,
  saveExistingIteration,
  saveLinuxLaunch,
  saveNewPlaythroughs,
} from './edit-game/handleSave';
import { IterationSection } from './edit-game/IterationSection';
import { iterationFormValues, statusAfterEndlessToggle } from './edit-game/types';
import type { EditGameFormValues } from './edit-game/types';

// Lo escrito en «Edit game» sobrevive a cerrarlo sin guardar (decisión E,
// BIB-H4): un borrador por juego, en memoria durante la sesión de la app.
const editGameDrafts = createDraftStore<EditGameFormValues>();

// Un borrador que apunta a un playthrough que ya no existe (se borró desde la
// ficha entretanto) no se puede devolver tal cual: se descarta.
const usableDraft = (game: GameDetail): EditGameFormValues | null => {
  const draft = editGameDrafts.read(game.id);
  if (!draft) return null;
  const iterationGone =
    draft.selectedIterationId !== null &&
    !game.iterations.some((iteration) => iteration.id === draft.selectedIterationId);
  if (iterationGone) {
    editGameDrafts.clear(game.id);
    return null;
  }
  return draft;
};

type EditGameModalProps = {
  game: GameDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

const buildDefaults = (game: GameDetail): EditGameFormValues => {
  const iteration = activeOrLastIteration(game.iterations) ?? null;

  return {
    title: game.title,
    installDirectory: game.installDirectory ?? '',
    installSizeBytes: game.installSizeBytes,
    executablePath: game.executablePath ?? '',
    notes: game.notes ?? '',
    endless: game.endless,
    isEmulated: game.isEmulated,
    linuxLaunch: {
      runner: game.linuxLaunch?.runner ?? '',
      options: game.linuxLaunch?.options ?? '',
      prefix: game.linuxLaunch?.prefix ?? '',
    },
    iterationMode: iteration ? 'existing' : 'none',
    selectedIterationId: iteration?.id ?? null,
    // Los pendientes son de ESTA edición: cada apertura del modal arranca sin
    // ninguno, se hayan guardado los de la vez anterior o no.
    newPlaythroughs: [],
    // Los campos que salen del playthrough, con la MISMA regla que aplica
    // IterationSection.loadIteration al cambiar de playthrough dentro del
    // modal — escrita a mano en los dos sitios ya había derivado (ver
    // iterationFormValues).
    ...iterationFormValues(iteration),
  };
};

// SPEC 10.7 — el modal más complejo de la app: campos del juego + la
// sección de playthrough (SPEC 4.5), todo en un único "Save changes". La
// carátula/hero se editan aparte, en ChangeCoverModal — este modal ya no
// los toca (petición explícita: "Change cover" no debe pasar por aquí).
export const EditGameModal = ({
  game,
  open,
  onOpenChange,
}: EditGameModalProps): React.JSX.Element => {
  const methods = useForm<EditGameFormValues>({ defaultValues: buildDefaults(game) });
  const { control, getValues, reset, setValue } = methods;
  const endless = useWatch({ control, name: 'endless' });
  const isEmulated = useWatch({ control, name: 'isEmulated' });
  // Para el aviso de conversión a endless: los playthroughs manuales que se
  // hayan preparado en ESTA edición no se crean (un endless no tiene runs
  // discretos, el bucle de guardado los salta), y al marcar el checkbox
  // desaparecen de la vista con IterationSection — sin decirlo, "Save
  // changes" cerraba el modal como si se hubieran guardado.
  const newPlaythroughs = useWatch({ control, name: 'newPlaythroughs' });
  // Unas horas que no son una cifra (ALT-21, ALT-31) se dicen junto a su campo
  // y no se guarda: las del playthrough que se edita y las de los pendientes
  // (estas solo cuentan si se van a crear, o sea si el juego no es endless).
  const hoursPlayed = useWatch({ control, name: 'hoursPlayed' });
  const hoursInvalid =
    hoursProblem(hoursPlayed) !== null ||
    (!endless && newPlaythroughs.some((entry) => hoursProblem(entry.hoursPlayed) !== null));
  // Sin título no se guarda (BIB-H2), ni con un «Finished / left» anterior al
  // inicio o al último cambio de estado del playthrough (BIB-H3): las dos cosas
  // se dicen junto a su campo.
  const title = useWatch({ control, name: 'title' });
  const titleError = titleProblem(title);
  const titleErrorId = useId();
  const titleLeft = titleLengthLine(title.length);
  const titleLeftId = useId();
  const [status, started, finished, selectedIterationId, iterationMode] = useWatch({
    control,
    name: ['status', 'started', 'finished', 'selectedIterationId', 'iterationMode'],
  });
  const datesInvalid =
    !endless &&
    iterationMode === 'existing' &&
    finishedProblem(game, { status, started, finished, selectedIterationId }) !== null;
  const linuxOptions = useWatch({ control, name: 'linuxLaunch.options' });
  const optionsInvalid = !isEmulated && launchOptionsProblem(linuxOptions) !== null;
  const blocked = hoursInvalid || titleError !== null || datesInvalid || optionsInvalid;
  // Un estado que cierra sesión sobre un playthrough en marcha: se avisa antes
  // de guardar (el guardado cierra la sesión de este PC con su tiempo real).
  const { thisDeviceId, nameOf } = useDeviceContext();
  const statusTarget = endless
    ? (activeOrLastIteration(game.iterations) ?? null)
    : iterationMode === 'existing'
      ? (game.iterations.find((it) => it.id === selectedIterationId) ?? null)
      : null;
  const running = runningSessionNotice(statusTarget, status, thisDeviceId);
  // Si los playthroughs en los que escribiría el estado ya tienen uno en la
  // DB: el contenedor (lo que edita EndlessSection) y el seleccionado (lo que
  // edita IterationSection). Sin estado, el dropdown dice "Unplayed".
  const endlessHasStatus = Boolean(activeOrLastIteration(game.iterations)?.currentState);
  const selectedHasStatus = (): boolean => {
    const selectedId = getValues('selectedIterationId');
    return Boolean(game.iterations.find((it) => it.id === selectedId)?.currentState);
  };

  // Se resetea al ABRIR y al cambiar de juego, nunca en cada refetch. Antes
  // el efecto dependía de la IDENTIDAD del objeto `game`: cualquier
  // invalidación de ['games'] con el modal abierto (el propio "Remove
  // playthrough", o el watcher al detectar un arranque de juego) devolvía un
  // objeto nuevo y reescribía el formulario entero — título tecleado y
  // playthroughs pendientes se perdían sin aviso (bug real). Mismo criterio
  // que useResetOnOpen (ChangeCoverModal/EditNotesModal), pero en efecto y no
  // durante el render: `reset` de react-hook-form avisa a los useWatch de los
  // hijos, y llamarlo en render sería un setState sobre otro componente a
  // media pasada.
  //
  // LA CONTRAPARTIDA, que es real y no está tapada: el formulario ya no se
  // resincroniza con el servidor, así que un modal abierto mucho rato guarda
  // contra una foto vieja. El caso concreto: saveExistingIteration compara
  // `values.status` contra el `game` REFRESCADO, de modo que si el watcher
  // detecta un arranque mientras el modal está abierto, previousStatus pasa a
  // 'playing' y `values.status` se queda como estaba — y el guardado lo lee
  // como "el usuario está corrigiendo el estado" y escribe en el log con el
  // valor viejo. Se prefiere a perder lo tecleado, que era el bug de verdad.
  // El apaño fino (reset(..., { keepDirtyValues: true })) hoy NO es seguro:
  // media docena de campos se escriben con setValue() sin shouldDirty (el
  // dropdown de estado, plataforma/formato/origen, las fechas…), así que
  // react-hook-form los ve limpios y volvería a machacar justo lo elegido a
  // mano — el mismo bug con otra cara. Pediría marcar esos setValue primero.
  //
  // Al abrir, si quedó un borrador de este juego (se cerró sin guardar), es
  // ese el que vuelve.
  // El editor de notas lee su texto al montarse (NotesEditor): con un
  // borrador, o tras «Start over», se remonta con el texto que toca. Se ajusta
  // durante el render al abrir (react.dev, como el resto de la app), no en el
  // efecto: un setState en el cuerpo de un efecto repinta en cascada.
  // `draft`: se abrió con un borrador de la vez anterior, para decir «Draft
  // kept» junto a «Start over» (TRA-H4).
  const [notesStart, setNotesStart] = useState(() => {
    const draft = open ? usableDraft(game) : null;
    return {
      text: draft?.notes ?? game.notes ?? '',
      mount: 0,
      openFor: open ? game.id : null,
      draft: draft !== null,
    };
  });
  const openFor = open ? game.id : null;
  if (notesStart.openFor !== openFor) {
    const draft = openFor ? usableDraft(game) : null;
    setNotesStart({
      text: draft?.notes ?? game.notes ?? '',
      mount: notesStart.mount + 1,
      openFor,
      draft: draft !== null,
    });
  }
  useEffect(() => {
    if (open) reset(usableDraft(game) ?? buildDefaults(game));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, game.id]);
  // Si lo que hay difiere de lo guardado: entonces hay algo que «Start over»
  // puede tirar y que cerrar guarda como borrador.
  const watchedValues = useWatch({ control });
  const differsFromSaved = (values: Partial<EditGameFormValues>): boolean => {
    const saved = buildDefaults(game);
    return differsFrom({ ...saved, ...values }, saved);
  };
  const hasChanges = differsFromSaved(watchedValues as Partial<EditGameFormValues>);
  const draftKept = showsDraftKept(notesStart.draft, hasChanges);
  // Un borrador que cambia el ESTADO lo dice en la misma línea: guardarlo sin
  // recordar haberlo elegido era el fallo.
  const draftDetail = draftKept
    ? draftKeptDetail(
        { ...buildDefaults(game), ...(watchedValues as Partial<EditGameFormValues>) },
        game,
      )
    : null;

  const updateGame = useUpdateGame();
  const setLinuxLaunch = useSetLinuxLaunch();
  const addIteration = useCreateIteration();
  const updateIteration = useUpdateIteration();
  const resetEndlessState = useResetEndlessState();
  const addStateEvent = useAddStateEvent();
  const updateStateEvent = useUpdateStateEvent();
  const deleteStateEvent = useDeleteStateEvent();

  const isSaving =
    updateGame.isPending ||
    setLinuxLaunch.isPending ||
    addIteration.isPending ||
    updateIteration.isPending ||
    resetEndlessState.isPending ||
    addStateEvent.isPending ||
    updateStateEvent.isPending ||
    deleteStateEvent.isPending;

  // El error de la primera mutación que haya fallado, para el banner. Cada
  // mutation limpia su error al reintentar, así que esto refleja el último
  // intento, no un fallo viejo.
  const saveError =
    updateGame.error ??
    setLinuxLaunch.error ??
    addIteration.error ??
    updateIteration.error ??
    resetEndlessState.error ??
    addStateEvent.error ??
    updateStateEvent.error ??
    deleteStateEvent.error ??
    null;

  // Cerrar sin guardar (Esc, pulsar fuera, la X, Cancel) se lleva lo escrito
  // al borrador del juego; sin cambios, no deja ninguno.
  const handleClose = (): void => {
    if (isSaving) return;
    const values = getValues();
    if (differsFromSaved(values)) editGameDrafts.keep(game.id, values);
    else editGameDrafts.clear(game.id);
    onOpenChange(false);
  };

  // «Start over»: tira el borrador y vuelve a lo que hay guardado.
  const startOver = (): void => {
    if (isSaving) return;
    editGameDrafts.clear(game.id);
    reset(buildDefaults(game));
    setNotesStart((current) => ({
      ...current,
      text: game.notes ?? '',
      mount: current.mount + 1,
      draft: false,
    }));
  };

  const handleSave = async (): Promise<void> => {
    if (blocked) return;
    const values = getValues();
    // Cuántos de los pendientes han entrado YA en la base — lo lee el catch.
    let created = 0;

    // Cadena de mutaciones independientes: si una de en medio falla (p. ej.
    // una conversión a endless donde resetEndlessState ya confirmó y luego
    // addStateEvent revienta), antes el modal se cerraba igual, SIN mensaje,
    // dejando el juego a medio convertir. Ahora solo se cierra si TODO fue
    // bien; si algo falla, se queda abierto con el banner de error (sale del
    // saveError de abajo) para que se pueda reintentar. El try/catch también
    // evita la promesa rechazada sin dueño del onClick del footer.
    try {
      await saveBaseGamePatch(game, values, updateGame);
      await saveLinuxLaunch(game, values, setLinuxLaunch);

      if (values.endless) {
        await saveEndlessIteration(game, values, {
          resetEndlessState,
          updateIteration,
          addIteration,
          addStateEvent,
        });
      } else if (values.iterationMode === 'existing' && values.selectedIterationId) {
        await saveExistingIteration(game, values, values.selectedIterationId, {
          updateIteration,
          updateStateEvent,
          addStateEvent,
          deleteStateEvent,
        });
      }

      // Los pendientes se crean SIEMPRE (salvo endless, que no tiene
      // playthroughs discretos) y después de tocar el existente: el orden
      // importa porque cada 'started' nuevo puede auto-pausar al anterior.
      // De uno en uno y llevando la cuenta porque la tanda NO es atómica: si
      // el tercero de cinco revienta, los dos primeros ya están en la base.
      // Eso antes lo tapaba de rebote el reset por identidad de `game` (la
      // invalidación de ['games'] vaciaba el formulario entero); al quitarlo
      // para no perder lo tecleado, un segundo Save volvía a crear los que ya
      // existían -> playthroughs duplicados.
      if (!values.endless) {
        for (const pending of values.newPlaythroughs) {
          await saveNewPlaythroughs(
            game,
            { ...values, newPlaythroughs: [pending] },
            { addIteration, addStateEvent },
          );
          created += 1;
        }
      }

      editGameDrafts.clear(game.id);
      onOpenChange(false);
    } catch (error) {
      // Los que sí entraron salen del formulario: el modal se queda abierto
      // con el banner, y reintentar tiene que crear solo lo que falta.
      if (created > 0) setValue('newPlaythroughs', values.newPlaythroughs.slice(created));
      console.error('[edit-game] fallo guardando cambios:', error);
    }
  };

  return (
    <ModalShell
      open={open}
      onClose={handleClose}
      title="Edit game"
      icon={SquarePen}
      color={GREEN}
      widthClass="w-[1180px]"
      maxHClass="max-h-[88vh]"
      // V13-3: el título entero, bajando de línea (aunque sea una sola palabra
      // de 300 letras); nunca recortado por el borde del diálogo.
      headerExtra={
        <div data-edit-subtitle className="mt-0.5 text-small [overflow-wrap:anywhere] text-dust">
          {game.title}
        </div>
      }
      // El pie de ModalFooter, con la física de PressButton: los dos botones
      // se hunden al pulsar y rebotan al soltar.
      footer={
        <>
          {/* V12-1: lo que guardar le hace a la sesión en marcha va en el pie,
              junto a «Save changes»: al final de la columna quedaba fuera de
              la vista y se guardaba sin haberlo leído. */}
          {running && (
            <p
              role="status"
              data-running-notice={running.where}
              className="m-0 mr-auto flex min-w-0 flex-1 items-start gap-1.75 rounded-sm bg-live/10 px-3 py-2 text-[12px] font-semibold text-live"
            >
              <Radio size={13} aria-hidden className="mt-px flex-none" />
              <span className="min-w-0">
                {running.where === 'here'
                  ? `${game.title} is running right now. Saving ends this session.`
                  : `${game.title} is running on ${nameOf(running.deviceId)}. Saving does not end that session: it ends on that device.`}
              </span>
            </p>
          )}
          {/* Los cambios sin guardar sobreviven a cerrar (borrador); esto es
              lo que los tira. A la vista siempre que haya algo que tirar. */}
          {hasChanges && (
            <StartOverButton
              onClick={startOver}
              disabled={isSaving}
              draftKept={draftKept}
              draftDetail={draftDetail}
              // Con el aviso de la sesión en marcha, el aviso es el que empuja.
              className={cn(pressClass, running && 'mr-0')}
              wrapperClassName={running ? 'mr-0' : undefined}
            />
          )}
          <button
            type="button"
            onClick={handleClose}
            disabled={isSaving}
            className={cn(secondaryButtonClass, pressClass)}
          >
            Cancel
          </button>
          <PressButton
            burst="phosphor"
            onClick={handleSave}
            disabled={isSaving || blocked}
            aria-busy={isSaving || undefined}
            className={primaryButtonClass}
          >
            <Save size={16} />
            <span>{isSaving ? 'Saving…' : 'Save changes'}</span>
          </PressButton>
        </>
      }
    >
      <FormProvider {...methods}>
        {/* Dos columnas (ficha-editar.png): a la izquierda lo que es del juego
            y de su playthrough; a la derecha lo que es de ESTE PC (rutas),
            el tipo de juego y las notas. En ventanas estrechas, una. */}
        <div className="grid items-start gap-x-10 gap-y-7 lg:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-7">
            <FormSection
              icon={Gamepad2}
              title="Game info"
              color={GREEN}
              className={revealClass}
              style={revealStyle(1)}
            >
              <div>
                <div className={fieldLabelClass}>Title</div>
                <Controller
                  control={control}
                  name="title"
                  render={({ field }) => (
                    <input
                      {...field}
                      aria-label="Title"
                      maxLength={Math.max(GAME_TITLE_MAX, field.value.length)}
                      aria-invalid={titleError !== null || undefined}
                      aria-describedby={
                        titleError !== null ? titleErrorId : titleLeft ? titleLeftId : undefined
                      }
                      className={`${textInputClass} ${textInputFocusClass} aria-invalid:border-destructive`}
                    />
                  )}
                />
                <div className="mt-2 empty:hidden">
                  <FieldProblem id={titleErrorId} problem={titleError} />
                  {/* DAT-H2: cerca del tope, cuánto queda, a la vista. */}
                  {titleError === null && titleLeft && (
                    <p id={titleLeftId} data-title-left className="m-0 text-[12px] text-dust">
                      {titleLeft}
                    </p>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-x-3 gap-y-3.5 rounded-sm border border-border bg-bone/[0.015] px-3.25 py-3">
                <Cell label="Developer" value={game.developer ?? '—'} />
                <Cell label="Publisher" value={game.publisher ?? '—'} />
              </div>
            </FormSection>

            <div className={revealClass} style={revealStyle(3)}>
              {endless ? (
                <div className={`flex flex-col gap-3.5 ${expandClass}`}>
                  {/* Convertir un juego normal a endless limpia su historial de
                    estados y desenlaces al guardar (sesiones y horas se
                    conservan) — avisar ANTES, no después. Mismo azul
                    informativo (y mismo Info) que el aviso de playthrough
                    manual de IterationSection. */}
                  {!game.endless && (game.iterations.length > 0 || newPlaythroughs.length > 0) && (
                    <div
                      className="flex items-center gap-1.75 rounded-sm px-3 py-2 text-[12px] font-semibold"
                      style={{ background: 'rgba(95,211,224,.1)', color: BLUE }}
                    >
                      <Info size={13} className="flex-none" />
                      Saving clears its status history and playthrough outcomes — tracked sessions
                      and hours are kept; an endless game just has no separate playthroughs.
                      {/* Los pendientes preparados aquí tampoco sobreviven, y al
                        marcar el checkbox ya no están a la vista para darse
                        cuenta — se dice antes de guardar, no después. */}
                      {newPlaythroughs.length > 0 &&
                        ' The manual playthroughs you prepared will be discarded.'}
                    </div>
                  )}
                  <EndlessSection
                    hasStatus={endlessHasStatus}
                    storedHours={activeOrLastIteration(game.iterations)?.manualTotalPlayed ?? null}
                  />
                </div>
              ) : (
                <div className={expandClass}>
                  <IterationSection game={game} />
                </div>
              )}
            </div>
          </div>

          <div className="flex min-w-0 flex-col gap-7">
            <FormSection
              icon={Rocket}
              title="Launch and install"
              color={TEAL}
              extra={
                <span className="flex items-center gap-1.5 rounded-xs border border-tube/50 px-1.5 py-px text-micro font-medium text-tube">
                  <Monitor size={12} />
                  On this PC
                </span>
              }
              className={revealClass}
              style={revealStyle(4)}
            >
              {/* El mismo atajo que en Add Game: si el juego está en una
                carpeta vigilada, el escaneo ya sabe su ruta, tamaño y .exe —
                un clic rellena los campos de abajo. Aquí es incluso más
                típico: un juego dado de alta a mano sin rutas que se instala
                DESPUÉS se completa desde Edit, y sin este botón tocaba
                buscar carpeta y ejecutable a mano otra vez. */}
              <ScanAutofillRow
                title={game.title}
                igdbId={game.igdbId}
                fillExecutable={!isEmulated}
              />

              <InstallDirectoryField showOptionalHint={false} />

              {/* Un juego emulado no tiene .exe propio (EMULADORES.md §5) —
                    mismo ocultamiento que en Add Game. */}
              {!isEmulated && <ExecutablePathField />}
              {!isEmulated && game.linuxLaunch && <LinuxLaunchFields />}
            </FormSection>

            <FormSection
              icon={ToggleLeft}
              title="Game type"
              color={VIOLET}
              className={revealClass}
              style={revealStyle(2)}
            >
              <CheckboxRow
                checked={endless}
                onToggle={() => {
                  const next = !endless;
                  setValue('endless', next);
                  // El estado del formulario puede quedar apuntando a una opción
                  // que el dropdown del OTRO tipo de juego ni ofrece, y eso pasa
                  // en los DOS sentidos — mismo ajuste (y misma forma) que hace
                  // AddGameModal con su handleEndlessToggle. Corregir solo al
                  // ACTIVARLO dejaba el caso contrario roto: desmarcar "Endless"
                  // en un juego Resting (el estado por defecto de todo endless)
                  // dejaba status='resting' sobre NORMAL_STATUS_OPTIONS, que no
                  // lo incluye — el botón pintaba "Resting" con una fila que no
                  // existía en el panel, y al guardar no se escribía ningún
                  // evento (previousStatus también era 'resting'), así que el
                  // juego se quedaba NO endless y en un estado al que su propia
                  // ficha ya no podía volver.
                  // Con options[0] a secas, marcar Endless sobre un Beaten
                  // aterrizaba en 'playing' — un cambio visual que nadie pidió
                  // y un estado que el usuario no eligió; y sobre un
                  // playthrough SIN estado, cualquier default escribiría uno
                  // al guardar (ver statusAfterEndlessToggle). Cada lado mira
                  // SU playthrough: el endless escribe en el contenedor, el
                  // normal en el seleccionado.
                  setValue(
                    'status',
                    statusAfterEndlessToggle(
                      getValues('status'),
                      next,
                      next ? endlessHasStatus : selectedHasStatus(),
                    ),
                  );
                }}
                title="Endless game"
                description={`No ending (sandbox builders, online games…). Hides "Mark as Beaten", never counts as backlog.`}
                accent="green"
                icon={InfinityIcon}
              />

              <CheckboxRow
                checked={isEmulated}
                onToggle={() => setValue('isEmulated', !isEmulated)}
                title="Emulated game"
                description="Runs inside an emulator — sessions are detected from the emulator and assigned manually."
                accent="green"
                icon={Cpu}
              />
            </FormSection>

            <FormSection
              icon={NotebookPen}
              title="Notes"
              color={GRAY}
              className={revealClass}
              style={revealStyle(5)}
            >
              <Controller
                control={control}
                name="notes"
                render={({ field }) => (
                  // key + value desde notesStart (no field.value): el modal
                  // reusa el formulario entre juegos y resetea en un efecto, así
                  // que remontar con la nota que toca (la guardada, o la del
                  // borrador) evita quedarse con la del juego anterior.
                  // onChange sigue escribiendo al form.
                  <NotesEditor
                    key={`${game.id}:${notesStart.mount}`}
                    value={notesStart.text}
                    onChange={field.onChange}
                    minHeightClass="min-h-36"
                  />
                )}
              />
            </FormSection>

            {/* Un fallo a mitad de guardado ya no cierra el modal en silencio:
              mismo banner que Add Game, con el detalle del error. */}
            {saveError && !isSaving && (
              <div className="rounded-sm border border-destructive/40 bg-destructive/10 px-3.25 py-2.5 text-[12.5px] text-destructive">
                Couldn&apos;t save your changes — {saveErrorMessage(saveError)}
              </div>
            )}
          </div>
        </div>
      </FormProvider>
    </ModalShell>
  );
};
