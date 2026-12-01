import type { HomeDistance } from './homeDistance';
import { normalizeForSearch } from './search';

// LO QUE LA PALETA DE CTRL K ENCUENTRA ADEMÁS DE JUEGOS: los sitios de la app
// («Go to») y las acciones («Actions»). Cada uno con su rótulo, el camino que
// dice a dónde lleva («Plan › Upcoming») y palabras clave, para que quien
// escribe con sus palabras llegue igual: «want», «wishlist» o «backlog» llevan
// a «Plan a game»; «notes» o «sky», a lo que Talk sabe de ti; «calendar», a
// Upcoming; «keys» o «igdb», a Settings › Integrations.
//
// Se busca por palabras, en cualquier orden, sin mayúsculas ni acentos (el
// mismo colador que los títulos de los juegos): cada palabra escrita tiene que
// ser el principio de alguna palabra del rótulo, del camino o de las claves.

export type CommandTarget =
  | { kind: 'go'; to: string }
  // Home a una de sus tres distancias (lib/homeDistance.ts).
  | { kind: 'home'; distance: HomeDistance }
  | { kind: 'add'; mode: 'library' | 'plan' }
  | { kind: 'new-talk' }
  | { kind: 'big-picture' };

export type PaletteCommand = {
  id: string;
  group: 'action' | 'place';
  label: string;
  /** A dónde lleva, dicho a la derecha de la fila, callado. */
  path: string;
  keywords: readonly string[];
  target: CommandTarget;
  /** Un sitio con su pestaña en la barra de arriba: sin escribir no se ofrece. */
  inTopBar?: boolean;
};

export type SettingsSectionRef = { id: string; label: string };

const SETTINGS_KEYWORDS: Record<string, readonly string[]> = {
  general: ['startup', 'clock', 'time format', 'idle', 'ambient', 'overlay', 'tray'],
  library: ['folders', 'scan', 'images', 'covers', 'data', 'refresh'],
  emulators: ['emulator', 'retro', 'console'],
  saves: ['save files', 'cloud saves', 'backup saves'],
  integrations: ['keys', 'api', 'igdb', 'steam', 'twitch', 'anthropic', 'credentials'],
  sync: ['devices', 'cloud', 'hub', 'other pc'],
  achievements: ['trophies', 'stories', 'retroachievements'],
  talk: ['claude', 'companion', 'chat'],
  backups: ['database', 'export', 'restore'],
  about: ['version', 'data folder', 'update'],
};

/** Todo lo que la paleta puede ofrecer además de juegos, en su orden de siempre. */
export const paletteCommands = ({
  talk,
  settingsSections,
}: {
  talk: boolean;
  settingsSections: readonly SettingsSectionRef[];
}): PaletteCommand[] => {
  const actions: PaletteCommand[] = [
    {
      id: 'add-game',
      group: 'action',
      label: 'Add game',
      path: 'To your library',
      keywords: ['new game', 'own', 'have', 'bought', 'installed', 'insert'],
      target: { kind: 'add', mode: 'library' },
    },
    {
      id: 'plan-game',
      group: 'action',
      label: 'Plan a game',
      path: 'To your Plan',
      keywords: ['want', 'wishlist', 'backlog', 'someday', 'later', 'to play', 'add to plan'],
      target: { kind: 'add', mode: 'plan' },
    },
    ...(talk
      ? [
          {
            id: 'new-talk',
            group: 'action' as const,
            label: 'New talk',
            path: 'Talk',
            keywords: ['ask', 'chat', 'claude', 'conversation', 'question'],
            target: { kind: 'new-talk' as const },
          },
        ]
      : []),
  ];

  const places: PaletteCommand[] = [
    place('home', 'Home', 'Home', '/home', ['tonight', 'start', 'shelf'], true),
    // Las paradas del mando de «Step back», con las mismas palabras que el mando.
    distance('home-shelves', 'Step back: on the shelves', 'Home › The bookcase', 'shelves', [
      'bookcase',
      'finished',
      'all games',
      'years',
      'spines',
    ]),
    distance('home-towers', 'Step back: in towers', 'Home › The bookcase', 'towers', [
      'bookcase',
      'finished',
      'towers',
      'years',
    ]),
    distance('home-tonight', 'Back to tonight', 'Home', 'tonight', ['shelf', 'room', 'window']),
    place('library', 'Library', 'Library', '/games', ['games', 'collection', 'owned'], true),
    place('plan', 'Plan', 'Plan', '/plan', ['queue', 'up next', 'wishlist'], true),
    place('upcoming', 'Upcoming', 'Plan › Upcoming', '/plan?tab=upcoming', [
      'calendar',
      'releases',
      'coming soon',
      'launches',
      'new games',
    ]),
    place(
      'sessions',
      'Sessions',
      'Sessions',
      '/sessions',
      ['history', 'diary', 'played', 'building'],
      true,
    ),
    place('stats', 'Overview', 'Stats › Overview', '/stats', ['numbers', 'charts', 'totals'], true),
    place('stats-you', 'You', 'Stats › You', '/stats?tab=you', [
      'player dna',
      'habits',
      'taste',
      'profile',
    ]),
    place('stats-compare', 'Compare', 'Stats › Compare', '/stats?tab=compare', [
      'years',
      'versus',
      'year over year',
    ]),
    place('journey', 'Journey', 'Stats › Journey', '/stats?tab=journey', [
      'story',
      'timeline',
      'months',
      'memories',
      'recap',
    ]),
    ...(talk
      ? [
          place('talk', 'Talk', 'Talk', '/talk', ['chat', 'claude', 'ask', 'conversations'], true),
          place(
            'notebook',
            'What it knows about you',
            'Talk › What it knows about you',
            '/talk/notebook',
            ['notes', 'notebook', 'sky', 'stars', 'memory'],
          ),
        ]
      : []),
    place('settings', 'Settings', 'Settings', '/settings/general', [
      'preferences',
      'options',
      'config',
    ]),
    ...settingsSections.map((section) =>
      place(
        `settings-${section.id}`,
        section.label,
        `Settings › ${section.label}`,
        `/settings/${section.id}`,
        SETTINGS_KEYWORDS[section.id] ?? [],
      ),
    ),
    {
      id: 'big-picture',
      group: 'place',
      label: 'Big Picture',
      path: 'Full screen, for the TV',
      keywords: ['tv', 'controller', 'gamepad', 'couch', 'fullscreen', 'f11'],
      target: { kind: 'big-picture' },
    },
  ];

  return [...actions, ...places];
};

const place = (
  id: string,
  label: string,
  path: string,
  to: string,
  keywords: readonly string[],
  inTopBar = false,
): PaletteCommand => ({
  id,
  group: 'place',
  label,
  path,
  keywords,
  target: { kind: 'go', to },
  inTopBar,
});

const distance = (
  id: string,
  label: string,
  path: string,
  to: HomeDistance,
  keywords: readonly string[],
): PaletteCommand => ({
  id,
  group: 'place',
  label,
  path,
  keywords,
  target: { kind: 'home', distance: to },
});

const wordsOf = (text: string): string[] => normalizeForSearch(text).split(' ').filter(Boolean);

/**
 * Si un sitio o una acción casa con lo escrito, y si casa FUERTE: lo escrito
 * es el principio de su rótulo, de su camino o de una de sus claves. Fuerte es
 * lo que pone su grupo por delante de los juegos.
 */
export const matchCommand = (
  command: PaletteCommand,
  query: string,
): { matches: boolean; strong: boolean } => {
  const asked = normalizeForSearch(query);
  if (asked === '') return { matches: false, strong: false };
  const haystack = [command.label, command.path, ...command.keywords].flatMap(wordsOf);
  const matches = asked.split(' ').every((word) => haystack.some((hay) => hay.startsWith(word)));
  if (!matches) return { matches: false, strong: false };
  const strong = [command.label, command.path, ...command.keywords].some((text) =>
    normalizeForSearch(text).startsWith(asked),
  );
  return { matches, strong };
};

export type CommandResults = {
  actions: PaletteCommand[];
  places: PaletteCommand[];
  /** Cada grupo, si alguno de los suyos casa fuerte (va antes que los juegos). */
  actionsStrong: boolean;
  placesStrong: boolean;
};

/** Lo que casa con lo escrito, por grupos; dentro de cada uno, los fuertes primero. */
export const searchCommands = (
  commands: readonly PaletteCommand[],
  query: string,
): CommandResults => {
  const scored = commands
    .map((command) => ({ command, ...matchCommand(command, query) }))
    .filter((entry) => entry.matches);
  const ordered = [...scored.filter((e) => e.strong), ...scored.filter((e) => !e.strong)];
  const of = (group: PaletteCommand['group']): PaletteCommand[] =>
    ordered.filter((entry) => entry.command.group === group).map((entry) => entry.command);
  return {
    actions: of('action'),
    places: of('place'),
    actionsStrong: scored.some((e) => e.strong && e.command.group === 'action'),
    placesStrong: scored.some((e) => e.strong && e.command.group === 'place'),
  };
};

/**
 * Sin escribir nada: todas las acciones y, de los sitios, los que no tienen
 * pestaña en la barra (Upcoming, Journey, lo que Talk sabe de ti, Settings).
 * Las secciones de Settings y las pestañas menores de Stats esperan a que se
 * escriba: la lista vacía no es un mapa entero.
 */
const RESTING_PLACES = new Set(['upcoming', 'journey', 'notebook', 'settings', 'big-picture']);

export const restingCommands = (
  commands: readonly PaletteCommand[],
): { actions: PaletteCommand[]; places: PaletteCommand[] } => ({
  actions: commands.filter((command) => command.group === 'action'),
  places: commands.filter((command) => command.group === 'place' && RESTING_PLACES.has(command.id)),
});

export type PaletteSectionId = 'games' | 'actions' | 'places';

/**
 * El orden de los grupos con algo escrito. En Stats y en Sessions la paleta
 * sigue siendo un filtro por juego: los juegos van primero siempre. Fuera de
 * ahí, un grupo que casa fuerte va antes que los juegos (Actions antes que Go
 * to); el resto, después.
 */
export const sectionOrder = (results: CommandResults, scoped: boolean): PaletteSectionId[] => {
  if (scoped) return ['games', 'actions', 'places'];
  const before: PaletteSectionId[] = [];
  const after: PaletteSectionId[] = [];
  (results.actionsStrong ? before : after).push('actions');
  (results.placesStrong ? before : after).push('places');
  return [...before, 'games', ...after];
};
