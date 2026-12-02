// DÓNDE ARRANCA LA VENTANA (P2-H16).
//
// Con `--bigpicture` la ventana cargaba la app de escritorio (#/home, con su
// barra Home / Library / Plan…) y solo después de preguntar al proceso
// principal por el modo saltaba a /tv: durante ~0,15–0,5 s se veía el
// escritorio. Ahora el principal carga la página ya en /tv y con una marca en
// la URL, y el renderer arranca en modo TV antes de la primera pintada; la
// pregunta al principal sigue siendo la fuente de verdad y corrige si hace
// falta. Compartido por los dos lados: lo que uno escribe, el otro lo lee.

/** La marca de la URL: `?bigpicture=1`. */
export const BOOT_BIG_PICTURE_PARAM = 'bigpicture';

/** Dónde se carga la página: la ruta del hash y la búsqueda (sin `?` ni `#`). */
export const bootLocation = (bigPicture: boolean): { hash?: string; search?: string } =>
  bigPicture ? { hash: '/tv', search: `${BOOT_BIG_PICTURE_PARAM}=1` } : {};

/** La misma ubicación sobre una URL (el servidor de desarrollo). */
export const withBootLocation = (url: string, bigPicture: boolean): string => {
  const { hash, search } = bootLocation(bigPicture);
  if (!hash && !search) return url;
  const target = new URL(url);
  if (search) target.search = search;
  if (hash) target.hash = hash;
  return target.toString();
};

/** ¿Arranca en modo TV? Lo que dice la búsqueda de la página al cargarse. */
export const bootsInBigPicture = (search: string): boolean =>
  new URLSearchParams(search).get(BOOT_BIG_PICTURE_PARAM) === '1';
