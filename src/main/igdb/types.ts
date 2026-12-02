// Formas que viajan al renderer — ya transformadas y con las URLs de imagen
// construidas. Las listas de imágenes del detalle (covers/heroes/screenshots)
// son deliberadamente neutrales respecto a la fuente: cuando entre
// SteamGridDB, sus imágenes se mezclarán en estas MISMAS listas y para el
// renderer será transparente de dónde salió cada una.
export type IgdbSearchResult = {
  igdbId: number;
  title: string;
  coverUrl: string | null;
  releaseYear: number | null;
  platforms: string[];
  genres: string[];
  summary: string | null;
};

// Las cuatro puntuaciones que se guardan en la fila del juego (ver
// schema.ts para el porqué de mantenerlas separadas). Nombre compartido con
// el patch de refresco manual (external:refreshRatings) — es la misma forma en
// los dos sitios, así que un solo tipo cubre ambos.
export type GameRatings = {
  ratingCritics: number | null;
  ratingCriticsCount: number | null;
  ratingUsers: number | null;
  ratingUsersCount: number | null;
};

// Precisión de una fecha de lanzamiento (PLAN-TO-PLAY.md §7bis) — el mismo
// vocabulario que el datePrecision que la app ya usa en tres tablas, así que
// formatByPrecision() la pinta sin traducir nada.
export type ReleaseDatePrecision = 'year' | 'month' | 'day';

// Todo lo que el lote de IGDB trae de un juego ya dado de alta: las notas de
// siempre más la sinopsis, las sagas y la fecha completa (§5.1). Un solo
// viaje, un solo checkedAt.
export type GameExternalData = GameRatings & {
  summary: string | null;
  igdbCollections: { id: number; name: string }[] | null;
  releaseYear: number | null;
  releaseDate: Date | null;
  releaseDatePrecision: ReleaseDatePrecision | null;
};

// Un juego de una saga (PLAN-TO-PLAY.md §3.5), con lo justo para pintar su
// carátula en el carrusel. Es la MISMA forma que devuelve el radar semanal
// (§4): las dos preguntas son "qué hay en estas colecciones", solo cambia el
// filtro de fecha.
export type CollectionGame = {
  igdbId: number;
  title: string;
  coverUrl: string | null;
  releaseYear: number | null;
  releaseDate: Date | null;
  releaseDatePrecision: ReleaseDatePrecision | null;
  // Las sagas a las que pertenece, en ids. El radar las cruza con las tuyas
  // para poder decir "de la saga Fable" en la fila del horizonte — que es lo
  // que convierte un título desconocido en una noticia que te importa.
  collectionIds: number[];
  // Otras EDICIONES de este mismo capítulo: el remaster, el port, la
  // "Panoramic Edition". No son juegos distintos de la saga —son el mismo
  // juego en otra caja—, así que no ocupan hueco propio en la línea temporal:
  // viajan colgadas de su capítulo para que el carrusel pueda enseñar la
  // versión que TÚ tienes en vez de una vanilla que no es la tuya.
  editions: CollectionGameEdition[];
};

// Lo justo para reconocer una edición y pintarla en el sitio de su capítulo.
// Sin fecha a propósito: la que manda en el carrusel es la del capítulo (una
// "Panoramic Edition" de 2022 de un juego de 2014 pertenece a 2014, y poner
// su año propio bajo la carátula parecería un fallo de ordenación).
export type CollectionGameEdition = {
  igdbId: number;
  title: string;
  coverUrl: string | null;
};

// Etiqueta de Steam (§8) — top 8, ya ordenadas. Vocabulario de jugadores
// (Metroidvania, Souls-like, Cozy), no de catálogo.
//
// `votes` es un PESO relativo, no un recuento de personas, y por eso no se
// enseña como cifra en ninguna parte: sirve para ordenar y nada más. El
// nombre del campo se conserva de cuando esto venía de SteamSpy (que sí daba
// votos) porque el valor viaja serializado en la columna JSON steamTags —
// renombrarlo obligaría a reescribir lo ya guardado de toda la biblioteca a
// cambio de nada.
export type SteamTag = { name: string; votes: number };

// Estado del bloque de datos externos de Ajustes: qué parte de la biblioteca
// tiene ya cada cosa. Los "nunca preguntados" son el motivo de que el botón
// exista — juegos dados de alta antes de que estos campos existieran.
export type ExternalDataStatus = {
  total: number;
  withRatings: number;
  withSummary: number;
  withFullDate: number;
  neverChecked: number;
  // Solo los juegos con appid pueden tener etiquetas/reseñas de Steam: el
  // retro emulado no está en Steam, y eso no es un fallo que arreglar.
  steamEligible: number;
  withSteamData: number;
  // Cuántos tienen ALGÚN tiempo de HowLongToBeat. El resto son los huérfanos
  // que la repesca de la pasada intenta curar (refresh.ts) — esta fila es lo
  // que permite ver cuántos quedan y que la cifra sube sola semana a semana.
  withHltb: number;
  // ¿Hay una pasada en marcha AHORA? El candado vive en el main, así que una
  // pantalla recién montada (abrir Ajustes a mitad de pasada, volver al Plan)
  // lo sabe sin esperar al siguiente evento de progreso.
  running: boolean;
};

// Progreso de la pasada, por el canal 'external:activity'. Existe porque la
// parte de las reseñas va juego a juego y con la biblioteca entera
// son MINUTOS: en ese rato el usuario cierra Ajustes o se va a otra pantalla,
// y el estado no puede vivir en un componente que se desmonta. Con esto la
// pasada se ve igual desde donde estés, y termina donde estés.
export type ExternalRefreshEvent = {
  running: boolean;
  // Qué puerta la arrancó — solo para el texto ("your plan" vs "your
  // library"): la pasada es la misma.
  scope: 'plan' | 'all';
  // 'igdb' son 1-2 peticiones que vuelan; 'steam' es la larga y la que de
  // verdad se ve avanzar; 'hltb' es la repesca de los juegos sin tiempos
  // (normalmente un puñado, con su propio total); 'saving' es la transacción
  // final.
  phase: 'igdb' | 'steam' | 'hltb' | 'saving' | 'done';
  done: number;
  // El total es el de las reseñas (los juegos con appid): es la única parte que
  // avanza juego a juego.
  total: number;
  currentTitle: string | null;
  // Solo en el evento final, y solo si terminó bien.
  summary: ExternalRefreshSummary | null;
  // El invoke ya contestó cuando la pasada arranca, así que un fallo no tiene
  // promesa por la que subir: viaja aquí.
  error: string | null;
};

// Resumen de una pasada de refresco. Los contadores honestos de siempre:
// cuántos se pidieron, cuántos contestó IGDB (la diferencia son juegos que ya
// no están en su catálogo y se quedan como estaban) y qué se ganó de nuevo.
export type ExternalRefreshSummary = {
  total: number;
  updated: number;
  withRatings: number;
  withSummary: number;
  withFullDate: number;
  // Cuántos juegos ENTRARON en Steam en esta pasada: no los tenían y ahora
  // sí. Se cuenta aparte porque es lo único de la pasada que desbloquea datos
  // nuevos hacia adelante (etiquetas, reseñas y logros) en vez de refrescar
  // los de siempre — y porque su caso típico es un juego dado de alta antes
  // de salir, que hasta entonces se quedaba fuera de Steam para siempre.
  // Cuántos juegos que estaban dados de alta SOLO con Steam han aparecido por
  // fin en IGDB en esta pasada, y por tanto han cambiado de fuente entera
  // (carátula, hero, sinopsis, géneros, fecha). Ver external/adoptIgdb.ts.
  adoptedFromSteam: number;
  appIdsFound: number;
  // Cuántos appids GUARDADOS apuntaban donde no debían (el playtest del
  // propio juego, u otro producto) y se corrigieron. Contador APARTE de
  // appIdsFound a propósito: una corrección no es un estreno — el juego ya
  // "estaba en Steam", solo que mirando al sitio equivocado — y sumarlos
  // hacía que la tarjeta de Ajustes cantara "N games just turned up on
  // Steam" en una pasada donde no había entrado ninguno.
  appIdsFixed: number;
  // Cuántos juegos con appid se le preguntaron a Steam y de cuántos supo.
  steamChecked: number;
  steamFound: number;
  // La repesca de HowLongToBeat: a cuántos huérfanos (los tres tiempos a
  // null) se les preguntó y cuántos ganaron tiempos en esta pasada. checked
  // puede quedarse corto respecto a los huérfanos totales si HLTB está caído
  // (la repesca se rinde tras unos fallos seguidos, ver refresh.ts).
  hltbChecked: number;
  hltbFound: number;
};

// El parte del ⟳ de la card Ratings (external/refreshRatings.ts) — las tres
// notas que esa card enseña, que salen de DOS sitios distintos.
export type RatingsRefreshResult = {
  // null = IGDB ya no tiene el juego en su catálogo; lo que hubiera se
  // conserva y el resto de la pasada sigue igual.
  ratings: GameRatings | null;
  // 'skipped' = este juego no está en Steam, así que no hay a quién preguntar
  // por el %. No es un fallo: es lo normal en media biblioteca.
  // 'failed' = Steam contestó mal (un 429, un 5xx): el % se queda como estaba
  // y la card lo dice (INT-H3).
  steam: 'updated' | 'no-data' | 'skipped' | 'failed';
};

// El parte de un "actualizar este juego entero" (external/refreshGame.ts).
//
// Un veredicto por fuente y no un simple ok/ko a propósito: aquí lo NORMAL es
// terminar a medias — un juego de consola no tiene nada de Steam, HowLongToBeat
// no reconoce a los muy raros, y ninguna de esas dos cosas es un fallo. Un
// resultado único obligaría a elegir entre cantar error por algo que está bien
// o cantar éxito habiendo dejado fuera lo que el usuario venía a buscar.
export type GameFullRefreshResult = {
  // 'gone' = IGDB ya no tiene el juego en su catálogo (rarísimo, pero pasa);
  // lo que hubiera se conserva.
  // 'adopted' = el juego estaba dado de alta SOLO con Steam y acaba de
  // aparecer en IGDB: se ha cambiado de fuente entera (ver adoptIgdb.ts). Es
  // la noticia buena y por eso tiene nombre propio en vez de un 'updated'.
  igdb: 'updated' | 'adopted' | 'gone' | 'failed';
  // 'no-match' = HLTB no lo reconoció con confianza suficiente. No se pisa lo
  // que ya había.
  hltb: 'updated' | 'no-match' | 'failed';
  // 'had-it' = ya tenía appid CUANDO empezó el refresco — que no es lo mismo
  // que "no se toca". refreshGame.ts revisa ese appid guardado
  // (findSteamAppIdCorrections en igdb/api.ts) y lo corrige por dos motivos:
  // apuntaba a una entrada de prueba del propio juego (playtest, demo, beta),
  // o apuntaba a OTRO producto — el appid del juego VIEJO en la ficha del
  // NUEVO (Trails in the Sky 2nd Chapter, Brothers, Stanley Parable, Miles
  // Morales, Atlas Fallen). El primero solo lo saca de una beta cerrada que
  // no tenía tienda ni logros; el segundo le cambia la identidad de Steam
  // entera, y con ella sus etiquetas, sus reseñas y sus logros — que es el
  // caso por el que este veredicto se queda corto.
  //
  // Ese juego sale por aquí como 'had-it', y no porque no se pueda saber: el
  // ternario que decide este veredicto tiene la corrección ya resuelta en el
  // mismo ámbito (sale del mismo Promise.all que el resto) y simplemente no
  // la mira. Falta un veredicto propio ('fixed') que sí la mire. Mientras no
  // exista, el cambio deja rastro —se guardan steamAppId y
  // steamAppIdCheckedAt, y las etiquetas y reseñas se piden ya con el appid
  // corregido— pero ningún AVISO: solo un console.log del main, y el parte
  // que ve el usuario no lo menciona.
  // 'found' = no lo tenía y acaba de aparecer, que es la noticia buena.
  steam: 'found' | 'had-it' | 'not-on-steam' | 'failed';
  // 'skipped' = sin appid no hay a quién preguntar.
  steamSpy: 'updated' | 'no-data' | 'skipped' | 'failed';
  // 'nothing' = ni Steam ni RetroAchievements tienen nada que decir de este
  // juego (ver queueAchievementsRefreshForGame).
  achievements: 'queued' | 'nothing' | 'failed';
};

// El tráiler de un juego. `videoId` es un id de YouTube: IGDB no aloja vídeo,
// solo apunta — y por eso esto acaba en un iframe y no en un <video>.
//
// Se guarda UNO y no la lista entera (ver pickTrailer en igdb/api.ts): en la
// ficha solo cabe uno, y una lista de "Dev Diary #4" no le sirve a nadie.
export type GameTrailer = { videoId: string; name: string | null };

export type IgdbGameDetail = GameRatings & {
  igdbId: number;
  // Appid de Steam tal cual viene ATADO a este juego en la misma respuesta
  // (external_games) — gratis, sin petición extra. Puede no ser el appid con
  // el que se piden los logros: cuando el juego tiene un `parentIgdbId`,
  // manda el del juego base (ver resolveAchievementsSteamAppId en api.ts).
  // Por eso se llama "direct" y no "steamAppId" a secas: quien quiera EL
  // appid de los logros tiene que resolverlo, no leer este campo.
  directSteamAppId: number | null;
  // El juego BASE del que este cuelga, si IGDB lo declara — la pista para
  // resolver el appid de los logros. null si este es el juego base.
  parentIgdbId: number | null;
  title: string;
  coverUrl: string | null; // cover_big, para detalle/biblioteca
  releaseYear: number | null;
  // La fecha completa con su precisión (§7bis) — null cuando IGDB solo tiene
  // un TBD o un formato que no sabemos leer: ahí manda el releaseYear de
  // siempre y RELEASED sigue pintando el año a secas.
  release: { date: Date; precision: ReleaseDatePrecision } | null;
  // Las sagas de IGDB a las que pertenece, con nombre. null = ninguna.
  igdbCollections: { id: number; name: string }[] | null;
  platforms: string[];
  genres: string[];
  summary: string | null;
  developer: string | null;
  publisher: string | null;
  covers: string[];
  heroes: string[];
  screenshots: string[];
  // null = IGDB no tiene ningún vídeo de este juego.
  trailer: GameTrailer | null;
};
