import {
  Bookmark,
  Cpu,
  Gamepad2,
  Hash,
  History,
  Infinity as InfinityIcon,
  NotebookPen,
  Plus,
  Rocket,
  ToggleLeft,
} from 'lucide-react';
import { useEffect, useId, useRef, useState } from 'react';
import { Controller, FormProvider, useForm, useWatch } from 'react-hook-form';
import type {
  GameDetail,
  IgdbSearchResult,
  ScannedFolder,
  SelectedGame,
  SteamSearchResult,
} from '../../../../shared/types';
import { selectedIgdbId } from '../../../../shared/types';
import {
  useCreateGameWithDetails,
  useCreatePlannedGame,
  useGame,
  useGames,
  usePlannedGames,
  usePromotePlannedGame,
} from '../../hooks/games';
import { useExecutablePathCheck } from '../../hooks/executableCheck';
import { useCatalogSearch } from '../../hooks/igdb';
import { isIgdbKeysRejected } from '../../../../shared/igdbErrors';
import { catalogRetry } from '../../lib/catalogKeys';
import { useCreateIteration } from '../../hooks/iterations';
import { useAssignSession } from '../../hooks/sessions';
import { useAddStateEvent } from '../../hooks/stateEvents';
import { ENDLESS_STATUS_OPTIONS, NORMAL_STATUS_OPTIONS } from '../../lib/gameStatus';
import { BLUE, GRAY, GREEN, TEAL, VIOLET } from '../../lib/colors';
import {
  expandClass,
  primaryButtonClass,
  revealClass,
  revealStyle,
  secondaryButtonClass,
} from '../../lib/styles';
import { selectedFromIgdb, type AddDestination } from '../../lib/addGame';
import { BY_HAND_TAB, selectedByHand } from '../../lib/addByHand';
import { ByHandStep } from './add-game/ByHandStep';
import { ModalShell, StartOverButton } from '../ui/modal-shell';
import { useShell } from '../shell/shellContext';
import { PressButton } from '../fx/PressButton';
import { pressClass } from '../fx/press';
import { confirmFlash } from '../fx/sparks';
import { saveErrorMessage } from '../../lib/saveError';
import { cn } from '../../lib/utils';
import { createDraftStore, differsFrom, showsDraftKept } from '../../lib/formDrafts';
import { AddGameImagesField } from './add-game/AddGameImagesField';
import { CheckboxRow } from './add-game/CheckboxRow';
import type { CoverPickerTarget } from './add-game/CoverPicker';
import { CoverPicker } from './add-game/CoverPicker';
import { DestinationPicker } from './add-game/DestinationPicker';
import { DateWithPrecisionPicker } from './add-game/DateWithPrecisionPicker';
import { Dropdown } from './add-game/Dropdown';
import { ExecutablePathField } from './add-game/ExecutablePathField';
import { FieldProblem } from './add-game/FieldProblem';
import {
  moneyProblem,
  parseSteamAppId,
  steamGridDbIdText,
  steamGridDbIdValue,
} from './add-game/fieldChecks';
import { FolderScanStep } from './add-game/FolderScanStep';
import { FormSection } from './add-game/FormSection';
import { GameNotesPanel } from './add-game/GameNotesPanel';
import {
  addFormNumbersInvalid,
  addManualPlaythrough,
  buildGameDetails,
  createSaveGuard,
  diskFromAnotherGame,
  noteHasAHome,
  noteWouldBeLost,
  playthroughDatesOutOfOrder,
  savePlannedGame,
  selectionDerivedValues,
  untouchedFormValues,
} from './add-game/handleSave';
import { InstallDirectoryField } from './add-game/InstallDirectoryField';
import { ScanAutofillRow } from './add-game/ScanAutofillRow';
import { ManualPlaythroughsList } from './add-game/ManualPlaythroughsField';
import { MoneyAmountField } from './add-game/MoneyAmountField';
import { PlayedBeforePanel } from './add-game/PlayedBeforePanel';
import { todayValue } from './add-game/precisionDate';
import { useCredentials } from '../../hooks/settings';
import type { OwnedGameMatch } from './add-game/SearchStep';
import { SearchStep } from './add-game/SearchStep';
import { SegmentedButtonGroup } from './add-game/SegmentedButtonGroup';
import { SelectedGameSummary } from './add-game/SelectedGameSummary';
import { StatusSummaryLine } from './add-game/StatusSummaryLine';
import { fieldLabelClass, textInputClass, textInputFocusClass } from './add-game/styles';
import type { AddGameFormValues } from './add-game/types';
import {
  DEFAULT_FORM_VALUES,
  FORMAT_OPTIONS,
  ORIGIN_SEGMENT_OPTIONS,
  PLATFORM_OPTIONS,
} from './add-game/types';
import type { GameId, SessionId } from '../../../../shared/entityIds';

// Un resultado del buscador (IGDB o Steam) pasa a ser LA selección. Se
// convierte aquí, en el borde: a partir de este punto el formulario ya no
// vuelve a preguntarse de qué catálogo salió el juego.
const toSelected = (result: IgdbSearchResult | SteamSearchResult): SelectedGame =>
  'igdbId' in result
    ? selectedFromIgdb(result)
    : {
        source: { steamAppId: result.appId },
        title: result.title,
        // Lo que Steam da en la BÚSQUEDA es solo el nombre y una miniatura; el
        // resto (sinopsis, géneros, carátula de verdad) lo resuelve el main al
        // guardar, con la ficha completa de la tienda.
        coverUrl: result.thumbnailUrl,
        releaseYear: null,
        platforms: ['PC (Microsoft Windows)'],
        genres: [],
        summary: null,
      };

// Lo que el diálogo se lleva al cerrarse sin guardar (decisión E, ALT-10):
// lo escrito vuelve al abrirlo otra vez. Uno por puerta: el alta normal, la
// promoción de cada planeado, la sesión pendiente de cada asignación y el
// juego que trae elegido el carrusel de la saga.
type AddGameDraft = {
  query: string;
  selected: SelectedGame | null;
  destination: AddDestination;
  // El destino solo vuelve si lo elegiste tú: si no, manda el de la pantalla
  // desde la que se abre (en el Plan, «I want to play it»).
  destinationChosen: boolean;
  notesOpen: boolean;
  values: AddGameFormValues;
};
const addGameDrafts = createDraftStore<AddGameDraft>();

type AddGameModalProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  // El destino DE SERIE (lib/addGame.ts). El alta pregunta arriba, a la vista,
  // a dónde va el juego, y esto solo dice qué respuesta sale marcada:
  // 'library' (por defecto) es el alta normal; 'plan', la reducida — el juego
  // nace en el Plan, así que todo lo de playthrough/gasto/exe se oculta (eso
  // se pregunta al pasarlo a la biblioteca de verdad). La pregunta no sale al
  // promocionar ni al crear el juego de una sesión pendiente: ahí el destino
  // es la biblioteca por definición.
  mode?: AddDestination;
  // Si viene, este modal ES el paso de un juego planeado a la biblioteca: la
  // búsqueda se salta (el juego ya está fijado), el formulario arranca
  // prellenado con lo que ya se sabe de él, y guardar llama a promote en
  // vez de crear un juego nuevo. Montar el modal SOLO cuando se abre — el
  // prellenado vive en los inicializadores de useState/useForm.
  promoteGame?: GameDetail;
  // Tras promocionar con éxito (el juego ya no está en el Plan) — para que
  // la pantalla dueña navegue a donde toque (su ficha de biblioteca).
  onPromoted?: () => void;
  // Tras crear un juego nuevo (biblioteca o plan) — la pantalla dueña
  // navega a su ficha, para que lo recién añadido quede seleccionado en vez
  // de volver a la lista sin más. `where`: a dónde fue (el destino elegido).
  onCreated?: (gameId: GameId, where: AddDestination) => void;
  // Buscar algo que YA está en la biblioteca no da de alta nada: lleva a su
  // ficha. Sin esto, el resultado sale marcado pero apagado — que es lo que
  // toca donde abrir una ficha no tendría sentido (dentro de Sesiones) o
  // llevaría a la sección equivocada (el alta de un planeado).
  // `where`: dónde vive ese juego (su página es /games/:id o /plan/:id).
  onOpenExisting?: (gameId: GameId, where: AddDestination) => void;
  // Un juego del catálogo YA elegido: el modal se abre directamente en el
  // formulario, saltándose la búsqueda. Lo usa el carrusel de la saga
  // (PLAN-TO-PLAY.md §3.4), donde el juego ya se eligió al pulsar su
  // carátula y volver a escribir su nombre sería absurdo. A diferencia de
  // promoteGame esto NO es una promoción: el juego no existe todavía en tu
  // biblioteca, así que el alta es la normal (o la de plan, según `mode`).
  // Montar el modal SOLO cuando se abre — el prellenado vive en los
  // inicializadores de useState.
  preselected?: SelectedGame;
  // EMULADORES.md §6 — flujo "+ Add new game" desde el modal de asignación:
  // el checkbox de emulado arranca premarcado…
  defaultEmulated?: boolean;
  // …y al crear el juego, esta sesión pendiente se le asigna sola (montar
  // el modal solo al abrirlo, igual que promoteGame — el prellenado vive en
  // los inicializadores).
  assignSessionId?: SessionId;
  // Lo que el buscador trae ya escrito al abrirse (Talk: el juego del que se
  // hablaba). Solo siembra la búsqueda; montar el modal solo al abrirlo.
  initialQuery?: string;
  // A dónde vuelve el foco al cerrar (TRA-H2): el «Add game» del armazón lo
  // pide para volver al control que lo abrió (lib/returnFocus).
  finalFocus?: React.ComponentProps<typeof ModalShell>['finalFocus'];
};

// Lo que el escaneo ya sabe del disco. Promocionar desde ahí no tiene por qué
// volver a preguntarlo: la carpeta acaba de aparecer en la lista.
export type PromoteDisk = {
  installDirectory: string;
  installSizeBytes: number | null;
  executablePath: string | null;
};

type AddGameModalBodyProps = AddGameModalProps & {
  // Elegir un juego que YA está en el plan (en el buscador o en el escaneo)
  // no da de alta nada: avisa al envoltorio, que vuelve a montar este mismo
  // cuerpo en modo promote. Hace falta montarlo de cero porque todo el
  // prellenado vive en los inicializadores de useState/useForm (ver
  // promoteGame) — y por eso el disco viaja como argumento y no por setValue.
  onPickPlanned?: (gameId: GameId, disk?: PromoteDisk) => void;
  promoteDisk?: PromoteDisk;
};

const AddGameModalBody = ({
  open,
  onOpenChange,
  mode = 'library',
  promoteGame,
  preselected,
  onPromoted,
  onCreated,
  onOpenExisting,
  defaultEmulated = false,
  assignSessionId,
  onPickPlanned,
  promoteDisk,
  initialQuery,
  finalFocus,
}: AddGameModalBodyProps): React.JSX.Element => {
  const isPromote = promoteGame != null;
  // La pregunta de a dónde va, salvo cuando la respuesta no es una elección:
  // promocionar un planeado y crear el juego de una sesión pendiente van a la
  // biblioteca por definición.
  const canChooseDestination = !isPromote && assignSessionId === undefined && !defaultEmulated;
  const pristineDestination: AddDestination = canChooseDestination ? mode : 'library';
  // El borrador de ESTA puerta (ver AddGameDraft). Un buscador que llega con
  // texto (Ctrl K, Talk) es una petición nueva: manda ese texto y el borrador
  // se queda guardado sin enseñarse, hasta que se cierre este con algo escrito.
  const draftKey = promoteGame
    ? `promote:${promoteGame.id}`
    : assignSessionId !== undefined
      ? `assign:${assignSessionId}`
      : preselected
        ? `pick:${JSON.stringify(preselected.source)}`
        : 'add';
  const [draft] = useState<AddGameDraft | null>(() =>
    initialQuery?.trim() ? null : addGameDrafts.read(draftKey),
  );
  // Se abrió con lo de la vez anterior: «Draft kept» junto a «Start over»
  // hasta que se tire (TRA-H4).
  const [openedWithDraft, setOpenedWithDraft] = useState(draft !== null);
  const [destination, setDestination] = useState<AddDestination>(
    draft?.destinationChosen && canChooseDestination ? draft.destination : pristineDestination,
  );
  const isPlan = destination === 'plan';
  // El playthrough por defecto que createPlannedGame dejó creado — de él
  // salen los valores iniciales de plataforma/origen/formato del prellenado.
  const promoteIteration = promoteGame?.iterations[0];

  // Sin las claves de Twitch/IGDB no hay catálogo que buscar — se enseña un
  // aviso con el porqué en vez del buscador mudo (la búsqueda fallaría en
  // silencio). Solo aplica al alta nueva: promover un Plan ya trae el juego.
  const { data: credentials } = useCredentials();
  const igdbReady = Boolean(credentials?.twitchClientId && credentials?.twitchClientSecret);

  const [query, setQuery] = useState(draft?.query ?? initialQuery ?? '');
  // El juego con el que se abre en limpio: el de la promoción o el que trae
  // la saga. «Start over» vuelve a él, y el borrador solo cuenta si cambió.
  const [pristineSelected] = useState<SelectedGame | null>(() =>
    // El prellenado al promover necesita el id de IGDB: es lo que identifica
    // al juego en todo lo que viene después. Un planeado sin ficha en IGDB
    // (existe en Steam y ellos aún no lo tienen) entra al modal como si nada
    // estuviera elegido — el buscador queda a la vista, que es lo honesto.
    promoteGame && promoteGame.igdbId !== null
      ? {
          source: { igdbId: promoteGame.igdbId },
          title: promoteGame.title,
          coverUrl: promoteGame.coverUrl,
          releaseYear: promoteGame.releaseYear,
          platforms: promoteGame.officialPlatforms ?? [],
          genres: promoteGame.genres ?? [],
          summary: null,
        }
      : promoteGame && promoteGame.steamAppId === null
        ? // A planned game with no catalog link at all (added by hand): it is
          // already fixed, there is nothing to search.
          selectedByHand(promoteGame.title)
        : (preselected ?? null),
  );
  const [selected, setSelected] = useState<SelectedGame | null>(() =>
    draft ? draft.selected : pristineSelected,
  );
  const [pickerTarget, setPickerTarget] = useState<CoverPickerTarget | null>(null);
  // Modo "escanear carpetas" del primer paso — alternativa al buscador, no un
  // paso más: se sale de él eligiendo un juego (que lleva al formulario) o
  // volviendo a la búsqueda.
  const [scanning, setScanning] = useState(false);
  // «Add it by hand» with the keys in (the catalog does not have it or can't
  // be reached). Without the keys the by-hand step IS the first step.
  const [byHandOpen, setByHandOpen] = useState(false);
  // The scanned folder an «Add it by hand» came from: its folder and .exe go
  // into the form when the title is confirmed.
  const [byHandFolder, setByHandFolder] = useState<ScannedFolder | null>(null);
  const shell = useShell();
  const openIntegrations = (): void => {
    handleClose();
    shell.openSettings({ credentials: true });
  };
  const pristineNotesOpen = Boolean(promoteGame?.notes);
  const [notesOpen, setNotesOpen] = useState(() => draft?.notesOpen ?? pristineNotesOpen);
  // Sentido de la transición entre "pasos" del modal (buscador -> ficha ->
  // picker de imagen y vuelta) — mismo mecanismo que ya usan CompletedGallery/
  // HltbCompareList para sus flechas de página: +1 al avanzar (entra
  // deslizando desde la derecha), -1 al volver (desde la izquierda). Standalone
  // de `selected`/`pickerTarget`: son la fuente de qué paso se ve, esto es
  // solo POR DÓNDE entra.
  const [stepDirection, setStepDirection] = useState<1 | -1>(1);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  // La carpeta del escaneo con la que se eligió el juego, y CON QUÉ juego
  // (el mismo objeto que `selected`): la enseña el formulario (ALT-18) y la
  // comprueba el guardado (ALT-11, diskFromAnotherGame).
  const [scanPick, setScanPick] = useState<{
    selected: SelectedGame;
    folder: ScannedFolder;
  } | null>(null);
  // Lo que para un guardado antes de llamar a nada (la red de ALT-11).
  const [formError, setFormError] = useState<string | null>(null);
  // Un solo guardado a la vez (ALT-8): ver createSaveGuard. Se suelta al
  // volver a abrir el diálogo, que no se desmonta al cerrarse.
  const [saveGuard] = useState(createSaveGuard);
  useEffect(() => {
    if (open) saveGuard.reopen();
  }, [open, saveGuard]);

  // Los valores con los que el formulario se abre en limpio (sin borrador):
  // «Start over» vuelve a ellos y lo que se aparte de ellos es «algo
  // escrito». Se fijan al montar, y el diálogo se monta al abrirse (todas las
  // pantallas lo montan solo abierto): el «Purchased on» de serie es el hoy
  // del momento de abrirlo, no el de un render cacheado.
  const [pristineValues] = useState<AddGameFormValues>(() =>
    promoteGame
      ? {
          ...DEFAULT_FORM_VALUES,
          platform: promoteIteration?.playedPlatform ?? DEFAULT_FORM_VALUES.platform,
          origin: promoteIteration?.origin ?? DEFAULT_FORM_VALUES.origin,
          format: promoteIteration?.format ?? DEFAULT_FORM_VALUES.format,
          endless: promoteGame.endless,
          isEmulated: promoteGame.isEmulated,
          // El disco que trae el escaneo manda sobre lo guardado: si se llegó
          // aquí desde una carpeta recién encontrada, ESA es la buena.
          executablePath: promoteDisk?.executablePath ?? promoteGame.executablePath ?? '',
          installDirectory: promoteDisk?.installDirectory ?? promoteGame.installDirectory ?? '',
          installSizeBytes: promoteDisk?.installSizeBytes ?? promoteGame.installSizeBytes,
          gameNotes: promoteGame.notes ?? '',
          coverUrl: promoteGame.coverUrl,
          heroUrl: promoteGame.heroUrl,
          steamGridDbId: steamGridDbIdText(promoteGame.steamGridDbId),
          moneySpentDate: todayValue(),
        }
      : {
          ...untouchedFormValues(),
          ...(defaultEmulated ? { isEmulated: true, platform: 'Emulated' } : {}),
        },
  );
  const pristineOf = (): AddGameFormValues => pristineValues;
  const methods = useForm<AddGameFormValues>({
    defaultValues: draft?.values ?? pristineValues,
  });
  const { control, setValue, getValues, reset: resetForm } = methods;
  // Todo el formulario, para saber si hay algo escrito (el botón «Start over»).
  const watchedValues = useWatch({ control });
  const hasContentIn = (snapshot: Omit<AddGameDraft, 'destinationChosen'>): boolean =>
    snapshot.query.trim() !== '' ||
    differsFrom(snapshot.selected, pristineSelected) ||
    snapshot.destination !== pristineDestination ||
    snapshot.notesOpen !== pristineNotesOpen ||
    differsFrom({ ...pristineOf(), ...snapshot.values }, pristineOf());
  const hasContent = hasContentIn({
    query,
    selected,
    destination,
    notesOpen,
    values: watchedValues as AddGameFormValues,
  });
  const endless = useWatch({ control, name: 'endless' });
  const isEmulated = useWatch({ control, name: 'isEmulated' });
  const playedBefore = useWatch({ control, name: 'playedBefore' });
  const steamAppIdOverride = useWatch({ control, name: 'steamAppIdOverride' });
  const typedAppId = steamAppIdOverride.trim();
  const steamAppIdValid = parseSteamAppId(typedAppId).ok;
  // Solo bloquea a la vista (ALT-17): el campo no sale en el Plan ni al
  // promocionar, y ahí lo escrito no viaja. Antes un «abc» tecleado antes de
  // pasar al Plan dejaba «Add to Plan» apagado sin ningún motivo visible.
  // A game added by hand has no catalog to take images or an app id from.
  const isByHand = selected !== null && 'byHand' in selected.source;
  const steamAppIdShown = !isPlan && !isPromote && !isByHand;
  const steamAppIdBlocks = steamAppIdShown && !steamAppIdValid;
  const note = useWatch({ control, name: 'note' });
  const pastStatus = useWatch({ control, name: 'pastStatus' });
  const started = useWatch({ control, name: 'started' });
  const finished = useWatch({ control, name: 'finished' });
  const extraPlaythroughs = useWatch({ control, name: 'extraPlaythroughs' });
  // ALT-7: la nota va con el estado inicial; un alta Unplayed no tiene.
  const noteSaved = noteHasAHome({ playedBefore, endless }, isPlan);
  const noteLost = noteWouldBeLost({ playedBefore, endless, note }, isPlan);
  // ALT-15: un fin antes del inicio, a la vista, para el alta.
  const datesOutOfOrder =
    !isPlan &&
    playthroughDatesOutOfOrder({
      playedBefore,
      endless,
      pastStatus,
      started,
      finished,
      extraPlaythroughs,
    });
  const origin = useWatch({ control, name: 'origin' });
  const moneySpent = useWatch({ control, name: 'moneySpent' });
  const hoursPlayed = useWatch({ control, name: 'hoursPlayed' });
  const executablePath = useWatch({ control, name: 'executablePath' });
  // Leído aquí (no solo dentro de AddGameImagesField) porque el CoverPicker
  // se pinta como hermano del FormProvider, no dentro de él.
  const steamGridDbId = useWatch({ control, name: 'steamGridDbId' });
  // Para el fondo de la ficha del juego elegido — AddGameImagesField lo
  // auto-rellena con la primera candidata de IGDB, así que en cuanto llega
  // el detalle la ficha "se enciende" sola.
  const heroUrl = useWatch({ control, name: 'heroUrl' });
  // ALT-20, ALT-21, ALT-31: un número que no vale se dice junto a su campo y
  // el alta no se guarda (antes el navegador lo marcaba y se guardaba igual).
  const moneySpentProblem = moneyProblem(moneySpent);
  const moneySpentProblemId = useId();
  const numbersInvalid = addFormNumbersInvalid(
    {
      playedBefore,
      endless,
      origin,
      moneySpent,
      hoursPlayed,
      extraPlaythroughs,
      steamGridDbId,
    },
    isPlan,
  );
  // ALT-24: un acceso directo en el ejecutable se cambia por su destino o se
  // dice por qué no vale (ExecutablePathField); mientras tanto, no se guarda.
  // Solo cuenta donde el campo se ve y viaja (no en el Plan, no emulado).
  const executableBlocks = useExecutablePathCheck(
    isPlan || isEmulated ? '' : executablePath,
  ).blocks;

  // Sin claves no se pregunta nada: el aviso de arriba ya dice por qué (y el
  // texto que trae de Ctrl K no tiene que salir a la red para nada).
  // Un reintento y se dice (ALT-13), como la paleta: con los tres de serie el
  // fallo tardaba unos siete segundos de esqueletos en llegar.
  const catalog = useCatalogSearch(query, { enabled: igdbReady, retry: catalogRetry(1) });
  const search = catalog.result;
  // ALT-2: mientras la espera de 300 ms no ha preguntado aún por lo escrito,
  // también es «buscando»: antes no se pintaba nada en ese hueco.
  const searchPending =
    igdbReady && query.trim() !== '' && (search.isLoading || catalog.asked !== query.trim());
  // Si a los ~2 s sigue preguntando y ya va por el reintento, se dice.
  // `slowFor` recuerda QUÉ búsqueda pasó de los 2 s: al cambiar lo escrito
  // vuelve a contar sola, sin tener que ponerla a false a mano.
  const [slowFor, setSlowFor] = useState<string | null>(null);
  const fetchingAsked = search.isFetching ? catalog.asked : null;
  useEffect(() => {
    if (fetchingAsked === null) return undefined;
    const timer = setTimeout(() => setSlowFor(fetchingAsked), 2000);
    return () => clearTimeout(timer);
  }, [fetchingAsked]);
  const searchRetrying =
    fetchingAsked !== null && slowFor === fetchingAsked && search.failureCount > 0;
  // Lo que ya tienes, para que el buscador lo reconozca: IGDB devuelve su
  // catálogo entero sin saber nada de tu biblioteca ni de tu plan, así que un
  // juego que ya tenías salía como un resultado más.
  const { data: plannedGames } = usePlannedGames();
  const { data: libraryGames } = useGames();
  const createGame = useCreateGameWithDetails();
  const createPlanned = useCreatePlannedGame();
  const promote = usePromotePlannedGame();
  const assignSession = useAssignSession();
  // Playthroughs manuales de más (allá del primero, ya cubierto por
  // createGame/promote) — mismas mutations que EditGameModal usa para su
  // modo "+ Add manual" (ver addManualPlaythrough más abajo).
  const addIteration = useCreateIteration();
  const addStateEvent = useAddStateEvent();
  const activeMutation = isPromote ? promote : isPlan ? createPlanned : createGame;
  const isSaving =
    activeMutation.isPending ||
    assignSession.isPending ||
    addIteration.isPending ||
    addStateEvent.isPending;
  // El juego/promoción YA se creó en un intento anterior, pero un paso de
  // detrás (asignar la sesión, un playthrough extra) falló a mitad — sin
  // esto, reintentar "Add to library" volvía a llamar a createGame/promote
  // con el MISMO igdbId, y eso revienta contra la unicidad de games.igdbId
  // con un error que no tiene nada que ver con lo que de verdad falló. Se
  // guarda el id ya creado para que el reintento se salte justo ese paso.
  // OJO: esto cubre SOLO el paso primario — los playthroughs extra llevan su
  // propia cuenta (la poda de `extraPlaythroughs` en el catch de handleSave).
  const [partialSave, setPartialSave] = useState<{ gameId: GameId } | null>(null);
  // El banner de error solo miraba la mutación PRIMARIA — un fallo en
  // assignSession/addIteration/addStateEvent (los pasos que corren DESPUÉS de
  // crear el juego) pasaba totalmente inadvertido: el botón volvía a su
  // estado normal y no había ni rastro de qué había ido mal.
  const saveError =
    activeMutation.error ??
    assignSession.error ??
    addIteration.error ??
    addStateEvent.error ??
    null;

  const resetAll = (): void => {
    setQuery('');
    setSelected(null);
    setPickerTarget(null);
    // El modal no se desmonta al cerrarse, así que sin esto la próxima
    // apertura aterrizaría en el escaneo. Los RESULTADOS sí sobreviven (viven
    // en la caché de queries), así que volver a entrar al escaneo los enseña
    // al instante sin releer el disco.
    setScanning(false);
    setByHandOpen(false);
    setByHandFolder(null);
    setNotesOpen(false);
    setPartialSave(null);
    setScanPick(null);
    setFormError(null);
    // El destino no se recuerda entre aperturas: vuelve al de serie.
    setDestination(canChooseDestination ? mode : 'library');
    resetForm(untouchedFormValues());
    createGame.reset();
    createPlanned.reset();
    promote.reset();
    assignSession.reset();
    addIteration.reset();
    addStateEvent.reset();
  };

  // Cerrar sin guardar (Esc, pulsar fuera, la X, Cancel) se lleva lo escrito
  // al borrador; sin nada escrito, no deja ninguno.
  const handleClose = (): void => {
    if (isSaving) return;
    const snapshot: AddGameDraft = {
      query,
      selected,
      destination,
      destinationChosen: destination !== pristineDestination,
      notesOpen,
      values: getValues(),
    };
    if (hasContentIn(snapshot)) addGameDrafts.keep(draftKey, snapshot);
    else addGameDrafts.clear(draftKey);
    resetAll();
    onOpenChange(false);
  };

  // Irse con el trabajo hecho (guardado, o a la ficha de un juego que ya
  // tenías): el borrador ya no hace falta.
  const finish = (): void => {
    addGameDrafts.clear(draftKey);
    resetAll();
  };

  // «Start over»: tira el borrador y deja el diálogo como se abrió en limpio.
  const startOver = (): void => {
    if (isSaving) return;
    addGameDrafts.clear(draftKey);
    setOpenedWithDraft(false);
    setQuery('');
    setSelected(pristineSelected);
    setPickerTarget(null);
    setScanning(false);
    setByHandOpen(false);
    setByHandFolder(null);
    setNotesOpen(pristineNotesOpen);
    setPartialSave(null);
    setScanPick(null);
    setFormError(null);
    setDestination(pristineDestination);
    resetForm(pristineOf());
    createGame.reset();
    createPlanned.reset();
    promote.reset();
    assignSession.reset();
    addIteration.reset();
    addStateEvent.reset();
  };

  // Los atajos se apagan con una sesión pendiente esperando (EMULADORES.md §6): ahí el modal existe para crear el
  // juego al que colgar esa sesión, y ni promocionar ni abrir una ficha la
  // asignan — irse por cualquiera de los dos la dejaría huérfana.
  const canLeaveForOwned = assignSessionId === undefined;

  // Lo que ya tienes, indexado por las DOS identidades que puede traer un
  // resultado del buscador: la de IGDB y la de Steam.
  //
  // La segunda entró tarde y por un agujero real. El respaldo de Steam
  // (SteamFallback) devuelve juegos que IGDB todavía no tiene, o sea con
  // `igdbId` null — y este cruce, que solo miraba igdbId, no podía
  // reconocerlos nunca. "Enter the kOS", añadido desde el móvil y ya en el
  // Plan, se seguía ofreciendo como si fuera nuevo.
  //
  // Se construyen a la vez y con la MISMA descripción a propósito: son dos
  // llaves de la misma cerradura, y separarlas sería dejar que un día digan
  // cosas distintas del mismo juego.
  const ownedByIgdbId = new Map<number, OwnedGameMatch>();
  const ownedBySteamAppId = new Map<number, OwnedGameMatch>();

  const indexOwned = (
    games: { id: GameId; igdbId: number | null; steamAppId: number | null }[],
    match: (gameId: GameId) => OwnedGameMatch,
  ): void => {
    for (const game of games) {
      // UNA sola descripción para las dos claves, no una por mapa: así el
      // mismo juego no puede acabar describiéndose distinto según por dónde lo
      // encuentre el buscador.
      const owned = match(game.id);
      // Un juego puede tener las dos identidades, una, o —los emulados de
      // consola— ninguna. Se indexa por las que tenga.
      if (game.igdbId !== null) ownedByIgdbId.set(game.igdbId, owned);
      if (game.steamAppId !== null) ownedBySteamAppId.set(game.steamAppId, owned);
    }
  };

  indexOwned(libraryGames ?? [], (gameId) => {
    const reachable = canLeaveForOwned && onOpenExisting !== undefined;
    return {
      gameId,
      where: 'library',
      label: 'In your library',
      color: GREEN,
      hint: reachable
        ? 'Already in your library — pick it to open its page.'
        : 'Already in your library.',
      onPick: reachable
        ? () => {
            if (isSaving) return;
            finish();
            onOpenChange(false);
            onOpenExisting(gameId, 'library');
          }
        : undefined,
    };
  });

  indexOwned(plannedGames ?? [], (gameId) => {
    // Ya está en el Plan. Si lo que se quiere es tenerlo, elegirlo lo pasa a
    // la biblioteca (la promoción de siempre); si lo que se quiere es jugarlo
    // algún día, ya está donde tiene que estar: elegirlo abre su página.
    if (isPlan) {
      const reachable = canLeaveForOwned && onOpenExisting !== undefined;
      return {
        gameId,
        where: 'plan',
        label: 'On your Plan',
        color: BLUE,
        hint: reachable
          ? 'Already on your Plan — pick it to open its page.'
          : 'Already on your Plan.',
        onPick: reachable
          ? () => {
              if (isSaving) return;
              finish();
              onOpenChange(false);
              onOpenExisting(gameId, 'plan');
            }
          : undefined,
      };
    }
    const reachable = canLeaveForOwned && onPickPlanned !== undefined;
    return {
      gameId,
      where: 'plan',
      label: 'On your Plan',
      color: BLUE,
      hint: reachable
        ? 'Already on your Plan — pick it to move it into your library.'
        : 'Already on your Plan.',
      onPick: reachable ? () => onPickPlanned(gameId) : undefined,
    };
  });

  // Cambiar endless puede dejar pastStatus apuntando a una opción que ya no
  // existe en el dropdown (ej. "Beaten" al activar endless) — se corrige aquí
  // en vez de dejar que el Status muestre un valor fuera de su propia lista.
  const handleEndlessToggle = (checked: boolean): void => {
    setValue('endless', checked);
    const nextOptions = checked ? ENDLESS_STATUS_OPTIONS : NORMAL_STATUS_OPTIONS;
    if (!nextOptions.includes(getValues('pastStatus'))) {
      setValue('pastStatus', nextOptions[0]);
    }
  };

  // EMULADORES.md §5 — marcar "Emulated game" preselecciona la plataforma
  // "Emulated" (coherencia sin esfuerzo); desmarcarlo la devuelve al default
  // solo si nadie la tocó entremedias.
  const handleEmulatedToggle = (checked: boolean): void => {
    setValue('isEmulated', checked);
    if (checked && getValues('platform') !== 'Emulated') {
      setValue('platform', 'Emulated');
    } else if (!checked && getValues('platform') === 'Emulated') {
      setValue('platform', DEFAULT_FORM_VALUES.platform);
    }
  };

  // El destello de "añadido": se mide el botón ahora, antes de que el modal
  // se cierre y se lo lleve.
  const confirmAdded = (): void =>
    confirmFlash(addButtonRef.current?.getBoundingClientRect() ?? null);

  // Volver a elegir juego. Todo lo que salió del juego anterior se va con él
  // (ALT-11), venga de donde venga la próxima elección: otra fila del
  // escaneo (que vuelve a escribir su carpeta), el buscador (que no trae
  // ninguna) o el cambio entre los dos.
  const clearSelection = (): void => {
    setSelected(null);
    setScanPick(null);
    setFormError(null);
    const derived = selectionDerivedValues();
    for (const field of Object.keys(derived) as (keyof typeof derived)[]) {
      setValue(field, derived[field]);
    }
  };

  // Devuelve true si el guardado salió bien y cerró el diálogo (createSaveGuard).
  const save = async (): Promise<boolean> => {
    // Lo mismo que apaga el botón: un clic que llegue antes del repintado no
    // guarda un número que no vale ni un acceso directo.
    if (!selected || numbersInvalid || executableBlocks) return false;
    const values = getValues();
    setFormError(null);

    if (isPlan) {
      // Un único paso, sin nada detrás que pueda fallar por separado: si
      // esto revienta, activeMutation.isError ya lo refleja tal cual, y
      // reintentar no puede duplicar nada porque no llegó a crearse nada.
      try {
        const planned = await savePlannedGame(selected, values, createPlanned, { notesOpen });
        confirmAdded();
        finish();
        onOpenChange(false);
        onCreated?.(planned.id, 'plan');
        return true;
      } catch (error) {
        console.error('[add-game] fallo guardando en el Plan:', error);
        return false;
      }
    }

    // La red de ALT-11: la carpeta del escaneo con otro juego elegido no se
    // guarda nunca. «Change» ya la vacía; esto para cualquier camino que un
    // día se lo salte, antes de escribir nada.
    if (
      scanPick &&
      diskFromAnotherGame(
        { selected: scanPick.selected, folderPath: scanPick.folder.path },
        selected,
        values,
      )
    ) {
      setFormError(
        `the folder ${scanPick.folder.path} was matched to another game. Clear the executable and install directory under Launch & install, or choose the game again.`,
      );
      return false;
    }

    const details = buildGameDetails(values, { notesOpen });

    // Playthroughs de más allá del primero — solo tienen sentido si se
    // marcó "jugado antes" y el juego no es endless (mismo hueco que
    // EditGameModal deja sin IterationSection para endless: no hay
    // playthroughs discretos que registrar).
    const extraPlaythroughs =
      values.playedBefore && !values.endless ? values.extraPlaythroughs : [];
    // Cuántos de los extra han entrado YA en la base — lo lee el catch.
    let createdExtras = 0;

    // Promote y New game encadenan varios pasos tras el principal
    // (assignSession/extraPlaythroughs), y NINGUNO de ellos puede reventar
    // sin control: antes, un fallo aquí no se atrapaba en ningún sitio, así
    // que el modal se quedaba abierto y CALLADO — sin cerrar, sin
    // resetAll(), y sin que el banner de error (que solo miraba la mutación
    // primaria) dijera una palabra. Con el try/catch de aquí abajo, el
    // rechazo se recoge y saveError (que sí mira las cuatro mutaciones) lo
    // enseña.
    try {
      if (isPromote && promoteGame) {
        // Guard de reintento: si "promote" YA salió bien en un intento
        // anterior (partialSave puesto), no se vuelve a llamar — promover
        // dos veces el mismo Plan revienta con "no está en el Plan" en vez
        // de decir la verdad sobre qué falló de verdad.
        if (!partialSave) {
          await promote.mutateAsync({ gameId: promoteGame.id, ...details });
          setPartialSave({ gameId: promoteGame.id });
        }
        for (const entry of extraPlaythroughs) {
          await addManualPlaythrough(
            promoteGame.id,
            { ...entry, status: entry.pastStatus },
            { addIteration, addStateEvent },
          );
          createdExtras += 1;
        }
        confirmAdded();
        finish();
        onOpenChange(false);
        onPromoted?.();
        return true;
      }

      // Mismo guard para el alta normal: createGame.igdbId es UNIQUE (ver
      // schema.ts), así que repetir la llamada tras un fallo posterior
      // revienta con un error de fila duplicada que no explica nada al
      // usuario — el juego ya está, solo falta lo de detrás.
      let gameId = partialSave?.gameId;
      if (gameId === undefined) {
        const created = await createGame.mutateAsync({ source: selected.source, ...details });
        gameId = created.id;
        setPartialSave({ gameId });
      }

      // Flujo "+ Add new game" del modal de asignación (EMULADORES.md §6): la
      // sesión pendiente que lo originó se asigna sola al juego recién creado.
      if (assignSessionId !== undefined) {
        await assignSession.mutateAsync({ sessionId: assignSessionId, gameId });
      }

      for (const entry of extraPlaythroughs) {
        await addManualPlaythrough(
          gameId,
          { ...entry, status: entry.pastStatus },
          { addIteration, addStateEvent },
        );
        createdExtras += 1;
      }

      confirmAdded();
      finish();
      onOpenChange(false);
      onCreated?.(gameId, 'library');
      return true;
    } catch (error) {
      // Los extra que SÍ entraron salen del formulario. La tanda no es
      // atómica y el guard de partialSave solo cubre el paso primario, así
      // que sin esta poda un segundo "Add to library" tras un fallo a mitad
      // recorría la lista ENTERA otra vez y volvía a crear los playthroughs
      // que ya existían -> duplicados, con sus mismos eventos de estado y
      // auto-pausando hermanos al escribir su 'started'. Misma cuenta (y por
      // el mismo motivo) que lleva EditGameModal con sus `newPlaythroughs`.
      if (createdExtras > 0) {
        setValue('extraPlaythroughs', values.extraPlaythroughs.slice(createdExtras));
      }
      console.error('[add-game] fallo guardando:', error);
      return false;
    }
  };

  const handleSave = (): Promise<void> => saveGuard.run(save);

  const stepTransitionClass = `duration-300 animate-in fade-in-0 ${
    stepDirection > 0 ? 'slide-in-from-right-4' : 'slide-in-from-left-4'
  }`;

  return (
    <ModalShell
      open={open}
      onClose={handleClose}
      title={isPromote ? 'Add to library' : 'Add game'}
      icon={isPlan ? Bookmark : Gamepad2}
      color={isPlan ? BLUE : GREEN}
      widthClass="w-160"
      maxHClass="max-h-[80vh]"
      finalFocus={finalFocus}
      // ALT-27: guardar son varios pasos (el juego, la sesión que se le
      // asigna, los playthroughs de más) y no se pueden parar a medias; cerrar
      // a mitad dejaba creer que no se había añadido nada. Mientras dice
      // «Adding…», ni la X ni Cancel (handleClose tampoco cierra con Esc).
      closeDisabled={isSaving}
      headerExtra={
        <div className="mt-0.5 text-[12.5px] text-muted-foreground">
          {isPromote
            ? 'Fill the details — it moves out of your Plan'
            : isPlan
              ? 'Find it and add a note if you like — it waits on your Plan'
              : selected === null
                ? igdbReady
                  ? 'Find it in the catalog or on your disk, then fill the details'
                  : 'Give its title or find it on your disk, then fill the details'
                : 'Fill the details, then add it'}
        </div>
      }
      headerBelow={
        canChooseDestination ? (
          <DestinationPicker
            value={destination}
            onChange={(next) => {
              setDestination(next);
              // Escanear el disco es de lo que ya tienes: con «I want to play
              // it» se vuelve al buscador.
              if (next === 'plan') setScanning(false);
            }}
          />
        ) : undefined
      }
      footer={
        <>
          {/* Lo escrito sobrevive a cerrar (borrador); esto es lo que lo
              tira. A la vista siempre que haya algo que tirar. */}
          {hasContent && (
            <StartOverButton
              onClick={startOver}
              disabled={isSaving}
              draftKept={showsDraftKept(openedWithDraft, hasContent)}
              className={pressClass}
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
          {/* Se hunde y suelta el anillo ámbar al pulsar; si el alta sale bien,
              un destello de confirmación desde aquí (confirmFlash). */}
          <PressButton
            ref={addButtonRef}
            burst="phosphor"
            onClick={handleSave}
            disabled={
              !selected ||
              isSaving ||
              steamAppIdBlocks ||
              datesOutOfOrder ||
              noteLost ||
              numbersInvalid ||
              executableBlocks
            }
            aria-busy={isSaving || undefined}
            // Sin juego elegido el botón se queda gris (no un ámbar apagado):
            // todavía no hay nada que añadir.
            className={
              selected
                ? primaryButtonClass
                : `${secondaryButtonClass} disabled:bg-raised disabled:text-dust`
            }
          >
            <Plus size={16} />
            <span>
              {isSaving
                ? isPromote
                  ? 'Moving…'
                  : 'Adding…'
                : isPlan
                  ? 'Add to Plan'
                  : 'Add to library'}
            </span>
          </PressButton>
        </>
      }
    >
      {selected === null && !scanning && (!igdbReady || byHandOpen) ? (
        // By hand (2026-12-02): without the keys this is the first step; with
        // them, the way out when the catalog has nothing to offer.
        <div key="by-hand" className={stepTransitionClass}>
          <ByHandStep
            title={query}
            onTitleChange={setQuery}
            igdbReady={igdbReady}
            onContinue={(title) => {
              const picked = selectedByHand(title);
              if (byHandFolder) {
                // The same three disk fields a scan pick writes (ALT-11).
                methods.setValue('installDirectory', byHandFolder.path);
                methods.setValue('installSizeBytes', byHandFolder.sizeBytes);
                methods.setValue('executablePath', byHandFolder.executablePath ?? '');
                setScanPick({ selected: picked, folder: byHandFolder });
              }
              setStepDirection(1);
              setByHandOpen(false);
              setByHandFolder(null);
              setSelected(picked);
            }}
            onBackToSearch={
              igdbReady || byHandFolder
                ? () => {
                    setStepDirection(-1);
                    setByHandOpen(false);
                    // Back to where the by-hand step was asked from.
                    if (byHandFolder) setScanning(true);
                    setByHandFolder(null);
                  }
                : undefined
            }
            backLabel={byHandFolder ? 'Back to your folders' : 'Back to the catalog'}
            onOpenIntegrations={igdbReady ? undefined : openIntegrations}
            onScanFolders={
              isPlan || igdbReady
                ? undefined
                : () => {
                    setStepDirection(1);
                    setScanning(true);
                  }
            }
          />
        </div>
      ) : selected === null && scanning ? (
        <div key="scan" className={stepTransitionClass}>
          <FolderScanStep
            onBack={() => {
              setStepDirection(-1);
              setScanning(false);
            }}
            onSelect={(match, folder) => {
              // Lo que el escaneo ya sabe del disco entra en el formulario:
              // carpeta, tamaño y el ejecutable adivinado. Es TODO el valor
              // de escanear frente a buscar a mano — si no se prellenara,
              // habría que volver a señalar la misma carpeta con el picker.
              methods.setValue('installDirectory', folder.path);
              methods.setValue('installSizeBytes', folder.sizeBytes);
              // Los tres campos del disco entran SIEMPRE, el .exe incluido.
              // Escribirlo solo cuando la carpeta traía uno dejaba que el
              // ejecutable de OTRA carpeta sobreviviera: elegías la carpeta A
              // (el escaneo le había encontrado su .exe), pulsabas "Change"
              // porque el match de IGDB era otro juego, volvías al escaneo y
              // elegías la carpeta B —para la que no se encontró ninguno—, y
              // el juego se daba de alta con la carpeta de B y el .exe de A.
              // A partir de ahí el watcher vigilaba el proceso del juego A y
              // le colgaba a B sus sesiones.
              methods.setValue('executablePath', folder.executablePath ?? '');
              const picked = toSelected(match);
              setScanPick({ selected: picked, folder });
              setStepDirection(1);
              setSelected(picked);
            }}
            // Un planeado que aparece en el escaneo es el mejor caso posible:
            // ya lo querías jugar y resulta que ya está instalado. En vez de
            // darlo de alta otra vez, se promociona — llevándose la carpeta y
            // el .exe que el escaneo acaba de encontrar, que es justo lo que
            // el formulario de promoción tendría que preguntar.
            onPromotePlanned={
              canLeaveForOwned && onPickPlanned
                ? (gameId, folder) =>
                    onPickPlanned(gameId, {
                      installDirectory: folder.path,
                      installSizeBytes: folder.sizeBytes,
                      executablePath: folder.executablePath,
                    })
                : undefined
            }
            ownedByIgdbId={ownedByIgdbId}
            catalogReady={igdbReady}
            searchLabel={igdbReady ? undefined : BY_HAND_TAB}
            onAddByHand={(title, folder) => {
              setStepDirection(1);
              setQuery(title);
              setByHandFolder(folder);
              setByHandOpen(true);
              setScanning(false);
            }}
          />
        </div>
      ) : selected === null ? (
        <div key="search" className={stepTransitionClass}>
          <SearchStep
            query={query}
            onQueryChange={setQuery}
            isLoading={searchPending}
            retrying={searchRetrying}
            results={catalog.asked === query.trim() ? search.data : undefined}
            isError={search.isError}
            keysRejected={search.isError && isIgdbKeysRejected(search.error)}
            onOpenIntegrations={openIntegrations}
            onScanFolders={
              isPlan
                ? undefined
                : () => {
                    setStepDirection(1);
                    setScanning(true);
                  }
            }
            onSelect={(result) => {
              setStepDirection(1);
              setSelected(toSelected(result));
            }}
            onSelectSteam={(result) => {
              setStepDirection(1);
              setSelected(toSelected(result));
            }}
            onAddByHand={(title) => {
              setStepDirection(1);
              setQuery(title);
              setByHandOpen(true);
            }}
            ownedByIgdbId={ownedByIgdbId}
            ownedBySteamAppId={ownedBySteamAppId}
          />
        </div>
      ) : pickerTarget !== null ? (
        <div key="picker" className={stepTransitionClass}>
          <CoverPicker
            target={pickerTarget}
            igdbId={selectedIgdbId(selected)}
            title={selected.title}
            releaseYear={selected.releaseYear}
            steamGridDbId={steamGridDbIdValue(steamGridDbId)}
            onSelect={(url) => {
              setValue(pickerTarget === 'cover' ? 'coverUrl' : 'heroUrl', url);
              setStepDirection(-1);
              setPickerTarget(null);
            }}
            onCancel={() => {
              setStepDirection(-1);
              setPickerTarget(null);
            }}
          />
        </div>
      ) : (
        <FormProvider {...methods}>
          <div key="form" className={stepTransitionClass}>
            <SelectedGameSummary
              selected={selected}
              heroUrl={heroUrl}
              // En modo promote no hay botón "Change": el juego viene
              // fijado desde su ficha del Plan, cambiarlo aquí no tiene
              // sentido.
              onChangeSelection={
                isPromote
                  ? undefined
                  : () => {
                      setStepDirection(-1);
                      // By hand: back to its title, as it was typed.
                      if (isByHand) {
                        setQuery(selected.title);
                        if (igdbReady) setByHandOpen(true);
                      }
                      clearSelection();
                    }
              }
            />

            <div className="mt-4.5 flex flex-col gap-5">
              {/* By hand there is no catalog to take a cover or a banner from:
                  it is added without them, on purpose. */}
              {!isByHand && (
                <AddGameImagesField
                  selected={selected}
                  onPick={(target) => {
                    setStepDirection(1);
                    setPickerTarget(target);
                  }}
                />
              )}
              {steamAppIdShown && (
                <FormSection
                  icon={Hash}
                  title="Steam App ID"
                  color={TEAL}
                  className={revealClass}
                  style={revealStyle(0)}
                >
                  <label htmlFor="add-game-steam-app-id" className={fieldLabelClass}>
                    Override Steam app ID
                  </label>
                  <Controller
                    control={control}
                    name="steamAppIdOverride"
                    render={({ field }) => (
                      <input
                        {...field}
                        id="add-game-steam-app-id"
                        inputMode="numeric"
                        placeholder={
                          'steamAppId' in selected.source
                            ? String(selected.source.steamAppId)
                            : 'Detect automatically'
                        }
                        className={`${textInputClass} ${textInputFocusClass} font-mono tabular-nums`}
                      />
                    )}
                  />
                  <p className="mt-1.5 text-[12px] text-muted-foreground">
                    Leave empty to use the detected ID. Enter one to keep your choice when
                    refreshing.
                  </p>
                  {!steamAppIdValid && (
                    <p className="mt-1.5 text-[12px] text-destructive">
                      Enter a valid numeric App ID.
                    </p>
                  )}
                </FormSection>
              )}
              {/* Todo lo de playthrough/gasto/exe se pregunta al pasar el
                    juego a la biblioteca, no al planearlo — un Plan to Play
                    solo lleva el juego, sus imágenes y tus notas. */}
              {!isPlan && (
                <>
                  <FormSection
                    icon={Gamepad2}
                    title="Your playthrough"
                    color={GREEN}
                    className={revealClass}
                    style={revealStyle(0)}
                  >
                    <div>
                      <div className={fieldLabelClass}>Platform you play on</div>
                      <Controller
                        control={control}
                        name="platform"
                        render={({ field }) => (
                          <Dropdown
                            value={field.value}
                            options={PLATFORM_OPTIONS}
                            onChange={field.onChange}
                            renderOption={(option) => option}
                            searchable
                          />
                        )}
                      />
                    </div>

                    <div>
                      <div className={fieldLabelClass}>Origin</div>
                      <Controller
                        control={control}
                        name="origin"
                        render={({ field }) => (
                          <SegmentedButtonGroup
                            value={field.value}
                            options={ORIGIN_SEGMENT_OPTIONS}
                            onChange={field.onChange}
                            wrap
                          />
                        )}
                      />
                    </div>

                    <div>
                      <div className={fieldLabelClass}>Format</div>
                      <Controller
                        control={control}
                        name="format"
                        render={({ field }) => (
                          <SegmentedButtonGroup
                            value={field.value}
                            options={FORMAT_OPTIONS}
                            onChange={field.onChange}
                          />
                        )}
                      />
                    </div>

                    {origin === 'Purchased' && (
                      <div className={`flex items-end gap-2.5 ${expandClass}`}>
                        <Controller
                          control={control}
                          name="moneySpent"
                          render={({ field }) => (
                            <MoneyAmountField
                              {...field}
                              label="Money spent (€)"
                              hint="· saved as a purchase"
                              aria-invalid={moneySpentProblem !== null || undefined}
                              aria-describedby={
                                moneySpentProblem !== null ? moneySpentProblemId : undefined
                              }
                            />
                          )}
                        />

                        <Controller
                          control={control}
                          name="moneySpentDate"
                          render={({ field }) => (
                            // Cuándo se compró — por defecto hoy (ver el
                            // moneySpentDate: todayValue() de más arriba), no
                            // la fecha en la que se acaba guardando el gasto
                            // sin más: comprar algo hace tiempo y añadirlo
                            // hoy a la app no debería registrarlo como
                            // gastado hoy.
                            <DateWithPrecisionPicker
                              label="Purchased on"
                              value={field.value}
                              onChange={field.onChange}
                            />
                          )}
                        />
                      </div>
                    )}
                    {/* Debajo de la fila, no dentro: la fila se alinea por
                        abajo y el aviso subiría el campo respecto a la fecha. */}
                    {origin === 'Purchased' && (
                      <FieldProblem id={moneySpentProblemId} problem={moneySpentProblem} />
                    )}
                  </FormSection>

                  <FormSection
                    icon={ToggleLeft}
                    title="Game type"
                    color={VIOLET}
                    className={revealClass}
                    style={revealStyle(1)}
                  >
                    <CheckboxRow
                      checked={endless}
                      onToggle={() => handleEndlessToggle(!endless)}
                      title="Endless game"
                      description={`No ending (sandbox builders, online games…). Hides "Mark as Beaten", never counts as backlog.`}
                      accent="green"
                      icon={InfinityIcon}
                    />

                    <CheckboxRow
                      checked={isEmulated}
                      onToggle={() => handleEmulatedToggle(!isEmulated)}
                      title="Emulated game"
                      description="Runs inside an emulator — sessions are detected from the emulator and assigned manually."
                      accent="green"
                      icon={Cpu}
                    />
                  </FormSection>

                  <FormSection
                    icon={History}
                    title="History"
                    color={BLUE}
                    className={revealClass}
                    style={revealStyle(2)}
                  >
                    <CheckboxRow
                      checked={playedBefore}
                      onToggle={() => setValue('playedBefore', !playedBefore)}
                      title="I played this before, outside the app"
                      description={
                        endless
                          ? 'Log the hours you already put in instead of starting fresh.'
                          : 'Add a past playthrough with your own dates instead of starting as Unplayed.'
                      }
                      accent="blue"
                      rowBorderFollowsChecked
                      icon={History}
                    />

                    {playedBefore && (
                      <div className={expandClass}>
                        <PlayedBeforePanel />
                      </div>
                    )}
                    {/* Playthroughs pasados de más, allá del primero — un
                          endless no tiene playthroughs discretos que registrar
                          (mismo hueco que EditGameModal deja para endless). */}
                    {playedBefore && !endless && (
                      <div className={expandClass}>
                        <Controller
                          control={control}
                          name="extraPlaythroughs"
                          render={({ field }) => (
                            <ManualPlaythroughsList
                              entries={field.value}
                              onChange={field.onChange}
                              // El 1 es el de PlayedBeforePanel; estos son los de MÁS.
                              firstNumber={2}
                              addLabel="Add another playthrough"
                            />
                          )}
                        />
                      </div>
                    )}
                  </FormSection>

                  <FormSection
                    icon={Rocket}
                    title="Launch & install"
                    color={TEAL}
                    className={revealClass}
                    style={revealStyle(3)}
                  >
                    {/* El atajo primero: si el juego está en una carpeta
                        vigilada, el escaneo ya sabe su ruta, tamaño y .exe —
                        un clic rellena los dos campos de abajo. */}
                    <ScanAutofillRow
                      title={selected.title}
                      igdbId={selectedIgdbId(selected)}
                      fillExecutable={!isEmulated}
                      scannedFolder={scanPick?.selected === selected ? scanPick.folder : undefined}
                    />

                    {/* Un juego emulado no tiene .exe propio que vigilar —
                          lo vigilado es el emulador (EMULADORES.md §5). */}
                    {!isEmulated && <ExecutablePathField />}

                    <InstallDirectoryField />
                  </FormSection>
                </>
              )}

              <FormSection
                icon={NotebookPen}
                title="Notes"
                color={GRAY}
                className={revealClass}
                style={revealStyle(isPlan ? 0 : 4)}
              >
                <div>
                  <CheckboxRow
                    checked={notesOpen}
                    onToggle={() => setNotesOpen(!notesOpen)}
                    title="Add notes"
                    description="Personal notes about this game — markdown supported."
                    accent="blue"
                    icon={NotebookPen}
                  />
                  {notesOpen && (
                    <div className={`mt-2.75 ${expandClass}`}>
                      <GameNotesPanel />
                    </div>
                  )}
                </div>

                {/* La nota corta va con el estado inicial (o, en el Plan, con su
                    entrada). Un alta Unplayed no escribe estado, así que el
                    campo no se ofrece (ALT-7); si ya se había escrito algo,
                    sigue a la vista y dice por qué no se guardaría. */}
                {(noteSaved || noteLost) && (
                  <div>
                    <div className={fieldLabelClass}>
                      Note{' '}
                      <span className="font-medium tracking-normal normal-case">
                        {isPlan ? '· shown on your Plan' : '· saved to status history'}
                      </span>
                    </div>
                    <Controller
                      control={control}
                      name="note"
                      render={({ field }) => (
                        <input
                          {...field}
                          aria-label="Note"
                          aria-invalid={noteLost || undefined}
                          aria-describedby={noteLost ? 'add-game-note-lost' : undefined}
                          placeholder={
                            isPlan
                              ? 'e.g. Recommended by a friend · for a rainy weekend…'
                              : 'e.g. Birthday gift · winter sale…'
                          }
                          className={`${textInputClass} ${textInputFocusClass}`}
                        />
                      )}
                    />
                    {noteLost && (
                      <p id="add-game-note-lost" className="mt-1.5 text-[12px] text-destructive">
                        An Unplayed game has no status history yet, so this note has nowhere to go.
                        Tick “I played this before”, move it to Add notes, or clear it.
                      </p>
                    )}
                  </div>
                )}
              </FormSection>

              {!isPlan && <StatusSummaryLine />}

              {(formError ?? saveError) && (
                <div className="rounded-sm border border-destructive/40 bg-destructive/10 px-3.25 py-2.5 text-[12.5px] text-destructive">
                  Couldn&apos;t {isPromote ? 'move' : 'add'} the game —{' '}
                  {formError ?? saveErrorMessage(saveError)}
                </div>
              )}
            </div>
          </div>
        </FormProvider>
      )}
    </ModalShell>
  );
};

// Puente para promocionar un planeado elegido desde el buscador. El cuerpo
// del modal necesita el juego ENTERO (GameDetail: notas, iteración, exe…) ya
// cargado en el instante de montarse, y la lista del plan solo trae la forma
// corta — así que aquí se espera a tenerlo antes de dárselo.
const PromotePickedGame = ({
  gameId,
  ...props
}: AddGameModalProps & { gameId: GameId; promoteDisk?: PromoteDisk }): React.JSX.Element => {
  const { data: game, isError } = useGame(gameId);

  if (!game) {
    return (
      <ModalShell
        open
        onClose={() => props.onOpenChange(false)}
        title="Add to library"
        icon={Gamepad2}
        color={GREEN}
        widthClass="w-160"
        finalFocus={props.finalFocus}
      >
        <p className="py-10 text-center text-[13px] text-muted-foreground">
          {isError ? 'Couldn’t load this game.' : 'Loading…'}
        </p>
      </ModalShell>
    );
  }

  return (
    <AddGameModalBody
      {...props}
      promoteGame={game}
      // Al promocionar deja de estar en el plan, así que se avisa por la
      // misma puerta que un alta normal: la pantalla dueña navega a su ficha
      // de biblioteca en vez de dejarte mirando la lista.
      onPromoted={() => props.onCreated?.(game.id, 'library')}
    />
  );
};

// Envoltorio con el único estado que sobrevive a cambiar de "modo": qué
// juego del plan se eligió en el buscador. El cuerpo se monta de cero al
// pasar a promote (su prellenado vive en los inicializadores), y por eso
// vive aquí fuera y no dentro.
export const AddGameModal = (props: AddGameModalProps): React.JSX.Element => {
  const [picked, setPicked] = useState<{ gameId: GameId; disk?: PromoteDisk } | null>(null);

  // Cerrar el modal descarta la elección: la próxima apertura vuelve a
  // empezar por el buscador y no en la ficha del último planeado. Ajuste
  // durante el render (react.dev), sin useEffect, como el resto de la app.
  const [seenOpen, setSeenOpen] = useState(props.open);
  if (props.open !== seenOpen) {
    setSeenOpen(props.open);
    if (!props.open) setPicked(null);
  }

  if (picked !== null) {
    return <PromotePickedGame {...props} gameId={picked.gameId} promoteDisk={picked.disk} />;
  }

  return (
    <AddGameModalBody {...props} onPickPlanned={(gameId, disk) => setPicked({ gameId, disk })} />
  );
};
