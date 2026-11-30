[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §23. Catálogo, imágenes y logros (`INT`)

### §23.1 Análisis

#### Qué es para la persona

- **Lo que se ve al añadir un juego:** se busca en el catálogo (IGDB) y llega con portada, banner, sinopsis, notas, fecha, saga y el tiempo que se tarda en acabar (HowLongToBeat).
- **Las portadas** se pueden cambiar por otras de IGDB o de SteamGridDB, y todas se guardan en disco para verse sin red.
- **Los logros** llegan de Steam y de RetroAchievements, y también de los ficheros que dejan los emuladores de Steam.
- **El Plan** tiene un calendario de lanzamientos («Upcoming») y un radar semanal de secuelas de sagas propias («On the horizon»).
- **Las claves** de cada servicio se teclean en Settings › Integrations.

#### Claves (`src/main/config/credentials.ts`)

VERIFICADO:

- **Dónde viven:** se guardan en `credentials.json`, en la carpeta de datos de Afterplay. Cada valor va cifrado con DPAPI, que es por usuario de Windows y por máquina (`:57-72`). Si el cifrado no está disponible, van en claro.
- **Al pulsar «Save keys»** (`:207-220`, `src/main/ipc/settings.ts:47-50`):
  - se recortan espacios;
  - un campo vacío **borra** la clave;
  - se aplica al momento: se tiran el token de Twitch, el cliente de SteamGridDB y el de almacenamiento (`src/main/config/credentialsInvalidate.ts`);
  - el cambio se sube al hub si el PC está emparejado.
- **No hay prueba de conexión ni validación de formato** para ningún servicio. Una clave mala se descubre al usarla, a veces en silencio.
- **Ninguna pasada se lanza al guardar.** Tras teclear la clave de Steam hay que pulsar «Sync now» o reiniciar.
- **Al arrancar** (`:507-530`):
  - si `credentials.json` existe pero está roto, arranca sin claves y **no** importa ningún `.env` (cicatriz del 3-ago-2026, `:251-257`);
  - si en la carpeta de datos hay un `afterplay-keys.json`, lo importa **en cada arranque**, fusionando, y lo borra (`:418-449`).
- **Exportar e importar:**
  - «Export keys» escribe `afterplay-keys.json` **en claro**.
  - «Import from file» fusiona; acepta ese JSON, un JSON plano o un `.env`.
- **Lo que ve la interfaz:** recibe todas las claves descifradas, y «Show values» las enseña (`src/main/ipc/settings.ts:163`).

**Regla de la prueba.**
- Para probar validaciones se usan **claves inventadas**.
- Los casos que borran o cambian una clave real destruyen la del dueño. Se agrupan al final de la tanda y después se vuelve al último punto de control con claves (§4.6).
- Las claves reales no se exportan para restaurarlas.

#### Servicios

| Servicio | Para qué | Clave | Tiempo máximo y reintentos | Fichero |
| --- | --- | --- | --- | --- |
| IGDB (con token de Twitch) | Búsqueda, detalle, sagas, appid de Steam, radar, Upcoming, Wikipedia de las curiosidades | «Twitch client ID» + «Twitch client secret» | 10 s; el token se renueva 5 min antes de caducar; ante un 401, un reintento; **sin manejo de 429 ni limitador** | `src/main/igdb/auth.ts`, `client.ts`, `api.ts` |
| SteamGridDB | Portadas, banners y logos candidatos; id de SGDB | «API key» | 10 s propios (el paquete no tiene) | `src/main/sgdb/api.ts:107-130` |
| HowLongToBeat | Tiempos main / main+extra / 100 % | ninguna (API no oficial) | 30 s; ante un 403, token nuevo y un reintento | `src/main/hltb/client.ts` |
| Tienda de Steam | Respaldo de búsqueda, reseñas, etiquetas, fichas de Upcoming | ninguna | 10-15 s; sin reintentos | `src/main/steam/store.ts`, `reviews.ts`, `tags.ts` |
| Steam Web API | Logros: catálogo, rareza y desbloqueos | «API key» + «SteamID64 (for your unlocks)» | 10 s; sin reintentos ni 429 | `src/main/steam/api.ts` |
| Steam Hunters | Descripciones de logros ocultos (último recurso) | ninguna | 6 s | `src/main/steam/hiddenDescriptions.ts` |
| RetroAchievements | Logros retro | «Username» + «Web API key» | 12 s; 4 intentos ante un 429 (Retry-After o 2/4/8 s) | `src/main/ra/api.ts` |
| CDN de imágenes | Descargar imágenes a disco | ninguna | 15 s × 3 intentos (400 y 800 ms); 6 a la vez | `src/main/images/cache.ts` |

#### Alta de un juego (`src/main/external/resolveGameEnrichment.ts`)

- **El detalle de IGDB es imprescindible**: sin él, el alta falla.
- **HowLongToBeat, SteamGridDB y el appid de Steam** van en paralelo y **su fallo no tumba el alta**.
- **Un juego que IGDB no tiene** se da de alta desde la tienda de Steam con `igdbId` vacío. El radar lo «adopta» el día que IGDB lo tenga.
- **Búsqueda:**
  - debounce de 300 ms en la interfaz;
  - consulta recortada a 150 caracteres;
  - dos consultas a la vez (relevancia y «contiene»);
  - 25 resultados como mucho (`src/main/igdb/api.ts:52-53,300-374`).
- **El detalle** se guarda 5 min en memoria.

#### Imágenes

- **Dónde:** carpetas `covers`, `heroes`, `screenshots` y `achievements` dentro de la carpeta de datos; el nombre de cada fichero es el SHA-256 de la URL.
- **Cómo se pintan:** con el esquema `afterplay-image://local/…`. Si la descarga falla, se usa la URL remota.
- **Errores:**
  - un 4xx definitivo (salvo 408, 425 y 429) veta esa URL hasta reiniciar o hasta «Redownload»;
  - las URLs viejas de comunidad de Steam se traducen a la nueva;
  - una URL acabada en `/` no se pide.
- **Settings › Library › «Images»:**
  - tamaño total y «{X} reclaimable»;
  - «Redownload» (borra y baja todo lo usado; progreso cada 25);
  - «Clean up» (**sin confirmación**; borra lo que nada referencia y todas las capturas).

#### Logros de Steam (PA-02)

- **Catálogo y rareza:** basta la key.
- **Tus desbloqueos:** hacen falta la key, el SteamID64 y el perfil con «detalles de juego» públicos (`src/main/steam/api.ts:15-18`).
- **La cola** (`src/main/steam/queue.ts`): de uno en uno, con 120 ms entre juegos; «Sync now», «Stop» y «Retry N».
- **Al cerrar una sesión:** refresco de ese juego, con aviso flotante.
- **Mientras se juega:** sondeo cada 30 s si hay key, SteamID y un juego en marcha (`livePoll.ts`).
- **Logros ocultos:**
  - se leen del esquema local de Steam en `appcache\stats\UserGameStatsSchema_<appid>.bin`, cuya ruta sale del registro;
  - y, como último recurso, de Steam Hunters.
- **Ficheros de emuladores de Steam** (GSE, Goldberg, CODEX…):
  - se leen en `%APPDATA%`, `%PUBLIC%\Documents` y `%ProgramData%`;
  - se vigilan con un rebote de 900 ms, **solo las carpetas que existen al arrancar**.
  - Afterplay **escribe** `achievements.json` en una carpeta `steam_settings` que exista dentro de la instalación, y nunca pisa uno existente.
- **Aviso flotante:**
  - «Achievement unlocked», «100% complete», «Every achievement unlocked», «Only X.X% of players have this» y «N achievements unlocked»;
  - 4,2 s uno suelto y 5,2 s un resumen;
  - la celebración del 100 % a los 1,5 s.

#### RetroAchievements (PA-05)

- **Emparejado:** los juegos se emparejan por título (similitud ≥ 0,8) con consolas de un mapa propio.
- **Pasada de arranque:** detrás de la de Steam, con 1,2 s entre juegos.
- **Sondeo:** cada 30 s mientras haya un emulador en marcha (mira 10 min atrás).
- **Credenciales en la URL:** la key y el usuario viajan en la URL (`src/main/ra/api.ts:44-46`).

#### Upcoming (`src/main/upcoming/`)

- **De dónde sale el calendario:** una pasada de fondo pide a IGDB y a la tienda pública de Steam y guarda `upcoming.json` en la carpeta de datos. **Abrir la pestaña nunca sale a la red.**
- **Cuándo corre:**
  - **3 min después de arrancar** y en el tic horario, si la última carga buena tiene más de **20 h** y el último intento más de **6 h**;
  - o con «Refresh», que no mira esas horas.
- **El orden de deseados de Steam** (el global, no el de nadie): 25 páginas, cada **72 h**.
- **Ritmo:** 350 ms entre llamadas y 1,5 s entre páginas del buscador.
- **Si una fuente falla**, se conserva lo último bueno y sale un aviso:
  - «Couldn't reach IGDB. Showing what loaded last time.»
  - «The Steam store is limiting requests. …»
  - «Couldn't reach the Steam store. …»
  - «Couldn't reach IGDB or the Steam store. …»
  - «Couldn't save the calendar on this PC.»
  - «Upcoming could not refresh. It will try again later.»
  - (`src/main/upcoming/pass.ts:80-89,311,326`)

#### Radar de secuelas (`src/main/radar/pass.ts`)

- **Corre solo**, una vez por semana (`radarLastRunAt` en `config.json`), sin botón.
- **Fase 1:**
  - adopta en IGDB los juegos solo-Steam;
  - rellena ids de SGDB;
  - refresca la pertenencia a sagas.
- **Fase 2:** busca anuncios.
- **Después:** lanza el **refresco externo completo** de la biblioteca (reseñas y etiquetas de Steam juego a juego, a 500 ms), que se ve en Settings › Library › «External data».
- **La primera pasada de la vida** siembra **en silencio**, sin aviso.
- **Para forzarlo:** con la app cerrada, `radarLastRunAt` a `1` (nunca a `0`).

#### Pasadas de fondo que en los tests automáticos están apagadas

En modo E2E se salta todo (`src/main/bootstrap/backgroundJobs.ts:47-50`). **En la máquina correrán por primera vez:**

1. el primer ciclo de sync, con tope de 10 s;
2. el backfill de appid de Steam (IGDB);
3. los recaps automáticos (§22);
4. el radar semanal y su refresco externo;
5. la pasada de logros de Steam;
6. la de RetroAchievements;
7. el barrido y la vigilancia de emuladores;
8. los sondeos en vivo de Steam y RA;
9. Upcoming a los 3 min;
10. el reindexado de partidas.

Cada hora se repiten los recaps, el radar, Upcoming, el reindexado y la copia local.

#### Qué datos del dueño aparecen aquí

- **Settings › Integrations:** todas las claves (en claro con «Show values»).
- **Logros y perfiles** (solo si se aceptan PA-02 y PA-05): SteamID64, desbloqueos con fecha, usuario de RA. **Esas capturas no salen de la carpeta de salida** (§7.9).
- **Fichero exportado:** `afterplay-keys.json` va en claro.
- **Consola:** con la salida redirigida, puede llevar las claves de Steam y RA dentro de los errores de red (`src/main/steam/api.ts:207`, `src/main/ra/backfill.ts:194,360,446`). Esa salida **no se adjunta** a hallazgos sin taparla.
- **Lo que no es del dueño:** el catálogo, Upcoming y el radar son públicos. Las búsquedas de catálogo de la prueba van con títulos inventados o tipos de juego.

### §23.2 Riesgos

1. **Claves que fallan en silencio.**
   - Una key de Steam inválida parece «sin logros» y hace que cada arranque vuelva a encolar todos los juegos con appid.
   - Ninguna clave se prueba al guardar.
2. **Las pasadas de fondo, nunca ejecutadas fuera del PC del dueño.** Radar, Upcoming, backfills y sondeos coinciden contra IGDB sin limitador (4 peticiones/s).
3. **HowLongToBeat**: API no oficial, ya rotó una vez; sus errores llegan crudos al botón de la ficha.
4. **Claves que salen de su sitio:** a la interfaz, a los registros y al fichero de exportación en claro; por el hub, a otros PCs.
5. **Imágenes sin tope de tamaño ni comprobación de tipo**; caché vetada hasta reiniciar.
6. **Avisos flotantes de logros al dar de alta un juego ya jugado** (notify por defecto).
7. **Upcoming:** el buscador de Steam corta con un 429 tras unas 30 páginas; la región está fija en España.

### §23.3 Casos

#### §23.3.1 Claves

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INT-01` | 1 | M | 20 | Primer arranque sin claves. Recorro Games, «Add game», Plan › Upcoming y Settings › Integrations. | La app funciona sin claves. «Add game» dice que faltan las de IGDB; Upcoming dice «Upcoming needs your IGDB keys to load releases.»; cada servicio sale «Not set» | Pantalla |
| `INT-02` | 1 | A | 30·P0 | Tras la visita del dueño, con la app cerrada, miro `credentials.json`. | `"encrypted": true` y ningún valor legible; existe solo en la carpeta de datos de Afterplay | Disco (sin copiar el fichero fuera) |
| `INT-03` | 1 | M | 30·P0 | Integrations: en SteamGridDB pongo una clave inventada con un espacio delante y otro detrás. «Save keys». Vuelvo a entrar. | «Saved — applied immediately, no restart needed.»; el campo guarda la clave sin espacios | Pantalla («Show values») |
| `INT-04` | 1 | M | 30·P0 | Cambio la «Twitch client secret» por una inventada. «Save keys». Sin reiniciar, busco en «Add game». | La búsqueda falla al momento: el token viejo se tiró (`credentialsInvalidate.ts`). Apunto el texto que sale. SOSPECHA (S-IGDB-2): llega sin traducir (mensaje de axios). Lo correcto es «Couldn't reach IGDB, check your keys» o similar en inglés | Pantalla |
| `INT-05` | 1 | M | 30·P0 | Vacío el campo de SteamGridDB y «Save keys». | La tarjeta pasa a «Not set»; en el CoverPicker solo salen candidatas de IGDB | Pantalla |
| `INT-06` | 2 | M | 30·P0 | Pulso «Show values». Hago captura. | Todas las claves visibles. La captura se **descarta** (§2.2). Se apunta como roce si no hay aviso de que se verán en claro | Pantalla |
| `INT-07` | 2 | A | 30·P0 | Con la app abierta en Integrations, miro con las herramientas de desarrollo si la ventana tiene las claves en memoria aunque «Show values» esté apagado. | SOSPECHA (S-CRED-1): el renderer recibe todos los secretos descifrados (`src/main/ipc/settings.ts:163`). Lo correcto es que solo reciba si cada clave está puesta | Herramientas de desarrollo (modo intermedio §4.4) |
| `INT-08` | 2 | M | 30·P0 | «Export keys» a `C:\Prueba\` (solo con claves **inventadas** en todos los campos, en un punto de control desechable). | «Saved to C:\Prueba\afterplay-keys.json»; el fichero está **en claro** y trae también las de Turso si las hay. Lo exportado de nuevo lo pisa | Disco |
| `INT-09` | 2 | M | 30·P0 | «Export keys» con todas las claves vacías. | «There are no keys to export yet — add some above first.» | Pantalla |
| `INT-10` | 1 | M | 30·P0 | «Import from file» con un `afterplay-keys.json` inventado que solo trae `STEAMGRIDDB_API_KEY`. | «Imported 1 key(s) — applied immediately.»; las demás claves siguen como estaban (fusiona) | Pantalla |
| `INT-11` | 2 | M | 30·P0 | Importo un `.env` inventado con `STEAM_API_KEY=…`. | Se importa | Pantalla |
| `INT-12` | 2 | M | 30·P0 | Importo un JSON cualquiera sin claves de Afterplay, un fichero binario y un fichero bloqueado por otro proceso. | «That file doesn't have any Afterplay keys in it.», «That file isn't a keys file — expected the JSON that Export writes.» y «Couldn't read that file.» | Pantalla |
| `INT-13` | 1 | A | 30·P0 | App cerrada. Dejo un `afterplay-keys.json` inventado en la carpeta de datos. Arranco. | Aviso «Imported {N} API key(s)» de 10 s; el fichero **desaparece** de la carpeta de datos | Pantalla; disco |
| `INT-14` | 2 | A | 30·P0 | Igual, con el fichero en solo lectura. Arranco dos veces, cambiando una clave en Ajustes entre medias. | SOSPECHA (S-CRED-3): no se puede borrar y se reimporta en cada arranque, deshaciendo el cambio de Ajustes. Lo correcto es avisar y no reimportar | Pantalla; disco |
| `INT-15` | 2 | A | 30·P0 | App cerrada. Dejo un `afterplay-keys.json` con JSON roto. Arranco. | «Couldn't import the keys file» con el motivo; el fichero se queda | Pantalla; disco |
| `INT-16` | 1 | A | 30·P0 | App cerrada. Trunco `credentials.json` a la mitad. Pongo un `.env` inventado en la carpeta de datos. Arranco. | Arranca sin claves (todo «Not set») y **no** importa el `.env`. CICATRIZ del 3-ago-2026 (`credentials.ts:507-520`) | Pantalla; el `.env` sigue sin renombrar |
| `INT-17` | 2 | A | 20 | App sin `credentials.json`. Un `.env` inventado en la carpeta de datos. Arranco. | Lo importa y lo renombra a `.env.imported.bak` | Disco; pantalla |
| `INT-18` | 2 | A | 30·P0 | Creo un segundo usuario de Windows, copio `credentials.json` a su carpeta de datos de Afterplay y arranco la app con ese usuario. | Todas las claves «Not set», sin aviso (DPAPI). Se apunta como roce la falta de aviso | Pantalla |
| `INT-19` | 2 | M | 30·P0 | Leo las tarjetas «What each key unlocks» y Anthropic. | SOSPECHA (S-CRED-2): Anthropic dice «Game trivia · optional» / «Game trivia and monthly stories». Lo correcto es nombrar también Talk, Ask your library y Player DNA, que gastan con esa clave | Pantalla |
| `INT-20` | 2 | M | 30·P0 | Guardo la clave de Steam (inventada) y miro Settings › Achievements & stories. | SOSPECHA (S-CRED-4): no arranca ninguna pasada sola; hay que pulsar «Sync now». Se apunta como roce | Pantalla |
| `INT-21` | 3 | M | 30·P0 | Clave inventada de 5.000 caracteres en «API key» de SteamGridDB. «Save keys». | Se guarda o se rechaza con un mensaje; la app no se rompe. El hub (si lo hubiera) no la aceptaría (tope de 4096) | Pantalla |
| `INT-22` | 2 | M | 30·P0 | BLOQ por entorno hasta PA-03: con un hub de pruebas, cambio una clave inventada en el PC A y miro el PC B. | La clave cambia en B. Una clave mala tecleada en A también llega a B | Ajustes de los dos PCs |

#### §23.3.2 IGDB: buscar y añadir

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INT-23` | 1 | M | 30·P0 | «Add game», escribo despacio tres letras del nombre de un juego conocido del catálogo. | A los 300 ms de la última tecla salen resultados; un nombre a medio escribir encuentra el juego (cicatriz de `igdb/api.ts:302-308`) | Pantalla |
| `INT-24` | 1 | M | 30·P0 | Busco un juego principal muy conocido con muchas ediciones. | El juego principal sale entre los primeros; no lo tapan las ediciones (cicatriz `api.ts:333-338`) | Pantalla |
| `INT-25` | 2 | M | 30·P0 | Pego 13 KB de texto (un registro de error) en la búsqueda. | No falla: busca con los primeros 150 caracteres (`api.ts:292-297`) | Pantalla |
| `INT-26` | 2 | M | 30·P0 | Busco con comillas, barra invertida y emoji: `"a\b 🎮`. | Sin error; resultados o «nada» | Pantalla |
| `INT-27` | 1 | M | 30·P0 | Elijo un resultado y pulso «Add» a la biblioteca. | El juego aparece con portada, banner, sinopsis, fecha, notas y tiempos HLTB; tarda menos de 10 s | Pantalla; `games`, `game_metadata` |
| `INT-28` | 1 | M | 30·P0 + HLTB caído | Bloqueo `howlongtobeat.com`. Añado un juego. | El alta sale bien, sin tiempos | Pantalla; `game_metadata` |
| `INT-29` | 1 | M | 30·P0 + SGDB caído | Bloqueo SteamGridDB. Añado un juego. | El alta sale bien; sin id de SGDB | Pantalla; `game_metadata` |
| `INT-30` | 1 | M | 30·P0 + sin red | Sin red, busco en «Add game». | Mensaje de error comprensible y la app sigue. Se apunta el texto y si hay reintentos visibles (React Query reintenta 3 veces) | Pantalla; cronómetro |
| `INT-31` | 2 | M | 30·P0 + IGDB colgado | `api.igdb.com` a una IP que no responde. Busco. | Error a los 10 s por petición (más reintentos de la interfaz); se apunta el total | Cronómetro |
| `INT-32` | 2 | M | 30·P0 | Busco el título de un juego que existe en la tienda de Steam y no en IGDB (uno recién anunciado). | Sale el respaldo de la tienda de Steam; al añadirlo, el juego nace sin id de IGDB, con portada de Steam y plataforma PC | Pantalla; `games.igdbId` vacío |
| `INT-33` | 2 | M | 30·P0 + tienda caída | Igual que `INT-32`, con `store.steampowered.com` bloqueado al pulsar «Add». | Error «No se pudo consultar la tienda de Steam…». SOSPECHA: está en español. Lo correcto es un texto en inglés | Pantalla |
| `INT-34` | 2 | M | 40·P1 | Abro la ficha de un juego de una saga. | Sección de la saga con sus juegos; sin red, la sección no se pinta y nada más se rompe | Pantalla |
| `INT-35` | 2 | M | 40·P1 | Edito el appid de Steam de un juego: «Edit Steam App ID», escribo `abc`, luego `0`, luego un número válido; «Save App ID». | Solo acepta números válidos; al guardar se refresca ese juego | Pantalla; `games` |

#### §23.3.3 SteamGridDB y portadas

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INT-36` | 1 | M | 40·P1 | En la ficha de un juego, «Change cover». | Salen candidatas de IGDB y de SteamGridDB; al elegir una, cambia en Games y en Home | Pantalla |
| `INT-37` | 2 | M | 40·P1 sin clave SGDB | Igual sin clave de SteamGridDB. | SOSPECHA (S-SGDB-1): para un juego sin id de SGDB, la petición de imágenes podría fallar entera (`src/main/sgdb/api.ts:257`). Lo correcto es ver las de IGDB sin error | Pantalla |
| `INT-38` | 2 | M | 40·P1 | Clave de SteamGridDB inventada; «Change cover» en un juego con id de SGDB. | Solo candidatas de IGDB; sin error en la ventana | Pantalla |
| `INT-39` | 2 | A | 40·P1 | Con la salida redirigida (§5.8), repito `INT-38` y busco la clave en la salida. | La línea es `[sgdb] fallo pidiendo imagenes… HTTP 401 …` **sin** la clave (cicatriz `sgdb/errors.ts:1-13`) | Salida de consola |
| `INT-40` | 2 | M | 40·P1 + SGDB colgado | SteamGridDB hacia una IP que no responde; «Change cover». | Las candidatas de SGDB fallan a los 10 s; las de IGDB salen antes | Cronómetro |
| `INT-41` | 3 | M | 40·P1 | Un juego de consola sin appid; «Change cover». | Busca por nombre y año; salen candidatas del juego correcto, no de un mod o DLC | Pantalla |

#### §23.3.4 Caché de imágenes

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INT-42` | 1 | M | 40·P1 | Con red, abro Games. Después corto la red y reinicio la app. | Todas las portadas se ven sin red | Pantalla; carpeta `covers` |
| `INT-43` | 2 | A | 50·P2 | Abro Games con 420 juegos por primera vez (caché vacía) y cuento las conexiones simultáneas al CDN. | Como mucho 6 descargas a la vez; la ventana no se congela | Conexiones; pantalla |
| `INT-44` | 2 | A | 40·P1 | Con la app cerrada, trunco un fichero de `covers`. Abro la app. | La portada sale rota hasta «Redownload»; tras pulsarlo, bien | Pantalla |
| `INT-45` | 2 | M | 40·P1 | Settings › Library › «Images»: «Redownload». | Progreso «{done} / {total}» que avanza de 25 en 25; al acabar, las imágenes se ven | Pantalla |
| `INT-46` | 2 | M | 40·P1 | Doble clic en «Redownload». | Una sola pasada | Pantalla; salida `[images] redescarga` |
| `INT-47` | 2 | M | 40·P1 | Cambio dos portadas y pulso «Clean up». | Sin confirmación (se apunta como roce); «Freed {X}» 5 s; las portadas viejas desaparecen del disco; las en uso, no | Pantalla; carpetas |
| `INT-48` | 2 | M | 40·P1 + sin red | «Redownload» sin red. | Termina con fallidas; la tarjeta deja de estar ocupada; las imágenes de antes se pierden (se borraron). Se apunta como roce si no avisa | Pantalla |
| `INT-49` | 2 | M | 40·P1 | Con la app abierta, se bloquea el CDN de IGDB unos minutos y se desbloquea; abro juegos nuevos. | Tras desbloquear, las imágenes vuelven a cargar sin reiniciar (un fallo de red no veta la URL) | Pantalla |
| `INT-50` | 2 | M | 40·P1 | Si el CoverPicker admite una URL propia: pego la URL de un fichero de 200 MB y luego la de una página HTML. (Texto del campo por confirmar) | SOSPECHA (S-IMG-1): se baja entero a memoria y se guarda como imagen (`src/main/images/cache.ts:263-267`). Lo correcto es un tope de tamaño y comprobar el tipo | Procesos; carpeta `covers` |
| `INT-51` | 3 | A | 40·P1 | Con las herramientas de desarrollo, pido `afterplay-image://local/` con la ruta de un fichero cualquiera del disco. | SOSPECHA (S-IMG-2): lo sirve aunque no esté en la caché (`src/main/images/protocol.ts:65-73`). Lo correcto es servir solo las carpetas de imágenes | Herramientas de desarrollo |

#### §23.3.5 HowLongToBeat y refresco externo

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INT-52` | 1 | M | 40·P1 | En la ficha de un juego, el botón de volver a pedir los tiempos a HowLongToBeat: «Refresh times» junto a las duraciones, o «Refresh everything for this game» en la barra de acciones. | Los tiempos se actualizan con un valor que coincide con la web de HLTB, redondeado en horas | Pantalla; `game_metadata` |
| `INT-53` | 1 | M | 40·P1 + HLTB caído | Igual, con `howlongtobeat.com` bloqueado. | SOSPECHA (S-HLTB-1): el error llega crudo (`src/main/ipc/hltb.ts:101`). Lo correcto es un mensaje claro y los tiempos de antes intactos | Pantalla; base |
| `INT-54` | 2 | M | 40·P1 | Refresco HLTB de un juego muy corto (menos de 30 min según HLTB). | Sale «1h», nunca 0 (cicatriz `hltb/client.ts:62-75`) | Pantalla |
| `INT-55` | 2 | M | 40·P1 | Refresco HLTB de un juego que HLTB tiene sin tiempos enviados. | No dice que encontró tiempos; la ficha queda igual (cicatriz `hltb/api.ts:234-240`) | Pantalla |
| `INT-56` | 2 | M | 40·P1 | Settings › Library › «External data»: «Refresh all». | Fases «Fetching IGDB», «Fetching tags», «Fetching HowLongToBeat», «Saving»; al acabar, «Done — everything is up to date.» o el resumen; las barras «{have} of {total}» suben | Pantalla |
| `INT-57` | 2 | M | 40·P1 | Durante `INT-56`, salgo de Ajustes y vuelvo. | El progreso sigue donde iba | Pantalla |
| `INT-58` | 2 | M | 40·P1 + sin red | «Refresh all» sin red. | «Couldn't refresh: {msg}»; nada se borra | Pantalla |
| `INT-59` | 2 | M | 40·P1 | Plan › «Refresh data» y, a la vez, «Refresh all» en Ajustes. | El segundo no arranca otra pasada; no hay cifras duplicadas | Pantalla |

#### §23.3.6 Logros de Steam (pendiente de PA-02)

Todos dependen de PA-02. Sin la cuenta del dueño, los casos con catálogo (sin SteamID) pueden hacerse con una key de Steam de prueba si el dueño la da; los de desbloqueos necesitan su SteamID y **sus capturas no salen de la carpeta de salida**.

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INT-60` | 1 | M | 40·P1 | PA-02. Con key y sin SteamID, Settings › Achievements & stories › «Sync now». | «Syncing N of M · …»; al acabar, cifras «games synced of N»; el texto añade «Add your SteamID64 to read which ones you've unlocked.» | Pantalla; `achievement_catalogs` |
| `INT-61` | 1 | M | 40·P1 | PA-02. Con key y SteamID del dueño, perfil público. «Sync now». | Los desbloqueos del dueño aparecen con sus fechas en la ficha de un juego suyo; «X of Y achievements unlocked…» | Pantalla; `achievement_unlocks` |
| `INT-62` | 1 | M | 40·P1 | PA-02. Key inventada con la forma correcta. «Sync now». | SOSPECHA (S-STEAM-2): no hay error ni «games failed»; parece que no hay logros. Lo correcto es avisar de que la key no vale | Pantalla |
| `INT-63` | 1 | A | 40·P1 | PA-02. Tras `INT-62`, reinicio dos veces con la salida redirigida. | SOSPECHA (S-STEAM-2): cada arranque vuelve a encolar todos los juegos con appid. Se cuentan las peticiones a `api.steampowered.com` por arranque | Salida de consola; conexiones |
| `INT-64` | 2 | M | 40·P1 | PA-02. SteamID mal escrito (un dígito cambiado). | Desbloqueos a 0 en silencio. Se apunta como roce | Pantalla |
| `INT-65` | 2 | M | 40·P1 | PA-02. El dueño pone su perfil en privado. «Sync now». | Sin desbloqueos nuevos y sin mensaje. Se apunta como roce. El dueño revierte | Pantalla |
| `INT-66` | 1 | M | 40·P1 + Steam caído | PA-02. `api.steampowered.com` bloqueado. «Sync now». | «{N} games failed to sync — retry just those…» y «Retry {N}». Con red, «Retry» los recupera | Pantalla |
| `INT-67` | 2 | M | 40·P1 | PA-02. «Sync now» y, a mitad, «Stop». | Para después del juego en curso | Pantalla |
| `INT-68` | 2 | M | 40·P1 | PA-02. Borro la key y pulso «Retry {N}». | Los fallidos no se pierden (cicatriz `queue.ts:146-153`) | Pantalla |
| `INT-69` | 1 | M | 40·P1 | PA-02. Doy de alta un juego de la cuenta del dueño ya jugado y con muchos logros. | SOSPECHA (S-STEAM-1): podrían salir decenas de avisos flotantes de logros viejos. Lo correcto es ninguno en un alta | Pantalla (canal C) |
| `INT-70` | 1 | M | 40·P1 | PA-02. Vinculo el `.exe` de Lantern Hollow a un juego de la cuenta del dueño con logros (appid fijado a mano). Lanzo el juego falso. Durante la sesión, el dueño desbloquea un logro real en otro PC, o se usa un juego de su cuenta. | En 30 s como mucho sale el aviso «Achievement unlocked» sobre la ventana | Pantalla (canal C) |
| `INT-71` | 2 | M | 40·P1 | PA-02. Con Mothlight (`fullscreen=1`) en marcha, se repite `INT-70`. | El aviso sale encima de la ventana sin bordes; se apunta si suena | Pantalla |
| `INT-72` | 2 | A | 40·P1 | PA-02. Con Steam instalado en la máquina y el juego lanzado una vez, «Sync now» de un juego con logros ocultos; luego renombro su `UserGameStatsSchema_<appid>.bin` y repito. | Con el fichero, los ocultos tienen descripción; sin él, la toman de Steam Hunters o quedan sin descripción | Pantalla |
| `INT-73` | 2 | A | 40·P1 | PA-02. Steam instalado en `G:` en vez de `C:`. | SOSPECHA (S-STEAM-4): el registro de 64 bits podría no casar. Lo correcto es encontrarlo | Pantalla |
| `INT-74` | 2 | M | 40·P1 + Steam Hunters caído | PA-02. Bloqueo `steamhunters.com`, abro la ficha de logros, lo desbloqueo y vuelvo a abrir. | SOSPECHA (S-STEAM-5): siguen sin descripción hasta reiniciar | Pantalla |
| `INT-75` | 2 | M | 40·P1 | PA-02. Juego con appid y logros. Creo `%APPDATA%\GSE Saves\<appid>\achievements.json` con un logro conseguido y `earned_time` de ayer (la carpeta base existe desde antes de arrancar). | En 1 s sale el aviso; el logro aparece con la fecha de ayer | Pantalla; `achievement_unlocks` |
| `INT-76` | 2 | M | 40·P1 | PA-02. Igual que `INT-75`, pero la carpeta `GSE Saves` se crea con la app ya abierta. | SOSPECHA (S-STEAM-6): no se ve hasta reiniciar. Lo correcto es verlo en vivo | Pantalla |
| `INT-77` | 2 | M | 40·P1 | PA-02. Completo en ese fichero todos los logros del juego. | A los 1,5 s, una sola tarjeta dorada «100% complete» (cicatriz `complete.ts:19-38`) | Pantalla |
| `INT-78` | 2 | M | 40·P1 | PA-02. Escribo 25 logros de golpe. | Un resumen «N achievements unlocked», no 25 tarjetas | Pantalla |
| `INT-79` | 2 | A | 40·P1 | PA-02. Creo una carpeta vacía `steam_settings` dentro de la carpeta de instalación de Lantern Hollow (appid fijado). «Sync now». | Aparece `achievements.json` dentro; si ya existía uno, no se toca | Disco |
| `INT-80` | 3 | A | 40·P1 | PA-02. JSON roto en `GSE Saves\<appid>\achievements.json`. | Un aviso en la salida; los demás ficheros se siguen leyendo | Salida de consola |
| `INT-81` | 2 | A | 40·P1 | PA-02. Con la salida redirigida, provoco un fallo de Steam (`INT-66`) y busco la key en la salida. | SOSPECHA (S-STEAM-9): la key aparece en el error volcado. Lo correcto es que no aparezca | Salida de consola (no se adjunta) |
| `INT-82` | 3 | M | 40·P1 | PA-02. Con un aviso flotante en pantalla, «Quit» desde la bandeja. | La app sale y la ventana del aviso no vuelve a aparecer | Pantalla; procesos |

#### §23.3.7 RetroAchievements (pendiente de PA-05)

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INT-83` | 1 | M | 40·P1 | PA-05. Usuario y key del dueño. Reinicio. | Aparece `ra-state.json` en la carpeta de datos; los juegos con plataforma retro se emparejan; «RetroAchievements: …» en Ajustes | Pantalla; disco |
| `INT-84` | 2 | M | 40·P1 | PA-05. Key inventada. «Sync now» y el refresco de la ficha. | Sin mensaje en la interfaz; el refresco de la ficha no hace nada. Se apunta como roce | Pantalla |
| `INT-85` | 1 | M | 40·P1 | PA-05. Con EmuFalso vigilado en marcha y un juego emparejado, el dueño desbloquea un logro retro. | En 30 s como mucho, aviso y logro con la fecha correcta en hora de Madrid (`src/main/ra/api.ts:62-68` asume UTC) | Pantalla; `achievement_unlocks` |
| `INT-86` | 2 | A | 40·P1 | PA-05. Borro `ra-state.json` y reinicio. | Se vuelve a crear y no duplica nada | Disco; base |
| `INT-87` | 2 | A | 40·P1 | PA-05. Con la salida redirigida y la key inventada, busco la key y el usuario en la salida. | SOSPECHA: aparecen en la URL del error. Lo correcto es taparlos | Salida (no se adjunta) |

#### §23.3.8 Upcoming

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INT-88` | 1 | A | 30·P0 | Primer arranque con claves de IGDB. Abro Plan › Upcoming antes de los 3 min. | «No releases loaded yet» con «Load releases»; a los 3 min de arrancar, sin tocar nada, empieza la pasada y aparece `upcoming.json` | Pantalla; disco |
| `INT-89` | 1 | M | 30·P0 | Tras `INT-88`, espero a que acabe. | El calendario se llena; «Refresh · loaded <hace…>»; «These weeks» con días y portadas | Pantalla |
| `INT-90` | 2 | M | 40·P1 + sin red | Sin red, abro Upcoming. | Se ve lo último bueno, sin salir a la red | Pantalla; conexiones |
| `INT-91` | 2 | M | 40·P1 + IGDB caído | Bloqueo `api.igdb.com`; «Refresh». | «The last refresh failed: Couldn't reach IGDB. Showing what loaded last time.» y lo de antes sigue | Pantalla |
| `INT-92` | 2 | M | 40·P1 + buscador de Steam caído | Bloqueo solo `store.steampowered.com`; «Refresh». | «…The Steam store is limiting requests. Wishlist ranks may be out of date until the next load.» | Pantalla |
| `INT-93` | 2 | M | 40·P1 + API de Steam caída | Bloqueo solo `api.steampowered.com`; «Refresh». | «Couldn't reach the Steam store. Steam dates, tags and wishlist ranks may be out of date.» | Pantalla |
| `INT-94` | 2 | A | 40·P1 | Pongo la carpeta de datos en solo lectura para `upcoming.json` (ACL de denegar escritura sobre ese fichero); «Refresh». | «Couldn't save the calendar on this PC.» | Pantalla |
| `INT-95` | 2 | A | 40·P1 | App cerrada; corrompo `upcoming.json`. Arranco y abro Upcoming. | «No releases loaded yet», sin error; la siguiente pasada lo rehace | Pantalla; disco |
| `INT-96` | 2 | M | 40·P1 | Pulso «Refresh» cinco veces seguidas, cada vez nada más acabar la anterior. | SOSPECHA (S-UP-3): cada una hace la pasada completa sin mirar las 20 h. Se apunta si sale «limiting requests». Lo correcto es no martillear | Pantalla; conexiones |
| `INT-97` | 2 | A | 40·P1 | Reloj +21 h con la app en la bandeja (viaje corto, con red). Espero al tic. | La pasada corre sola una vez; con un fallo, no vuelve a intentarlo hasta 6 h después | Salida `[upcoming]`; `upcoming.json` |
| `INT-98` | 3 | M | 40·P1 | Miro el orden «#N wishlisted» de un juego y lo comparo con la tienda de Steam desde un navegador de España y otro de EE. UU. (si se puede). | SOSPECHA (S-UP-1): el orden es el de España siempre (`cc: 'es'`). Se apunta | Pantalla |
| `INT-99` | 2 | M | 40·P1 | Apago todas las plataformas menos una e intento apagar la última. | La última no se puede apagar («At least one platform stays on»); tras reiniciar, la elección sigue | Pantalla |
| `INT-100` | 2 | M | 40·P1 | «Add to Plan» en un lanzamiento del panel. | Aviso «<título> is on your Plan.»; el juego aparece en el Plan | Pantalla; `plan_entries` |

#### §23.3.9 Radar y pasadas de fondo

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INT-101` | 1 | A | 30·P0 | Primer arranque con claves: con la salida redirigida, apunto las líneas de las pasadas de fondo durante 10 min sin tocar nada. | Aparecen, en orden: el sync (o su ausencia), el backfill de appid, el radar (primera pasada, «en silencio»), los logros (sin key, nada), Upcoming a los 3 min. Ninguna da un error no atrapado | Salida de consola |
| `INT-102` | 1 | M | 40·P1 | Tras `INT-101`, miro Plan › «On the horizon». | Puede tener anuncios, pero **sin** aviso de radar (la primera pasada siembra en silencio) | Pantalla; `radar_games` |
| `INT-103` | 2 | A | 40·P1 | App cerrada. `radarLastRunAt` a `1` en `config.json`. Arranco. | El radar corre; si descubre algo nuevo, aviso de radar; después arranca solo el refresco externo, que se ve en «External data» | Pantalla; salida `[radar]` |
| `INT-104` | 2 | A | 40·P1 | Igual que `INT-103`, con `radarLastRunAt` a `0`. | Corre en silencio, sin aviso, aunque descubra cosas (`src/main/ipc/radar.ts:26-34`) | Pantalla |
| `INT-105` | 2 | A | 40·P1 | Igual que `INT-103`, con «Refresh data» del Plan lanzado justo antes del tic. | El radar no sella la semana y se reintenta en el tic siguiente; tras 3 intentos, sella igual (`radar/pass.ts:345-364`) | Salida `[radar]`; `config.json` |
| `INT-106` | 2 | A | 40·P1 + sin red | Radar forzado, sin red. | `[radar] la pasada semanal fallo (se reintentara)`; `radarLastRunAt` sin cambiar | Salida; `config.json` |
| `INT-107` | 2 | M | 40·P1 | Descarto un anuncio del radar con su botón «Not interested». Reinicio y fuerzo otra pasada. | El descartado no vuelve | Pantalla; `radar_games.dismissedAt` |
| `INT-108` | 2 | A | 40·P1 | Con un juego solo de Steam (`INT-32`) que IGDB ya tenga, fuerzo el radar. | El juego se adopta: pasa a tener id de IGDB y la ficha completa | `games.igdbId` |
| `INT-109` | 2 | A | 50·P2 | Arranco P2 con claves y mido 15 min de tráfico de fondo hacia IGDB y Steam. | Ninguna ráfaga de errores 429 en la salida; se apunta cuántas peticiones hubo. SOSPECHA (S-IGDB-1): sin limitador, las pasadas pueden coincidir | Salida; conexiones |
| `INT-110` | 2 | A | 40·P1 | App en la bandeja 3 h sin tocarla (reloj real). | Cada hora, el tic no lanza nada que no toque: ni radar (ya sellado), ni Upcoming (menos de 20 h) | Salida de consola |

### §23.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| S-CRED-1: el renderer recibe todas las claves descifradas | `src/main/ipc/settings.ts:163` | `INT-07`, `INT-06` |
| S-CRED-2: la tarjeta de Anthropic no dice todo lo que paga | `src/renderer/src/components/layout/CredentialsSection.tsx:139` | `INT-19` |
| S-CRED-3: `afterplay-keys.json` que no se puede borrar se reimporta en cada arranque | `src/main/config/credentials.ts:413-441` | `INT-14` |
| S-CRED-4: guardar una clave no lanza ninguna pasada | `src/main/ipc/settings.ts:47-50` | `INT-20` |
| Sincronización de claves sin validar entre PCs | `src/main/config/credentials.ts:227-249` | `INT-22` |
| S-IGDB-1: sin limitador ni manejo de 429 | `src/main/igdb/client.ts` | `INT-109` |
| S-IGDB-2: errores de IGDB sin traducir | `src/main/igdb/auth.ts:31`, `client.ts` | `INT-04`, `INT-30` |
| Error en español en el alta desde Steam | `src/main/external/resolveGameEnrichment.ts:96-101` | `INT-33` |
| S-SGDB-1: `sgdb:getImages` por título sin catch | `src/main/sgdb/api.ts:257` | `INT-37` |
| S-SGDB-2: el timeout no cancela la petición | `src/main/sgdb/api.ts:121-130` | `INT-40` |
| S-IMG-1: sin tope de tamaño ni comprobación de tipo | `src/main/images/cache.ts:263-267` | `INT-50` |
| S-IMG-2: el protocolo sirve cualquier fichero | `src/main/images/protocol.ts:65-73` | `INT-51` |
| S-IMG-3: los vetos crecen sin tope | `src/main/images/cache.ts:245` | `INT-110` (memoria del proceso en la bandeja) |
| S-HLTB-1: errores de HLTB crudos al botón | `src/main/ipc/hltb.ts:71-73,101` | `INT-53` |
| S-STEAM-1: avisos de logros en un alta | `src/main/ipc/games.ts:151,189,216` | `INT-69` |
| S-STEAM-2: key inválida silenciosa y re-encolado en cada arranque | `src/main/steam/api.ts:138-143` | `INT-62`, `INT-63` |
| S-STEAM-3: sin manejo de 429 | `src/main/steam/livePoll.ts:86-89` | `INT-66` (variante) |
| S-STEAM-4: el registro de Steam de 64 bits podría no casar | `src/main/steam/localSchema.ts:43` | `INT-73` |
| S-STEAM-5: un fallo de Steam Hunters dura hasta reiniciar | `src/main/steam/hiddenDescriptions.ts:56` | `INT-74` |
| S-STEAM-6: carpetas de emuladores creadas después no se vigilan | `src/main/steam/emu/watcher.ts:153` | `INT-76` |
| S-STEAM-7: con catálogo sin confirmar no se leen desbloqueos de emulador | `src/main/steam/syncAchievements.ts:136-138` | `INT-62` + `INT-75` con la key inventada |
| S-STEAM-8: `synced` aunque no se sepa nada | `src/main/steam/queue.ts:73-80` | `INT-62` |
| S-STEAM-9: keys en los registros de error | `src/main/steam/api.ts:207` | `INT-81` |
| S-STEAM-10: el primer aviso espera a bajar imágenes | `src/main/steam/notifications/overlay.ts:83-99` | `INT-70` (con la red lenta del CDN) |
| S-RA-1: Retry-After sin tope | `src/main/ra/api.ts:53-57` | BLOQ por entorno (no se puede forzar un 429 de RA sin abusar); se anota |
| S-RA: credenciales de RA en la URL y en los errores | `src/main/ra/api.ts:44-46` | `INT-87` |
| S-UP-1: región fija `es` | `src/main/upcoming/sources.ts:345` | `INT-98` |
| S-UP-2: sin la ventana de IGDB no se pide «próximamente» de Steam | `src/main/upcoming/pass.ts:178-180` | `INT-91` |
| S-UP-3: «Refresh» sin freno | `src/main/upcoming/service.ts:77-84` | `INT-96` |
| S-RADAR-1: refresco externo completo cada semana sin pedirlo | `src/main/radar/pass.ts:159-223` | `INT-103` |
