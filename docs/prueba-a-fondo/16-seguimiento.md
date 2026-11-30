[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §16. Seguimiento del juego (`SEG`)

### §16.1 Análisis

Para la persona, el seguimiento es que Afterplay note sola que está jugando y cuánto, sin pulsar nada. Es la razón de ser de la app: una sesión con minutos que no se jugaron, o una partida que no se apunta, es G1 (§7.5).

**Cómo funciona.** Lo hace un vigilante de procesos del proceso principal (`src/main/watcher/watcher.ts`, clase `ProcessWatcher`). No lanza nada: mira. VERIFICADO salvo donde se diga.

| Pieza | Regla | Valor | Fichero |
| --- | --- | --- | --- |
| Sondeo | Un ciclo cada 5 s; el primero, nada más arrancar la app. Si un ciclo tarda más, el siguiente se salta (no se solapan). | 5 s | `watcher.ts` (`POLL_INTERVAL_MS`, `start`, `poll`) |
| Qué se vigila | Juegos con instalación **en este PC** y ruta de `.exe`, que **no** estén en el Plan ni marcados como emulados; y todos los emuladores con ruta en este PC. Se relee en cada ciclo. | — | `src/main/db/v2/queries/sessions/watchTargets.ts` |
| Fase 1 | Lista de procesos (`ps-list`, que ejecuta `fastlist-0.3.0-x64.exe`). Candidatos: procesos cuyo nombre en minúsculas coincide con el nombre del `.exe` vigilado. | — | `watcher.ts` (`scan`) |
| Fase 2 | Por cada candidato, `find-process` lanza un `powershell.exe` con `Get-CimInstance win32_process` y lee su **línea de órdenes**. Si contiene la ruta completa configurada (todo en minúsculas), está en marcha. Si la línea se lee y no la contiene, se descarta. | — | `watcher.ts`; `node_modules/find-process/dist/cjs/find_process.js` |
| Fase 2b | Solo si la línea de órdenes no se pudo leer: se intenta abrir el `.exe` configurado en lectura y escritura; si Windows dice «ocupado» (`EBUSY`), está en marcha. Un «acceso denegado» cuenta como que no. | — | `watcher.ts` (`isExecutableBusy`) |
| Abrir | Proceso visto y sin sesión seguida: si ya hay una sesión propia abierta del juego (la abrió Play) se **adopta**; si no, se abre una (`startedBy='watcher'`). Antes de abrir la de un juego, un ciclo rápido de sync con tope (sin hub, instantáneo). El inicio es la **hora de detección**. | sync ≤ 3 s | `watcher.ts`; `queries/sessions/start.ts`; `src/main/sync/scheduler.ts` |
| Cerrar | Proceso seguido que ya no está: se cierra a la hora de detección, `closedBy='owner'`, aviso de sesión cerrada (§18) y copia de partidas a los 8 s. | ≤ 5 s tarde | `watcher.ts`; `src/main/saves/sessionHook.ts` |
| Latido | En cada ciclo, una fila local por sesión seguida (`local_session_beats.beatAt`). Cada 60 s como mucho, además, `sessions.lastSeenAt`. | 5 s / 60 s | `queries/sessions/heartbeat.ts` |
| Reconciliación | Primer ciclo tras arrancar: cada sesión propia abierta se adopta si su proceso corre; si no, se cierra en su último latido (o en su inicio si nunca latió: 0 s). | — | `watcher.ts` (`reconcileOpenSessions`) |
| Gracia | Desde el segundo ciclo: una sesión de un juego **vigilado** que no está en marcha ni seguida y tiene más de 120 s se cierra en su último latido (normalmente su inicio: 0 s), sin aviso. Las de juegos no vigilados no se tocan. | 120 s | `watcher.ts` (`UNSEEN_GRACE_MS`) |
| Bloqueo | `lock-screen` o `suspend`: se cierran ya las sesiones seguidas y se deja de sondear. Al volver (`unlock-screen`/`resume`) solo se reanuda si el sistema dice que la pantalla ya no está bloqueada. El juego que siga corriendo recibe una sesión **nueva**. | — | `watcher.ts` (`pause`, `resume`, `isScreenLocked`); `src/main/lifecycle/power.ts` |
| Salir | `Quit`: se cierran a la hora de salir todas las sesiones propias abiertas (también las de Play no adoptadas), sin aviso. | ≤ 10 s en total | `watcher.ts` (`closeAllForQuit`); `src/main/lifecycle/quit.ts` |
| Cronómetros | Sesiones del móvil (`startedBy='timer'`). Mientras una esté fresca, su juego no abre sesión propia. Rancias a las 24 h; el PC solo cierra las suyas. | 24 h | `src/shared/timerFreshness.ts`; `watcher.ts` |
| Play | `shell.openPath` de la ruta de este PC, sin argumentos. Si arrancó, abre la sesión (`startedBy='play'`) en el acto. En el modo TV, solo lanza: la sesión la abre el vigilante. | — | `src/main/ipc/games.ts`, `src/main/lib/openPath.ts`, `src/main/ipc/sessions.ts`; `src/renderer/src/tv/TvHome.tsx` |
| Stop | Cierra con `closedBy='user'` a la hora del clic. El juego sigue corriendo y no se reabre sola. | — | `ipc/sessions.ts`; `queries/common/sessionsClose.ts` |

**Dónde se mira** (§5.8). Salvo que el caso diga otra cosa:

- **Registro del juego falso**: líneas `start` / `stop` / `crash` en UTC. Si el juego se mata con `/mata` o `taskkill /F`, **no escribe** `stop`: la hora de fin es la de la orden del ayudante.
- **Copia de la base** (`Afterplay2.db` de la carpeta de datos de Afterplay, sacada con la app cerrada). Tabla `sessions`, columnas `startedAt` y `endedAt` (milisegundos UTC), `durationSec`, `startedBy` (`watcher`/`play`/`timer`), `closedBy` (`owner`/`user`), `playthroughId`, `emulatorId`, `deviceId`, `lastSeenAt`, `controllerSec`. Tabla `local_session_beats` (`sessionId`, `beatAt`). Tabla `playthroughs` (`gameId`). Tabla `game_installs` (`gameId`, `executablePath`).
- **Tolerancia** (§5.1): inicio hasta 5 s tarde, fin hasta 5 s tarde, diferencia de duración de hasta 10 s. Más es hallazgo.
- **Registro de la app**: la salida de consola capturada como dice §16.5. Líneas del vigilante: `[watcher] [start] "<título>" (pid N) -> sesion <id>`, `[watcher] [adopt] …`, `[watcher] [stop] <clave> cerrado -> sesion <id> cerrada`, `[watcher] [pause] <clave> pausado -> sesion <id> cerrada`, `[watcher] reanudado - el PC ya no esta bloqueado`, `[watcher] [quit] sesion <id> cerrada al salir de la app`, `[watcher] [info] sesion <id> (<clave>) recuperada al arrancar - cerrada en su ultimo latido`, `[watcher] [info] sesion <id> (<clave>) sin proceso a la vista - cerrada, su .exe nunca aparecio`, `[watcher] [info] sesion <id> (<clave>) borrada por fuera - la suelto, si el proceso sigue se abrira otra`, `[watcher] [info] "<título>" en marcha, pero su tiempo lo lleva el cronometro (sesion <id>) - no abro otra`, `[watcher] [info] sesion <id> de cronometro sin latir 24h - cerrada en su ultimo latido`, `[watcher] Error en el ciclo de sondeo:`.
- **Pantalla**: el juego «en vivo» en Games, en su página y en Home; la bandeja del sistema con su título.

Este capítulo usa los juegos del banco (§6.3) por su nombre y número. Salvo que el caso diga otra cosa, el juego está vinculado a su `.exe` y Afterplay está abierta y en la bandeja.

### §16.2 Riesgos

1. **La fase 2 compara la línea de órdenes, no la ruta del proceso.** Un juego lanzado con ruta relativa, barras normales, nombre corto 8.3 o por otra letra de unidad no se detecta nunca, y la fase 2b ni se consulta (`watcher.ts`, `scan`). Un lanzador de tienda que hace eso deja el juego sin medir.
2. **Sesiones de Play que el vigilante aún no ha adoptado.** No laten, el bloqueo no las cierra y, si se repite Play sobre una clave ya seguida, no se adoptan nunca. Es donde más fácil sale una sesión con tiempo inventado o con 0 s.
3. **Reloj de pared.** Todo se calcula con `Date.now()`: un salto de reloj, guardar el estado de la máquina o un reloj hacia atrás entran en la duración o dejan la sesión abierta.
4. **El coste de la fase 2**: un `powershell.exe` por candidato y ciclo. Con muchos procesos del mismo nombre el ciclo se alarga y el inicio y el fin llegan tarde.
5. **Bloqueo de pantalla**: el estado lo decide `getSystemIdleState`; en una máquina virtual manejada a distancia puede dar «bloqueada» sin que nadie bloquee.
6. **Rutas raras** (acentos, otros alfabetos, más de 260 caracteres, otra unidad): la salida de PowerShell se lee a trozos y un carácter partido podría estropear la comparación.
7. **Lo que no es un `.exe`** (acceso directo, lanzador): Play funciona y el vigilante no ve nada.

### §16.3 Casos

#### §16.3.1 Detección básica: juego lanzado por fuera

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SEG-01` | 1 | A | `30·P0` | Vinculo Lantern Hollow (#1) desde su página. Lanzo su `.exe` con el ayudante. Espero 60 s. Lo cierro con su ventana (clic en la X del juego falso). | Una fila nueva en `sessions` con `startedBy='watcher'`, `closedBy='owner'`, `durationSec` entre 50 y 70. Inicio y fin dentro de la tolerancia de §5.1. | Registro del juego falso; copia de la base (`sessions`); registro de la app (`[start]` y `[stop]`) |
| `SEG-02` | 1 | M | `30·P0` | Lanzo Lantern Hollow (#1) y miro la app. | En ≤ 5 s su página y su portada en Games lo dan por en marcha, y el texto de la bandeja pasa a `Afterplay — Lantern Hollow`. | Pantalla; bandeja |
| `SEG-03` | 1 | A | `40·P1` | Lanzo Lantern Hollow (#1). Lo dejo 5 min. Lo cierro. | Una sola fila de sesión, no varias; en el registro de la app un solo `[start]` y un solo `[stop]` para esa sesión. | Copia de la base; registro de la app |
| `SEG-04` | 1 | A | `40·P1` | Lanzo Lantern Hollow (#1), espero 2 min y lo mato con `/mata`. | Sesión cerrada en ≤ 5 s tras la orden; `durationSec` = hora de la orden − inicio, ±10 s. | Hora de la orden del ayudante; copia de la base |
| `SEG-05` | 1 | A | `40·P1` | Lanzo Lantern Hollow (#1) durante 2 h de tiempo real (de noche) y lo cierro. | `durationSec` = duración del registro del juego falso ±10 s. Ni un minuto de más. | Registro del juego falso; copia de la base |
| `SEG-06` | 1 | A | `40·P1` | Lanzo Lantern Hollow (#1) y Tidewatch (#3) a la vez. Cierro Tidewatch a los 2 min y Lantern Hollow a los 5 min. | Dos sesiones independientes de ~2 min y ~5 min. Cerrar Tidewatch no toca la de Lantern Hollow. | Copia de la base; registros de los dos juegos falsos |
| `SEG-07` | 1 | A | `40·P1` | Lanzo dos instancias de Lantern Hollow (#1) separadas 1 min. Cierro la primera a los 3 min y la segunda a los 5 min. | Una sola sesión, desde el arranque de la primera hasta el cierre de la segunda (≈ 6 min). Cerrar la primera no cierra la sesión. | Registros del juego falso; copia de la base |
| `SEG-08` | 1 | A | `40·P1` | Con Lantern Hollow (#1) marcado como acabado («Beaten» o el estado final que exista en su página), lo lanzo 2 min y lo cierro. | Se crea un **playthrough nuevo** (una fila más en `playthroughs` con ese `gameId`) y la sesión cuelga de él. El estado del juego vuelve a jugando. | Copia de la base (`playthroughs`, `sessions.playthroughId`); página del juego |
| `SEG-09` | 1 | A | `40·P1` | Pongo en el Plan un juego vinculado a Tidewatch (#3) (si la interfaz lo permite con ruta). Lanzo su `.exe` 1 min. | No se abre ninguna sesión: los juegos del Plan no se vigilan (`watchTargets.ts`). | Copia de la base; registro de la app (sin `[start]`) |
| `SEG-10` | 2 | A | `40·P1` | Marco un juego como emulado y le pongo la ruta de Tidewatch (#3). Lanzo ese `.exe` 1 min. | No se abre ninguna sesión: los juegos emulados no se vigilan, se vigila su emulador. | Copia de la base; registro de la app |
| `SEG-11` | 1 | A | `40·P1` | Con la app abierta, cambio en «Edit» la ruta de Lantern Hollow (#1) a una copia en `C:\Juegos\Copia LH\LanternHollow.exe`. Lanzo primero la copia vieja y luego la nueva. | La vieja no abre sesión. La nueva sí, en ≤ 5 s, sin reiniciar la app (los objetivos se releen en cada ciclo). | Copia de la base; registro de la app |
| `SEG-12` | 2 | A | `40·P1` | Con Lantern Hollow (#1) en marcha y su sesión abierta, cambio su ruta en «Edit» a otra carpeta. | DEDUCIDO: el proceso ya no casa con el objetivo y la sesión se cierra en ≤ 5 s con `closedBy='owner'`, aunque el juego siga abierto. Se apunta como roce si la persona no lo esperaría. | Copia de la base; registro de la app (`[stop]`) |
| `SEG-13` | 2 | M | `40·P1` | Con Tidewatch (#3) en marcha, borro el juego desde su página. | Sus sesiones desaparecen con él; no se abre sesión nueva para ese proceso; la app no da error. | Pantalla; copia de la base; registro de la app (`borrada por fuera`) |
| `SEG-14` | 1 | A | `40·P1` | Marco Saltmarsh Tales (#2) como acabado mientras está en marcha (desde su página). Lo cierro 1 min después. | La sesión queda cerrada en el momento del cambio de estado (`closedBy='user'`). No se abre otra mientras el proceso vive. Al cerrar el juego no sale aviso de sesión cerrada, pero sí se programa la copia de su partida. [CICATRIZ, `watcher.ts` bloque de cierres] | Copia de la base; pantalla; registro de la app (`[stop]` sin aviso) |

#### §16.3.2 Patrones de proceso del banco

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SEG-15` | 1 | A | `40·P1` | Brassline (#4), con el juego vinculado a `bin\Brassline-Win64.exe`. Lanzo `Launcher.exe` por fuera. Juego 3 min y cierro el juego de dentro. | Una sesión que empieza cuando nace `Brassline-Win64.exe` (no cuando arranca el lanzador) y dura ~3 min. | Registros de los dos `.exe`; copia de la base |
| `SEG-16` | 2 | A | `40·P1` | Brassline mal vinculado (#5): el juego vinculado a `Launcher.exe`. Lanzo el lanzador, juego 3 min en el juego de dentro y lo cierro. | **SOSPECHA:** la sesión dura lo que vive el lanzador (segundos o ninguna) y los 3 min no se apuntan. Lo correcto sería medir el juego o avisar al vincular un lanzador. | Copia de la base; registro de la app |
| `SEG-17` | 1 | A | `40·P1` | Hearthline (#6), vinculado al juego de dentro. Lanzo el lanzador por fuera (el juego nace a los 40 s). Juego 2 min y cierro. | Sesión desde el nacimiento del juego (≈ 40 s tras el lanzador), de ~2 min. Nada se apunta durante los 40 s de espera. | Registros; copia de la base |
| `SEG-18` | 1 | A | `40·P1` | Hearthline muy lento (#7), igual con 150 s. | Igual: sesión desde el nacimiento a los 150 s. | Registros; copia de la base |
| `SEG-19` | 1 | A | `40·P1` | Pinwheel (#8, se cierra a los 2 s) lanzado por fuera, cinco veces. | Ninguna sesión queda abierta 10 s después de cada cierre. Si alguna vez se llega a ver, su `durationSec` ≤ 7. | Copia de la base; registro de la app |
| `SEG-20` | 1 | A | `40·P1` | Cinder and Oak (#9, revienta a los 3 s) lanzado por fuera, cinco veces. | Igual que SEG-19, con ≤ 8 s. | Copia de la base; registro del juego falso (`crash`) |
| `SEG-21` | 1 | A | `40·P1` | Dos iguales (#10): vinculo solo «Dos iguales A». Lanzo `…\Dos iguales B\game.exe` 2 min. | Ninguna sesión: mismo nombre de `.exe`, otra ruta (`watcher.ts`, fase 2). | Copia de la base; registro de la app |
| `SEG-22` | 1 | A | `40·P1` | Igual, y ahora lanzo «A» con «B» todavía abierto. Cierro «A» a los 2 min. | Una sesión de ~2 min para el juego A, que empieza al lanzar A, no al lanzar B. | Copia de la base |
| `SEG-23` | 1 | A | `40·P1` | Vinculo A y B a dos juegos distintos. Lanzo los dos. Cierro B a 1 min y A a 3 min. | Dos sesiones, cada una en su juego, de ~1 min y ~3 min. | Copia de la base |
| `SEG-24` | 1 | A | `40·P1` | Cañón Ñandú (#11), 2 min. Repito diez veces seguidas, con 30 s entre cada una. | Diez sesiones, todas de ~2 min. Ninguna que se corte a mitad ni que falte. | Copia de la base; registro de la app |
| `SEG-25` | 1 | A | `40·P1` | 夜明けの塔 (#12), 2 min, cinco veces. | Cinco sesiones de ~2 min. | Copia de la base |
| `SEG-26` | 1 | A | `40·P1` | QUILLFALL (#13): vinculado como `C:\JUEGOS\QUILLFALL\QUILLFALL.EXE`, lo lanzo como `c:\juegos\quillfall\quillfall.exe`. 2 min. | Una sesión de ~2 min: la comparación es en minúsculas. | Copia de la base |
| `SEG-27` | 2 | A | `40·P1` | Ruta larga (#14), 2 min, lanzado con su ruta completa. | Una sesión de ~2 min. Si no se detecta, hallazgo con la longitud exacta de la ruta. | Copia de la base; registro de la app |
| `SEG-28` | 2 | M | `40·P1` | Ruta larga (#14) con el botón Play de su página. | Arranca y abre sesión; o un error con texto claro (`Couldn't launch the game — …`). Nunca un clic sin efecto. | Pantalla; copia de la base |
| `SEG-29` | 1 | A | `40·P1` | Glasswork (#15) en `G:`, 2 min. | Una sesión de ~2 min, igual que en `C:`. | Copia de la base |
| `SEG-30` | 1 | A | `40·P1` | Mothlight (#16), sin bordes a pantalla completa, 2 min. | Una sesión de ~2 min. | Copia de la base |
| `SEG-31` | 2 | A | `40·P1` | Ember Atlas (#17), vinculado a `EmberAtlas.exe`. Lanzo solo `EmberAtlas-Editor.exe` 2 min. | Ninguna sesión. | Copia de la base |
| `SEG-32` | 2 | A | `40·P1` | Ember Atlas (#17): lanzo los dos `.exe`; cierro el editor al minuto y el juego a los 3 min. | Una sesión de ~3 min, del juego. | Copia de la base |
| `SEG-33` | 1 | M | `40·P1` | Acceso directo (#18): vinculo el `.lnk` con «Browse» (filtro «All files»). Pulso Play y juego 3 min. | **SOSPECHA:** el juego arranca pero el vigilante busca un proceso llamado `…lnk` que no existe; la sesión de Play sigue «en vivo» ~120 s y se cierra con `durationSec=0`. Lo correcto: no dejar vincular un `.lnk` o resolver su destino. | Pantalla; copia de la base; registro de la app (`sin proceso a la vista`) |
| `SEG-34` | 1 | M | `40·P1` | Elevado (#19): Lanzo Lantern Hollow «Ejecutar como administrador» (aceptar el UAC desde el canal C). 2 min. | Se detecta (por la línea de órdenes, o por la fase 2b porque `C:\Juegos` es escribible). Una sesión de ~2 min. Apuntar en el resultado cuál de las dos fases actuó si el registro lo permite. | Copia de la base; registro de la app |
| `SEG-35` | 2 | M | `40·P1` | Elevado en carpeta protegida: copio Lantern Hollow a `C:\Program Files\LH Prueba\`, lo vinculo a otro juego y lo lanzo como administrador 2 min. | **SOSPECHA:** si Windows no deja leer la línea de órdenes del proceso elevado, la fase 2b recibe «acceso denegado» y no lo detecta. Lo correcto: detectarlo o avisar. | Copia de la base; registro de la app |
| `SEG-36` | 2 | A | `40·P1` | De 32 bits (#20), 2 min. | Una sesión de ~2 min. | Copia de la base |
| `SEG-37` | 1 | A | `40·P1` | Con argumentos (#21): `LanternHollow.exe -windowed -skipintro "ruta con espacios"` con la ruta completa entre comillas. 2 min. | Una sesión de ~2 min. | Copia de la base |
| `SEG-38` | 1 | A | `40·P1` | Ruta relativa (#22): en `cmd.exe`, `cd /d "C:\Juegos\Lantern Hollow"` y luego `.\LanternHollow.exe`. 2 min. | **SOSPECHA:** la línea de órdenes es `.\LanternHollow.exe`, no contiene la ruta y no se detecta (`watcher.ts`, fase 2). Lo correcto: una sesión de ~2 min. | Copia de la base; registro de la app |
| `SEG-39` | 1 | A | `40·P1` | Desde `cmd.exe`: `"C:/Juegos/Lantern Hollow/LanternHollow.exe"` (barras normales). 2 min. | **SOSPECHA:** no se detecta. Lo correcto: una sesión de ~2 min. | Copia de la base |
| `SEG-40` | 2 | A | `40·P1` | `subst Z: "C:\Juegos"` y lanzo `Z:\Lantern Hollow\LanternHollow.exe` (vinculado por `C:`). Repito con el nombre corto 8.3 (`dir /x C:\Juegos`). 2 min cada uno. | **SOSPECHA:** ninguno se detecta. Lo correcto: una sesión por lanzamiento. | Copia de la base |
| `SEG-41` | 1 | A | `40·P1` | Copio el juego falso como `C:\Otros\LanternHollow.exe` y lo lanzo con el argumento `"C:\Juegos\Lantern Hollow\LanternHollow.exe"` (el de verdad cerrado). 2 min. | **SOSPECHA:** cuenta como Lantern Hollow porque su línea contiene la ruta (comparación por subcadena). Lo correcto: ninguna sesión. | Copia de la base; registro de la app (`[start]`) |
| `SEG-42` | 2 | A | `40·P1` | Vinculo dos juegos distintos al mismo `C:\Juegos\Tidewatch\Tidewatch.exe`. Lo lanzo 2 min. | **SOSPECHA:** se abren dos sesiones del mismo proceso, una por juego. Lo correcto: una sola, o no dejar vincular la misma ruta dos veces. | Copia de la base |
| `SEG-43` | 2 | A | `40·P1` | Lanzo Lantern Hollow (#1), espero 3 min y después abro Afterplay (cerrada hasta entonces). 2 min más y cierro el juego. | **SOSPECHA:** la sesión empieza en el primer sondeo de Afterplay; los 3 min previos se pierden. Lo correcto sería empezar en la hora de creación del proceso. Se apunta la diferencia exacta. | Registro del juego falso; copia de la base |

#### §16.3.3 El botón Play y Stop

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SEG-44` | 1 | M | `40·P1` | En la página de Lantern Hollow (#1), pulso Play. 2 min. Cierro el juego. | Antes de 1 s el juego figura en vivo (sesión abierta por Play). En ≤ 5 s el vigilante la adopta. Al cerrar, una sola sesión con `startedBy='play'`, `closedBy='owner'`, ~2 min. | Pantalla; copia de la base; registro de la app (`[adopt]`, no `[start]`) |
| `SEG-45` | 1 | M | `40·P1` | Pulso Play en Lantern Hollow desde la estantería de Home. 1 min. | Igual que SEG-44: una sesión `startedBy='play'`. | Copia de la base |
| `SEG-46` | 1 | M | `40·P1` | Renombro `LanternHollow.exe` y pulso Play en su página. | Mensaje `Couldn’t find the executable — it may have been moved or uninstalled. Check the path in Edit.` y **ninguna** sesión. | Pantalla; copia de la base |
| `SEG-47` | 2 | M | `40·P1` | Lo mismo desde la estantería de Home. | Mensaje `Couldn’t find the executable. It may have been moved or uninstalled. Check the path in Edit.` y ninguna sesión. Apuntar como roce que los dos textos difieren (guion frente a punto). | Pantalla |
| `SEG-48` | 1 | M | `40·P1` | Un juego sin instalación en este PC: miro su página. | El botón de jugar no se puede pulsar (o no está); no se abre sesión por ningún camino. | Pantalla |
| `SEG-49` | 1 | M | `40·P1` | Pulso Play en Lantern Hollow, juego 2 min, pulso Stop en su página y dejo el juego abierto 3 min más. Luego lo cierro. | La sesión se cierra al pulsar Stop (`closedBy='user'`, ~2 min). Durante los 3 min no se abre otra. Al cerrar el juego no hay sesión nueva ni aviso. | Copia de la base; registro de la app (`[stop]` sin aviso) |
| `SEG-50` | 1 | M | `40·P1` | Pulso Play en Lantern Hollow, Stop a los 2 min con el juego abierto, y Play otra vez (se abre una segunda instancia). Juego 5 min y cierro las dos instancias. | **SOSPECHA:** la segunda sesión no se adopta (la clave sigue seguida por la primera), no late, y tras cerrar el juego se cierra a los ~120 s con `durationSec=0`. Lo correcto: una segunda sesión de ~5 min. | Copia de la base (`sessions`, `local_session_beats`); registro de la app |
| `SEG-51` | 2 | M | `40·P1` | Doble clic rápido en Play de Lantern Hollow. | Una sola sesión. Se apunta cuántas instancias del juego quedan abiertas. | Copia de la base; procesos |
| `SEG-52` | 2 | M | `40·P1` | En el modo TV, lanzo Lantern Hollow desde su ficha. 2 min. | La sesión la abre el vigilante en ≤ 5 s (`startedBy='watcher'`, no `play`); ~2 min. | Copia de la base |
| `SEG-53` | 2 | M | `40·P1` | En el modo TV, lanzo el juego vinculado al acceso directo (#18). 3 min. | **SOSPECHA:** no queda ninguna sesión (el modo TV no abre sesión y el vigilante no ve el `.lnk`), distinto de escritorio (SEG-33). Lo correcto: el mismo resultado en los dos modos. | Copia de la base |
| `SEG-54` | 1 | M | `40·P1` | Pulso Play en Pinwheel (#8, sale a los 2 s). Miro la app durante 3 min. | Sigue «en vivo» ~120 s; luego se cierra sola con `endedAt=startedAt`, `durationSec=0`, sin aviso. [CICATRIZ: «pulsas Play, el .exe revienta antes del siguiente tick», `watcher.ts`] | Pantalla; copia de la base; registro de la app (`sin proceso a la vista`) |
| `SEG-55` | 1 | M | `40·P1` | Pulso Play en Cinder and Oak (#9, revienta a los 3 s). | Igual que SEG-54. | Igual |
| `SEG-56` | 1 | M | `40·P1` | Hearthline preparado como «relanzador»: su `.exe` vinculado lleva `spawn=Launcher.exe`, `spawnDelay=0`, `exitAfterSpawn=1`; el `Launcher.exe` lleva `spawn=<el .exe vinculado>`, `spawnDelay=40`, `spawnArgs=--spawn=`, `exitAfterSpawn=1`. Pulso Play. Juego 2 min tras nacer y cierro. | La sesión de Play sobrevive a los 40 s sin proceso (gracia de 120 s), se adopta al nacer el juego (`[adopt]`), una sola sesión desde el clic hasta el cierre. | Registros; copia de la base; registro de la app |
| `SEG-57` | 1 | M | `40·P1` | Lo mismo con `spawnDelay=150` en el lanzador. | La sesión de Play se cierra a los ~120-125 s con `durationSec=0`. Al nacer el juego a los 150 s se abre otra (`[start]`) que mide el juego. | Igual |

#### §16.3.4 Corte y reinicio de la app

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SEG-58` | 1 | A | `40·P1` | Lanzo Lantern Hollow 3 min. Mato Afterplay con `taskkill /F /IM Afterplay.exe`. Cierro el juego 2 min después. Abro Afterplay. | La sesión queda cerrada en su último latido: `endedAt` ≤ 5 s antes de la muerte de la app, `durationSec` ≈ 3 min (no 5). `closedBy='owner'`. | Hora de la orden; copia de la base; registro de la app (`recuperada al arrancar`) |
| `SEG-59` | 1 | A | `40·P1` | Igual, pero sin cerrar el juego: abro Afterplay con él en marcha. 2 min más y lo cierro. | Se adopta la **misma** sesión (mismo `id`, ninguna fila nueva) y se cierra al cerrar el juego: ~5 min + el tiempo con la app muerta. | Copia de la base |
| `SEG-60` | 1 | A | `40·P1` | Tras SEG-58: miro `local_session_beats` en una copia con la app cerrada. | No queda fila para la sesión ya cerrada (se poda en el primer ciclo, después de reconciliar). | Copia de la base (`local_session_beats`) |
| `SEG-61` | 2 | A | `40·P1` | Lanzo Lantern Hollow 3 min y mato Afterplay. Antes de reabrir, copio la base. | `sessions.endedAt` nulo; `sessions.lastSeenAt` a menos de 65 s de la muerte; `local_session_beats.beatAt` a menos de 6 s. | Copia de la base |
| `SEG-62` | 1 | M | `40·P1` | Pulso Play en Lantern Hollow y mato Afterplay a los 2 s. Cierro el juego al minuto. Abro Afterplay. | La sesión queda cerrada con `durationSec=0` (nunca latió). Se apunta como dato: el minuto jugado no cuenta. | Copia de la base |
| `SEG-63` | 1 | M | `40·P1` | Lanzo Lantern Hollow 5 min. «Quit» en la bandeja. Reabro Afterplay con el juego aún abierto. 2 min más y lo cierro. | Dos sesiones: la primera termina en la hora del Quit (`[quit]`), la segunda empieza al reabrir (`startedBy='watcher'`). Sin sesiones abiertas fantasma. | Copia de la base; registro de la app |
| `SEG-64` | 1 | M | `40·P1` | Marco un juego como emulado y le pongo la ruta de Tidewatch (#3). Pulso Play. 5 min. Mato Afterplay. Abro Afterplay. | **SOSPECHA:** la sesión se cierra con `durationSec=0` al reabrir (no latía porque no se vigila), mientras que con «Quit» se habría cerrado con ~5 min. Lo correcto: el mismo resultado por los dos caminos. | Copia de la base |
| `SEG-65` | 1 | M | `40·P1` | Igual que SEG-64 pero sin matar nada: Play, 3 min, cierro el juego, espero 5 min. | La sesión sigue abierta (juego no vigilado: solo Stop la cierra). Se apunta cómo lo ve la persona. | Pantalla; copia de la base |

#### §16.3.5 Bloqueo de pantalla y estado de la máquina

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SEG-66` | 1 | M | `40·P1` | Lantern Hollow en marcha 2 min. Win+L (canal C). Espero 3 min. Desbloqueo. 2 min y cierro el juego. | Primera sesión ~2 min, terminada en la hora del bloqueo ±5 s (`[pause]`). Segunda sesión desde el desbloqueo +≤5 s, ~2 min. Los 3 min no cuentan. | Copia de la base; registro de la app (`[pause]`, `reanudado`) |
| `SEG-67` | 1 | M | `40·P1` | Lantern Hollow en marcha. Bloqueo. Con la pantalla bloqueada, cierro el juego con `/mata`. Desbloqueo. | Una sola sesión, terminada en el bloqueo. Ninguna nueva. | Copia de la base |
| `SEG-68` | 1 | M | `40·P1` | Bloqueo sin juegos. Con la pantalla bloqueada, lanzo Lantern Hollow con el ayudante. Espero 2 min. Desbloqueo. | Ninguna sesión durante el bloqueo; una sesión que empieza en el desbloqueo +≤5 s. | Copia de la base |
| `SEG-69` | 2 | M | `40·P1` | Lantern Hollow en marcha. Bloqueo y desbloqueo en menos de 3 s. | Dos sesiones (cortada en el bloqueo). Se apunta. Ninguna de las dos se solapa con la otra. | Copia de la base |
| `SEG-70` | 1 | M | `40·P1` | Pulso Play en Lantern Hollow y bloqueo antes de 5 s. Espero 3 min. Desbloqueo. Cierro el juego a los 2 min. | **SOSPECHA:** la sesión de Play no estaba adoptada, la pausa no la cierra y acaba midiendo ~5 min con el bloqueo dentro. Lo correcto: el tiempo bloqueado no cuenta (SPEC-2 §7.2). | Copia de la base; registro de la app |
| `SEG-71` | 1 | M | `40·P1` | Con Lantern Hollow en marcha, cierro la ventana de la máquina en modo de sesión mejorada (escritorio remoto) y la vuelvo a abrir a los 2 min. | **SOSPECHA:** Windows lo cuenta como bloqueo y la sesión se corta; lo que importa es saberlo para el resto de la prueba. Se apunta exactamente qué pasa. | Copia de la base; registro de la app |
| `SEG-72` | 1 | A | `40·P1` | Lantern Hollow en marcha 2 min. Guardo el estado de la máquina desde Hyper-V. Espero 10 min. La reanudo (sincronización de hora activa). Cierro el juego al minuto. | **SOSPECHA:** no hay aviso de suspensión y la hora salta 10 min al reanudar: la sesión mide ~13 min. Lo correcto: ~3 min. | Copia de la base |
| `SEG-73` | 1 | M | `40·P1` | Suspender Windows de verdad con un juego en marcha. | `BLOQ por entorno` (§4.10): la máquina virtual no suspende. Haría falta un portátil físico. | — |

#### §16.3.6 El reloj

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SEG-74` | 1 | A | `40·P1 + reloj a 23:58` | Lanzo Lantern Hollow a las 23:58 y lo cierro a las 00:03. | Una sola sesión de ~5 min con `startedAt` el día D y `endedAt` el D+1. Cómo se reparte por días lo prueba §20/§21. | Copia de la base |
| `SEG-75` | 1 | A | `40·P1 + sin red + reloj a 28-03-2027 01:58` | Zona de Madrid con cambio automático. Lanzo Lantern Hollow a las 01:58 y lo cierro tras 4 min reales (el reloj marca 03:02). | `durationSec` ≈ 240, no 3840. | Copia de la base; registro del juego falso (UTC) |
| `SEG-76` | 1 | A | `40·P1 + sin red + reloj a 31-10-2027 02:58 (primera vez)` | Lanzo Lantern Hollow y lo cierro tras 4 min reales (el reloj marca 02:02, segunda vez). | `durationSec` ≈ 240; `endedAt` > `startedAt` en UTC. | Copia de la base |
| `SEG-77` | 2 | A | `40·P1 + reloj a 31-12 23:58` | Igual que SEG-74 cruzando el año. | Una sesión de ~5 min; `endedAt` en el año siguiente. | Copia de la base |
| `SEG-78` | 1 | A | `40·P1` | Lantern Hollow en marcha 2 min. Adelanto el reloj 2 h. Cierro el juego a los 2 min reales. | **SOSPECHA:** `durationSec` ≈ 2 h 4 min (se usa la hora de pared). Lo correcto: ~4 min. | Copia de la base |
| `SEG-79` | 1 | A | `40·P1` | Lantern Hollow en marcha 2 min. Atraso el reloj 1 h. Cierro el juego. Espero 5 min. | **SOSPECHA:** la sesión no se puede cerrar (fin anterior al inicio), el registro dice `[stop] … cerrada` igualmente y queda «en vivo» hasta que el reloj vuelve a pasar el inicio. Lo correcto: cerrarla con la duración real. | Copia de la base; registro de la app; pantalla |
| `SEG-80` | 2 | A | `40·P1` | Tras SEG-79, devuelvo el reloj a la hora real y espero 3 min. | Se apunta en qué hora y con qué duración acaba cerrada la sesión (por el barrido de 120 s, en su último latido). | Copia de la base |

#### §16.3.7 Cronómetros del móvil (sin hub)

Los crea la web móvil; no hay botón en el escritorio. Sin hub se pueden sembrar en una base generada (§6.5, vía 3) con `startedBy='timer'` y el dispositivo `web` como dueño. Lo demás va en §27.

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SEG-81` | 2 | A | `50·P3 + base con un cronómetro de Lantern Hollow de hace 1 h` | Abro Afterplay. Lanzo Lantern Hollow 2 min. | No se abre sesión propia; el registro dice una sola vez `en marcha, pero su tiempo lo lleva el cronometro`. El cronómetro sigue abierto. | Copia de la base; registro de la app |
| `SEG-82` | 2 | A | `50·P3 + base con un cronómetro de Lantern Hollow de hace 25 h` | Abro Afterplay. Lanzo Lantern Hollow 2 min. | Se abre sesión propia (el rancio no bloquea, `start.ts`). El cronómetro de `web` **no** lo cierra este PC (sigue con `endedAt` nulo). | Copia de la base |
| `SEG-83` | 2 | A | `50·P3 + base con un cronómetro rancio cuyo dueño es este PC` | Abro Afterplay y espero 10 s. | Se cierra en su último latido (`lastSeenAt`), no en «ahora». Registro `de cronometro sin latir 24h`. | Copia de la base; registro de la app |
| `SEG-84` | 2 | A | `50·P3 + base con un cronómetro de hace 1 h` | Abro Afterplay. Adelanto el reloj 24 h (sin red). Con Lantern Hollow en marcha desde antes del salto. | En el ciclo siguiente al salto el juego pasa a tener sesión propia. | Copia de la base; registro de la app |

#### §16.3.8 Rendimiento y fallos del propio vigilante

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SEG-85` | 1 | A | `40·P1` | Abro diez instancias de `…\Dos iguales B\game.exe` (no vinculado). Lanzo «Dos iguales A» (vinculado). Lo cierro a los 2 min. | **SOSPECHA:** cada ciclo lanza un PowerShell por instancia y el inicio y el fin llegan tarde. Lo correcto: inicio y fin dentro de la tolerancia de §5.1. Apuntar el retraso medido y cuántos `powershell.exe` hay vivos a la vez. | Registro del juego falso; copia de la base; procesos |
| `SEG-86` | 1 | A | `40·P1` | Con la app cerrada, quito el permiso de ejecución a `fastlist-0.3.0-x64.exe` dentro de la carpeta de instalación (`resources\app.asar.unpacked\node_modules\ps-list\vendor\`). Abro la app. Lanzo Lantern Hollow 2 min. Restauro el permiso al acabar. | **SOSPECHA:** cada 5 s `[watcher] Error en el ciclo de sondeo:`, ninguna sesión, y nada en la interfaz lo dice. Lo correcto: avisar a la persona de que no se está midiendo. | Registro de la app; pantalla; copia de la base |
| `SEG-87` | 2 | A | `40·P1` | Pongo el atributo de solo lectura a `LanternHollow.exe` (`attrib +R`) y lo lanzo como administrador desde `C:\Juegos`. 2 min. | **SOSPECHA:** si actúa la fase 2b, abrir en escritura da «acceso denegado» y no se detecta. Lo correcto: una sesión de ~2 min. Si la línea de órdenes se lee, se detecta y el caso no aplica (apuntarlo). | Copia de la base; registro de la app |
| `SEG-88` | 2 | A | `40·P1` | Lanzo Lantern Hollow y, con él en marcha, desconecto `G:` (sin juego en `G:`). 2 min y lo cierro. | La sesión de Lantern Hollow no se ve afectada. | Copia de la base |

### §16.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| S1. La fase 2 compara la línea de órdenes y no la ruta del ejecutable: ruta relativa, barras normales, `subst`, 8.3 no se detectan. | `src/main/watcher/watcher.ts` (`scan`) | `SEG-38`, `SEG-39`, `SEG-40` |
| S2. Comparación por subcadena: otro `.exe` del mismo nombre con la ruta vigilada en sus argumentos cuenta como el juego. | `watcher.ts` (`scan`) | `SEG-41` |
| S3. Un PowerShell por candidato y ciclo; salida leída a trozos que puede partir un carácter UTF-8. | `node_modules/find-process/dist/cjs/find_process.js` | `SEG-85`, `SEG-24`, `SEG-25` |
| S4. Fase 2b con un `.exe` de solo lectura o protegido: «acceso denegado» cuenta como no corriendo. | `watcher.ts` (`isExecutableBusy`) | `SEG-87`, `SEG-35` |
| S5. Play y bloqueo antes del primer sondeo: la sesión no adoptada cuenta el tiempo bloqueado. | `watcher.ts` (`pause`, `closeAllActive`) | `SEG-70` |
| S6. Stop con el juego vivo y Play otra vez: la sesión nueva nunca se adopta ni late y acaba con 0 s. | `watcher.ts` (arranques, cierres, `sweepUnseenWatchedSessions`) | `SEG-50` |
| S7. Una sesión no vigilada se cierra con 0 s si la app muere o se reinicia, y con su duración si se hace Quit. | `watcher.ts` (`reconcileOpenSessions`, `closeAllForQuit`) | `SEG-64`, `SEG-62` |
| S8. Reloj hacia atrás: la sesión no se cierra, el registro dice que sí, y queda en vivo. | `watcher.ts` (cierres); `queries/common/sessionsClose.ts` | `SEG-79`, `SEG-80` |
| S9. Play en el modo TV no abre sesión: lo no detectable no se apunta y el resultado difiere de escritorio. | `src/renderer/src/tv/TvHome.tsx`, `tv/TvGameDetail.tsx` | `SEG-52`, `SEG-53` |
| S17. Si falla la lista de procesos, falla el ciclo entero, sin aviso a la persona. | `watcher.ts` (`poll`, `scan`) | `SEG-86` |
| S18. El inicio es la hora de detección: lo jugado antes de abrir la app se pierde. | `queries/sessions/start.ts` | `SEG-43` |
| S19. Dos objetivos con la misma ruta abren dos sesiones del mismo proceso. | `watcher.ts` (`scan`) | `SEG-42` |
| S20. Un acceso directo (`.lnk`) vinculado: Play funciona y el vigilante no lo ve nunca. | `queries/sessions/watchTargets.ts`; `src/main/ipc/dialog.ts` | `SEG-33` |
| S21. Un lanzador vinculado: se mide la vida del lanzador, no el juego. | `watchTargets.ts` | `SEG-16` |
| S23. Escritorio remoto o la ventana de la máquina en sesión mejorada pueden contar como bloqueo. | `watcher.ts` (`isScreenLocked`) | `SEG-71` |
| S30. Reloj de pared: un salto hacia delante entra entero en la sesión. | `watcher.ts` (cierres usan `new Date()`) | `SEG-78` |
| S31. Guardar el estado de la máquina es una suspensión sin aviso: el hueco entra en la sesión. | `src/main/lifecycle/power.ts` | `SEG-72` |
| S32. Cambiar la ruta del `.exe` con el juego abierto corta la sesión aunque se siga jugando. | `watchTargets.ts`; `watcher.ts` | `SEG-12` |

Sospechas del inventario de esta zona que se prueban en otros capítulos: S10 (apagado de Windows) en `INS-29`, `INS-30` y `RES-17`; S11 (el actualizador sustituye la compilación) en `INS-43`; S12 (diálogo de base en español) en `RES-20` y `RES-34`; S13 (caché de escaneo no atómica) en `ESC-40`; S14 (abrir el escaneo escribe vínculos) en `ESC-30`; S15 (texto de la bandeja) en `OVL-35` y `OVL-36`; S16 (overlay con emulador asignado) en `OVL-12`; S22 (HUD con dos juegos) en `OVL-27`; S24 (renderer principal caído) en `RES-10`; S25 (variable de entorno de test) en `RES-38`; S26 (capa sin juego en la gracia de Play) en `OVL-07`; S27 (`quitAndInstall` frente al cierre aplazado) en `INS-45`; S28 (atajo inválido como conflicto) en `OVL-17`; S29 (escaneo en red y más de 300 carpetas) en `ESC-26` y `ESC-27`.

### §16.5 Dónde acaba el registro de la app

VERIFICADO: la app no escribe ningún fichero de registro (no hay `electron-log` ni flujo a fichero en `src/main`). Todo es `console.log/warn/error` del proceso principal, que en la app instalada lanzada desde su acceso directo **se pierde**. Forma propuesta de capturarlo (DEDUCIDO, **sin montar**; se verifica en R0): con Afterplay cerrada del todo (si queda una instancia en la bandeja, la nueva solo le pasa sus argumentos y muere sin registro), el ayudante la lanza desde `cmd.exe` con la ruta completa del `Afterplay.exe` instalado y la salida estándar y de errores redirigidas a un fichero de la carpeta de salida del caso. Así arranca el mismo ejecutable, con los mismos argumentos y la misma carpeta de datos que el acceso directo. Los casos que piden «registro de la app» se ejecutan con la app arrancada de esa manera; los que exigen el arranque de una persona (acceso directo, inicio con Windows) se juzgan solo por la base y la pantalla.
