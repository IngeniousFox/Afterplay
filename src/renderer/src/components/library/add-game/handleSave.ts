import type {
  CreateGameWithDetailsInput,
  GameRow,
  SelectedGame,
} from '../../../../../shared/types';
// Imports de valor (no `import type`): estos hooks solo se usan aquí dentro
// de `ReturnType<typeof ...>`, y TypeScript no permite `typeof` sobre un
// binding importado como type-only (TS1361).
import { useCreatePlannedGame } from '../../../hooks/games';
import { useCreateIteration } from '../../../hooks/iterations';
import { useAddStateEvent } from '../../../hooks/stateEvents';
import type { PastStatusKey } from '../../../lib/gameStatus';
import { STATUS_TO_STATE_TYPE } from '../../../lib/gameStatus';
import { hoursProblem, moneyProblem, parseSteamGridDbId, steamGridDbIdValue } from './fieldChecks';
import { finishedBeforeStarted, parseIsoDate, todayValue } from './precisionDate';
import type { PrecisionDateValue } from './precisionDate';
import { DEFAULT_FORM_VALUES, parseOptionalNumber } from './types';
import type { AddGameFormValues, ManualPlaythroughEntry } from './types';
import type { GameId } from '../../../../../shared/entityIds';

// Los pasos de handleSave (AddGameModal), extraídos como funciones con
// nombre — uno de los tres caminos mutuamente excluyentes que puede tomar el
// guardado (Plan to Play / promover un Plan / alta normal), más el
// constructor puro de `details` (compartido por promover y alta normal) y el
// loop de playthroughs extra. El orden de los `await` DENTRO de cada función
// es el mismo que tenía el bloque original.

// parseIsoDate (medianoche LOCAL) y no new Date(isoDate) a secas: ese parseo
// interpreta la fecha como medianoche UTC y era la única vía de guardado de
// la app que difería del resto (Edit Game, gastos, historial ya guardaban en
// local) — misma fecha elegida, timestamps distintos según el modal.
const toBackendDate = (
  value: AddGameFormValues['started'],
): { date: Date; precision: 'year' | 'month' | 'day' } | null =>
  value ? { date: parseIsoDate(value.isoDate), precision: value.precision } : null;

// Lo que se ve del formulario y no está en sus valores: si el editor de notas
// está abierto. Las notas escritas y luego ocultas al desmarcar «Add notes» NO
// se guardan (ALT-22): lo que ya no se ve no viaja. Al promocionar, null deja
// las notas que el juego ya tenía en el Plan como estaban.
export type SaveView = { notesOpen: boolean };

const notesToSave = (
  values: Pick<AddGameFormValues, 'gameNotes'>,
  view: SaveView,
): string | null => (view.notesOpen ? values.gameNotes.trim() || null : null);

// Constructor puro (sin mutations) del payload que tanto promote.mutateAsync
// como createGame.mutateAsync esperan — solo tiene sentido fuera del modo
// Plan to Play (que no lleva playthrough todavía).
export const buildGameDetails = (
  values: AddGameFormValues,
  view: SaveView,
): Omit<CreateGameWithDetailsInput, 'source'> => {
  const initialStatus = values.playedBefore
    ? STATUS_TO_STATE_TYPE[values.pastStatus]
    : values.endless
      ? 'resting'
      : null;

  return {
    endless: values.endless,
    isEmulated: values.isEmulated,
    iteration: {
      playedPlatform: values.platform,
      origin: values.origin,
      format: values.format,
    },
    hoursPlayed: values.playedBefore ? parseOptionalNumber(values.hoursPlayed) : null,
    // La fecha de inicio SÍ viaja para un endless: es la que fecha su evento
    // de estado inicial (writeInitialPlaythrough usa finished ?? started ??
    // hoy), y sin ella un endless jugado en el pasado se registraba siempre
    // como si su estado hubiera cambiado hoy. La de FIN sigue fuera: un
    // endless no tiene un punto de fin que registrar.
    started: values.playedBefore ? toBackendDate(values.started) : null,
    finished: values.playedBefore && !values.endless ? toBackendDate(values.finished) : null,
    initialStatus,
    note: values.note.trim() || null,
    gameNotes: notesToSave(values, view),
    moneySpent: values.origin === 'Purchased' ? parseOptionalNumber(values.moneySpent) : null,
    moneySpentDate: values.origin === 'Purchased' ? toBackendDate(values.moneySpentDate) : null,
    // Un juego emulado no tiene .exe propio (el campo ni se muestra) — si
    // quedó un valor de antes de marcar el checkbox, no debe viajar.
    executablePath: values.isEmulated ? null : values.executablePath.trim() || null,
    installDirectory: values.installDirectory.trim() || null,
    installSizeBytes: values.installDirectory.trim() ? values.installSizeBytes : null,
    coverUrl: values.coverUrl,
    heroUrl: values.heroUrl,
    steamGridDbId: steamGridDbIdValue(values.steamGridDbId),
    steamAppIdOverride: values.steamAppIdOverride.trim()
      ? Number(values.steamAppIdOverride.trim())
      : null,
  };
};

type ManualPlaythroughMutations = {
  addIteration: ReturnType<typeof useCreateIteration>;
  addStateEvent: ReturnType<typeof useAddStateEvent>;
};

// Forma mínima que necesita addManualPlaythrough — no ManualPlaythroughEntry
// directamente, porque EditGameModal reusa esta misma función para su modo
// "+ Add manual" (iterationMode === 'new') con SU forma de campos
// (EditGameFormValues), que nombra el estado `status` en vez de `pastStatus`.
// Cada caller adapta su propio tipo a este en la llamada.
export type ManualPlaythroughInput = {
  label: string;
  platform: string;
  origin: string;
  format: 'digital' | 'physical';
  hoursPlayed: string;
  status: PastStatusKey;
  started: PrecisionDateValue | null;
  finished: PrecisionDateValue | null;
};

// Un playthrough manual DE MÁS, más allá del primero (que createGame/
// promote ya crean junto al propio juego) — mismo guion que EditGameModal
// usa en su modo "+ Add manual": iteración + log de estados. Modelo v2: las
// fechas del playthrough SON sus eventos, no hay sesiones marcadoras.
// Compartida por AddGameModal (extraPlaythroughs) y EditGameModal
// (iterationMode === 'new') — antes eran ~25 líneas de lógica idéntica
// duplicadas en los dos modales.
export const addManualPlaythrough = async (
  gameId: GameId,
  entry: ManualPlaythroughInput,
  mutations: ManualPlaythroughMutations,
): Promise<void> => {
  const { addIteration, addStateEvent } = mutations;

  const iteration = await addIteration.mutateAsync({
    gameId,
    label: entry.label.trim() || null,
    playedPlatform: entry.platform,
    origin: entry.origin,
    format: entry.format,
    manualTotalPlayed: parseOptionalNumber(entry.hoursPlayed),
  });

  const isOngoing = entry.status === 'playing';

  // SPEC 4.5 — el log de una iteración siempre arranca por "started" antes
  // de un estado terminal (mismo guion que writeInitialPlaythrough.ts).
  if (entry.started && STATUS_TO_STATE_TYPE[entry.status] !== 'started') {
    await addStateEvent.mutateAsync({
      iterationId: iteration.id,
      type: 'started',
      occurredAt: parseIsoDate(entry.started.isoDate),
      datePrecision: entry.started.precision,
      note: null,
    });
  }

  const anchorDate = (!isOngoing ? entry.finished : null) ?? entry.started;
  await addStateEvent.mutateAsync({
    iterationId: iteration.id,
    type: STATUS_TO_STATE_TYPE[entry.status],
    occurredAt: anchorDate ? parseIsoDate(anchorDate.isoDate) : 'now',
    // Sin fecha, se guarda que no se dijo (ALT-14): 'unknown', igual que el
    // primer playthrough del alta (writeInitialPapers). Antes iba 'day' con la
    // hora del guardado, una fecha que nadie había escrito.
    datePrecision: anchorDate?.precision ?? 'unknown',
    note: null,
  });
};

// Alta reducida (Plan to Play): un juego planeado no tiene playthrough real
// todavía — solo el juego elegido, las imágenes y las notas.
export const savePlannedGame = async (
  selected: SelectedGame,
  values: AddGameFormValues,
  createPlanned: ReturnType<typeof useCreatePlannedGame>,
  view: SaveView,
): Promise<GameRow> =>
  createPlanned.mutateAsync({
    source: selected.source,
    note: values.note.trim() || null,
    gameNotes: notesToSave(values, view),
    coverUrl: values.coverUrl,
    heroUrl: values.heroUrl,
    steamGridDbId: steamGridDbIdValue(values.steamGridDbId),
  });

// El formulario tal como se abre, sin tocar nada: los valores de serie con la
// fecha de compra de hoy. Es con lo que arranca (y a lo que vuelve) el alta.
export const untouchedFormValues = (): AddGameFormValues => ({
  ...DEFAULT_FORM_VALUES,
  moneySpentDate: todayValue(),
});

// Apuntar en el Plan sin abrir el diálogo («Add to Plan» directo de Ctrl K):
// EXACTAMENTE lo que el alta en modo Plan manda si se guarda sin tocar nada.
// La única cosa que el diálogo rellena por su cuenta, el fondo (la primera
// candidata del detalle de IGDB, AddGameImagesField), es la misma que el main
// pone cuando llega vacío (resolveGameEnrichment: `heroes[0]`), igual que la
// carátula (`covers[0]`) y el resto de datos: el juego guardado es el mismo.
export const savePlannedGameAsIs = (
  selected: SelectedGame,
  createPlanned: ReturnType<typeof useCreatePlannedGame>,
): Promise<GameRow> =>
  savePlannedGame(selected, untouchedFormValues(), createPlanned, { notesOpen: false });

// savePromotedGame y saveNewLibraryGame (promote/createGame + assignSession +
// playthroughs extra) vivían aquí como funciones aparte, pero AddGameModal
// necesitaba intercalar un guard de reintento ENTRE el paso primario y los de
// detrás (no volver a llamar a promote/createGame si ya salieron bien en un
// intento anterior — su id no es idempotente, y repetir revienta con un error
// que no tiene nada que ver con lo que de verdad falló). Esa lógica solo tiene
// sentido donde vive el estado de "ya se creó" (el propio componente), así
// que esos dos pasos se inlinearon en handleSave del modal; lo que queda
// aquí es lo que SÍ se sigue compartiendo con EditGameModal.

// Lo que sale del juego ELEGIDO y no de lo que tú escribes: imágenes, ids de
// Steam/SteamGridDB y todo lo que trajo la carpeta del escaneo (ruta, tamaño,
// ejecutable). «Change» lo vacía entero (ALT-11): antes solo vaciaba las
// imágenes y el appid, así que la carpeta y el .exe del juego A se guardaban
// en el juego B y el vigilante le asignaba a B las sesiones de A.
export const selectionDerivedValues = (): Pick<
  AddGameFormValues,
  | 'coverUrl'
  | 'heroUrl'
  | 'steamGridDbId'
  | 'steamAppIdOverride'
  | 'executablePath'
  | 'installDirectory'
  | 'installSizeBytes'
> => ({
  coverUrl: DEFAULT_FORM_VALUES.coverUrl,
  heroUrl: DEFAULT_FORM_VALUES.heroUrl,
  steamGridDbId: DEFAULT_FORM_VALUES.steamGridDbId,
  steamAppIdOverride: DEFAULT_FORM_VALUES.steamAppIdOverride,
  executablePath: DEFAULT_FORM_VALUES.executablePath,
  installDirectory: DEFAULT_FORM_VALUES.installDirectory,
  installSizeBytes: DEFAULT_FORM_VALUES.installSizeBytes,
});

// La carpeta que el escaneo emparejó con un juego, y ese juego.
export type ScanPick<Selection> = { selected: Selection; folderPath: string };

// La red de seguridad del guardado (ALT-11): la carpeta que trajo el escaneo
// solo vale para el juego con el que se emparejó. Si el formulario la sigue
// llevando con OTRO juego elegido, algo se saltó el vaciado de «Change», y
// guardar colgaría sus sesiones del juego equivocado: se para antes.
// Cuenta la carpeta y también el .exe que cuelga de ella: el vigilante sigue
// al ejecutable, así que dejarse solo ese ya bastaba para el daño.
export const diskFromAnotherGame = <Selection>(
  pick: ScanPick<Selection> | null,
  selected: Selection,
  values: Pick<AddGameFormValues, 'installDirectory' | 'executablePath'>,
): boolean => {
  if (pick === null || pick.selected === selected) return false;
  const folder = pick.folderPath
    .trim()
    .toLowerCase()
    .replace(/[\\/]+$/, '');
  const directory = values.installDirectory
    .trim()
    .toLowerCase()
    .replace(/[\\/]+$/, '');
  const executable = values.executablePath.trim().toLowerCase();
  return (
    directory === folder ||
    executable.startsWith(`${folder}\\`) ||
    executable.startsWith(`${folder}/`)
  );
};

// La nota de «Note · saved to status history» va en el evento del estado
// inicial (writeInitialPapers). Un alta Unplayed no escribe ninguno (no hay
// estado que registrar), así que su nota no tendría dónde ir (ALT-7). En el
// Plan va a la entrada del Plan, siempre.
export const noteHasAHome = (
  values: Pick<AddGameFormValues, 'playedBefore' | 'endless'>,
  isPlan: boolean,
): boolean => isPlan || values.playedBefore || values.endless;

// Una nota escrita que no se guardaría: bloquea el alta con su porqué a la
// vista, en vez de perderla callando.
export const noteWouldBeLost = (
  values: Pick<AddGameFormValues, 'playedBefore' | 'endless' | 'note'>,
  isPlan: boolean,
): boolean => !noteHasAHome(values, isPlan) && values.note.trim() !== '';

// Fechas al revés en un playthrough A LA VISTA (ALT-15). Lo oculto no cuenta:
// sin «I played this before» no hay fechas, un endless no tiene fin, y con
// Playing no se pide fin (y el guardado lo descarta).
export const playthroughDatesOutOfOrder = (
  values: Pick<
    AddGameFormValues,
    'playedBefore' | 'endless' | 'pastStatus' | 'started' | 'finished' | 'extraPlaythroughs'
  >,
): boolean => {
  if (!values.playedBefore || values.endless) return false;
  const outOfOrder = (
    status: PastStatusKey,
    started: PrecisionDateValue | null,
    finished: PrecisionDateValue | null,
  ): boolean => status !== 'playing' && finishedBeforeStarted(started, finished);
  return (
    outOfOrder(values.pastStatus, values.started, values.finished) ||
    values.extraPlaythroughs.some((entry) =>
      outOfOrder(entry.pastStatus, entry.started, entry.finished),
    )
  );
};

// Un solo guardado a la vez (ALT-8). El botón se apaga cuando la mutación
// pasa a pendiente, pero eso llega un render después: el segundo clic de un
// doble clic entraba antes y mandaba otro alta, que reventaba como duplicado.
// Si el guardado acaba cerrando el diálogo, el cerrojo se queda puesto hasta
// la próxima apertura (`reopen`): un clic que llegue con el diálogo ya
// cerrándose tampoco repite nada. Si falla, se suelta para reintentar.
export type SaveGuard = {
  run: (save: () => Promise<boolean>) => Promise<void>;
  reopen: () => void;
};

export const createSaveGuard = (): SaveGuard => {
  let busy = false;
  return {
    run: async (save) => {
      if (busy) return;
      busy = true;
      let closed = false;
      try {
        closed = await save();
      } finally {
        if (!closed) busy = false;
      }
    },
    reopen: () => {
      busy = false;
    },
  };
};

// Elegir un estado en un playthrough: «Playing» no tiene fecha de fin, así que
// la borra. Un solo cambio con las dos cosas: antes el estado y el fin se
// escribían por separado, cada uno sobre la MISMA copia vieja de la tarjeta, y
// el segundo pisaba al primero — en un playthrough extra, elegir «Playing»
// volvía al estado de antes.
export const withStatusChoice = (
  entry: ManualPlaythroughEntry,
  status: PastStatusKey,
): ManualPlaythroughEntry => ({
  ...entry,
  pastStatus: status,
  finished: status === 'playing' ? null : entry.finished,
});

// Los números del alta que no valen (ALT-20, ALT-21, ALT-31): los que están A
// LA VISTA. Lo oculto no cuenta, porque tampoco se guarda (sin «I played this
// before» no hay horas; sin «Purchased», no hay gasto; en el Plan, solo el id
// de SteamGridDB).
export const addFormNumbersInvalid = (
  values: Pick<
    AddGameFormValues,
    | 'playedBefore'
    | 'endless'
    | 'origin'
    | 'moneySpent'
    | 'hoursPlayed'
    | 'extraPlaythroughs'
    | 'steamGridDbId'
  >,
  isPlan: boolean,
): boolean => {
  if (!parseSteamGridDbId(values.steamGridDbId).ok) return true;
  if (isPlan) return false;
  if (values.origin === 'Purchased' && moneyProblem(values.moneySpent) !== null) return true;
  if (!values.playedBefore) return false;
  if (hoursProblem(values.hoursPlayed) !== null) return true;
  return (
    !values.endless &&
    values.extraPlaythroughs.some((entry) => hoursProblem(entry.hoursPlayed) !== null)
  );
};
