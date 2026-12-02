export type StatusKey =
  'playing' | 'beaten' | 'dropped' | 'on_hold' | 'resting' | 'unplayed' | 'plan';

type StatusIconName = 'Play' | 'Trophy' | 'XCircle' | 'Pause' | 'Moon' | 'Circle' | 'Bookmark';

export type StatusMeta<Icon> = {
  label: string;
  color: string;
  Icon: Icon;
  filled: boolean;
};

// Fósforo status LEDs: the same values as --color-st-* in
// src/shared/theme/fosforo.css. They stay as hex here because callers append
// alpha suffixes (`${color}1f`). The design has five LED tones, so On Hold
// shares Resting's and Unplayed and On your Plan share Backlog's.
// Icon names keep this module free of React and of either app's dependencies.
const STATUS_DEFINITIONS = {
  playing: { label: 'Playing', color: '#ffb347', icon: 'Play', filled: true },
  beaten: { label: 'Beaten', color: '#9bd67a', icon: 'Trophy', filled: false },
  dropped: { label: 'Dropped', color: '#8a9496', icon: 'XCircle', filled: false },
  on_hold: { label: 'On Hold', color: '#b9a6ff', icon: 'Pause', filled: false },
  resting: { label: 'Resting', color: '#b9a6ff', icon: 'Moon', filled: false },
  unplayed: { label: 'Unplayed', color: '#5fd3e0', icon: 'Circle', filled: false },
  plan: { label: 'On your Plan', color: '#5fd3e0', icon: 'Bookmark', filled: false },
} satisfies Record<
  StatusKey,
  { label: string; color: string; icon: StatusIconName; filled: boolean }
>;

export const STATE_TO_STATUS_KEY = {
  started: 'playing',
  completed: 'beaten',
  dropped: 'dropped',
  on_hold: 'on_hold',
  resting: 'resting',
  plan_to_play: 'plan',
} satisfies Record<string, StatusKey>;

export const createStatusMeta = <Icon>(
  icons: Record<StatusIconName, Icon>,
): Record<StatusKey, StatusMeta<Icon>> =>
  Object.fromEntries(
    Object.entries(STATUS_DEFINITIONS).map(([key, { icon, ...meta }]) => [
      key,
      { ...meta, Icon: icons[icon] },
    ]),
  ) as Record<StatusKey, StatusMeta<Icon>>;

// ── Qué estados puede tomar un juego ────────────────────────────────────────
//
// LA REGLA, en un solo sitio: la ficha (StatusCard), Edit, Add game, Home (la
// estantería), el aviso de sesión cerrada, la TV, Talk y la guarda del main
// leen de aquí. Estaba repetida a mano en el renderer y en la herramienta de
// Talk, y Home se la saltaba: «Set it down» dejaba en Resting un juego normal.
//
// Un juego con final (normal) se termina (Beaten), se deja (Dropped) o se
// aparca (On Hold). Un endless no tiene final: no se termina ni se aparca, se
// deja descansar (Resting) — SPEC 10.8, y la sección 4.5 le mantiene Dropped.

/** Los estados que se pueden escribir: todos menos Unplayed (es no tener ninguno) y el Plan. */
export type PastStatusKey = Exclude<StatusKey, 'unplayed' | 'plan'>;

/** El tipo de evento que escribe cada estado (vocabulario de la base de datos). */
export type StatusStateType = 'started' | 'completed' | 'dropped' | 'on_hold' | 'resting';

export const NORMAL_STATUS_OPTIONS: PastStatusKey[] = ['beaten', 'dropped', 'playing', 'on_hold'];
export const ENDLESS_STATUS_OPTIONS: PastStatusKey[] = ['playing', 'resting', 'dropped'];

export const statusOptionsFor = (endless: boolean): PastStatusKey[] =>
  endless ? ENDLESS_STATUS_OPTIONS : NORMAL_STATUS_OPTIONS;

export const isStatusAllowed = (status: PastStatusKey, endless: boolean): boolean =>
  statusOptionsFor(endless).includes(status);

/**
 * Dejar un juego que tienes entre manos sin terminarlo: un endless descansa,
 * cualquier otro se queda On Hold. Es el «Set it down» de Home.
 */
export const setDownStatus = (endless: boolean): 'resting' | 'on_hold' =>
  endless ? 'resting' : 'on_hold';

// Los desenlaces del cierre de sesión (AFTERPLAY-LOOP.md §6): un juego normal
// ofrece Beaten/Dropped; un endless, Resting — un endless no se "termina".
export const quickStatusOptions = (endless: boolean): PastStatusKey[] =>
  endless ? ['resting'] : ['beaten', 'dropped'];

export const STATUS_TO_STATE_TYPE: Record<PastStatusKey, StatusStateType> = {
  playing: 'started',
  beaten: 'completed',
  dropped: 'dropped',
  on_hold: 'on_hold',
  resting: 'resting',
};

/**
 * Cómo se llama la fecha en que un playthrough quedó en su estado de ahora
 * (la fila de la ficha que antes decía siempre «Finished», también de un juego
 * dejado: REC-H2). Solo Beaten es «Finished»; Dropped nunca.
 */
export const endedRowLabel = (type: string | null | undefined): string | null => {
  switch (type) {
    case 'completed':
      return 'Finished';
    case 'dropped':
      return 'Dropped';
    case 'on_hold':
      return 'On hold since';
    case 'resting':
      return 'Resting since';
    default:
      return null;
  }
};

/**
 * Por qué un juego no puede tomar este tipo de evento (null: puede). La usa la
 * guarda del main (`addStateEvent`); el mensaje es para quien lo lea en un
 * error, en inglés como el resto de la UI.
 */
export const stateTypeRuleError = (type: string, endless: boolean): string | null => {
  const status = (Object.keys(STATUS_TO_STATE_TYPE) as PastStatusKey[]).find(
    (key) => STATUS_TO_STATE_TYPE[key] === type,
  );
  if (!status || isStatusAllowed(status, endless)) return null;
  const label = STATUS_DEFINITIONS[status].label;
  return endless
    ? `A game without an ending can't be ${label}: it can be Playing, Resting or Dropped.`
    : `Only a game without an ending can be ${label}: this one can be Playing, Beaten, Dropped or On Hold.`;
};
