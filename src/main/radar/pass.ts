import { getConfigValue, setConfigValue } from '../config/store';
import { appCtx } from '../db/v2/appDb';
import { applyRadarMembership, selectRadarMembershipTargets } from '../db/v2/queries/external';
import { storeRadarDiscoveries } from '../db/v2/queries/loop';
import { getGameExternalBatch, getUpcomingCollectionGames } from '../igdb/api';
import { adoptIgdbForCandidates, findAdoptionCandidates } from '../external/adoptIgdb';
import { fillMissingSgdbIds } from '../external/sgdbBackfill';
import { isExternalRefreshRunning, startExternalRefresh } from '../external/refresh';
import { appJobClaims, isoWeekKey, runLeased } from '../sync/jobClaims';
import { notifyRadarActivity } from './notify';
import { describeError } from '../lib/safeLog';

// EL RADAR DE SECUELAS (PLAN-TO-PLAY.md §4) — la única cosa de todo este
// documento que corre SOLA, sin que pulses nada.
//
// La corrección de diseño que lo justifica: enterarte de que a un juego tuyo
// le viene una secuela no puede depender de que abras su ficha cada semana.
// Todo lo demás (notas, sinopsis, etiquetas) se refresca a mano porque son
// datos que solo miras cuando los miras; una secuela anunciada es una NOTICIA,
// y una noticia que hay que ir a buscar no es una noticia.
//
// Es la excepción acordada al "todo refresco es manual".
//
// Y desde el 9-ago-2026 la excepción es MÁS ANCHA a propósito: al terminar,
// esta pasada lanza también el refresco externo completo de la biblioteca
// (ver el final de runRadarPass). Antes eran dos o tres peticiones sueltas;
// ahora arrastra las etiquetas y las reseñas de Steam, que van de una en una
// y tardan minutos. Se aceptó ese coste porque es semanal: el motivo de que
// un dato envejeciera meses era justo que solo se refrescaba a mano.
//
// Por eso mismo la semana NO se da por corrida si esa segunda mitad no llega
// a arrancar: son las dos mitades de la misma pasada. Pero solo unas cuantas
// veces seguidas, porque quien decide si esa mitad arranca es un candado de
// otro módulo y repetir la pasada entera cada hora sale caro (ver el final de
// runRadarPass, que es donde está toda la historia).

// CONCESIONES DEL HUB (AFTERPLAY-2.0.md §14.3). Con hub emparejado la pasada
// semanal es una vez por PERSONA y no por PC: la primera mitad (pertenencia y
// anuncios) corre bajo la concesión `radar:<semana ISO>` y el refresco externo
// completo bajo `refresh_all:<semana ISO>`. Un PC al que se las deniegan no
// hace nada: el otro ya lo hizo (o lo está haciendo) y sus descubrimientos
// llegan por sync. Si el hub no responde, corre en local (no cuesta dinero y
// es idempotente). Sin hub emparejado todo es exactamente como antes: manda
// `radarLastRunAt`.
//
// `radarLastRunAt` se sigue escribiendo y leyendo en TODOS los casos: es el
// freno local ("este PC no repite en siete días") y lo que distingue la
// primera pasada de la vida. Lo que ya no decide en solitario, con hub, es
// quién corre la semana. LÍMITE CONOCIDO: el hub concede como mucho 24 h
// (MAX_LEASE_TTL_SEC), así que el "una vez por semana" entre PCs solo está
// protegido ese día; el resto de la semana lo frena cada PC con su propia marca.
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

// Semana en la que la primera mitad ya corrió bajo concesión y solo falta
// arrancar el refresco externo. Sin esto, el reintento volvería a pedir la
// primera mitad y el hub se la negaría a este mismo PC (su concesión sigue
// viva), y el refresco no llegaría a intentarse.
let externalOnlyWeek: string | null = null;

// Hasta cuándo el hub dijo que otro PC tiene la semana: no se le vuelve a
// preguntar en cada tic horario mientras tanto.
let deniedUntil = 0;

// Pasadas seguidas que se aguantan SIN sellar esperando a que el refresco
// externo esté libre, antes de sellar igualmente. Es la válvula del bucle
// degenerado que se explica entero al final de runRadarPass.
const MAX_UNSEALED_PASSES = 3;

// ── Las DOS fases, y por qué la primera es la que de verdad importa ─────────
//
// El caso que rompe el diseño ingenuo: un juego ÚNICO tiene `collections`
// vacío en IGDB… HASTA QUE SE ANUNCIA SU SECUELA. Es entonces cuando los
// editores crean la colección y meten a los dos. Un radar que solo consultara
// "las colecciones que ya conozco" jamás vería NACER la saga de un juego
// único: su lista vacía seguiría vacía para siempre, que es justo el caso que
// este radar existe para cubrir.
//
// Por eso la fase 1 no es un preámbulo, es el radar: refresca la PERTENENCIA
// de toda la biblioteca en una petición, y ahí es donde un juego único estrena
// colección la misma semana en que IGDB se la crea. La fase 2 solo recoge lo
// que la primera ha dejado a la vista.
//
// Límite honesto y documentado: si los editores de IGDB nunca agrupan los dos
// juegos en una colección, no hay señal — IGDB no tiene enlaces de secuela
// directos y emparejar por título sería la lotería de siempre. En la práctica
// la comunidad crea la colección rápido (es exactamente cómo IGDB modela las
// series), pero la cobertura depende de esa curación y no se puede prometer
// más.

export type RadarPassResult = {
  // Colecciones distintas que se miraron.
  collections: number;
  // Descubrimientos nuevos de ESTA pasada (los que no estaban ya en la tabla).
  discovered: number;
  // Y si esta fue la primera de la vida — la que siembra en silencio. Ojo:
  // "la primera" ya no es solo la marca a cero, ver alreadySown.
  seeding: boolean;
};

let running = false;

// Pasadas seguidas que se han dejado sin sellar porque el refresco externo
// estaba ocupado. En memoria a propósito: el candado que vigila (el `running`
// de external/refresh.ts) también vive en memoria, así que los dos se limpian
// en el mismo reinicio y no queda una marca persistente contando saltos de un
// candado que ya no existe.
let unsealedPasses = 0;

// ¿Ha sembrado ya este proceso? "La primera pasada de la vida" (§4.4) tenía
// UNA sola señal —radarLastRunAt === 0— y valía mientras esa marca se sellara
// siempre al terminar. Desde que el sellado espera al refresco externo puede
// haber pasadas ya corridas con la marca todavía a cero, y sin esto TODAS se
// creerían la primera y se irían mudas: el radar descubriendo secuelas cada
// hora sin avisar de ninguna. El sellado hacía dos trabajos a la vez (el
// límite semanal y "he corrido alguna vez") y aquí se separan.
//
// En memoria y no en config, otra vez porque lo único que puede retrasar el
// sellado es un candado en memoria: los dos duran lo mismo. Y así sigue
// siendo verdad lo que documenta ipc/radar.ts — poner radarLastRunAt a cero
// en config.json (que se lee al arrancar) deja la siguiente pasada muda.
let alreadySown = false;

export const isRadarRunning = (): boolean => running;

// ── Fase 1: refrescar la pertenencia de TODOS los juegos ───────────────────
const refreshMembership = async (): Promise<number[]> => {
  const adopted = await adoptIgdbForCandidates(findAdoptionCandidates());
  if (adopted > 0) {
    console.log(`[radar] ${adopted} juego(s) que solo estaban en Steam ya estan en IGDB`);
  }

  await fillMissingSgdbIds();

  const targets = selectRadarMembershipTargets(appCtx());
  if (targets.length === 0) return [];

  const byIgdbId = await getGameExternalBatch(targets.map((game) => game.igdbId));

  // La escritura relee cada juego: uno borrado o con otro igdbId no recibe nada.
  applyRadarMembership(appCtx(), targets, byIgdbId);

  const collections = new Set<number>();
  for (const data of byIgdbId.values()) {
    for (const collection of data.igdbCollections ?? []) collections.add(collection.id);
  }
  return [...collections];
};

const findAnnounced = async (collectionIds: number[]): Promise<number> => {
  if (collectionIds.length === 0) return 0;

  const upcoming = await getUpcomingCollectionGames(collectionIds, Date.now() / 1000);
  if (upcoming.length === 0) return 0;

  // Lo que ya tienes, la saga de cada anuncio, el descarte que sobrevive y la
  // limpieza de lo que ya es tuyo: todo en la escritura (queries/loop/radar.ts).
  return storeRadarDiscoveries(appCtx(), upcoming).discovered;
};

// ── La otra mitad: los datos externos de TODA la biblioteca ────────────────
//
// Decisión 9-ago-2026. El radar ya pone al día lo de IGDB por su cuenta, pero
// lo de Steam —el appid, las etiquetas y las reseñas— solo llegaba pulsando un
// botón. Un juego podía pasarse meses con el % de reseñas de su semana de
// lanzamiento, o con el appid de un playtest, sin que nada lo corrigiera.
//
// Se llama a la MISMA pasada del botón de Ajustes en vez de copiar su trabajo
// aquí: es literalmente el mismo, y tenerlo dos veces garantiza que un día se
// separen. Ella lleva su propio progreso, así que la tarjeta de Ajustes lo
// enseña igual que si lo hubieras pulsado tú — trabajo de red de varios
// minutos que no se hace a escondidas.
//
// Y lleva su propio CANDADO, que es lo que hay que preguntar ANTES de llamar.
// Si hay otra pasada en marcha —incluida una de scope 'plan', que solo cubre
// los planeados y deja fuera a los cientos que no lo están—, esa llamada
// devuelve 0 y se va sin evento, sin log y sin dejar rastro; y ese 0 tampoco
// se distingue del de "no había nada que refrescar". Por eso se pregunta por
// el candado en vez de mirar el número que devuelve.
//
// LO QUE DEVUELVE ESTO ES "EL CANDADO ESTABA LIBRE", ni un pelo más. NO es
// "hay trabajo en marcha": con la biblioteca vacía, startExternalRefresh
// devuelve 0 y suelta el candado a mano sin lanzar ninguna pasada, y aquí
// sale true igual. Para lo que se usa —saber si nuestra mitad tuvo su
// oportunidad— es exactamente la pregunta correcta: una biblioteca sin juegos
// no tiene datos externos que refrescar, así que esa mitad está hecha.
//
// La lectura del candado va PEGADA a la llamada y sin await en medio, y eso
// basta SOLO porque startExternalRefresh lo toma antes de su primer await
// (`if (running) return 0; running = true;`, sin nada asíncrono en medio).
// DEPENDENCIA REAL Y FRÁGIL, escrita aquí porque en refresh.ts no hay nada
// que avise: si alguien vuelve a bajar ese `running = true` por debajo del
// SELECT de juegos —que es justo donde vivía—, esta pareja deja de ser
// atómica y dos pasadas se cuelan a la vez.
//
// Sin await a propósito: el radar ya ha terminado lo suyo y no tiene por qué
// quedarse retenido mientras las reseñas van de una en una. Con .catch, como
// todo fire-and-forget de la casa (el runDailyBackup del tic horario en
// index.ts es el mismo patrón): startExternalRefresh SÍ
// puede rechazar —su SELECT de juegos corre antes de soltar el trabajo de
// fondo— y esa promesa cae fuera del try de runRadarPass, que promete no
// lanzar nunca. Ese rechazo YA NO deja el candado ajeno tomado: refresh.ts lo
// suelta en su propio catch antes de relanzar (ver la válvula del final de
// runRadarPass, donde está la historia entera).
const claimExternalRefresh = async (week: string): Promise<boolean> => {
  if (isExternalRefreshRunning()) return false;
  // `refresh_all:<semana>`: con hub, solo un PC por persona lanza el refresco
  // completo. Denegada = otro PC lo lanzó esta semana: esa mitad está hecha.
  // El candado se vuelve a mirar DENTRO del trabajo, pegado a la llamada y sin
  // await en medio (la dependencia frágil de arriba): la petición de la
  // concesión pasa por la red y el candado pudo tomarlo otro mientras tanto.
  const run = await runLeased(
    appJobClaims(),
    { kind: 'refresh_all', key: week },
    async (): Promise<boolean> => {
      if (isExternalRefreshRunning()) return false;
      void startExternalRefresh('all').catch((error: unknown) => {
        console.warn(
          '[radar] el refresco externo de la pasada semanal fallo:',
          describeError(error),
        );
      });
      return true;
    },
    (started) => (started ? null : 'el refresco externo estaba ocupado en este PC'),
  );
  return run.ran ? run.value : true;
};

// La pasada entera. Nunca lanza: es trabajo de fondo, y un fallo de red no
// puede tumbar nada — un fallo no sella nada, así que lo reintenta el próximo
// tic horario (o el del siguiente arranque, si llega antes).
export const runRadarPass = async (force = false): Promise<RadarPassResult | null> => {
  if (running) return null;

  const lastRun = getConfigValue('radarLastRunAt');
  if (!force && lastRun > 0 && Date.now() - lastRun < WEEK_MS) return null;

  // Sin claves de IGDB no hay radar, y tampoco hay nada que explicar: la app
  // entera funciona sin ellas (modo local).
  if (!process.env.TWITCH_CLIENT_ID || !process.env.TWITCH_CLIENT_SECRET) return null;

  const week = isoWeekKey(Date.now());
  // Solo falta la segunda mitad de esta semana (ver externalOnlyWeek).
  const externalOnly = !force && externalOnlyWeek === week;
  if (!force && !externalOnly && Date.now() < deniedUntil) return null;

  running = true;
  const seeding = lastRun === 0 && !alreadySown;
  try {
    let collectionCount = 0;
    let discovered = 0;
    // ¿Corrió la primera mitad bajo una concesión concedida a este PC?
    let leased = false;

    if (!externalOnly) {
      const firstHalf = async (): Promise<{ collections: number; discovered: number }> => {
        const collections = await refreshMembership();
        return { collections: collections.length, discovered: await findAnnounced(collections) };
      };
      // Un "forzar" es decisión del usuario y no pide permiso a nadie.
      const run = force
        ? null
        : await runLeased(appJobClaims(), { kind: 'radar', key: week }, firstHalf);
      if (run && !run.ran) {
        // Otro PC de la persona tiene (o ya hizo) la semana: aquí no hay nada
        // que hacer. Sus descubrimientos llegan por sync.
        deniedUntil = run.claim.status === 'denied' ? run.claim.expiresAt : 0;
        console.log('[radar] la pasada de esta semana la tiene otro PC (concesion denegada)');
        return null;
      }
      const half = run ? run.value : await firstHalf();
      leased = run?.claim.status === 'granted';
      collectionCount = half.collections;
      discovered = half.discovered;

      // Sembrado. Lo que venga después ya no es la primera pasada de la vida,
      // se selle la semana ahí abajo o no — que es de lo que va alreadySown.
      alreadySown = true;

      // Solo ASCII en consola, misma convención que watcher/watcher.ts.
      console.log(
        `[radar] ${collectionCount} colecciones miradas, ${discovered} entregas nuevas${seeding ? ' (primera pasada, en silencio)' : ''}`,
      );

      // LA PRIMERA PASADA DE LA VIDA SIEMBRA EN SILENCIO (§4.4). Descubrirá
      // docenas de golpe —todo lo anunciado de doscientas colecciones— y
      // docenas de avisos el primer día no son noticias, son spam. El patrón
      // ya establecido con los logros: backfill mudo, vivo con aviso.
      if (!seeding && discovered > 0) {
        notifyRadarActivity({ discovered });
      }
    }

    // Y DE PASO, LOS DATOS EXTERNOS DE TODA LA BIBLIOTECA — la otra mitad de
    // la pasada, ver claimExternalRefresh aquí arriba.
    const externalStarted = await claimExternalRefresh(week);

    // Y LA SEMANA SOLO SE SELLA SI ARRANCARON LAS DOS MITADES… CON VÁLVULA.
    //
    // Sellarla con el refresco externo sin arrancar era perder la mitad entera
    // durante siete días: pulsas el refresco del Plan (scope 'plan', ~20 s de
    // reseñas de los planeados), en ese hueco salta el tic horario, el radar
    // hace lo suyo y sella… y su startExternalRefresh('all') choca con ese
    // candado y se va mudo. Resultado: los cientos de juegos NO planeados se
    // quedan otra semana con las etiquetas, el % de reseñas y el appid de
    // playtest sin tocar — justo el dato que envejecía meses y que la decisión
    // del 9-ago vino a arreglar.
    //
    // PERO "NO SELLAR NUNCA" TAMPOCO VALE, y esta es la cicatriz de la primera
    // versión de este arreglo. Nació de un candado que se quedaba TOMADO PARA
    // SIEMPRE: startExternalRefresh ponía su `running = true` antes de leer los
    // juegos y no lo soltaba si ese SELECT rechazaba, así que se quedaba en
    // true hasta reiniciar el proceso — y esta app vive semanas en la bandeja.
    // ESO YA ESTÁ ARREGLADO EN SU SITIO (external/refresh.ts envuelve el
    // SELECT en un try que suelta el candado, avisa con su evento 'done' y
    // relanza), así que hoy lo único que deja esta mitad sin arrancar es una
    // COLISIÓN legítima: otra pasada en marcha, normalmente la del Plan.
    //
    // La válvula se queda igualmente, y no por inercia: el candado es de otro
    // módulo y esto no puede volver a depender de que allí no se cuele nunca
    // una salida sin soltarlo. Atado a él sin más, si eso pasara esto no
    // sellaría jamás y el tic horario (index.ts) dispararía la pasada COMPLETA
    // cada hora para siempre. Y sale cara: repetirla es idempotente —los
    // descubrimientos ya están en la tabla, `fresh` sale 0 y no se vuelve a
    // avisar de nada— pero
    // no es gratis, y aquí llegó a decir que sí lo era: son otra vez la
    // adopción de IGDB + el relleno de ids de SteamGridDB + el lote de IGDB de
    // toda la biblioteca (esas sí, 1-2 peticiones) + una petición de anuncios
    // por cada 200 colecciones, MÁS la reescritura entera de la tabla games en
    // una transacción, que la cola CDC captura y sube a Turso. A la semana no
    // se nota; cada hora y para siempre, sí.
    //
    // De ahí la válvula: se aguanta sin sellar MAX_UNSEALED_PASSES veces
    // seguidas y a la siguiente se sella igual. Tres reintentos cubren de
    // sobra la colisión de verdad (una pasada del Plan dura segundos y la de
    // biblioteca entera minutos, así que el tic de dentro de una hora la
    // encuentra libre); si a la cuarta sigue ocupado ya no es una colisión —es
    // un candado que alguien no ha soltado— y esperar más no lo va a soltar.
    // El contador se pone a cero al sellar: si dentro de una semana sigue
    // ocupado se vuelven a gastar los tres intentos, que es el precio de no
    // dar por perdida una colisión legítima.
    //
    // ALCANCE HONESTO: todo esto cubre "no llegó a ARRANCAR". Un refresco que
    // arranca y se muere a mitad (fallo de red dentro de su propia pasada)
    // sella la semana igual. Se acepta porque ese caso no muere en silencio:
    // publica el error en su evento de actividad y la tarjeta de Ajustes lo
    // enseña, mientras que el choque con el candado no dejaba ni una línea en
    // ningún sitio.
    if (externalStarted) {
      unsealedPasses = 0;
      externalOnlyWeek = null;
      setConfigValue('radarLastRunAt', Date.now());
    } else if (unsealedPasses < MAX_UNSEALED_PASSES) {
      unsealedPasses += 1;
      // Con concesión, el reintento es solo de la segunda mitad (la primera ya
      // está hecha y el hub no se la volvería a conceder a este PC).
      externalOnlyWeek = leased || externalOnly ? week : null;
      console.log(
        `[radar] el refresco externo estaba ocupado (${unsealedPasses}/${MAX_UNSEALED_PASSES}): la semanal no se sella, se reintenta en el proximo tic`,
      );
    } else {
      unsealedPasses = 0;
      externalOnlyWeek = null;
      setConfigValue('radarLastRunAt', Date.now());
      console.warn(
        `[radar] el refresco externo lleva ${MAX_UNSEALED_PASSES + 1} pasadas seguidas ocupado (candado encallado?): sello la semana igualmente para no repetir la pasada entera cada hora`,
      );
    }

    return { collections: collectionCount, discovered, seeding };
  } catch (error) {
    console.warn('[radar] la pasada semanal fallo (se reintentara):', describeError(error));
    return null;
  } finally {
    running = false;
  }
};

// El tic de arranque + el de cada hora, igual que los recaps: la app puede
// pasar semanas sin reiniciarse (vive en la bandeja), así que no basta con
// mirarlo al abrir. La comprobación en sí es de coste cero — leer una fecha
// de config.json — y solo dispara la pasada si de verdad toca.
export const runRadarTick = async (): Promise<void> => {
  await runRadarPass(false);
};
