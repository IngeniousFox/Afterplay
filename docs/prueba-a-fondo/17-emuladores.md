[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §17. Emuladores y bandeja Pending (`EMU`)

### §17.1 Análisis

Para la persona: registra una vez su emulador; cuando lo abre, Afterplay apunta el rato aunque no sepa todavía a qué juego; después, en Sessions, dice de qué juego era («Assign»).

**Registrar** (Settings › Emulators, `src/renderer/src/components/layout/EmulatorsSection.tsx`; `src/main/ipc/emulators.ts`; `src/main/db/v2/queries/sessions/emulators.ts`): tarjeta «Add emulator» («Pick the program that launches your games.»), campos «Name» (ejemplo «e.g. DuckStation, RetroArch…») y «Executable» («Path to the emulator's .exe», con botón para elegir), botón «Add emulator» («Adding…»). Lista «Emulators» con «Remove emulator»; vacía: «No emulators yet. Add the first one with the form.». La ruta es de **este PC** (`emulator_installs`). No se comprueba que el fichero exista (VERIFICADO). Borrar un emulador borra sus instalaciones y sus sesiones **sin asignar**, también la que esté abierta; las asignadas se quedan.

**Detectar** (`src/main/watcher/watcher.ts`, `queries/sessions/start.ts`): el emulador se vigila igual que un juego (§16). Al verlo se abre una sesión **sin juego** (`playthroughId` nulo, `emulatorId` puesto, `startedBy='watcher'`), una sola abierta por emulador y PC. Sin sync previo. Al cerrarse sin asignar: ni aviso de sesión cerrada ni copia de partidas. El texto de la bandeja del sistema dice el nombre del emulador. Los juegos **marcados como emulados** no se vigilan nunca (`watchTargets.ts`).

**La bandeja Pending** (pantalla Sessions, `PendingTray.tsx`): solo sin filtro de dispositivo. Cabecera «Pending sessions», contador y «Emulator time that isn't linked to a game yet. Assign it to the game you were playing.». Cada fila: nombre del emulador, «Live» con punto si sigue abierta, «<fecha · hora> to <hora>», la duración o «running for HH:MM:SS», botón «Assign» y papelera («Delete pending session»; tooltip «Delete» / «E.g. you only opened the emulator to configure it»; deshabilitada en vivo con «A session in progress cannot be deleted»). Avisos fuera: en Home «N emulator sessions are waiting for their game» con «Assign in Sessions»; en Settings «N session(s) waiting» con «Emulator time with no game yet. Assign each one to the game you played.» y «Open Sessions».

**Asignar** («Assign session», `AssignSessionModal.tsx`; `queries/sessions/edit.ts`; `src/main/ipc/sessions.ts`): subtítulo «<emulador> · <fecha · hora> · <h m>»; solo lista juegos marcados como emulados; buscador «Search emulated games…», «N games», «↑ ↓ to browse · Enter to pick», filas «<h> played · N sessions», «No emulated games match "<q>".», fila «Add game…». Sin juegos emulados: «No emulated games in your library yet.» y «Add the game you were playing — it'll be marked as emulated and this session will be assigned to it.» con «Add game». Clic en una fila asigna; Enter solo tras mover el resaltado con las flechas. Error: «Couldn't assign the session — <mensaje>». No se puede cerrar mientras asigna. La regla: el playthrough se decide **a la fecha real de inicio** de la sesión. Se conserva `emulatorId`. Si la sesión ya terminó: copia de partidas y refresco de logros sin aviso flotante. Si sigue viva: el vigilante sigue al emulador y en ≤ 5 s el juego figura en marcha; al cerrar, aviso de sesión cerrada y copia. Errores del servidor, **en español**: «La sesión <id> ya está asignada», «El juego <id> no está marcado como emulado». Si la sesión es propia, sigue abierta y el juego ya tiene otra sesión propia abierta, la base la rechaza (`open_session`).

**Borrar una pendiente** («Delete session», `DeleteSessionDialog.tsx`): «This permanently deletes <…> and its tracked time. It was never assigned to a game, so nothing else changes. This can't be undone.», «Cancel», «Delete session». Solo sin asignar y cerradas.

**El emulador falso** (§5.4): `C:\Emuladores\EmuFalso\EmuFalso.exe`, copia del juego falso. Afterplay no lee nada del emulador: cualquier `.exe` vale. Las ROM de `C:\Roms\` no intervienen en el seguimiento.

### §17.2 Riesgos

1. **Asignar en caliente**: dos registros (emulador y juego) para el mismo rato; es donde ya hubo fallos (cierre de una sesión viva, guarda de restauración abierta, copia perdida: comentarios de `watcher.ts`).
2. **Un juego emulado cuya ruta es el propio emulador**: Play abre sesión del juego y el vigilante otra del emulador; el mismo rato contado dos veces.
3. **Borrar el emulador con su sesión abierta.**
4. **Mensajes de error internos en español** en la interfaz.
5. Pendientes que se quedan «Live» para siempre si algo corta el cierre.

### §17.3 Casos

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `EMU-01` | 1 | M | `30·P0` | Settings › Emulators: «Name» `EmuFalso`, «Executable» con el botón de elegir › `EmuFalso.exe`, «Add emulator». | Sale en la lista con su ruta. Una fila en `emulators` y otra en `emulator_installs` con el dispositivo de este PC. | Pantalla; copia de la base |
| `EMU-02` | 2 | M | `30·P0` | «Add emulator» con «Name» vacío. Luego con «Executable» vacío. | No se crea nada; se apunta el texto que sale (o si el botón está deshabilitado). | Pantalla; copia de la base |
| `EMU-03` | 2 | M | `30·P0` | «Executable» a mano con una ruta que no existe. | **SOSPECHA:** se acepta sin aviso. Lo correcto: avisar de que el fichero no existe. | Pantalla |
| `EMU-04` | 3 | M | `30·P0` | Nombre con 120 caracteres, emoji y comillas. | Se guarda tal cual; la lista lo enseña sin romper la fila (baja de línea). | Pantalla |
| `EMU-05` | 1 | A | `40·P1` | Lanzo `EmuFalso.exe`. Abro Sessions. | En ≤ 5 s una fila en «Pending sessions» con «EmuFalso», «Live» y «running for …». La papelera, deshabilitada. En Home, «1 emulator sessions are waiting for their game» (texto exacto apuntado). | Pantalla; copia de la base (`sessions.playthroughId` nulo, `emulatorId` puesto) |
| `EMU-06` | 1 | A | `40·P1` | Tras EMU-05, cierro el emulador a los 3 min. | La fila deja de estar «Live» y dice su hora de fin y ~3 min. Sin toast ni notificación de sesión cerrada. | Pantalla; copia de la base; registro del juego falso |
| `EMU-07` | 1 | M | `40·P1` | Tras EMU-06, «Assign» › un juego marcado como emulado. | La fila desaparece de Pending; el juego suma ~3 min; la sesión cuelga de un playthrough de ese juego con `emulatorId` conservado. | Pantalla; copia de la base |
| `EMU-08` | 1 | M | `40·P1` | Asigno una pendiente cerrada de hace 3 días (reloj movido al jugarla) a un juego emulado sin playthrough. | El playthrough que se crea empieza en la fecha de la sesión (hace 3 días), no hoy. | Copia de la base (`state_events`, `playthroughs`) |
| `EMU-09` | 2 | M | `40·P1` | «Assign» sin ningún juego emulado en la biblioteca. | «No emulated games in your library yet.» y el botón «Add game». | Pantalla |
| `EMU-10` | 2 | M | `40·P1` | Desde ese modal, «Add game…» y doy de alta un juego. | El alta llega con «emulado» marcado; al crearlo, la sesión queda asignada a él. | Pantalla; copia de la base |
| `EMU-11` | 3 | Z | `40·P1` | En el modal, escribo en «Search emulated games…» algo que no existe; luego pulso Enter sin flechas. | «No emulated games match "<texto>".». Enter sin resaltar no hace nada (se apunta como roce frente al selector de juegos, donde Enter elige el primero). | Pantalla |
| `EMU-12` | 1 | M | `40·P1` | `EmuFalso.exe` abierto («Live»). «Assign» a un juego emulado. Espero 10 s. | El juego figura en marcha en su página. La fila sale de Pending. | Pantalla |
| `EMU-13` | 1 | A | `40·P1` | Tras EMU-12, juego 2 min y cierro el emulador con la ventana de Afterplay a la vista. | Toast de sesión cerrada con el **título del juego**; la sesión tiene la duración total desde que se abrió el emulador. [CICATRIZ, `watcher.ts`: la sesión se cerraba viva y se abría otra] | Pantalla; copia de la base; registro de la app (`[stop] emu:…`) |
| `EMU-14` | 1 | A | `40·P1` | Tras EMU-12, compruebo que el registro de la app no tiene un `[start]` nuevo ni un `[stop]` antes de cerrar el emulador. | Una sola sesión para todo el rato. | Registro de la app; copia de la base |
| `EMU-15` | 2 | M | `40·P1` | Pendiente cerrada › papelera › «Delete session». | El texto incluye «It was never assigned to a game, so nothing else changes.». La fila desaparece; la sesión queda borrada. | Pantalla; copia de la base |
| `EMU-16` | 2 | M | `40·P1` | Pendiente «Live»: intento borrarla. | Papelera deshabilitada con «A session in progress cannot be deleted». | Pantalla |
| `EMU-17` | 1 | M | `40·P1` | Con dos pendientes cerradas y una asignada, «Remove emulator». | Las dos pendientes desaparecen; la asignada sigue en su juego con sus horas. | Pantalla; copia de la base |
| `EMU-18` | 1 | M | `40·P1` | Con `EmuFalso.exe` abierto y su fila «Live», «Remove emulator». Espero 1 min y cierro el emulador. | La fila desaparece; no se abre sesión nueva; la app no da error. | Pantalla; copia de la base; registro de la app (`borrada por fuera`) |
| `EMU-19` | 1 | A | `40·P1` | Abro dos instancias de `EmuFalso.exe` separadas 1 min; cierro una a los 2 min y la otra a los 4 min. | Una sola pendiente, de ~5 min. | Copia de la base |
| `EMU-20` | 2 | A | `40·P1` | Registro `EmuFalso2` (otra copia). Abro los dos emuladores a la vez 2 min. | Dos pendientes, una por emulador. | Pantalla |
| `EMU-21` | 1 | M | `40·P1` | `EmuFalso.exe` abierto 2 min. Win+L 2 min. Desbloqueo y cierro a los 2 min. | Dos pendientes: la primera termina en el bloqueo; la segunda empieza al desbloquear. | Copia de la base |
| `EMU-22` | 1 | M | `40·P1` | `EmuFalso.exe` abierto 3 min. «Quit». Reabro con el emulador ya cerrado. | La pendiente quedó cerrada a la hora del Quit; ninguna fila «Live» fantasma. | Pantalla; copia de la base |
| `EMU-23` | 1 | A | `40·P1` | `EmuFalso.exe` abierto 3 min. Mato Afterplay. Cierro el emulador. Reabro. | La pendiente se cierra en su último latido (~3 min). | Copia de la base |
| `EMU-24` | 2 | A | `40·P1` | Un emulador falso con `exitAfter=2`, lanzado cinco veces. | Ninguna fila «Live» que se quede; filas de ≤ 7 s o ninguna. | Pantalla |
| `EMU-25` | 1 | M | `40·P1` | Un juego marcado como emulado con ruta `EmuFalso.exe`. Pulso Play. Juego 3 min y cierro. | **SOSPECHA:** quedan dos registros del mismo rato: la sesión del juego (`startedBy='play'`, que nadie cierra al salir: sigue «en vivo») y una pendiente del emulador. Lo correcto: un solo registro de ~3 min. | Pantalla; copia de la base |
| `EMU-26` | 2 | M | `40·P1` | Tras EMU-25 sin pulsar Stop, intento asignar la pendiente «Live» a ese mismo juego. | Lo correcto: un mensaje comprensible. **SOSPECHA:** el mensaje es interno («Couldn't assign the session — …» con texto de la base o en español). Se apunta el texto exacto. | Pantalla |
| `EMU-27` | 2 | M | `40·P1` | Asigno una pendiente a un juego **no** emulado (si la interfaz lo permitiera por otro camino, p. ej. Ctrl K). | El modal solo enseña emulados. Si se llega a forzar: «Couldn't assign the session — El juego … no está marcado como emulado»; **SOSPECHA:** texto en español en la interfaz. | Pantalla |
| `EMU-28` | 2 | M | `40·P1` | Registro como emulador el `.exe` de Tidewatch (#3), que también es un juego normal vinculado. Lanzo Tidewatch 2 min. | **SOSPECHA:** salen una sesión del juego y una pendiente del emulador por el mismo proceso. Lo correcto: no dejar registrar como emulador una ruta ya vinculada a un juego, o una sola sesión. | Copia de la base |
| `EMU-29` | 2 | M | `40·P1` | En Sessions, filtro por dispositivo. | La bandeja Pending se oculta. Se apunta si se entiende dónde han ido las pendientes. | Pantalla |
| `EMU-30` | 3 | M | `40·P1` | Pendiente de 20 s: miro su duración en la fila y en el subtítulo de «Assign session». | Se apunta la diferencia («1m» en la fila, «0h» en el modal) como roce del formato único de duración (§2.5). | Pantalla |
| `EMU-31` | 2 | M | `40·P1` | Pendientes de otro dispositivo. | `BLOQ` sin hub de pruebas: va en §27. | — |

### §17.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| No se comprueba que la ruta del emulador exista. | `src/main/db/v2/queries/sessions/emulators.ts` (`createEmulator`) | `EMU-03` |
| Un juego emulado cuya ruta es el emulador cuenta el mismo rato dos veces, y su sesión de Play no la cierra nadie. | `src/main/db/v2/queries/sessions/watchTargets.ts`; `src/main/ipc/sessions.ts` | `EMU-25`, `EMU-26` |
| Errores internos en español llegan a la interfaz. | `queries/sessions/edit.ts` | `EMU-26`, `EMU-27` |
| La misma ruta como juego y como emulador abre dos sesiones. | `src/main/watcher/watcher.ts` (`scan`) | `EMU-28` |
