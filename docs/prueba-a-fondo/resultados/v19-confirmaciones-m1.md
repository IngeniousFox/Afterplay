# Comprobación de la `2.0.0-playtest.19` · instalador nuevo, alta a mano sin claves y biblioteca emparejada

Fecha: 2026-12-02 · Compilación: `2.0.0-playtest.19` · Máquina: `afterplay-playtest` (`AP-PLAYTEST`) · Evidencia: `D:\AfterplayPlaytest\salida\2026-12-02\m1-v19-*`

Estado: **hecho** (A instalador y desinstalador, B sin claves, C biblioteca emparejada; la parte A y parte de B las hizo un primer probador, el resto, quien retoma tras el apagón: ver «Reanudación»). Defectos nuevos: `V19-1` a `V19-9`.

## Máquina y método

- La máquina estaba en la `.18`, emparejada con el hub de pruebas (`127.0.0.1:8787`) y al día. Se cerró con `Afterplay.exe --afterplay-quit` (1,09 s; es la misma salida ordenada que «Quit» de la bandeja, no se hizo con el ratón) y se creó el punto **`102-emparejada-v18`** (15:37:57).
- Luego se aplicó `25-app-v14-sin-claves` (`.14`, perfil vacío, sin claves, sin emparejar). Nada más volver, el reloj de dentro iba 8 h por detrás (07:46 frente a 15:38); tras apagar y encender la integración de hora tardó **unos 10-15 s** en quedar a menos de 0,5 s del anfitrión (a los 8 s todavía no). Equipo `AP-PLAYTEST` comprobado. Cada vuelta posterior a un punto de control repitió esa comprobación.
- Los instaladores `.19` y `.16` se copiaron a `C:\Playtest\` (SHA-256 de la `.19` igual dentro y fuera: `6BB4F0BA…C644`). **Aviso de método:** al volver a un punto de control se pierden los instaladores copiados; dos pasadas mías «no hicieron nada» por eso (`explorer.exe` abrió Documentos en vez de ejecutar un `.exe` que ya no existía). Se recopiaron y todo lo de abajo es de pasadas con el instalador presente.
- El instalador se abrió **como lo abre una persona**: clic en el escritorio y `explorer.exe <instalador>` lanzado por el ayudante (`explorer` tarda entre 0,1 y 13 s en arrancarlo; los tiempos de abajo cuentan desde que el proceso del instalador existe). Una pasada con el ayudante directo (sin `explorer`). Los muestreos son de un guion mío (`m19-samp.ps1`, fuera del repo) que apunta cada ~0,25 s los procesos de Afterplay y del instalador, la ventana en primer plano y las ventanas visibles, con miniaturas de la pantalla entera cada 0,5 s.
- Ninguna clave real: nada se tecleó ni se abrió de `credentials.json` / `config.json`. Consola del proceso principal: no se copió ni se leyó.

## Reanudación tras el apagón

Quien retoma esto no es quien empezó: el anfitrión se apagó por error y Hyper-V guardó y reanudó las máquinas. Lo que se encontró a las 17:04 (hora del anfitrión), antes de tocar nada:

- `afterplay-playtest`: **Running**; `afterplay-playtest-2` y `afterplay-dev` también en marcha (no se tocaron). El ayudante contestó a la primera (`AP-PLAYTEST`, usuario `jugador`); no hizo falta reiniciar nada.
- **Reloj**: la integración «Sincronización de hora» estaba activada y el reloj de dentro iba a menos de 0,2 s del anfitrión (medido con el ayudante, que ya tarda eso en contestar). No hizo falta alternarla. El servicio `w32tm` de dentro no está iniciado (error 0x80070426), así que el ajuste fino solo viene por la integración.
- **Compilación instalada**: `2.0.0-playtest.19` (`FileVersion`), con **«Start with Windows» encendido** (`com.afterplay.app = "…\Afterplay.exe" --hidden`). La app **abierta** (4 procesos), con la ventana a la vista y **un diálogo abierto**: «Add game» con «hollow» tecleado en el buscador y el aviso «Twitch didn’t accept your IGDB keys — check the client ID and secret in Integrations.» No había ningún instalador en marcha.
- **Punto de control** `102-emparejada-v18` (15:37:57, hijo de `100-antes-de-playtest18`): existe. La línea de la máquina sigue siendo la de `25-app-v14-sin-claves`, con la `.19` encima y perfil sin emparejar.
- **Sorpresa respecto a lo que se esperaba**: la nota del primer probador acababa en A4 (el fichero de resultados tenía A5 y A6 con contenido, escrito a las 16:25), **pero en el disco de evidencia hay carpetas `m1-v19-b1-*`, `m1-v19-b2-*` y `m1-v19-b3-*` de las 16:26 a las 16:57**: ese probador avanzó por toda la parte B (alta a mano, claves inventadas, arreglos `CLV-H*`) sin dejarlo apuntado. Quedan, además, estas cosas vivas en la máquina: el `hosts` de dentro con las siete direcciones reales a `0.0.0.0` (marca `# v19`), un S3 falso escuchando en `127.0.0.1:9000` (`s3.invalid`, modo `ok`; guion `m19-fakes3.mjs`), claves **inventadas** guardadas de SteamGridDB, S3, Anthropic, Steam, RetroAchievements e IGDB, y una biblioteca de pruebas con cuatro juegos a mano. Ninguna clave real hay en esta línea.
- **Cómo se tratan esas carpetas**: sus textos, JSON y capturas son datos de verdad (conductor, con hora), así que lo que dicen se pasa aquí **citando la carpeta** y, donde el caso pedía algo que ese probador no cubrió o que pedía una cifra que solo se puede comprobar de nuevo (cuántas peticiones, un registro del juego falso), se repite con evidencia propia `m1-v19b-*`. Lo que sale de las carpetas ajenas va marcado «(pasada previa)».
- Daños colaterales del apagón o de esa pasada, a la vista: tres juegos arrancados a la vez por teclas sueltas en el modo TV (ver `V19-6`), un juego marcado «Beaten» cuatro veces, y el diálogo abierto de arriba. Nada de la máquina estaba roto.

## Parte A · Instalador y desinstalador

### A1 · Actualizar desde una build vieja (`INS-H3`, `V17-1`)

| Pasada                                                        | Lo visto (tiempos desde que existe el proceso del instalador)                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| ------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `.14` con la ventana a la vista                               | Los 4 procesos de la app desaparecen a **+0,9 s**, **sin ningún aviso**; la ventanita «Instalación de Afterplay · Instalando…» sale a +1,4 s (a los 10 s la barra sigue) y desaparece a +10,4 s; **la app nueva arranca a +33,5 s** (hay ~23 s sin ninguna ventana a la vista entre que se va el progreso y vuelve la app) y su ventana está al frente a +34,5 s. Primer plano siempre: el escritorio. De pulsar el instalador a ver la app: ~39 s. Evidencia: `m1-v19-ins1\a-14visible` (`linea.txt` y miniaturas, hoja `_hoja.png`). |
| `.14` escondida en la bandeja                                 | Igual: la app se va en **0,7 s**, sin aviso; progreso de +1,2 a +8,7 s; app nueva a +15,3 s, ventana al frente a +16,3 s (~7 s sin ventana). Evidencia: `m1-v19-ins1\b-14bandeja`.                                                                                                                                                                                                                                                                                                                                                     |
| desde la `.16` (instalada con su instalador, `/S`, y abierta) | La app se va en **0,7 s**, sin aviso; progreso de +1,1 a +9,4 s; app nueva a +16,0 s; ventana al frente a +17,2 s (~7 s sin ventana). Evidencia: `m1-v19-ins1\c-16visible`.                                                                                                                                                                                                                                                                                                                                                            |

- **Veredicto `INS-H3` / `V17-1`: arreglado.** Se cierra la app vieja en menos de 1 s, no sale ninguna pregunta (3 de 3), y la nueva se abre sola. Perfil intacto tras la primera pasada (la carpeta de datos con la base, `config.json`, `backups`, etc.; ver A2).
- Roce nuevo, pequeño: en la primera pasada (`.14` → `.19`) pasaron ~23 s con la pantalla sin ninguna ventana (el progreso ya se había ido y la app aún no volvía); en las otras dos, ~7 s. Ver `V19-2`.

### A2 · `.19` encima de la `.19`, interactivo

- El instalador existe a +0,1 s; la app (4 procesos) desaparece a **+1,1 s**, sin aviso; progreso de +1,5 a +7,7 s; app nueva a **+15,1 s**; ventana al frente a +15,8 s. De pulsar a ver la app: ~17 s. Sin ninguna pregunta. Evidencia: `m1-v19-ins2`.
- **Veredicto: comprobado** (cierra solo en ~1 s, sin pregunta, la app se reabre).

### A3 · `/S` encima de la app abierta, y la app arrancada a mitad de la instalación

- `/S` con la `.19` abierta: la app se va a **+1,0 s**, ninguna ventana, el instalador sale con **código 0 a los 10,4 s** y la app **no** se reabre (esperado). Evidencia: `m1-v19-ins3`.
- Instalador interactivo con la app **arrancada a mano mitad de la instalación**:
  - a +2,4 s del instalador (ya con la barra en marcha) el `.exe` **ya no existe**: arrancarlo da «ENOENT» (los ficheros viejos se borran muy pronto). 2 intentos.
  - a +0,9 s (antes de que la instalación borre nada) la app **sí arranca** y su ventana sale encima del progreso; el instalador **espera ~21 s** (sin aviso ni pregunta: la ventana de la app tapa su barra, solo parpadea el botón de la barra de tareas) y luego **la cierra** (los 4 procesos desaparecen a la vez) y termina; la app se reabre sola a +42,4 s. Sin pérdida de datos a la vista (perfil vacío). 1 vez. Evidencia: `m1-v19-ins3c-d09`. Ver `V19-3`.

### A4 · Desinstalar (`INS-H4`, `V17-2`)

Windows en español. Se lanzó `Uninstall Afterplay.exe /currentuser` con la app abierta y se contestó con el ratón.

- **Pregunta 1** (la de electron-builder), en español: «**¿Seguro que quieres desinstalar Afterplay?**» · botones «Aceptar» (el de por defecto, con el foco) y «Cancelar». Título de la ventana «Desinstalación de Afterplay». **La app sigue abierta** mientras está la pregunta. Evidencia: `m1-v19-un\01-pregunta1.png`.
- **Pregunta 2** (la de la biblioteca), **ahora en español**, con icono de pregunta, ventana «Desinstalación de Afterplay», botón por defecto **«No»** (resaltado), y **la app sigue abierta debajo**:

  > Tu biblioteca, tus sesiones y tus ajustes se guardan en:
  > C:\Users\jugador\AppData\Roaming\Afterplay
  >
  > Si vuelves a instalar Afterplay, los abre tal como estaban.
  >
  > ¿Borrarlos también? No se puede deshacer.
  >
  > Sí: desinstalar y borrarlos.
  > No: desinstalar y conservarlos.
  > Cancelar: no desinstalar.

  Botones «Sí», «No», «Cancelar». Evidencia: `m1-v19-un\02-pregunta2.png`.

- **Cancelar** en la segunda: no se desinstala nada y **la app sigue abierta** (mismos procesos, ventana al frente a los 14 s de pulsar Cancelar), exe, `afterplay-updater` y los 30 elementos de datos siguen. **`V17-2`: arreglado.**
- **No**: la app se cierra a ~1 s de pulsar «No» (y no antes) y se desinstala: ya no hay `Afterplay.exe`, ni carpeta de programas, ni accesos del escritorio ni del menú Inicio, ni clave de desinstalación, ni `com.afterplay.app` en `Run` (solo queda OneDrive), ni `%LOCALAPPDATA%\afterplay-updater`; `%APPDATA%\Afterplay` intacta (26 elementos, con `Afterplay2.db`). Evidencia: `m1-v19-un\04-tras-no.png`.
- Reinstalada la `.19` con `/S` y abierta; **Sí**: se desinstala y `%APPDATA%\Afterplay` desaparece entera; no queda nada de Afterplay en `Roaming` ni en `Local`.
- Reinstalada de nuevo y abierta; **`/S` desinstalar** (`Uninstall Afterplay.exe /currentuser /S`): no pregunta nada, la app se cierra a ~1 s, desinstala, y la carpeta de datos queda (26 elementos).
- La `.19` se reinstaló al final de cada vuelta.
- **Veredicto `INS-H4` / `V17-2`: arreglado del todo** (las dos preguntas en español, Cancelar deja la app abierta e instalada).

### A5 · «Start with Windows», «Aplicaciones instaladas» y arranque en frío (`INS-H1`, `INS-H2`)

- «Start with Windows» encendido en Settings › General (`com.afterplay.app = "…\Afterplay.exe" --hidden` en `HKCU\…\Run`). `.19` instalada encima de la `.19` (interactivo): la **entrada sigue** y el interruptor sigue encendido (se vio «true» después de tres arranques y de reinstalar). Evidencia: `m1-v19-ins5`.
- Aplicaciones instaladas (clave de desinstalación): `DisplayName = Afterplay`, `DisplayVersion = 2.0.0-playtest.19`, **`Publisher = Afterplay`**, `Comments = «Afterplay keeps track of the games you play, while you play them.»`, `HelpLink`, `URLInfoAbout`, `URLUpdateInfo` y `Readme` = `https://github.com/IngeniousFox/Afterplay`; el ejecutable: `CompanyName = Afterplay`, `FileDescription = Afterplay`, `FileVersion = 2.0.0-playtest.19`. (No se abrió la pantalla de Windows «Aplicaciones instaladas»: se leyó el registro, como en la `.17`.)
- Tres arranques con el acceso directo del escritorio (muestras de 1/3 de pantalla cada ~0,15 s, `m1-v19-ins5\arranque1..3` y sus hojas): ninguno con cuadrado blanco. La tarjeta oscura con el logotipo y «AFTERPLAY» sale a **+0,7 s** (primero entrando por transparencia, después ya pintada) y la ventana principal se funde a +1,1 s y está a la vista a +1,3 s. **`INS-H2`: arreglado, con la misma reserva de la `.17`**: ningún arranque fue con el disco frío (no hay forma de enfriarlo sin reiniciar la máquina).

### A6 · Diálogo de arranque con la biblioteca ausente (`V15-3`)

Con la app cerrada y `Afterplay2.db` (más sus ficheros auxiliares) apartada, con la copia automática de las 16:12 en `backups`:

- **Con doble clic real sobre el icono del escritorio** (ratón del banco): el diálogo «Afterplay couldn’t find your library.» sale **con el foco** (primer plano = el propio diálogo a +4,2 s; el botón por defecto «Use the backup from December 2, 2026 at 16:12» con anillo de foco). **Intro** (inyectado desde Hyper-V, sin ningún clic): usa la copia (la base vuelve con 450 560 B) y la app abre. **Esc** (igual, sin clic): cierra el diálogo y **la app se cierra** (equivale a «Quit»; la base no se toca). 3 de 3 veces con foco.
- **Lanzando desde el ayudante** (`/lanza`, el banco, no una persona): el diálogo sale encima de todo pero **sin foco** (el primer plano era la ventana de desbordamiento de la bandeja); **Intro** fue a esa ventana y abrió Seguridad de Windows, igual que en la `.17`. Es el bloqueo de primer plano de Windows con un proceso lanzado por el ayudante, no lo que ve una persona; no se cuenta como defecto.
- **`V15-3`: arreglado** (con un arranque como el de una persona, Intro y Esc actúan sin clic). Reserva: con el ayudante sigue sin foco.
- Visto de paso: en 2 de 5 pasadas de este diálogo la ventana principal **se quedó oculta en la bandeja tras elegir la copia** (con «Start with Windows» encendido las dos veces; con él apagado 0 de 2; con él encendido otras 2 veces salió bien). Un clic en el icono de la bandeja la saca; en la primera, un segundo doble clic en el acceso directo no la sacó. No supe aislar la causa. Ver `V19-1`.
- Puesto todo de vuelta: base restaurada desde la copia (450 560 B) y la app abierta.

## Parte B · Sin claves, en la `.19`

Método: el conductor (`Invoke-PlaytestSteps`) sobre la app instalada, con la consola de la ventana (`consola.json`) a la vista y la del proceso principal **solo filtrada** (prefijo y sin `key=`, `token`, `secret`, `Authorization`, `Bearer`; solo se cuentan líneas o se buscan cadenas, nunca se copia). Las claves que aparecen son todas **inventadas**. Para que ninguna petición salga sola, el `hosts` de dentro lleva las siete direcciones reales a `0.0.0.0`; **cada caso que debía mandar una petición real destapó solo su dirección unos segundos** (guiones `m19b-open-*.ps1` / `m19b-block-*.ps1`, elevados). Un S3 falso local (`s3.invalid` → `127.0.0.1:9000`, con modos `ok`, `sig`, `ro`, `nobucket`) sirvió para los casos de `PAR-*`. Lo marcado «(pasada previa)» sale de las carpetas `m1-v19-b*` de la mañana (ver «Reanudación»); lo demás tiene carpeta `m1-v19b-*`.

### B1 · Alta a mano y texto sin claves

- **«Add game» abre en «Add by hand»** sin claves de IGDB: pestaña «Add by hand» elegida, «Add it by hand» con el cuadro «Title», «Continue» apagado hasta escribir, «Open Integrations» al lado y la frase «Without your IGDB keys the catalog can’t be searched, so the game is added with its title only. Its cover and catalog details come once the keys are added, from «Find it in the catalog» on its page.» (pasada previa `m1-v19-b1-home`). Con claves malas (esta máquina ahora) el diálogo abre en «Search the catalog», avisa de lo que pasa y deja «Add it by hand» a un clic (`m1-v19b-b1-alta`).
- **A la biblioteca, con ejecutable**: «Saltmarsh Tales» y «Driftwood» (pasada propia). El ejecutable se rellena a mano en «Executable path»; «Add to library» abre la ficha del juego (`#/games/…`) con el aviso «Added without the catalog: no cover or catalog details…» y la puerta «Find it in the catalog» (con claves) o «Open Integrations» (sin ellas).
- **Una sesión corta y su cotejo con el juego falso** (`m1-v19b-b1-play2`): el juego falso `Driftwood.exe` (`exitAfter=45`) escribió `start` a las 16:09:47,999 Z y `stop` a las 16:10:33,218 Z (45,2 s). La base de la app (`sessions`, copia leída dentro de la máquina): `startedAt` 16:09:47,968 Z, `endedAt` 16:10:35,689 Z, `durationSec` 48, `startedBy = play`, `source = measured`. Inicio sin retraso (lo puso el botón Play) y fin **2,5 s** tarde; duración **+2,8 s**. Dentro de la tolerancia (§5.1). En la ficha se ve «16:09 to 16:10» y «under 1m».
- **Al Plan**: «Pinwheel» (`I want to play it` → «Add to Plan»): la tarjeta de `#/plan/…` dice «Added without the catalog…», «On your Plan, since 2 Dec», «Add to library», «Pin to Up next», «Remove from Plan» y nada roto (pasada previa `m1-v19-b1-plan2`).
- **Desde el escaneo**: tras «Choose a games folder»/«Scan» de `C:\Juegos`, la salida «Add it by hand» sobre una carpeta rellenó título, `Executable path = C:\Juegos\Mothlight\Mothlight.exe` e `Install folder = C:\Juegos\Mothlight` y creó «Mothlight» (pasada previa `m1-v19-b1-scan7/8`).
- **Cómo se ve el juego a mano en cada sitio** (pasada previa, `m1-v19-b1-pantallas`, `-journey`, `-tv`, `-ctrlk2`, capturas incluidas):

| Sitio                 | Lo visto                                                                                                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Home                  | Iniciales **«ST»** sobre la caja del juego en «In your hands» (ya no el rectángulo oscuro vacío), con «Continue» y «Turn the box over»; en las torres, la inicial. Sin cajas rotas. |
| Library               | Tarjetas con **«ST»** y **«M»** sobre fondo rayado, estado y tiempo debajo.                                                                                                         |
| Plan, Sessions, Stats | Sin portada que mostrar; textos coherentes («No times or ratings yet — try Refresh data», «Saltmarsh Tales leads your archive»). Nada roto.                                         |
| Journey               | La banda del mes lleva un **icono de mando** sobre un degradado, no las iniciales (es una banda de «hero»; no está rota pero tampoco es la inicial). Ver `V19-4`.                   |
| TV                    | Caja con **«ST»** en la tarjeta grande y en la lista, «M» en la otra. Sin roturas.                                                                                                  |
| Ficha del juego       | El pequeño lomo junto al título es un **rectángulo marrón oscuro sin inicial** (`m1-v19-b1-alta4\zoom-portada.png`). Ver `V19-4`.                                                   |
| Curiosidades          | Sin claves de Anthropic no se generó ninguna («Game trivia: 0 of 3 games have trivia so far» y un botón «Generate for 3 games» que espera a que alguien lo pulse): nada automático. |

- **Si se llama a algún servicio al añadir a mano no se puede ver desde fuera.** Lo que sí consta: con las direcciones reales a `0.0.0.0` el alta no mostró ningún error ni se atascó; y la consola no tiene ninguna línea de IGDB, SteamGridDB, Wikipedia ni Anthropic nacida del alta.
- **Texto «sin claves»** (pasada previa): ninguna pantalla dice «everything else already works» (búsqueda de la frase en todos los textos recogidos: 0). Home: banner «Searching the catalog needs your IGDB keys · Until they are in, games are added by hand, with their title only. Search, covers and catalog details come with the keys.» + «Open Integrations»; la primera vez, «Your library starts here · Three steps fill it», con el paso 3 «Without the IGDB keys of step 1: give its title by hand, or pick a folder the scan found.»; Integrations: «IGDB is the one that searches the catalog when you add a game (without it, games are added by hand, without covers); every other key is optional.» y la lista «What each key unlocks»; Ctrl K sin claves: «Searching the catalog needs your IGDB keys. Nothing of yours matches “zelda”. Until the keys are in, Add game takes it by hand, without a cover.» + «Ask in plain words with an Anthropic key — Settings → Integrations». Dice qué funciona (añadir a mano) y qué necesita las claves.
- **Veredicto B1: comprobado.** `SCK-H1` y el rectángulo vacío de Home, arreglados; quedan `V19-4` (lomo y banda del Journey) y `V19-6` (teclas sueltas en el modo TV).

### B2 · Los casos que esperaban un juego

Todas las claves, inventadas; las direcciones reales, a `0.0.0.0` salvo donde se dice. Peticiones reales al final del capítulo.

| Caso      | Veredicto                      | Lo visto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| --------- | ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `INT-39`  | **ROCE**                       | «Change cover» → «Change cover» con una clave de SteamGridDB inventada: se ve «Loading more from SteamGridDB…» y, a los ~10 s, «No images found for this game.», **sin ningún aviso de que la clave no vale** (`m1-v19b-int39`). Ninguna línea `[sgdb] … HTTP 401` salió en la consola (el recuento de `[sgdb]` no se movió). Búsqueda **dentro de la máquina** de las 19 cadenas inventadas en las 28 consolas guardadas: **1 encontrada**, de 10 caracteres: es el **nombre del bucket** inventado (`inv-bucket`, en la dirección de una petición de S3; no es un secreto). Las claves de SteamGridDB, IGDB, Anthropic, Steam, RetroAchievements y S3 no aparecen. |
| `INT-62`  | **ROCE** (sospecha confirmada) | Con la clave de Steam inventada y un juego con App ID, «Sync now» con `api.steampowered.com` destapado: «0 of 0 achievements unlocked, across 0 of 1 games with achievements» / «1 games synced of 1» / «0 games failed». **Ningún aviso de clave rechazada**; parece un juego sin logros. Con la dirección tapada, en cambio: «1 game failed to sync — retry just those», «Retry 1» (`m1-v19b-int62`). Ver `V19-7`.                                                                                                                                                                                                                                                 |
| `INT-64`  | **ROCE**                       | Cambiado el SteamID de un dígito (pasada previa `m1-v19-b2-int64a/b`, con la red tapada) y, con la clave inventada, el servicio contesta igual que en `INT-62`: no se puede aislar el efecto del SteamID sin una clave buena. Mismo roce.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `INT-84`  | **BLOQ parcial**               | Con un juego en plataforma «SNES» y la clave de RetroAchievements inventada, «Sync now» con `retroachievements.org` destapado dejó «1 game failed to sync»: **no distinguible** del fallo de Steam del otro juego (esa dirección seguía tapada). El refresco de la ficha («Refresh everything for this game», pasada previa) no cambió nada visible.                                                                                                                                                                                                                                                                                                                 |
| `INT-86`  | **BLOQ**                       | `ra-state.json` no existe nunca con una clave inventada: tras reiniciar con `retroachievements.org` destapado, la pasada de arranque pidió `API_GetConsoleIDs` y recibió **401** (`[ra] fallo en la pasada de arranque (se reintentara)…`); sin pasada buena no hay fichero que borrar. Hace falta la clave real (y `INT-85` está excluido).                                                                                                                                                                                                                                                                                                                         |
| `INT-87`  | **OK**                         | La línea de error de RetroAchievements lleva la dirección **sin parámetros**: `[ra] fallo … AxiosError: Request failed with status code 401 [HTTP 401 · GET https://retroachievements.org/API/API_GetConsoleIDs.php · ERR_BAD_REQUEST]`. Ni el usuario ni la clave inventados aparecen en ninguna de las 28 consolas (búsqueda dentro de la máquina: no encontrada). La sospecha de la URL con la clave no se cumple.                                                                                                                                                                                                                                                |
| `PAR-08`  | **OK**                         | «Back up now» con el S3 inventado (`http://s3.invalid:9000`) y la red tapada: «Couldn’t reach your cloud storage. Check your internet connection and try again.» (texto llano, no `getaddrinfo ENOTFOUND`); sigue «Not backed up yet · 1 file · 1 KB» (pasada previa `m1-v19-b2-par08`).                                                                                                                                                                                                                                                                                                                                                                             |
| `PAR-10`  | **OK, con reserva**            | «Virtual host style» + «Save keys»: se guarda sin pregunta de migración; «Back up now» → el mismo «Couldn’t reach your cloud storage…» (el nombre `inv-bucket.s3.invalid` no resuelve, así que no se probó un servidor que «no lo admita»). El índice no cambia («Versions 1»).                                                                                                                                                                                                                                                                                                                                                                                      |
| `PAR-11`  | **OK**                         | Solo la «Secret access key» cambiada (+ «Save keys»): sin pregunta de migración; con el modo `sig` del S3 falso, «Your cloud storage turned down the saved credentials. Check them in Settings → Integrations.».                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `PAR-12`  | **OK, con roce**               | Modo `ro` (acceso denegado al escribir): «Your cloud storage turned down the saved credentials. Check them in Settings → Integrations.» — el mismo texto que una firma mala, aunque aquí lo que falta es **permiso de escritura**. El índice no cambia («Versions 1 · 2 Dec 2026 · 16:43»).                                                                                                                                                                                                                                                                                                                                                                          |
| `PAR-13`  | **OK**                         | Modo `nobucket`: «The bucket set in Settings → Integrations doesn’t exist. Check its name there.» La sospecha (el 404 del bucket confundido con «manifiesto ausente») no se cumple.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `TLK-132` | **OK**                         | Ctrl K con una frase en palabras («Which game did I play most this week?»): ofrece «Ask your library» (hay juegos), Intro → «Anthropic rejected the API key.» / «Check the key in Settings → Integrations.» / «Open Integrations» (pasada previa `m1-v19-b2-ask*`, con `api.anthropic.com` destapado una vez).                                                                                                                                                                                                                                                                                                                                                       |
| `ARM-153` | **OK**                         | Lo mismo desde la paleta; una segunda pulsación de Intro deja el mismo mensaje y la consola cuenta **una sola** línea `[askLibrary]`: no reintenta.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `TLK-140` | **BLOQ parcial**               | «Regenerate» pide una ficha anterior, que solo existe tras una lectura buena. Lo que sí se ve es el camino de «Read my player DNA» con la clave inventada: «Couldn’t read your DNA. Anthropic rejected the key. Check it in Integrations.» con «Try again».                                                                                                                                                                                                                                                                                                                                                                                                          |
| `STA-116` | **OK**                         | Stats › You, con tres juegos con tiempo y la clave inventada: «Read my player DNA» → estado de error «Signal lost» + «Couldn’t read your DNA. Anthropic rejected the key. Check it in Integrations.» + «Try again»; sin cuelgue en «Reading».                                                                                                                                                                                                                                                                                                                                                                                                                        |

- **Peticiones reales con clave inventada**, una por caso y sin reintentos: `www.steamgriddb.com` ×1 (`INT-39`, destapada ~10 s), `api.steampowered.com` ×1 «Sync now» (`INT-62`; la sincronización hace varias llamadas a esa misma dirección en esa pasada, sin reintentos), `retroachievements.org` ×1 «Sync now» (`INT-84`) y ×1 en el arranque (`INT-86`/`INT-87`; una línea, 401), `id.twitch.tv` ×1 (`CLV-H2`, abajo), y de la pasada previa `api.anthropic.com` ×1 para `TLK-132`/`ARM-153` y ×1 para `STA-116` (una línea en la consola de cada uno). Ningún servicio de la tabla de §3.4 recibió una clave real.
- Un descuido mío: durante ~1 min el `hosts` solo llevaba la línea de SteamGridDB (un guion de apertura falló a medias y el siguiente la reescribió); las otras seis direcciones **no estaban tapadas** en ese minuto. Se repuso con el guion `m19b-hosts-reset.ps1` y se añadieron reintentos y una comprobación («aborta si quedan menos de cinco líneas») a los guiones. En ese minuto no hubo ninguna pasada de fondo visible en la consola.

### B3 · Los arreglos de los hallazgos de claves inventadas

| Hallazgo                      | Veredicto     | Lo visto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| ----------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLV-H1` (`PAR-15`, `PAR-16`) | **Arreglado** | Un `afterplay-keys.json` con un modo de direccionamiento no válido: tras arrancar, aviso «Imported 0 API keys · Read from afterplay-keys.json in the app folder, then deleted: it held your keys in clear text. Not imported: Cloud saves (S3 compatible). S3 addressing must be “path” or “virtual”. Enter it in Settings › Integrations.»; con un endpoint con ruta, «Imported 1 API key … The S3 endpoint must be an HTTP(S) server URL without a path or query.» Se salta solo el bloque de almacenamiento, lo demás se importa, y **«Saves» no lanza errores** (la pantalla «Saves» carga con «1 KB in the cloud · 1 backup»). Pasada previa `m1-v19-b3-h1/h1b/h1c`.                                                                                                                 |
| `CLV-H2`                      | **Arreglado** | Con claves de IGDB inventadas: «Twitch didn’t accept your IGDB keys — check the client ID and secret in Integrations.» + «Open Integrations» (ya no «check your connection»). **Una petición**: con `id.twitch.tv` destapado y una búsqueda («hollow»), el recuento de líneas `igdb:search` en la consola pasó de 0 a **1** (antes eran cuatro para dos búsquedas) (`m1-v19b-h2`).                                                                                                                                                                                                                                                                                                                                                                                                        |
| `CLV-H3`                      | **Arreglado** | El aviso de HTTP acaba en «HTTP sends backup data without transport encryption. Use HTTPS.» (ya no «Plexy»).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `CLV-H4`                      | **Arreglado** | «Not saved — The S3 endpoint must be an HTTP(S) server URL without a path or query.» sin el prefijo «Error invoking remote method…». Con `ftp://s3.invalid` sale antes «Not saved — Fill in Access key ID and Secret access key…» porque faltaban las claves (el orden de las comprobaciones).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `CLV-H5`                      | **Arreglado** | El destino S3 guardado sale «**Not checked yet**: saving keeps the keys, it doesn’t try them.» + «Check now»; en la lista «What each key unlocks» sale «Cloud saves · Not checked yet». Con el S3 falso: «Reachable — the bucket answered with these keys.» + «Check again»; con `https://nohost.invalid`: «Not reachable — Couldn’t reach the server. Check the address (the endpoint or the account ID) and your internet…». (Las demás claves siguen mostrando «Configured»/«Ready» sin haberse probado: `V19-8`.)                                                                                                                                                                                                                                                                     |
| `CLV-H6`                      | **Arreglado** | Un R2 a medias (Account ID y Bucket, sin claves) + una clave de Steam nueva: «Saved every key except Cloud saves — its reason is next to it.», y junto al grupo «Not saved — Fill in Access key ID and Secret access key to use Cloudflare R2.»; el destino anterior sigue activo («The current destination stays active until saved»). La de Steam se guardó.                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `CLV-H7`                      | **Arreglado** | Un `afterplay-keys.json` y un `.env` dejados en la carpeta de datos con la app cerrada: al arrancar, **los dos se importan y se borran** y salen **dos avisos, uno por fichero**: «Read from afterplay-keys.json in the app folder, then deleted…» y «Read from .env in the app folder, then deleted: it held your keys in clear text.» (el brief decía «un aviso»: con los dos ficheros son dos, uno por cada). La carpeta de datos ya no tiene ninguno.                                                                                                                                                                                                                                                                                                                                 |
| `CLV-H8`                      | **Arreglado** | «Export keys» (carpeta elegida a mano en el diálogo del sistema) escribió un `afterplay-keys.json` con `S3_ADDRESSING_MODE` y `SAVE_STORAGE_PROVIDER` además de las claves (se listaron solo los nombres y las longitudes; el fichero se borró al acabar).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `REC-21`                      | **OK**        | Cada tarjeta dice de dónde sale: Twitch («Get it at the Twitch developer console (dev.twitch.tv/console) → Applications → Register your application», «the client secret appears when you press New Secret there»), SteamGridDB («profile → Preferences → API»), Anthropic («console.anthropic.com → API keys → Create key», «starting with sk-ant-», «shown only once»), Steam («steamcommunity.com/dev/apikey», qué es el SteamID64), RetroAchievements («Settings → Keys»), R2 y S3 (qué es el endpoint, la región y el bucket). Nada muestra un valor de clave por defecto: con las claves guardadas, los campos solo llevan «…» (`m1-v19-b2-chk5`). Qué dice cuando está mal: IGDB, Anthropic y S3 lo dicen con motivo; **SteamGridDB, Steam y RetroAchievements callan** (`V19-7`). |

- **Veredicto B3: los ocho arreglos, comprobados.** `PAR-15` y `PAR-16`, cerrados.

## Parte C · Biblioteca emparejada

Punto de partida: antes de salir de la línea sin claves se guardó **`103-v19b-sin-claves-terminada`** (17:20, con la B hecha, el `hosts` tapado y el S3 falso). Luego se aplicó **`102-emparejada-v18`** (la `.18`, emparejada con el hub de pruebas, al día, app cerrada). Al volver, el reloj de dentro iba a `15:37:59` frente a las 17:21 reales (**−1 h 43 min**, −6189 s): se apagó y encendió «Sincronización de hora» y a los **~30 s** el sesgo era 0 (0,7 s y luego 0,01 s en las comprobaciones siguientes); **la app no se abrió hasta entonces**. Equipo `AP-PLAYTEST`. El `hosts` de ese punto no lleva ninguna línea; el proxy de puertos `127.0.0.1:8787 → 172.23.60.145:8787` (el hub de pruebas de `afterplay-dev`, que seguía en esa dirección) estaba puesto y el hub contestó 200. Los instaladores copiados a `C:\Playtest` se perdieron con la vuelta: se recopió la `.19` (SHA-256 `6BB4F0BA…C644`, igual dentro y fuera).

La biblioteca emparejada tiene ~28 juegos, sesiones, Plan y los dispositivos «AP-PLAYTEST», «AP-PLAYTEST-2» y «Phone». Settings › Sync, con la `.18` abierta: «Up to date · Paired with 127.0.0.1:8787 · last sync just now».

### C1 · Actualizar a la `.19` con un juego cronometrado

**Compilación**: la **`.19`** (a las 17:21, cuando se hizo, en `D:\AfterplayPlaytest\builds\` no había nada más nuevo). **La `.20` apareció a las 17:28** (carpeta con `win-unpacked`) y su instalador a las 17:29:43; como el estado final pide la más nueva, **se repitió el paso con la `.20`** (segunda tabla de abajo). Instalador `.20`: 159 382 610 B, SHA-256 `76DA9FF3…E9E4`, igual dentro y fuera.

- Con la `.18` en marcha (arrancada con `Start-PlaytestApp`) se abrió la ficha de «Limbo» (juego a mano, `C:\Juegos\Limbo2\Limbo2.exe`) y se pulsó **Play** a las 16:23:28,8 Z; el juego falso arrancó a las **16:23:29,446 Z**. Un minuto después (16:24:28,7 Z) se lanzó **a mano, como una persona** (clic en el instalador con `explorer.exe`, sin `/S`) el instalador de la `.19`.
- Resultado: sin ninguna pregunta, la `.18` se cerró sola, se instaló y **la `.19` volvió a abrirse sola** (a los ~45 s del lanzamiento ya había una app nueva con la versión `2.0.0-playtest.19` en el ejecutable y la ventana en Home con «Limbo · Playing now · 00:02:21 this session» y la barra «Stop timing» con «since 17:23»). El juego falso **no se tocó** y siguió vivo toda la actualización. (Mi guion de muestreo no llegó a arrancar —un descuido mío con el ayudante—, así que no hay línea de tiempo de la desaparición y vuelta de la app; lo medido es solo lo anterior. Los tiempos finos de la actualización están en A1/A2.)
- Cerré el juego **limpiamente** (`CloseMainWindow`) a las 16:26:00,294 Z. La base (copia leída dentro de la máquina) tiene **una sola sesión** con inicio a las 16:23:29,455 Z y fin a las **16:26:01,407 Z**, `durationSec = 152`, `startedBy = play`, `closedBy = owner` (y ninguna otra sesión desde las 16:13 Z): el registro del juego falso dice **150,85 s**, así que el inicio coincide (+0,009 s), el fin llega **1,1 s** tarde y la duración sobra **1,2 s**. Dentro de la tolerancia (§5.1). **Una sesión continua, no dos.**
- Settings › Sync tras cerrar y reabrir la app con el puerto del conductor: «Up to date · Paired with 127.0.0.1:8787 · last sync just now»; los tres dispositivos siguen. El pie de Home vuelve a «Synced» (no se miró el hub por dentro para ver la sesión).
- Observación sin aislar: justo tras la actualización, al lado de la ventana principal había abierta una **segunda ventanita «Afterplay · Tonight»** (el panel pequeño); tras reiniciar la app a mano no volvió a salir. No se pudo comprobar si la abrió el reinicio por el instalador o si ya estaba abierta en el punto de control.
- **Repetición con la `.20`** (la más nueva al acabar; la `.19` estaba instalada y emparejada, y «Limbo» otra vez con Play a las 16:30:41,6 Z; juego falso `start` a las 16:30:41,621 Z). Instalador `.20` lanzado con `explorer.exe` a las **16:31:42,2 Z** (a los 60 s). Muestreo de procesos desde el anfitrión, ~1 s de resolución (`m1-v19b-c1b-*`): el proceso del instalador existe a **+14,4 s** (lo que tarda `explorer` en abrirlo), la app pasa de 4 procesos a **0 a +19,6 s** (a +15,5 s ya se veía un quinto proceso), vuelve a haber un proceso a **+35,0 s** y cinco a +36,0 s (el instalador ya no existe); a +39 s, cuatro. El juego falso **siguió vivo en todas las muestras**. Sin ninguna pregunta.
  - Cerrado el juego limpiamente a las 16:33:23,617 Z (`stop`). La base tiene **una sola sesión** desde las 16:30:41,600 Z hasta las **16:33:23,934 Z**, `durationSec = 162`, `closedBy = owner`: inicio −0,02 s, fin +0,32 s, duración +0,3 s frente a los 162,0 s del registro del juego. **Una sesión continua.**
  - Con la `.20` en marcha y reiniciada con el puerto: Settings › About «Afterplay 2.0.0-playtest.20» y Settings › Sync «Up to date · Paired with 127.0.0.1:8787 · last sync just now».
- **Veredicto C1: arreglado** con las dos compilaciones (`V17-1`/`INS-H3` también para el caso con un juego cronometrado: una sola sesión, cierre y reapertura solos; la sesión acaba cuando se cierra el juego).

### C2 · Integrations con las claves reales (solo estados)

- Nunca se abrió el contenido de una clave: solo texto de la página (los campos de un grupo guardado llevan «…»), sin capturas de esa pantalla y sin árbol de accesibilidad (que incluiría valores).
- Cerrados, los seis grupos salen **Configured** (IGDB, SteamGridDB, Cloud saves, Anthropic, Steam, RetroAchievements), y en «What each key unlocks» todos **Ready** salvo «Cloud saves · **Not checked yet**» (el destino acaba de reiniciarse; no se ha probado en esta sesión). Abierto «Cloud saves»: «Not checked yet: saving keeps the keys, it doesn’t try them.» + **«Check now»**; el direccionamiento aparece como «Path style».
- «Check now» (una vez, contra el destino real): **«Reachable — the bucket answered with these keys.»** + «Check again».
- Cada tarjeta dice de dónde sale su clave (los textos «Get it at …» de B3); ninguna muestra un valor de clave por defecto.
- **Veredicto C2: correcto** (`CLV-H5` con las claves reales).

### C3 · Regresiones rápidas con datos de verdad

- **Ctrl K con una errata**: «Stardw Valey» → «Did you mean · Stardew Valley · Playing · 5m»; «Outr Wilds» → «Did you mean · Outer Wilds». Sigue ofreciendo «Ask your library» con Tab. Sin errores en la consola de la ventana.
- **Sessions abierta diez veces seguidas** (Home → Sessions, ×10): la pantalla estaba con su texto («Your building…»/«Diary») a **30–112 ms** de llegar a ella (una vez ya pintada al medir); cada navegación tardó 5–37 ms. Sin ralentización con las repeticiones.
- **Juegos a mano de esta biblioteca**: en Library, «Quimera Escaneo» enseña las iniciales **«QE»** sobre el fondo rayado (`m1-v19b-c3-home\lib-quimera.png`); en el pie de Home, los juegos a mano sin tiempo («Zorzal Manual Dos · not timed») salen como texto, sin caja rota. En el panel «Tonight», los que no tienen portada llevan un icono de mando (ver `V19-4`). No pude llevar un juego a mano a las tres cajas de delante de «In your hands» sin tocar datos, así que **las iniciales sobre Home de esta biblioteca no las vi** (sí en B1).
- **Veredicto C3: correcto.**

### Estado final

- **Punto de control aplicado**: `102-emparejada-v18`; después, instaladas encima la `.19` y la **`.20`** (la más nueva). Se creó `103-v19b-sin-claves-terminada` (línea sin claves con la B hecha); ningún punto de control se borró.
- **Versión instalada**: `2.0.0-playtest.20`, **emparejada y al día** («Up to date · Paired with 127.0.0.1:8787 · last sync just now»), proxy de puertos `127.0.0.1:8787 → 172.23.60.145:8787` en su sitio.
- **Aplicación**: abierta con el puerto del conductor (`--remote-debugging-port=9222` escuchando) y en `#/home`; **ningún juego falso en marcha**; sin líneas de `hosts` de la prueba (el punto 102 no las tenía).
- **Reloj**: corregido antes de abrir la app y comprobado al final: sesgo de 0,01 s con el anfitrión; integración de hora activada.
- **Cuenta de peticiones con clave inventada a servicios reales** (todas en la línea sin claves, ninguna en la emparejada): ver B2.

## Encontrado al comprobar

### V19-1 · Tras elegir la copia en el diálogo de arranque, la ventana a veces se queda oculta en la bandeja

- Tipo y gravedad: Fallo · G3
- Pasos: con «Start with Windows» encendido y `Afterplay2.db` apartada (con copia automática en `backups`), abrir la app con doble clic en el acceso directo: «Afterplay couldn’t find your library.» → Intro (usa la copia).
- Esperado: la app abre su ventana con la biblioteca restaurada.
- Ocurre: en 2 de 5 pasadas (las dos con «Start with Windows» encendido; con él apagado 0 de 2) la base se restauró pero **la ventana principal no apareció**: la app quedó en la bandeja. Un clic en el icono de la bandeja la saca; en la primera, un segundo doble clic en el acceso directo no la sacó. Para quien lo vive, la app «no abre».
- Evidencia: `m1-v19-a6`, `m1-v19-a6-sww`, `m1-v19-a6-sww2`.
- Se repite: 2 de 5
- Sospecha de causa: la app arrancó con `--hidden` (como la entrada de inicio) y el camino «usar la copia» no la muestra; no mirado.
- Estado: abierto

### V19-2 · Durante una actualización pasan hasta ~23 s sin ninguna ventana a la vista

- Tipo y gravedad: Roce · G4
- Pasos: `.14` → `.19` interactivo, con la ventana a la vista (A1).
- Esperado: o la barra de progreso o la app, sin huecos largos.
- Ocurre: el progreso desaparece a +10,4 s y la app nueva no está a la vista hasta +34,5 s (~23 s con la pantalla sin nada de Afterplay); desde la `.16` y la `.19` los huecos son de ~7 s. Se ve como si la instalación hubiera fallado.
- Evidencia: `m1-v19-ins1` (`a-14visible`, `b-14bandeja`, `c-16visible`), `ins2`.
- Se repite: 1 de 3 el hueco largo (el primero, desde la `.14`); 3 de 3 el corto.
- Estado: abierto

### V19-3 · Arrancar la app a mitad de la instalación: el instalador espera ~21 s en silencio y luego la cierra

- Tipo y gravedad: Roce · G4
- Pasos: instalador interactivo en marcha; a +0,9 s (antes de que borre nada) abrir Afterplay.
- Esperado: o un aviso claro o que la ventana de la app no tape el progreso.
- Ocurre: la ventana de la app sale encima de la barra de progreso, el instalador espera unos 21 s sin ningún aviso (solo parpadea el botón de la barra de tareas), y luego cierra la app y sigue. A +2,4 s el `.exe` ya no existe y arrancarlo da `ENOENT`.
- Evidencia: `m1-v19-ins3c-d09`.
- Se repite: 1 vez
- Estado: abierto

### V19-4 · Un juego a mano no lleva sus iniciales en el lomo de la ficha ni en la banda del Journey

- Tipo y gravedad: Roce · G4
- Pasos: añadir un juego a mano (sin claves) y abrir su ficha, Stats › Journey y el panel «Tonight».
- Esperado: las iniciales como portada en todas partes (la decisión de `SCK-H1`).
- Ocurre: Home, Library y TV ya llevan «ST»/«M»/«QE». Pero el **lomo pequeño junto al título de la ficha** es un rectángulo marrón oscuro sin nada, la **banda del mes en el Journey** pone un icono de mando sobre un degradado y los «Recently played» del panel «Tonight» llevan un icono de mando en una caja. No hay cajas rotas; son tres sitios donde no se ve la inicial.
- Evidencia: `m1-v19-b1-alta4\zoom-portada.png`, `m1-v19-b1-journey\journey.png`, `m1-v19-b1-pantallas\library.png` (para comparar), `m1-v19b-c3-home`.
- Se repite: siempre
- Estado: abierto

### V19-5 · Un fallo de red al buscar el App ID deja en la consola un mensaje interno

- Tipo y gravedad: Roce · G4
- Pasos: guardar un «Steam App ID» a mano con la red de Steam cortada.
- Esperado: una línea que diga que no se pudo contactar con SteamGridDB.
- Ocurre: `[sgdb] fallo buscando el appid …: Cannot read properties of undefined (reading 'data')`: el error de una respuesta que no llegó se trata como si hubiera llegado. Solo está en la consola; la pantalla dice «Steam App ID saved».
- Evidencia: consola filtrada por `[sgdb]`, `m1-v19-b2-appid3`.
- Se repite: 1 de 1
- Estado: abierto

### V19-6 · En el modo TV, las letras sueltas hacen de botones del mando: tres arranques de golpe y cuatro «Beaten»

- Tipo y gravedad: Roce · G4
- Pasos: en Big Picture, pulsar Ctrl K y teclear una frase (como se haría en la ventana normal).
- Esperado: nada (Ctrl K no existe en TV) o que no se ejecute nada.
- Ocurre: las letras mandan órdenes del mando: «a» activa el botón elegido. Con «Play» elegido, el juego falso **arrancó tres veces en 2 s** (3 procesos), y con el estado marcado, «Saltmarsh Tales is marked as Beaten» salió **cuatro veces** (cuatro «finishes»). De rebote, Home dice «Finished in 2026 · **4 games**» por **un** juego terminado cuatro veces, mientras Stats dice «4 finishes».
- Evidencia: `m1-v19-b1-ctrlk` (`larga.txt`), `m1-v19-b1-tvsalida`, registro del juego falso (tres `start` en 2 s), `m1-v19-b2-dna1` («4 finishes»).
- Se repite: 1 de 1 (el resto de datos de esa biblioteca quedó así)
- Sospecha de causa: el botón «Play» de TV no se bloquea tras la primera pulsación y el estado se aplica una vez por pulsación.
- Estado: abierto

### V19-7 · Con una clave inválida, SteamGridDB, Steam y RetroAchievements no dicen nada

- Tipo y gravedad: Roce · G4
- Pasos: con claves inventadas y un juego con App ID, «Sync now» en Settings › Achievements; «Change cover» con una clave de SteamGridDB inventada.
- Esperado: un aviso de que la clave no vale (como ya hacen IGDB y Anthropic).
- Ocurre: Steam contestó y la pantalla dice «0 of 0 achievements unlocked, across 0 of 1 games with achievements · 1 games synced of 1 · 0 games failed» (parece un juego sin logros); SteamGridDB: «No images found for this game.»; RetroAchievements: el 401 queda solo en la consola (`[ra] fallo en la pasada de arranque`), sin nada en pantalla. Con la red cortada, en cambio, sí sale «1 game failed to sync — retry just those».
- Evidencia: `m1-v19b-int62`, `m1-v19b-int39`, consola filtrada `[ra]`.
- Se repite: 3 de 3
- Estado: abierto (es la sospecha `S-STEAM-2`, ahora confirmada)

### V19-8 · «Ready» y «Configured» salen para claves que nunca se han probado; solo el almacenamiento dice «Not checked yet»

- Tipo y gravedad: Roce · G4
- Pasos: guardar claves inventadas y abrir Settings › Integrations.
- Esperado: el mismo «Not checked yet» + «Check now» para cada servicio, o que «Ready» no prometa más de lo que sabe.
- Ocurre: Anthropic sale «Ready» aunque Anthropic rechaza la clave (y la rechazó en Ctrl K y en Stats); lo mismo SteamGridDB, Steam y RetroAchievements. Solo «Cloud saves» tiene «Not checked yet» y «Check now» (`CLV-H5`).
- Evidencia: `m1-v19-b2-guardar` (`tras.txt`), `m1-v19-b2-ask1`, `m1-v19-b2-dna3`.
- Se repite: siempre
- Estado: abierto

### V19-9 · Con permiso de escritura denegado, el aviso habla de credenciales

- Tipo y gravedad: Roce · G4
- Pasos: S3 con un usuario de solo lectura (modo `ro` del S3 falso), «Back up now».
- Esperado: algo como «tu almacenamiento no te deja escribir» (permiso).
- Ocurre: «Your cloud storage turned down the saved credentials. Check them in Settings → Integrations.», igual que con una firma mala; la persona va a rehacer las claves cuando el problema es el permiso del usuario.
- Evidencia: `m1-v19-b2-par12`, `m1-v19-b2-par11`.
- Se repite: 1 de 1
- Estado: abierto

## Dónde se paró

Todo el encargo hecho. Sin comprobar: el arranque en frío de verdad de `INS-H2` (no se puede enfriar el disco sin reiniciar), `TLK-140` entero y `INT-86` (piden una clave buena), y las iniciales sobre Home en la biblioteca emparejada. Con la `.20` solo se repitió C1 (actualizar con un juego cronometrado) y se comprobó que sigue emparejada; B, C2 y C3 se hicieron en la `.19`.
