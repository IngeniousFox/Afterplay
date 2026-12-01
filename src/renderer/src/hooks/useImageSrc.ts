import { useEffect, useState } from 'react';
import type { ImageCacheType } from '../../../shared/types';

// Resuelve una URL remota (IGDB/SteamGridDB) a algo listo para <img src>:
// local cacheado si se pudo, la URL remota si no (ver main/images/api.ts).
// null mientras no hay `url` que resolver, o todavía no ha llegado la
// respuesta — el consumidor decide qué pintar en ese hueco.
//
// CACHÉ a nivel de módulo: la resolución url→src es estable durante la vida
// del proceso, y sin ella cada remontada de una parrilla (volver de una
// ficha en el modo TV: cientos de carátulas) relanzaba cientos de IPC y la
// pantalla se veía "cargando" mientras goteaban. Con la caché, el remontaje
// pinta en el PRIMER frame (useState arranca ya resuelto) y ni siquiera
// vuelve a preguntar. SOLO guarda resoluciones LOCALES (afterplay-image:) —
// el fallback remoto de un fallo de cacheo no entra nunca (el porqué vive en
// resolveImageSrc, que es quien decide qué es pintable), así que un hit de
// caché es siempre una imagen que de verdad se puede pintar.
const srcCache = new Map<string, string>();

// La key incluye el tipo: la misma URL puede cachearse como cover y como hero
// con srcs distintos.
const cacheKey = (url: string, type: ImageCacheType): string => `${type}:${url}`;

// Resolver POR IPC y sembrar la caché de arriba, o null si lo que vuelve no es
// pintable. Es el único camino a `images.getSrc` del renderer.
//
// Exportado porque el calentado del arranque (useStartupContentSignal)
// resuelve las primeras carátulas para DECODIFICARLAS antes de que exista
// ninguna card, y antes tiraba esas resoluciones: cada card volvía a pedir por
// IPC exactamente lo que se acababa de resolver, el doble de idas y vueltas en
// el instante que ese hook existe justo para acortar. Pasando por aquí, el
// calentado deja la caché servida y las primeras cards pintan sin preguntar.
// De paso la regla del prefijo se escribe UNA vez y no dos.
//
// SOLO se acepta la resolución LOCAL (afterplay-image:). El fallback remoto
// que getImageSrc devuelve cuando el cacheo falla NUNCA puede pintarse en un
// <img> — el CSP de index.html (img-src 'self' data: afterplay-image:) bloquea
// todo http(s) — y cachearlo congelaba ese fallo para TODA la sesión (bug
// real): un 429 del CDN en la ráfaga inicial dejaba a ese juego sin carátula ni
// hero aunque el fichero aterrizara en disco un segundo después, porque ya no
// se volvía a preguntar. Descartándolo, el placeholder se queda a la vista y el
// PRÓXIMO montaje vuelve a preguntar — converge al fichero local en cuanto
// existe, que es como se comportaba antes de la caché de módulo.
export const resolveImageSrc = async (
  url: string,
  type: ImageCacheType,
): Promise<string | null> => {
  const key = cacheKey(url, type);
  const cached = srcCache.get(key);
  if (cached !== undefined) return cached;

  const src = await window.api.images.getSrc(url, type);
  if (!src.startsWith(LOCAL_PREFIX)) return null;
  // Tras una rotura, la misma ruta con otra marca: un <img> con el src de
  // antes no volvería a pedir el fichero recién bajado.
  const round = rounds.get(src) ?? 0;
  const painted = round > 0 ? `${src}?r=${round}` : src;
  srcCache.set(key, painted);
  return painted;
};

// ── UNA COPIA LOCAL QUE YA NO ESTÁ (AJU-H5) ────────────────────────────────
//
// La caché de arriba vive lo que el proceso, pero el fichero al que apunta
// puede desaparecer: «Clean up» de Ajustes, una carpeta borrada a mano, un
// antivirus. Antes la ruta muerta se quedaba en la caché para siempre y el
// <img> salía roto (net::ERR_UNEXPECTED) hasta reiniciar: nada volvía a
// preguntar al main, que sí sabe volver a bajarla (cacheImage descarga si
// falta el fichero). Ahora un <img> local que falla avisa (un oyente global de
// `error`, en captura, porque ese evento no burbujea), su resolución se
// olvida y los que la pintaban vuelven a pedirla. Dos intentos por ruta y
// sesión: si el main no consigue el fichero, devuelve la URL remota, que no es
// pintable, y el hueco se queda con su placeholder en vez de entrar en bucle.

const LOCAL_PREFIX = 'afterplay-image:';
const MAX_ROUNDS = 2;
/** Cuántas veces se ha rehecho cada ruta local (sin la marca `?r=`). */
const rounds = new Map<string, number>();
const brokenListeners = new Set<(base: string) => void>();

const baseOf = (src: string): string => src.replace(/\?r=\d+$/, '');

/**
 * Un src local que no carga: se olvida su resolución y se avisa a quien lo
 * pintaba. Devuelve false si no es local o si ya se reintentó lo bastante.
 */
export const reportBrokenImage = (src: string): boolean => {
  if (!src.startsWith(LOCAL_PREFIX)) return false;
  const base = baseOf(src);
  const round = rounds.get(base) ?? 0;
  if (round >= MAX_ROUNDS) return false;
  rounds.set(base, round + 1);
  for (const [key, value] of srcCache) {
    if (baseOf(value) === base) srcCache.delete(key);
  }
  for (const listener of brokenListeners) listener(base);
  return true;
};

/** Olvida todas las resoluciones (tras limpiar o volver a bajar la caché en Ajustes). */
export const clearImageSrcCache = (): void => {
  srcCache.clear();
};

/** Solo para las pruebas: vuelve al estado de arranque. */
export const resetImageSrcState = (): void => {
  srcCache.clear();
  rounds.clear();
  brokenListeners.clear();
};

if (typeof document !== 'undefined') {
  document.addEventListener(
    'error',
    (event) => {
      const target = event.target;
      if (target instanceof HTMLImageElement) reportBrokenImage(target.currentSrc || target.src);
    },
    true,
  );
}

export const useImageSrc = (url: string | null, type: ImageCacheType): string | null => {
  const key = url ? cacheKey(url, type) : null;
  // Guardo también la `key` que generó ese `src`, para poder detectar si es
  // una respuesta de una `key` anterior (guard de carrera al cambiar de
  // juego rápido) y no enseñar la carátula equivocada mientras llega la nueva.
  const [resolved, setResolved] = useState<{ key: string; src: string } | null>(() => {
    if (!key) return null;
    const cached = srcCache.get(key);
    return cached !== undefined ? { key, src: cached } : null;
  });

  // Ajustar-estado-durante-render (patrón de la casa): el MISMO componente
  // puede cambiar de juego sin remontarse — HeroBanner y su CoverThumb viven
  // fuera del key={game.id} de la ficha — y el initializer de arriba solo
  // corre en el montaje. Sin esto, con la key nueva YA en caché el efecto no
  // hacía nada (su guard de abajo corta) y el estado se quedaba apuntando a
  // la key del juego ANTERIOR: la PRIMERA visita a una ficha pintaba, y la
  // SEGUNDA — con la carátula en caché precisamente gracias a la primera —
  // se quedaba en blanco para siempre (bug real, sin un solo error en
  // consola porque aquí no falla nada: simplemente nadie sembraba el estado).
  if (key !== null && resolved?.key !== key) {
    const cached = srcCache.get(key);
    if (cached !== undefined) setResolved({ key, src: cached });
  }

  // Si el fichero que se pinta desaparece, se vuelve a pedir (ver arriba).
  const [round, setRound] = useState(0);
  const paintedBase = resolved?.key === key && resolved ? baseOf(resolved.src) : null;
  useEffect(() => {
    if (paintedBase === null) return;
    const onBroken = (base: string): void => {
      if (base !== paintedBase) return;
      setResolved(null);
      setRound((value) => value + 1);
    };
    brokenListeners.add(onBroken);
    return () => {
      brokenListeners.delete(onBroken);
    };
  }, [paintedBase]);

  useEffect(() => {
    // Sin url no hay nada que pedir — nada que setear en el efecto tampoco,
    // el `if (!key) return null` de abajo ya cubre este caso en el render.
    if (!url || !key) return;
    // Ya resuelta: no hace falta ni preguntar. Antes esto SIEMPRE llamaba al
    // IPC, caché de módulo o no — el `srcCache` solo evitaba el parpadeo del
    // primer frame, pero cada remontaje (volver de una ficha, un filtro que
    // vuelve a montar la parrilla) disparaba una llamada de todas formas.
    // Con cientos de carátulas en pantalla, eso son cientos de idas y
    // vueltas IPC + un stat en el main por cada una, para preguntar algo que
    // ya se sabía. La revalidación de verdad (¿cambió el fichero local desde
    // la última vez?) no es lo que esto hacía — era una simple relectura del
    // mismo resultado.
    if (srcCache.has(key)) return;

    let cancelled = false;
    resolveImageSrc(url, type).then((src) => {
      // null = no pintable (ver resolveImageSrc): ni se pinta ni se recuerda,
      // el hueco se queda con su placeholder y el próximo montaje reintenta.
      if (src === null || cancelled) return;
      // Sin re-render si la respuesta coincide con lo ya pintado (el caso
      // normal con la caché caliente).
      setResolved((prev) => (prev?.key === key && prev.src === src ? prev : { key, src }));
    });

    return () => {
      cancelled = true;
    };
  }, [url, key, type, round]);

  if (!key) return null;
  return resolved?.key === key ? resolved.src : null;
};
