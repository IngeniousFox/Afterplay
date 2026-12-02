// LAS PESTAÑAS DE STATS y cómo se enlazan por URL.
//
//   /stats                 → Overview (el periodo; filtros Year y Device)
//   /stats?tab=you         → You (rasgos de todo el historial)
//   /stats?tab=compare     → Compare
//   /stats?tab=journey     → Journey
//   /stats?view=journey    → Journey (enlace antiguo, el del aviso «Your <month>
//                            story is ready»; el Journey consume y borra
//                            `view`, `month` y `year` de la URL)
//
// La pestaña vive en el estado de la pantalla y la URL solo la EMPUJA al
// cambiar (como el `view` de siempre). Pulsar una pestaña escribe `?tab=` con
// `replace` para que se pueda copiar el enlace sin llenar el historial.

export const STATS_TABS = ['overview', 'you', 'compare', 'journey'] as const;
export type StatsTab = (typeof STATS_TABS)[number];

export const STATS_TAB_LABELS: Record<StatsTab, string> = {
  overview: 'Overview',
  you: 'You',
  compare: 'Compare',
  journey: 'Journey',
};

/**
 * Lo que cada pestaña llega a ser, para su vacío (VAC-H5): sin un juego en la
 * biblioteca, una sola frase y un primer paso en vez de una pared de
 * «Needs N … to show this.».
 */
export const STATS_TAB_BECOMES: Record<StatsTab, string> = {
  overview:
    'Overview becomes your year: hours played, games started and finished, and what you spent.',
  you: 'You becomes how you play: when you sit down, how long, what you finish and what you leave.',
  compare: 'Compare puts your years side by side once there is more than one.',
  journey: 'Journey tells your play month by month, with the games that marked each one.',
};

export const isStatsTab = (value: string | null): value is StatsTab =>
  value !== null && (STATS_TABS as readonly string[]).includes(value);

/** La pestaña que pide una URL, o null si no pide ninguna. */
export const tabFromParams = (params: URLSearchParams): StatsTab | null => {
  const tab = params.get('tab');
  if (isStatsTab(tab)) return tab;
  if (params.get('view') === 'journey') return 'journey';
  return null;
};

/** Los parámetros con la pestaña escrita (`overview` no se escribe: es la de por defecto). */
export const paramsWithTab = (params: URLSearchParams, tab: StatsTab): URLSearchParams => {
  const next = new URLSearchParams(params);
  next.delete('view');
  if (tab === 'overview') next.delete('tab');
  else next.set('tab', tab);
  return next;
};
