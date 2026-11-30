// «VOLVER» DESDE LA PÁGINA DE UN JUEGO: a dónde, y con qué nombre.
//
// La página de un juego se abre desde casi cualquier sitio (Library, Plan,
// Sessions, Home, Stats, Talk, la paleta, un aviso…), y antes no tenía forma
// de volver más que la barra de arriba, que te dejaba en la lista sin tus
// filtros. Ahora la cabecera lleva un enlace que dice a DÓNDE vuelve y vuelve
// por el historial (la pantalla de antes recupera sus filtros y su scroll).
//
// Para saber de dónde se vino, el armazón (RootLayout) apunta cada entrada del
// historial con la que había antes de ella (`recordNavigation`): la clave de
// la entrada (location.key) → el sitio desde el que se llegó. Volver con el
// navegador a una entrada ya vista no la reescribe; una entrada que nunca se
// vio (la de arranque, o una URL puesta a mano) no sabe de dónde viene, y el
// enlace cae en el sitio natural del juego: Library o Plan.

export type TrailPlace = { pathname: string; search: string };

export type TrailLocation = TrailPlace & { key: string };

/** Por cada entrada del historial, el sitio desde el que se llegó (null: no se sabe). */
export type Trail = ReadonlyMap<string, TrailPlace | null>;

export type NavigationAction = 'PUSH' | 'POP' | 'REPLACE';

// Cuántas entradas se recuerdan: de sobra para una sesión, y sin crecer sin fin.
const TRAIL_LIMIT = 300;

/** Apunta la entrada `next` con el sitio del que viene, según cómo se llegó a ella. */
export const recordNavigation = (
  trail: Trail,
  previous: TrailLocation | null,
  next: TrailLocation,
  action: NavigationAction,
): Trail => {
  if (trail.has(next.key)) return trail;
  let from: TrailPlace | null;
  if (action === 'PUSH' && previous) {
    from = { pathname: previous.pathname, search: previous.search };
  } else if (action === 'REPLACE' && previous) {
    // Sustituye a la anterior: hereda de dónde venía ella.
    from = trail.get(previous.key) ?? null;
  } else {
    // Un POP a una entrada que no se vio nunca: no se sabe qué hay detrás.
    from = null;
  }
  const out = new Map(trail);
  out.set(next.key, from);
  while (out.size > TRAIL_LIMIT) {
    const oldest = out.keys().next().value;
    if (oldest === undefined) break;
    out.delete(oldest);
  }
  return out;
};

export type GameSection = 'library' | 'plan';

export type BackTarget =
  // Volver por el historial: la pantalla de antes, tal como estaba.
  | { kind: 'history'; label: string }
  // Ir a la lista natural del juego (no se sabe de dónde se vino).
  | { kind: 'route'; label: string; to: string };

const fallbackFor = (section: GameSection): BackTarget =>
  section === 'plan'
    ? { kind: 'route', label: 'Plan', to: '/plan' }
    : { kind: 'route', label: 'Library', to: '/games' };

const GAME_PAGE = /^\/(games|plan)\/([^/]+)$/;

/**
 * El enlace de volver de la página de un juego. `from` es la entrada de antes
 * (o null); `titleOf` da el título de otro juego (para volver a SU página).
 */
export const backTargetFor = (
  from: TrailPlace | null,
  here: { section: GameSection; gameId: string },
  titleOf: (gameId: string) => string | null,
): BackTarget => {
  if (!from) return fallbackFor(here.section);
  const { pathname, search } = from;
  const game = GAME_PAGE.exec(pathname);
  if (game) {
    const [, , id] = game;
    // La página de este mismo juego en la otra sección (se acaba de pasar del
    // Plan a la biblioteca, o al revés): esa página ya no existe.
    if (id === here.gameId) return fallbackFor(here.section);
    return { kind: 'history', label: titleOf(id) ?? 'Previous game' };
  }
  const params = new URLSearchParams(search);
  if (pathname === '/home') return { kind: 'history', label: 'Home' };
  if (pathname === '/games') return { kind: 'history', label: 'Library' };
  if (pathname === '/plan') {
    return { kind: 'history', label: params.get('tab') === 'upcoming' ? 'Upcoming' : 'Plan' };
  }
  if (pathname === '/sessions') return { kind: 'history', label: 'Sessions' };
  if (pathname === '/stats') {
    return { kind: 'history', label: params.get('tab') === 'journey' ? 'Journey' : 'Stats' };
  }
  if (pathname === '/talk' || pathname.startsWith('/talk/'))
    return { kind: 'history', label: 'Talk' };
  if (pathname.startsWith('/settings')) return { kind: 'history', label: 'Settings' };
  return fallbackFor(here.section);
};
