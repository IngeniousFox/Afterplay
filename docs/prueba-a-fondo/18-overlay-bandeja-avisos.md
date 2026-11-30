[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §18. Overlay, bandeja del sistema y avisos (`OVL`)

### §18.1 Análisis

Lo que la app enseña fuera de su ventana: una capa encima del juego (el overlay o HUD), el icono de la bandeja del sistema y el aviso de que acabas de jugar.

**Overlay** (`src/main/windows/overlay.ts`; renderer `src/renderer/src/overlay/OverlayHud.tsx`). VERIFICADO salvo marca.

| Regla | Valor |
| --- | --- |
| **Apagado de serie.** Settings › General › tarjeta «In-game overlay» › «Show the overlay in games». Con él encendido aparece «Shortcut» («Works only while a game is running. Click the combo and press a new one to change it.»), botón con el atajo («Press a combo…» mientras graba). | Atajo por defecto `Ctrl + Shift + Space` |
| El grabador exige un modificador y acepta letras, Espacio, 0-9 y F1-F24; Esc o perder el foco cancelan. | — |
| Atajo ocupado por otro programa: «Shortcut in use by another app. Pick a different combo.» Solo puede salir con un juego en marcha (el atajo se registra entonces). | — |
| Se **arma** (atajo global + mando + ventana precalentada) cuando el vigilante ve al menos un juego con sesión (no emuladores sin asignar), o en el acto al pulsar Play en un juego no emulado. Se **desarma** cuando el vigilante deja de verlo. | ≤ 5 s tras ver o perder el proceso |
| Gracia de Play: tras Play, los «cero juegos» del vigilante no desarman durante 90 s; pasado ese tiempo sin ver el juego, se desarma (`[overlay] el juego no aparecio dentro de la gracia del boton Play: desarmo`). | 90 s |
| Ventana: transparente, sin marco, siempre encima (nivel «screen-saver»), fuera de la barra de tareas, 1 px más grande por cada lado que el monitor donde está el **cursor**. En reposo no recibe clics ni foco. | — |
| Abrir: espera el aviso de listo del HUD (máx. 3 s), manda el estado, enseña a los 32 ms y toma el foco. | 3000 ms / 32 ms |
| Cerrar: el atajo otra vez, Guía o B del mando, Esc, clic fuera del panel, «Back to game», o perder el foco pasados 450 ms. El control vuelve al juego al instante; lo visual a los 230 ms. | 450 ms / 230 ms |
| HUD: panel de 440 px arriba a la derecha; «Afterplay», hora y día; carátula, título, «Session since HH:MM», cronómetro, «Xh total», «N session(s)», «Longest X»; pestañas «Session» y «History {N}» (cada apertura vuelve a «Session»); «Quick note» con «saved to this session», marcador «Jot it down while it's fresh — where you left off, what to do next…», pista Ctrl+Enter «saves», «Save note» → «Saved»; error «Could not save the note — try again.»; «Achievements» si hay; pie «B closes», «Esc or {atajo}», «Back to game». | — |
| Juego que se enseña: el primero en vivo de la lista (`OverlayHud.tsx`). | — |
| Nunca para juegos emulados (Play) ni sesiones de emulador sin asignar. | — |
| Renderer del HUD caído: se destruye y se recrea en la siguiente invocación. | — |

**Bandeja del sistema** (`src/main/tray/tray.ts`): texto «Afterplay» o «Afterplay — <título>, <título>» con lo que esté en marcha; se refresca en cada ciclo del vigilante (5 s). Para un emulador sale su **nombre de emulador** aunque la sesión esté asignada. Menú «Open Afterplay», «Quit»; clic abre.

**Aviso de sesión cerrada** (`src/main/windows/sessionClosedNotice.ts`; `src/renderer/src/hooks/useSessionClosedToast.tsx`). Solo cuando el vigilante cierra una sesión asignada a un juego porque su proceso murió; **no** al bloquear, al salir, al reconciliar, con el barrido de 120 s, ni tras un Stop o un cambio de estado que ya la cerró.

| Si la ventana… | Sale | Texto |
| --- | --- | --- |
| está a la vista y no minimizada | toast dentro de la app, 15 s; uno solo (el nuevo reemplaza al anterior) | «Session ended», el título, la duración, «· <h> total»; banda de récord; «Add note», «Open game», ✕ «Dismiss»; «How did it end?» con estados → «Marked as <estado>»; tras la nota «Saved — you'll see it when you come back.» |
| está escondida en la bandeja **o minimizada** | notificación de Windows, con sonido | título: el del juego; cuerpo: «<1h 47m / 12m> played», más « · your longest session yet» si es la más larga. Mínimo «1m». Clic: trae la ventana y abre la página del juego con la sesión resaltada, sin toast. |

Además, cada cierre avisado encola el refresco de logros del juego (§23).

### §18.2 Riesgos

1. **La capa sin partida detrás**: alwaysOnTop a pantalla completa que roba el foco y los clics (gracia de Play, emulador asignado en caliente, HUD sin juego en vivo).
2. **Atajo global**: secuestra la combinación en todo el sistema mientras se juega; combos peligrosos aceptados por el grabador.
3. **El aviso que no se ve**: ventana minimizada, «No molestar», notificaciones recolectadas.
4. **Varios juegos o varios monitores**: el HUD elige el primero en vivo; los bounds siguen al cursor.
5. **La nota rápida se pierde** al cerrar sin guardar.

### §18.3 Casos

#### §18.3.1 Overlay: armado y desarmado

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `OVL-01` | 2 | M | `30·P0` | Abro Settings › General con el overlay apagado. | «Show the overlay in games» apagado; la fila «Shortcut» no aparece. | Pantalla |
| `OVL-02` | 1 | M | `40·P1 + overlay ON` | Sin juegos en marcha, pulso `Ctrl+Shift+Space`. | No pasa nada (el atajo no está registrado). Otra app enfocada recibe la combinación. | Captura |
| `OVL-03` | 1 | M | `40·P1 + overlay ON` | Lanzo Lantern Hollow (#1) por fuera, espero 6 s y pulso el atajo. | Se abre la capa con el HUD de Lantern Hollow: «Session since HH:MM» y el cronómetro avanzando. | Captura del canal C |
| `OVL-04` | 1 | M | `40·P1 + overlay ON` | Lanzo Lantern Hollow por fuera y pulso el atajo **antes** de 1 s. | No se abre (el vigilante aún no lo ha visto). A los ≤ 5 s sí. | Captura |
| `OVL-05` | 1 | M | `40·P1 + overlay ON` | Pulso Play en Lantern Hollow y el atajo al instante (< 1 s). | Se abre la capa (armado por Play, sin esperar al vigilante). | Captura |
| `OVL-06` | 1 | M | `40·P1 + overlay ON` | Cierro Lantern Hollow; a los 6 s pulso el atajo. | No pasa nada (desarmado). | Captura |
| `OVL-07` | 1 | M | `40·P1 + overlay ON` | Pulso Play en Pinwheel (#8, sale a los 2 s). Pruebo el atajo a los 10 s, a los 60 s y a los 100 s. | A los 10 s y 60 s abre la capa (sin juego detrás: precio asumido, `overlay.ts`). A los 100 s ya no. Se apunta qué enseña la capa sin juego en vivo. | Capturas; registro de la app (`desarmo`) |
| `OVL-08` | 1 | M | `40·P1 + overlay ON` | Pulso Play en Pinwheel y bloqueo la pantalla antes de 5 s. Espero 3 min y desbloqueo. Pulso el atajo. | No abre nada: la gracia caducó sola aunque el vigilante estuviera parado. [CICATRIZ, `overlay.ts`: con Win+L el atajo quedaba vivo horas] | Captura |
| `OVL-09` | 1 | M | `40·P1 + overlay ON` | Lantern Hollow en marcha y la capa cerrada. Win+L y desbloqueo. Pulso el atajo a los 6 s. | Abre (el juego sigue y el vigilante vuelve a armar). | Captura |
| `OVL-10` | 1 | M | `40·P1 + overlay ON` | Pulso Play en un juego marcado como emulado (ruta a `EmuFalso.exe`). Pulso el atajo. | No se abre nada; el emulador no pierde el foco. [CICATRIZ, `ipc/sessions.ts`] | Captura |
| `OVL-11` | 1 | M | `40·P1 + overlay ON` | `EmuFalso.exe` abierto (pendiente sin asignar). Pulso el atajo. | No se abre nada. [CICATRIZ, `startup.ts`: ventana transparente de cero píxeles que robaba el foco] | Captura |
| `OVL-12` | 1 | M | `40·P1 + overlay ON` | Tras OVL-11, asigno la pendiente «Live» a un juego emulado. Espero 6 s y pulso el atajo. | **SOSPECHA:** ahora se arma y la capa se abre encima del emulador. Lo correcto, según `ipc/sessions.ts`: no armarse para emuladores. Se apunta qué pinta el HUD. | Captura |
| `OVL-13` | 2 | M | `40·P1 + overlay ON` | Lantern Hollow en marcha. Apago «Show the overlay in games». Pulso el atajo. | No abre; la combinación vuelve a llegar a otras apps. Al encenderlo de nuevo, el atajo funciona sin reiniciar el juego. | Captura |
| `OVL-14` | 2 | M | `40·P1 + overlay ON` | Con Lantern Hollow en marcha, cambio el atajo a `Ctrl+Alt+O`. Pruebo el viejo y el nuevo. | El viejo ya no abre; el nuevo sí. El pie del HUD dice el atajo nuevo. | Captura |
| `OVL-15` | 2 | M | `40·P1 + overlay ON` | Una app propia de prueba registra `Ctrl+Shift+Space`. Lanzo Lantern Hollow y abro Settings › General. | «Shortcut in use by another app. Pick a different combo.» Al elegir otro combo libre, el aviso desaparece. | Pantalla |
| `OVL-16` | 2 | M | `40·P1 + overlay ON` | Tras OVL-15, cierro el juego y vuelvo a Settings. | El aviso de conflicto ya no sale. [CICATRIZ, `overlay.ts`: la bandera se quedaba pegada] | Pantalla |
| `OVL-17` | 3 | A | `40·P1 + overlay ON` | Con la app cerrada, pongo en `config.json` `"overlayShortcut": "NoEsUnAtajo"`. Lanzo Lantern Hollow y miro Settings. | **SOSPECHA:** dice «Shortcut in use by another app…» aunque el problema es que no es un atajo válido. Lo correcto: decir que el atajo no vale. | Pantalla; registro de la app (`accelerator inválido`) |
| `OVL-18` | 2 | M | `40·P1 + overlay ON` | Grabo como atajo `Shift+A`. Lanzo Lantern Hollow y escribo una «A» mayúscula en el Bloc de notas. | **SOSPECHA:** la «A» abre la capa en vez de escribirse. Lo correcto: el grabador no acepta combinaciones que secuestran la escritura. | Captura |

#### §18.3.2 Overlay: abrir, usar y cerrar

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `OVL-19` | 1 | M | `40·P1 + overlay ON` | Lantern Hollow en marcha. Abro la capa la primera vez. | Aparece ya compuesta (sin fogonazo negro ni banda vacía arriba) y en su sitio, a la primera pulsación. [CICATRIZ, `overlay.ts`: «no abre hasta la tercera pulsación», «sale en negro», «abre desplazada»] | Capturas cada 100 ms |
| `OVL-20` | 1 | M | `40·P1 + overlay ON` | Con la capa abierta: Esc. Luego abro y pulso «Back to game». Luego abro y hago clic fuera del panel. | Las tres cierran. El juego recupera el foco y los clics al instante. | Capturas |
| `OVL-21` | 1 | M | `40·P1 + overlay ON` | Con la capa abierta, Alt+Tab a otra app. | Se cierra sola. | Captura |
| `OVL-22` | 2 | M | `40·P1 + overlay ON` | Mothlight (#16, sin bordes a pantalla completa). Abro y cierro la capa cinco veces. | Siempre cubre la pantalla entera sobre el juego y se cierra; el juego no cambia de modo ni parpadea. | Capturas |
| `OVL-23` | 1 | M | `40·P1 + overlay ON` | Escribo «Jefe del tercer piso» en «Quick note» y pulso «Save note». | El botón pasa a «Saved»; la nota queda en la sesión abierta. | Pantalla; copia de la base (`sessions.note`) |
| `OVL-24` | 2 | M | `40·P1 + overlay ON` | Escribo una nota y pulso Ctrl+Enter. | Se guarda igual que con el botón. | Copia de la base |
| `OVL-25` | 2 | M | `40·P1 + overlay ON` | Escribo una nota sin guardar y pulso Esc. Vuelvo a abrir. | **SOSPECHA:** el borrador se ha perdido. Lo correcto: conservarlo o avisar. | Captura |
| `OVL-26` | 2 | M | `40·P1 + overlay ON` | Pestaña «History {N}». Cierro y vuelvo a abrir. | Vuelve a «Session». | Captura |
| `OVL-27` | 2 | M | `40·P1 + overlay ON` | Lantern Hollow y Tidewatch en marcha a la vez. Abro la capa. | **SOSPECHA:** enseña solo uno (el primero de la lista). Lo correcto: el que tiene el foco, o los dos. Se apunta cuál sale. | Captura |
| `OVL-28` | 2 | M | `40·P1 + overlay ON` | Mato el proceso renderer del HUD (subproceso de Afterplay) desde el Administrador de tareas. Pulso el atajo. | La capa se recrea y abre (puede tardar hasta 3 s). | Captura; registro de la app (`renderer caído`) |
| `OVL-29` | 2 | M | `40·P1 + overlay ON` | Con la sesión cerrada (Stop) y el juego aún abierto, abro la capa. | «Quick note» deshabilitada (no hay sesión abierta). Se apunta qué dice el HUD. | Captura |
| `OVL-30` | 2 | M | `40·P1 + overlay ON` | Reducir movimiento activado en Windows. Abro la capa. | La entrada es más corta (160 ms en vez de 340 ms) y sin animaciones largas (§2.5). | Capturas |
| `OVL-31` | 2 | M | `40·P1 + overlay ON` | Botón Guía o B de un mando. | `BLOQ por entorno` (§4.10): sin mando. | — |
| `OVL-32` | 3 | M | `40·P1 + overlay ON` | Dos monitores: abro la capa con el cursor en cada uno. | `BLOQ por entorno` si la máquina no tiene dos pantallas. Lo esperado: la capa cubre el monitor del cursor. | — |

#### §18.3.3 Bandeja del sistema

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `OVL-33` | 2 | M | `40·P1` | Paso el ratón por el icono sin juegos. | «Afterplay». | Captura |
| `OVL-34` | 2 | M | `40·P1` | Con Lantern Hollow y Tidewatch en marcha. | «Afterplay — Lantern Hollow, Tidewatch» en ≤ 5 s del arranque de cada uno; al cerrar uno, desaparece de la lista en ≤ 5 s. | Capturas |
| `OVL-35` | 3 | M | `40·P1` | `EmuFalso.exe` asignado en caliente a un juego. | **SOSPECHA:** dice «Afterplay — EmuFalso», no el juego. Lo correcto: el título del juego. | Captura |
| `OVL-36` | 3 | M | `40·P1` | Seis juegos con títulos de 30 caracteres en marcha a la vez. | **SOSPECHA:** el texto se corta (Windows limita el tooltip). Se apunta dónde. | Captura |
| `OVL-37` | 2 | M | `40·P1` | Bloqueo con un juego en marcha y desbloqueo. | Durante el bloqueo el texto vuelve a «Afterplay»; tras desbloquear, en ≤ 5 s, vuelve a tener el juego. | Captura |

#### §18.3.4 Aviso de sesión cerrada

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `OVL-38` | 1 | M | `40·P1` | Ventana a la vista. Lantern Hollow 2 min y lo cierro. | En ≤ 5 s un toast «Session ended» con «Lantern Hollow», ~2 min, «Add note», «Open game» y «How did it end?». Desaparece solo a los 15 s. | Capturas |
| `OVL-39` | 1 | M | `40·P1` | En el toast, «Add note», escribo y guardo. | «Saved — you'll see it when you come back.»; la nota queda en la sesión. | Pantalla; copia de la base |
| `OVL-40` | 2 | M | `40·P1` | En el toast, elijo un estado en «How did it end?». | «Marked as <estado>»; el juego cambia de estado. | Pantalla |
| `OVL-41` | 2 | M | `40·P1` | Cierro Lantern Hollow y, a los 10 s, Tidewatch. | Un solo toast, el de Tidewatch (reemplaza al otro). La nota de Lantern Hollow se puede seguir escribiendo desde su sesión. | Capturas |
| `OVL-42` | 1 | M | `40·P1` | Ventana **minimizada** en la barra de tareas. Lantern Hollow 2 min y cierro. | Notificación de Windows con título «Lantern Hollow» y cuerpo «2m played». [CICATRIZ, `sessionClosedNotice.ts`: minimizada contaba como visible y el aviso se perdía] | Captura del canal C |
| `OVL-43` | 1 | M | `40·P1` | Ventana escondida en la bandeja. Lantern Hollow 1 h 47 min (reloj real o viaje sin red) y cierro. | Notificación «1h 47m played». | Captura |
| `OVL-44` | 2 | M | `40·P1` | App en la bandeja. Lantern Hollow 20 s y cierro. | Notificación «1m played» (mínimo de 1 min). Se apunta si confunde. | Captura |
| `OVL-45` | 2 | M | `40·P1` | La sesión más larga de siempre de Tidewatch, con la app en la bandeja. | Cuerpo «<dur> played · your longest session yet». | Captura |
| `OVL-46` | 1 | M | `40·P1` | Clic en la notificación de OVL-42. | La ventana aparece y abre la página de Lantern Hollow con esa sesión resaltada; sin toast. [CICATRIZ: pulsarla no hacía nada] | Captura |
| `OVL-47` | 1 | M | `40·P1` | Arranco con `--hidden` (o con Windows), sin abrir la ventana nunca. Juego 1 min y cierro. Clic en la notificación. | La ventana aparece, carga y navega a la página del juego. | Captura |
| `OVL-48` | 2 | M | `40·P1` | Clic en una notificación vieja desde el Centro de actividades, 10 min después. | Igual que OVL-46. | Captura |
| `OVL-49` | 1 | M | `40·P1` | Con la ventana a la vista: Pinwheel por Play (cierre a los 120 s), un bloqueo con juego, un Quit con juego, y un Stop seguido del cierre del juego. | En ninguno de los cuatro sale toast ni notificación. | Capturas |
| `OVL-50` | 3 | M | `40·P1` | «No molestar» de Windows activado, app en la bandeja; cierro un juego. | No se ve la notificación en pantalla; queda en el Centro de actividades. Se apunta como dato. | Captura |
| `OVL-51` | 2 | M | `40·P1` | Juego con título 夜明けの塔 (#12), app en la bandeja. | La notificación enseña el título bien escrito. | Captura |

### §18.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| Una sesión de emulador asignada en caliente arma el overlay, al contrario de lo que pretende el código del Play. | `src/main/watcher/watcher.ts` (`getActiveGameIds`); `src/main/bootstrap/startup.ts` | `OVL-12` |
| Un atajo no válido se presenta como «en uso por otra app». | `src/main/windows/overlay.ts` (`syncShortcut`) | `OVL-17` |
| El grabador acepta combinaciones que secuestran la escritura (`Shift+letra`). | `src/renderer/src/components/layout/OverlaySection.tsx` | `OVL-18` |
| El borrador de la nota rápida se pierde al cerrar la capa. | `src/renderer/src/overlay/OverlayHud.tsx` | `OVL-25` |
| Con dos juegos en marcha el HUD enseña el primero de la lista. | `OverlayHud.tsx` | `OVL-27` |
| La bandeja dice el nombre del emulador aunque la sesión ya sea de un juego; el texto se corta con muchos títulos. | `src/main/tray/tray.ts`; `watcher.ts` | `OVL-35`, `OVL-36` |
| Durante la gracia de Play la capa se abre sin juego detrás. | `overlay.ts` (`PLAY_ARM_GRACE_MS`) | `OVL-07` |
