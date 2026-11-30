[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §25. Settings (`AJU`)

### §25.1 Análisis

Settings es una página con índice a la izquierda y una sección a la derecha, en la ruta `/settings/<sección>`. Sin sección, o con una que no existe, se va a `/settings/general` (VERIFICADO: `src/renderer/src/router.tsx`, `src/renderer/src/screens/Settings.tsx`). Se llega por el engranaje de la barra, por Ctrl K y por los avisos «Settings → Integrations» repartidos por la app.

**Página** (`src/renderer/src/screens/Settings.tsx`):
- Índice de 230 px con el h1 «Settings» y `nav` «Settings sections».
- Al pie del índice: «Afterplay {versión}» y «{nombre del PC} · this PC».
- Cada sección tiene un h2 con su frase y se carga perezosa, con el texto «Loading settings…».
- Por debajo de 1280 px de ancho, una sola columna (`SettingsContent.tsx`).

**Secciones, en orden** (VERIFICADO: `src/renderer/src/components/layout/SettingsSections.ts`):

| Id | Etiqueta | Frase literal |
| --- | --- | --- |
| `general` | General | «How the app behaves: startup, clock, the idle screen and the overlay.» |
| `library` | Library | «How games get into Afterplay, and the images and data they carry.» |
| `emulators` | Emulators | «Programs Afterplay times as games of their own.» |
| `saves` | Saves | «Back up your save files to the cloud, and manage the local copies.» |
| `integrations` | Integrations | «Your API keys, and the services Afterplay talks to.» |
| `sync` | Sync | «Keep your library, sessions and Plan the same on every device.» |
| `achievements` | Achievements & stories | «Your trophies, and the stories Afterplay writes about your playing.» |
| `talk` | Talk | «Talk about games with Claude, with what it looks up in your library and the notes it keeps about you.» (se prueba en §22) |
| `backups` | Backups | «Safety copies of your library database.» |
| `about` | About | «What this PC runs, and where Afterplay keeps its data.» |

**Dónde se guarda cada cosa:**
- `config.json`, en la carpeta de datos de Afterplay. Escritura atómica (VERIFICADO: `src/main/config/store.ts`). Si no se puede leer, la app arranca con los valores de serie y solo lo dice en la consola. El siguiente cambio escribe el fichero entero con esos valores de serie.
- «Start with Windows» va al registro de Windows.
- Las claves van a `credentials.json`, cifrado con DPAPI.
- En la interfaz, casi todos los ajustes se leen una vez y no se vuelven a pedir (`staleTime: Infinity`, `src/renderer/src/hooks/settings.ts`): solo cambian con su propio control.

**Valores de serie** (VERIFICADO: `DEFAULT_CONFIG` en `src/main/config/store.ts`):

| Ajuste | De serie | Sección | Qué acota el proceso principal |
| --- | --- | --- | --- |
| `timeFormat` | `24h` | General | nada |
| `ambientIdleMinutes` | `3` | General | nada (`ipc/settings.ts`) |
| `overlayEnabled` | `false` | General | — |
| `overlayShortcut` | `CommandOrControl+Shift+Space` | General | ignora la cadena vacía |
| Start with Windows (registro) | apagado | General | — |
| `scanFolders` | `[]` | Library | nada |
| `recapVoice` | `friend` | Achievements & stories | se corrige al leer |
| `backupIntervalHours` | `24` | Backups | `max(1, round)` |
| `backupCount` | `5` | Backups | `max(0, round)` |
| `saveStorageProvider` | `cloudflare` | Integrations | `cloudflare` o `s3` |
| Claves (`credentials.json`) | vacías | Integrations | `trim`; vacío = sin clave |

**Tiempos:**

| Qué | Valor |
| --- | --- |
| Confirmación de «Clean up» | 5000 ms |
| Aviso del fichero de claves soltado | 10 s |
| Estado de sync en la interfaz | cada 30 s; menos de 45 s se dice «just now» |
| Copia automática de la base | solo al arrancar, si pasó el intervalo |
| Estado del atajo del overlay | se pide en cada apertura |

**Servicios:**
- IGDB: «Refresh all» y búsqueda.
- Steam o RetroAchievements: «Sync now» de logros.
- Anthropic: historias y trivia. **(gasta)**
- R2/S3: Saves en la nube.
- Hub: Sync, que aquí solo se prueba sin emparejar (§27 hace el resto).
- El motor de copias de partidas (ludusavi) viene en el instalador.
- No hay ningún botón de «probar conexión»: una clave errónea solo se descubre al usar la función.

Este capítulo **no** prueba:
- la bienvenida del primer arranque (§10);
- la migración 1.x→2.0 (§28);
- el overlay en marcha (§18), salvo su tarjeta de ajustes;
- Talk (§22);
- el fallo de cada servicio con una clave mala (§23);
- subir y restaurar partidas (§24).

Aquí va el formulario y su comportamiento.

### §25.2 Riesgos

1. **Borrados sin confirmación.** Hay borrados que no piden confirmación: «Delete this PC's backups from the bucket» (irreversible), «Clean up», quitar una carpeta o un emulador.
2. **«Save keys» con datos viejos.** Un campo vacío borra la clave y el formulario no se resiembra. Con sync, eso se propaga a todos los PCs.
3. **`config.json` ilegible.** Se vuelve a los valores de serie en silencio y el siguiente cambio los graba: se pierden carpetas, formato y ventana.
4. **Valores fuera de lista.** El proceso principal no acota «Ambient» y «How often» se puede cambiar con el teclado estando apagado.
5. **El grabador de atajo** acepta combinaciones globales peligrosas.
6. **Copia automática solo al arrancar.** Con la app días abierta no copia; con el reloj movido puede rotar mal.
7. **Pasadas largas.** «Refresh all», el escaneo de partidas y la migración de bucket sobreviven a salir de Settings; volver a mitad puede desincronizar el botón.
8. **Textos en español** en una interfaz en inglés (copia manual) y nombres propios de producto en avisos genéricos.

### §25.3 Casos

#### §25.3.1 La página y su navegación

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `AJU-01` | 2 | Z | `40·P1` | Pulso el engranaje de la barra. | Se abre `#/settings/general`. El h1 dice «Settings» y el h2 «General», con su frase literal de §25.1. | Pantalla y URL |
| `AJU-02` | 2 | Z | `40·P1` | Navego a `#/settings`. | Redirige a `#/settings/general`. «Atrás» no vuelve a `#/settings` (redirección con `replace`). | URL e historial |
| `AJU-03` | 3 | Z | `40·P1` | Navego a `#/settings/xyz`. | Se ve General, sin pantalla en blanco ni error en consola. | Pantalla y consola |
| `AJU-04` | 2 | Z | `40·P1` | Recorro las diez secciones del índice, una a una. | Cada una pinta su h2 y su frase exacta de §25.1, en el orden de la tabla. La píldora del índice se desliza a la elegida. | Pantalla |
| `AJU-05` | 3 | Z | `40·P1` | Bajo hasta el final de Integrations y pulso «Backups» en el índice. | La nueva sección aparece desde arriba, no a media altura. | Pantalla |
| `AJU-06` | 3 | Z | `40·P1` | Miro el pie del índice. | «Afterplay {versión}» coincide con la versión instalada. «{nombre del PC} · this PC» lleva el nombre de Windows de la máquina. | Pantalla y propiedades del ejecutable |
| `AJU-07` | 2 | Z | `40·P1` | Ctrl K, escribo «integrations», Enter. | Abre `#/settings/integrations`. | Pantalla |
| `AJU-08` | 2 | Z | `40·P1` | Recorro todo Settings solo con Tab, Shift+Tab, Enter y Espacio. | Se alcanza cada control de cada sección. El foco se ve siempre. Ningún control solo responde al ratón. | Pantalla |
| `AJU-09` | 3 | Z | `40·P1` | Ventana a 1280 px de ancho y luego a 1000 px, en Saves e Integrations. | A 1280 px, dos columnas; a 1000 px, una. Ningún texto se corta ni se pisa. | Capturas |
| `AJU-10` | 3 | Z | `40·P1` + reducir movimiento | Con «Mostrar animaciones» desactivado en Windows, cambio de sección varias veces. | Sin deslizamientos ni destellos: cambio inmediato. | Pantalla |

#### §25.3.2 General

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `AJU-11` | 1 | M | `30·P0` | Miro «Start with Windows» en una instalación nueva. | Apagado. No hay entrada de Afterplay en el inicio de Windows. | Pantalla; registro de Windows (`HKCU\...\Run`) |
| `AJU-12` | 1 | M | `30·P0` | Enciendo «Start with Windows». Reinicio Windows. | Afterplay arranca sola al iniciar sesión, oculta en la bandeja, sin ventana. Hay entrada en el inicio con el argumento de arranque oculto. | Bandeja (canal C); registro de Windows; procesos |
| `AJU-13` | 1 | M | tras `AJU-12` | Apago el interruptor. Reinicio Windows. | No arranca sola. La entrada del registro desaparece. | Procesos; registro de Windows |
| `AJU-14` | 2 | Z | `40·P1` | «Quit» desde la bandeja y vuelvo a abrir la app tras encender «Start with Windows». | El interruptor sigue encendido (se lee del sistema, no de `config.json`). | Pantalla |
| `AJU-15` | 1 | Z | `40·P1` | Miro «Time format» de serie. | Está en «24 h». La muestra de al lado es una hora en formato 24 h. | Pantalla |
| `AJU-16` | 1 | Z | `40·P1` | Cambio a «12 h». Visito Sessions, Home, una ficha y el tooltip del heatmap de Stats. | Todas las horas salen con AM/PM al momento, sin recargar. | Pantallas |
| `AJU-17` | 2 | Z | tras `AJU-16` | «Quit», vuelvo a abrir y miro General. | Sigue «12 h». `config.json` tiene `timeFormat: "12h"`. | Pantalla; `config.json` |
| `AJU-18` | 3 | Z | `40·P1` | Dejo General abierta 2 minutos mirando la hora de muestra. | **SOSPECHA:** la muestra no avanza, porque se fija al abrir la sección (`TimeFormatSlider.tsx`). Sería correcto que no pareciera un reloj vivo, o que avanzara. Apuntar como roce si confunde. | Pantalla |
| `AJU-19` | 2 | Z | `40·P1` | Miro «Ambient mode», fila «Start after». | Pone «After 3 minutes». El desplegable ofrece, en orden: «Never», «After 1 minute», «After 2 minutes», «After 3 minutes», «After 5 minutes», «After 10 minutes», «After 30 minutes». | Pantalla |
| `AJU-20` | 2 | M | `40·P1` | Elijo «After 1 minute». No toco nada durante 70 s. | El modo ambiente aparece entre 60 y 65 s después de la última entrada. | Captura cada 5 s (canal C) |
| `AJU-21` | 2 | M | `40·P1` | Elijo «Never». No toco nada durante 5 minutos. | No aparece el modo ambiente. | Capturas |
| `AJU-22` | 2 | M | `40·P1` | Con «After 1 minute», lanzo Lantern Hollow y no toco nada 3 minutos. | No aparece el modo ambiente con un juego en marcha («Never while a game is running…»). | Capturas; registro del juego falso |
| `AJU-23` | 2 | M | `40·P1` | Con «After 1 minute», abro el diálogo «Add game» y no toco nada 3 minutos. | No aparece con un diálogo abierto. | Capturas |
| `AJU-24` | 2 | Z | tras `AJU-20` | «Quit», vuelvo a abrir. | Sigue «After 1 minute». | Pantalla; `config.json` (`ambientIdleMinutes: 1`) |
| `AJU-25` | 3 | A | `40·P1` | Con la app cerrada, pongo `ambientIdleMinutes: 7` en `config.json`. Abro la app y General. | **SOSPECHA:** el desplegable dice «After 3 minutes» y el modo ambiente salta a los 7 min (`AmbientSection.tsx`). Lo correcto es enseñar el valor más cercano o el real; lo que se enseñe debe coincidir con lo que hace. | Pantalla; cronómetro |
| `AJU-26` | 3 | A | `40·P1` | Con la app cerrada, pongo `ambientIdleMinutes: -5` y luego `"abc"`. Abro la app. | **SOSPECHA:** el proceso principal no acota el valor (`ipc/settings.ts`). Lo correcto: la app arranca, el modo ambiente se comporta como «Never» o como 3 min, y no hay errores en consola. | Pantalla; consola |
| `AJU-27` | 1 | Z | `40·P1` | Miro «In-game overlay» de serie. | «Show the overlay in games» apagado. No se ve la fila «Shortcut». | Pantalla |
| `AJU-28` | 2 | Z | `40·P1` | Enciendo el interruptor. | Aparece «Shortcut» con el botón «Ctrl + Shift + Space» y el texto «Works only while a game is running. Click the combo and press a new one to change it.». | Pantalla |
| `AJU-29` | 2 | Z | tras `AJU-28` | Pulso el botón del atajo. | Pasa a «Press a combo…». | Pantalla |
| `AJU-30` | 2 | Z | tras `AJU-29` | Pulso Ctrl+Alt+O. | El botón dice «Ctrl + Alt + O». `config.json` lo guarda. | Pantalla; `config.json` (`overlayShortcut`) |
| `AJU-31` | 2 | Z | tras `AJU-29` | Pulso Escape en vez de un combo. | Vuelve al atajo anterior, sin cambiarlo. | Pantalla; `config.json` |
| `AJU-32` | 3 | Z | tras `AJU-29` | Hago clic fuera del botón. | Cancela la grabación, sin cambios. | Pantalla |
| `AJU-33` | 3 | Z | tras `AJU-29` | Pulso solo «O», luego solo Ctrl, luego Ctrl+Flecha arriba. | Ninguna se acepta. **SOSPECHA:** no sale ningún aviso de por qué (`OverlaySection.tsx`). Lo correcto es decir que hace falta un modificador más una letra, número, F1–F24 o Espacio. | Pantalla |
| `AJU-34` | 2 | Z | tras `AJU-29` | Grabo Shift+A. Lanzo Lantern Hollow. Abro el Bloc de notas y escribo una «A» mayúscula. | **SOSPECHA:** se acepta Shift+A como atajo global y escribir una mayúscula abre el overlay en cualquier programa. Lo correcto es rechazar combos que solo llevan Shift o avisar. | Pantalla (canal C) |
| `AJU-35` | 2 | Z | tras `AJU-29` | Grabo Alt+F4. Lanzo Lantern Hollow y pulso Alt+F4 sobre su ventana. | **SOSPECHA:** se acepta y secuestra Alt+F4 mientras se juega, y el juego no se cierra. Lo correcto es rechazar combos del sistema. | Pantalla; registro del juego falso |
| `AJU-36` | 2 | M | tras `AJU-30` | Con otro programa de la máquina que ya use Ctrl+Alt+O como atajo global, lanzo Lantern Hollow y abro General. | Sale «Shortcut in use by another app. Pick a different combo.». Sin juego en marcha no sale, porque el atajo solo se registra con un juego vivo. | Pantalla |
| `AJU-37` | 2 | Z | tras `AJU-30` | «Quit», vuelvo a abrir. | El interruptor sigue encendido y el atajo es «Ctrl + Alt + O». | Pantalla; `config.json` |

#### §25.3.3 Library

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `AJU-38` | 1 | Z | `30·P0` | Miro «Game folders» sin carpetas. | Sale «No folders yet. Point at the folder that *contains* your games: each subfolder inside it is treated as one game.», la etiqueta «This PC» y el botón «Add folder». | Pantalla |
| `AJU-39` | 1 | M | `30·P0` | «Add folder» y elijo `C:\Juegos`. | Aparece la fila con esa ruta. En Add game, buscar un juego del banco propone su carpeta y su `.exe`. | Pantalla; `config.json` (`scanFolders`) |
| `AJU-40` | 2 | M | tras `AJU-39` | «Add folder» otra vez con `C:\Juegos`. | No se duplica la fila. | Pantalla; `config.json` |
| `AJU-41` | 3 | M | tras `AJU-39` | «Add folder» y cancelo el selector. | Nada cambia y no sale ningún error. | Pantalla |
| `AJU-42` | 2 | M | `30·P0` | Añado `C:\Juegos con espacios y acentos` y `G:\Biblioteca`. | Las dos filas se ven enteras, con acentos y eñes correctos. | Pantalla; `config.json` |
| `AJU-43` | 2 | Z | tras `AJU-42` | Pulso la X «Stop scanning this folder» de `G:\Biblioteca`. | La fila desaparece al instante. **SOSPECHA:** sin confirmación; lo correcto es confirmar o poder deshacer. Comprobar también que Add game ya no propone juegos de esa carpeta. | Pantalla; `config.json` |
| `AJU-44` | 2 | Z | tras `AJU-42` | «Quit» y vuelvo a abrir. | Siguen las carpetas que había. | Pantalla; `config.json` |
| `AJU-45` | 2 | A | tras `AJU-42` | Con la app abierta, quito permiso de escritura a `config.json` y pulso la X de una carpeta. | Sale «Couldn't update your folders: {msg}» y la fila **no** desaparece (cicatriz, `GameFoldersSection.tsx`: antes la fila se iba como si se hubiera guardado). | Pantalla; `config.json` |
| `AJU-46` | 2 | A | `30·P0` + sin `G:` | Con `G:\Biblioteca` en la lista, desconecto `G:` en caliente y abro Library. | La fila sigue y la app no se rompe; Add game no propone juegos de `G:`. No hay errores sin gestionar en consola. | Pantalla; consola |
| `AJU-47` | 2 | Z | `30·P0` sin claves | Miro «External data». | «Refresh all» deshabilitado. Sale «Add your IGDB keys in Integrations to turn this on.». | Pantalla |
| `AJU-48` | 2 | Z | `40·P1` | Miro las barras de cobertura. | «Ratings», «Summaries», «Release dates» y «HowLongToBeat times» con «{have} of {total}». «Steam tags» solo si algún juego tiene Steam. Los totales coinciden con los juegos de P1. | Pantalla; copia de la base (tabla de juegos) |
| `AJU-49` | 2 | Z | `40·P1` | Pulso «Refresh all». | El botón pasa a «Refreshing…» con icono girando y se deshabilita. Se ven las fases («Fetching IGDB»…) con «{done} of {total}». Al final sale una de las frases «Done…» de §25.1 y las barras suben. | Pantalla |
| `AJU-50` | 2 | Z | `40·P1` | «Refresh all», voy a Home a los 5 s y vuelvo a Library. | El botón sigue en «Refreshing…» con el progreso real; no se puede lanzar una segunda pasada. | Pantalla |
| `AJU-51` | 2 | Z | `40·P1` + sin red | Corto la red y pulso «Refresh all». | Sale «Couldn't refresh: {msg}» y el botón vuelve a «Refresh all». | Pantalla |
| `AJU-52` | 2 | Z | `40·P1` | Miro «Images». | Cifra total, «across {N} files», la barra con Covers, Heroes, Achievements y Screenshots, y la etiqueta «{X} reclaimable» o «All in use». | Pantalla; tamaño de la carpeta de imágenes |
| `AJU-53` | 2 | Z | `30·P0` | Miro «Images» sin imágenes. | Sale «Nothing cached yet. Images download the first time you see them.». «Clean up» y «Redownload» deshabilitados. | Pantalla |
| `AJU-54` | 2 | Z | `40·P1` con algo reclaimable | Pulso «Clean up». | Borra sin preguntar. Sale «Freed {X}» con check durante 5 s y vuelve a la etiqueta normal. El tamaño en disco baja en {X}. **SOSPECHA:** sin confirmación (el texto dice que no se pierde nada; comprobar que es verdad, AJU-55). | Pantalla; disco |
| `AJU-55` | 1 | Z | tras `AJU-54` | Recorro Games, una ficha y su pestaña de logros. | Todas las portadas, héroes e iconos usados siguen. Solo faltan capturas, que se vuelven a bajar al verlas. | Pantalla |
| `AJU-56` | 3 | Z | `40·P1` | Pulso «Clean up» dos veces seguidas muy deprisa. | Solo hay una limpieza. No salen dos mensajes ni hay errores. | Pantalla; consola |
| `AJU-57` | 2 | Z | `40·P1` | Pulso «Redownload». | Pasa a «Downloading…» con «{done} / {total}» y termina con las imágenes completas. | Pantalla; disco |
| `AJU-58` | 3 | Z | `40·P1` | Paso el ratón por cada tramo de la barra de Images. | Los demás tramos se atenúan; ningún tramo mide menos del 2 %. La leyenda dice lo mismo sin pasar el ratón. | Pantalla |

#### §25.3.4 Emulators

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `AJU-59` | 2 | Z | `30·P0` | Abro Emulators. | Sale «No emulators yet. Add the first one with the form.» y el formulario «Add emulator» con «Name» y «Executable». | Pantalla |
| `AJU-60` | 2 | Z | `30·P0` | Con «Name» vacío o «Executable» con solo espacios, miro «Add emulator». | El botón está deshabilitado. | Pantalla |
| `AJU-61` | 1 | M | `30·P0` | «Name» = «EmuFalso». «Browse» y elijo `C:\Emuladores\EmuFalso\EmuFalso.exe`. «Add emulator». | La fila aparece con el nombre y la ruta, y el formulario se vacía. Lanzar el emulador falso crea una sesión pendiente (eso lo prueba §17). | Pantalla; copia de la base (emuladores) |
| `AJU-62` | 2 | Z | `30·P0` | Escribo a mano una ruta que no existe y pulso Enter. | **SOSPECHA:** se acepta sin validar (`ipc/emulators.ts`). Lo correcto: avisar de que el fichero no existe. | Pantalla |
| `AJU-63` | 2 | Z | tras `AJU-61` | Pulso la X «Remove emulator». | La fila desaparece al instante. **SOSPECHA:** sin confirmación; lo correcto es confirmar, porque sus sesiones pendientes dejan de verse (§20). | Pantalla; Sessions |
| `AJU-64` | 2 | Z | `40·P1` con 1 sesión pendiente | Abro Emulators. | Sale «1 session waiting» con «Emulator time with no game yet. Assign each one to the game you played.» y «Open Sessions», que lleva a `#/sessions`. | Pantalla; URL |
| `AJU-65` | 3 | Z | tras `AJU-61` | «Quit», vuelvo a abrir. | El emulador sigue en la lista. | Pantalla |

#### §25.3.5 Saves (solo el formulario; subir y restaurar en §24)

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `AJU-66` | 2 | Z | `20`→`30·P0` sin bucket | Abro Saves sin claves de almacenamiento. | Una sola columna. Sale «Scanning works, but nothing can be uploaded until you add your cloud save credentials in Integrations.». No aparece «What's in the cloud». | Pantalla |
| `AJU-67` | 2 | Z | `40·P1` | «Scan my games». | Pasa a «Scanning…». Al acabar se ven «{N} matched», «{N} not in your library» y «{N} backing up». Saltmarsh Tales y Tidewatch salen casados con «{n} files · {tamaño}». | Pantalla |
| `AJU-68` | 2 | Z | tras `AJU-67` | Voy a Home y vuelvo a Saves. | Los resultados del escaneo siguen ahí (cicatriz, `SavesScanSection.tsx`). | Pantalla |
| `AJU-69` | 2 | Z | tras `AJU-67`, con bucket | Enciendo el interruptor «Back up {título}» de Saltmarsh Tales. | La etiqueta pasa a «Backing up» con spinner mientras guarda. Tras reiniciar sigue encendido. | Pantalla; copia de la base |
| `AJU-70` | 2 | Z | tras `AJU-67` + sin red | Con la red cortada, cambio un interruptor. | Si falla, vuelve a su posición anterior. No queda a medias. | Pantalla |
| `AJU-71` | 2 | A | tras `AJU-67` | Fuerzo un fallo del escaneo (renombro el motor de copias dentro de la carpeta de la app) y pulso «Scan my games». | **SOSPECHA:** los resultados anteriores desaparecen (`SavesScanSection.tsx`). Lo correcto es conservarlos y enseñar el error. | Pantalla |
| `AJU-72` | 2 | A | `30·P0` | Con la app cerrada, renombro el binario del motor de copias. Abro Saves. | Sale «The save-backup engine is missing from this install. An antivirus may have quarantined it. Everything else works normally.» y «Scan my games» está deshabilitado. | Pantalla |
| `AJU-73` | 3 | Z | `40·P1` | Pulso «License» y «Third-party notices» del pie. | Cada uno abre su fichero. | Pantalla; procesos |
| `AJU-74` | 2 | Z | `40·P1` con bucket | Miro «Local copies» y pulso «Clean up». | Borra sin confirmar y enseña «Freed {X}» durante 5 s. **SOSPECHA:** sin confirmación. Comprobar que no se borra ninguna versión que solo exista en local (lista antes y después). | Pantalla; disco de copias locales |
| `AJU-75` | 2 | Z | `40·P1` con bucket | «What's in the cloud», «Read the bucket». | «{X} in the bucket · {N} files», «By PC» con «This PC» sin papelera, y «By game». | Pantalla |
| `AJU-76` | 1 | Z | tras `AJU-75`, con un segundo PC en el bucket (copia de la carpeta del bucket con otro id) | Pulso la papelera «Delete this PC's backups from the bucket» del otro PC. | **SOSPECHA:** borra del bucket con un clic, sin confirmación (`CloudInventorySection.tsx`), y sale «{N} files deleted from the bucket.». Lo correcto es pedir confirmación como «Delete these copies». G1 si se pierden copias. | Pantalla; listado del bucket |
| `AJU-77` | 2 | Z | tras `AJU-75` | «Delete these copies» en un juego que ya no está en la biblioteca. Pulso «Cancel». | Sale el diálogo «Delete these copies» con «…from every PC. This can't be undone.». Cancelar no borra nada. | Pantalla; bucket |
| `AJU-78` | 2 | Z | tras `AJU-77` | Repito y pulso «Delete them». | Las versiones de ese juego desaparecen del bucket y el diálogo se cierra. | Pantalla; bucket |
| `AJU-79` | 3 | Z | tras `AJU-75` | Voy a otra sección y vuelvo a Saves. | El inventario se ha perdido y hay que volver a pulsar «Read the bucket» (estado local). Apuntar como roce si confunde. | Pantalla |
| `AJU-80` | 2 | A | `40·P1` con bucket | Copio la carpeta de datos de Afterplay a otra instalación con el mismo bucket y abro las dos. | Sale «Another installation shares this PC's identity» con «This PC is the original» y «This PC is a different one». | Pantalla |
| `AJU-81` | 2 | Z | tras `AJU-80` | «This PC is a different one». En el diálogo pulso «Cancel». | Se cierra sin cambiar nada. | Pantalla |
| `AJU-82` | 2 | Z | tras `AJU-80` | «This PC is a different one» → «Restart with a new identity». | Pasa a «Working…» y la app se reinicia. Al volver, el aviso ya no sale en este PC. | Pantalla; procesos |

#### §25.3.6 Integrations: el formulario de claves (con claves inventadas)

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `AJU-83` | 2 | Z | `30·P0` sin claves | Abro Integrations. | Tarjetas «API keys», «What each key unlocks» y «Moving to another PC?». Cada servicio en «Not set»: IGDB, SteamGridDB, Cloud saves, Anthropic, Steam, RetroAchievements. Ningún «✓ Ready». | Pantalla |
| `AJU-84` | 3 | Z | `30·P0` | Abro IGDB y después SteamGridDB. | Solo hay un servicio abierto a la vez: abrir uno cierra el otro. | Pantalla |
| `AJU-85` | 2 | Z | `30·P0` | En IGDB escribo «inventado-id» en «Twitch client ID» y dejo «Twitch client secret» vacío. «Save keys». | Sale «Saved — applied immediately, no restart needed.». IGDB sigue «Not set», porque hacen falta los dos campos. | Pantalla |
| `AJU-86` | 2 | Z | `30·P0` | Relleno los dos campos de IGDB con valores inventados. «Save keys». | IGDB pasa a «Configured» y su fila de «What each key unlocks» lleva «✓ Ready». No se comprueba la clave contra el servicio. | Pantalla |
| `AJU-87` | 2 | Z | tras `AJU-86` | Escribo la clave con espacios delante y detrás y guardo. | Se guarda sin los espacios (`trim`). | Pantalla con «Show values» |
| `AJU-88` | 2 | Z | tras `AJU-86` | «Show values», y luego «Hide values». | Los campos secretos pasan a texto visible y vuelven a ocultarse. El botón cambia de nombre y su `aria-pressed`. | Pantalla |
| `AJU-89` | 1 | Z | tras `AJU-86` | Vacío «Twitch client secret» y pulso «Save keys». | La clave se borra y IGDB vuelve a «Not set». Comprobar que es lo esperado y que nada avisa de que vaciar borra. | Pantalla |
| `AJU-90` | 1 | Z | tras `AJU-86` | «Quit» y vuelvo a abrir. | IGDB sigue «Configured» con los mismos valores. | Pantalla («Show values»); `credentials.json` cifrado, sin texto claro |
| `AJU-91` | 2 | Z | `30·P0` | En Cloud saves cambio el destino a «S3 compatible» sin guardar. | Aparece «The current destination stays active until saved.». | Pantalla |
| `AJU-92` | 2 | Z | tras `AJU-91` | Relleno los campos de S3 con valores inventados, vuelvo a «Cloudflare R2» y otra vez a «S3 compatible». | Los valores escritos siguen en cada proveedor: alternar no borra nada. | Pantalla |
| `AJU-93` | 2 | Z | tras `AJU-91` | En «Endpoint URL» escribo `http://192.0.2.10:9000`. | Sale el aviso de HTTP. **SOSPECHA:** el texto termina en «Use HTTPS for Plexy.», un nombre de producto en un aviso genérico (`CredentialsSection.tsx`). | Pantalla |
| `AJU-94` | 2 | Z | tras `AJU-91` | En «Endpoint URL» escribo `s3.example/ruta?x=1` y guardo. | Sale «The S3 endpoint must be an HTTP(S) server URL without a path or query.» o «Enter a valid S3 endpoint URL.». No se guarda nada. | Pantalla; `config.json` |
| `AJU-95` | 3 | Z | tras `AJU-91` | Miro la opción «Addressing». | Ofrece «Path style» y «Virtual host style», con «Path style is recommended for private S3 servers.». | Pantalla |
| `AJU-96` | 2 | Z | `30·P0` con R2 inventado guardado | Cambio a «S3 compatible» sin guardar y miro el estado de la cabecera. | **SOSPECHA:** «Configured» y «✓ Ready» siguen mirando el proveedor guardado (R2), no el elegido (`CredentialsSection.tsx`). Lo correcto: que el estado diga de cuál habla. | Pantalla |
| `AJU-97` | 1 | Z | `30·P0` con dos destinos completos inventados | Cambio de un bucket a otro y pulso «Save keys». | Sale «Move cloud saves to the new destination?» con «{origen} → {destino}» y los botones «Migrate backups and switch» y «Cancel». «Cancel» no cambia el destino activo. (La copia real la prueba §24.) | Pantalla; `config.json` |
| `AJU-98` | 2 | Z | tras `AJU-97` | Con la pregunta a la vista, edito un campo. | La pregunta desaparece. | Pantalla |
| `AJU-99` | 2 | M | `30·P0` | «Export keys» con dos claves inventadas y elijo el Escritorio. | Sale «Saved to {ruta}» y aparece `afterplay-keys.json`. | Pantalla; disco |
| `AJU-100` | 2 | A | tras `AJU-99` | Abro el fichero exportado. | **SOSPECHA:** está en claro (lo dice la tarjeta) y además incluye la URL y el token de la base 1.x, que la interfaz no enseña. Lo correcto: no exportar lo que no se ve, o decirlo. | Disco |
| `AJU-101` | 2 | Z | `30·P0` sin claves | «Export keys». | Sale «There are no keys to export yet — add some above first.» y no se escribe ningún fichero. | Pantalla; disco |
| `AJU-102` | 2 | M | `30·P0` con IGDB inventado | «Import from file» con un JSON que solo trae la clave de SteamGridDB. | Sale «Imported 1 key — applied immediately.». IGDB sigue igual (fusiona, no reemplaza). | Pantalla |
| `AJU-103` | 2 | M | `30·P0` | «Import from file» con un `.txt` vacío y luego con un JSON sin claves de Afterplay. | Salen «Couldn't read that file.» o «That file isn't a keys file — expected the JSON that Export writes.», y «That file doesn't have any Afterplay keys in it.». Nada cambia. | Pantalla |
| `AJU-104` | 2 | A | `30·P0` | Con la app cerrada, dejo un `afterplay-keys.json` con una clave inventada en la carpeta de datos de Afterplay. Abro la app. | Toast de 10 s «Imported 1 API key(s)» / «Read from the keys file you left in the app folder.». El fichero desaparece de la carpeta. | Pantalla; disco |
| `AJU-105` | 2 | M | tras `AJU-104` | Repito con «Start with Windows» encendido y reinicio Windows (la app arranca oculta). Abro la ventana desde la bandeja. | El toast sale al abrir la ventana, no mientras estaba oculta. | Pantalla (canal C) |
| `AJU-106` | 3 | Z | `30·P0` | «Open app folder». | Se abre la carpeta de datos de Afterplay en el Explorador. | Pantalla (canal C) |
| `AJU-107` | 3 | A | `30·P0` | Con la app cerrada, corrompo `credentials.json` (texto basura). Abro la app. | Arranca sin claves («Not set» en todo) y sin errores sin gestionar. No importa ningún `.env` de la carpeta (cicatriz, `credentials.ts`). | Pantalla; consola |
| `AJU-108` | 3 | Z | `30·P0` | Pulso «Save keys» dos veces seguidas muy deprisa. | Un solo guardado, un solo mensaje y sin errores en consola. | Pantalla; consola |

#### §25.3.7 Sync sin emparejar

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `AJU-109` | 2 | Z | `30·P0` | Abro Sync. | Sale «Not paired.» con su texto y el botón «Pair this PC…». El formulario está plegado. | Pantalla |
| `AJU-110` | 2 | Z | `30·P0` | «Pair this PC…». | Aparecen «Hub address» (placeholder «https://your-hub.example») y «Pairing code», con «Pair» y «Cancel». | Pantalla |
| `AJU-111` | 2 | Z | tras `AJU-110` | En «Hub address» escribo `http://hub.example`. | Sale «The hub address must start with https:// (http is only allowed for localhost).». | Pantalla |
| `AJU-112` | 2 | Z | tras `AJU-110` | Escribo `https://usuario:clave@hub.example`. | Sale «The hub address must not contain a user name or password.». | Pantalla |
| `AJU-113` | 3 | Z | tras `AJU-110` | Escribo `no es una dirección`. | Sale «That is not a valid address. Use the form https://your-hub.example.». | Pantalla |
| `AJU-114` | 3 | Z | tras `AJU-110` | Escribo `http://localhost:8787`. | No sale error. | Pantalla |
| `AJU-115` | 2 | Z | tras `AJU-110` + sin red | Con una dirección válida inventada y un código inventado, «Pair». **No usar el hub real (§2.1).** | Pasa a «Pairing…» y sale «Couldn't reach the hub. Check the address and your connection.». La app no queda emparejada. | Pantalla; `config.json` sin datos de hub |
| `AJU-116` | 3 | Z | tras `AJU-110` | Pulso «Cancel». | El formulario se pliega y no guarda nada. | Pantalla |
| `AJU-117` | 3 | Z | `30·P0` | Comparo los textos de Sync con los de la pantalla de migración (§28): «Hub address» / «Sync service address», «Pairing code» / «One-time code», «web app» / «phone app». | **SOSPECHA:** dos palabras para lo mismo (`cutoverView.ts`). Lo correcto: una palabra por cosa (§2.5). | Pantalla; capturas de §28 |

#### §25.3.8 Achievements & stories

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `AJU-118` | 2 | Z | `30·P0` sin claves | Abro «Achievements». | «Sync now» deshabilitado con «Add your Steam API key or your RetroAchievements login in Integrations to turn this on.». | Pantalla |
| `AJU-119` | 2 | Z | `40·P1` con clave de Steam del dueño (si PA-02) | «Sync now». | Pasa a «Stop». Sale «Syncing {i} of {N} · {título}» y luego el resumen «{u} of {t} achievements unlocked, across…». Sin SteamID64 añade «Add your SteamID64…». Si no hay clave de Steam: `BLOQ por entorno` (PA-02). | Pantalla |
| `AJU-120` | 3 | Z | tras `AJU-119` en marcha | Pulso «Stop». | La pasada para tras el juego en curso y el botón vuelve a «Sync now». | Pantalla |
| `AJU-121` | 2 | Z | `30·P0` sin clave de Anthropic | Abro «Journey stories» y «Game trivia». | Los botones están deshabilitados con «Add your Anthropic key in Integrations to turn this on.». | Pantalla |
| `AJU-122` | 2 | Z | `40·P1` | Miro «Narrator voice». | «Friend» elegida de serie, con su frase de ejemplo y «Changes how new stories sound. Stories already written keep their voice.». | Pantalla |
| `AJU-123` | 2 | Z | `40·P1` | Elijo «Deadpan». «Quit» y abro. | Sigue «Deadpan» y la frase de ejemplo cambia. Ninguna historia ya escrita cambia. | Pantalla; `config.json` (`recapVoice`) |
| `AJU-124` | 3 | A | `40·P1` | Con la app cerrada, pongo `recapVoice: "pirata"`. Abro la app. | Se enseña «Friend» (se corrige al leer) y no hay errores. | Pantalla; consola |
| `AJU-125` | 2 | Z | `50·P2` con clave de Anthropic | Abro «Rewrite with the new format». | Una fila por año con su coste «~$X» y «Write {año}», y «Write everything» con «Everything: {N} stories, about $X». No se pulsa nada. | Pantalla |
| `AJU-126` | 2 | Z | `50·P2` con clave de Anthropic **(gasta)** | Pulso «Write {año}» en el año con menos meses. | **SOSPECHA:** empieza a gastar sin pedir confirmación. Lo correcto, dado el coste: confirmar. Pulso «Stop after this one» en cuanto aparezca. Apunto el coste en la bitácora. | Pantalla; bitácora de gasto |
| `AJU-127` | 2 | Z | `50·P2` con clave de Anthropic | Miro «Game trivia» y **no** pulso «Generate for {N} games». | El botón enseña el número de juegos sin trivia. Sale «{g} of {t} games have trivia so far.». | Pantalla |

#### §25.3.9 Talk (solo la entrada)

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `AJU-128` | 2 | Z | `30·P0` | Abro la sección «Talk» del índice. | Abre `#/settings/talk` con su frase de §25.1. Su contenido lo prueba §22. | Pantalla; URL |

#### §25.3.10 Backups

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `AJU-129` | 1 | Z | `30·P0` | Abro Backups. | «Automatic backups» en «Keep 5» y «How often» en «Every day». | Pantalla |
| `AJU-130` | 1 | M | `40·P1` | «Back up now» y elijo el Escritorio. | Pasa a «Saving…» y sale «Saved to {ruta}». En el Escritorio hay `Afterplay2-manual-<fecha>.db` que se abre como base válida con los datos de P1. | Pantalla; disco; copia abierta en el anfitrión |
| `AJU-131` | 3 | M | `40·P1` | Pulso «Back up now» dos veces seguidas en el mismo segundo sobre la misma carpeta. | **SOSPECHA:** el segundo intento muestra «Ya existe una copia con ese nombre — inténtalo de nuevo en un momento.», en español (`manualBackup.ts`). Lo correcto: texto en inglés, o un nombre que no choque. | Pantalla |
| `AJU-132` | 2 | M | `40·P1` | «Back up now» y cancelo el selector. | No pasa nada y no sale ningún error. | Pantalla |
| `AJU-133` | 1 | A | `40·P1` + reloj | Con «Every day», cierro la app, adelanto el reloj 25 h y abro. | Aparece una copia nueva `Afterplay2-AAAA-MM-DD_HH-mm.db` en la carpeta de copias de la carpeta de datos. | Disco |
| `AJU-134` | 1 | A | `40·P1` + reloj | Con la app ABIERTA, adelanto el reloj 3 días sin cerrarla. | **SOSPECHA:** no se crea ninguna copia, porque solo se comprueba al arrancar (`dailyBackup.ts`). Lo correcto con una app que vive días en la bandeja: copiar también sin reiniciar. | Disco |
| `AJU-135` | 1 | A | `40·P1` + reloj | Con «Keep 3», provoco 5 arranques separados por 25 h de reloj. | Quedan exactamente 3 copias automáticas, las más nuevas. Las manuales y las `Afterplay-…` de la 1.x no se tocan. | Disco |
| `AJU-136` | 2 | A | `40·P1` + reloj | Dejo una copia manual en la carpeta de copias y hago dos arranques separados por 1 h con «Every day». | No se crea copia en el segundo arranque (cicatriz, `dailyBackup.ts`: antes una manual en esa carpeta forzaba copia en cada arranque). | Disco |
| `AJU-137` | 2 | A | `40·P1` + reloj | Con copias existentes, elijo «Turned off». Arranco con el reloj +3 días. | No se crea ninguna copia y las que había siguen ahí. | Disco |
| `AJU-138` | 2 | Z | tras `AJU-137` | Con «Turned off», llego con Tab a «How often» y lo cambio con las flechas. | **SOSPECHA:** el control solo está apagado a la vista y cambia con el teclado (`BackupSection.tsx`). Lo correcto: deshabilitado de verdad. | Pantalla; `config.json` |
| `AJU-139` | 2 | Z | `40·P1` | Elijo «Every 6 hours» y «Keep 20». «Quit» y abro. | Siguen los dos valores. | Pantalla; `config.json` (`backupIntervalHours: 6`, `backupCount: 20`) |
| `AJU-140` | 2 | A | `40·P1` + reloj atrás | Con copias recientes, atraso el reloj 2 días y arranco. | No se borra ninguna copia más nueva que «ahora» ni se crean copias en bucle. Sin errores. | Disco; consola |
| `AJU-141` | 3 | Z | `40·P1` | Busco en Backups una forma de restaurar una copia. | No hay ninguna (VERIFICADO). Apuntar como idea si la persona la echa en falta. | Pantalla |

#### §25.3.11 About

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `AJU-142` | 3 | Z | `40·P1` | Abro About. | «Afterplay {versión}», «Your games, your time, on every PC.», y las filas «Version», «This PC» y «Data folder». | Pantalla |
| `AJU-143` | 3 | M | `40·P1` | Pulso «Open» de «Data folder». | Se abre la carpeta de datos de Afterplay. | Pantalla (canal C) |
| `AJU-144` | 3 | A | `40·P1` | Con la carpeta de datos renombrada temporalmente por un enlace roto, pulso «Open». | **SOSPECHA:** falla en silencio (solo consola). Lo correcto: un aviso. | Pantalla; consola |

#### §25.3.12 Persistencia y `config.json`

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `AJU-145` | 1 | A | `40·P1` | Con P1 configurada (carpetas, 12 h, ambiente 1 min, copias 20), mato Afterplay en mitad de un cambio de ajuste y la abro. | `config.json` es válido y conserva todo, salvo como mucho el último cambio. | `config.json`; pantalla |
| `AJU-146` | 1 | A | `40·P1` | Con la app cerrada, corrompo `config.json` (lo corto a la mitad). Abro la app. | **SOSPECHA:** arranca con los valores de serie sin decir nada (solo consola) y las carpetas de juegos desaparecen (`store.ts`). Lo correcto: avisar y guardar el fichero dañado aparte. | Pantalla; consola |
| `AJU-147` | 1 | A | tras `AJU-146` | Cambio el formato de hora y miro `config.json`. | **SOSPECHA:** el fichero se reescribe entero con los valores de serie y lo que había se pierde para siempre. Lo correcto: conservar una copia del original. | `config.json` |
| `AJU-148` | 2 | Z | `40·P1` | Cambio un ajuste de cada sección y hago «Quit» desde la bandeja. Abro. | Cada ajuste sigue con el valor puesto. | Pantalla; `config.json` |

#### §25.3.13 Bordes de reloj y de zona con la app abierta

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `AJU-149` | 2 | A | `40·P1` + reloj a 23:58 | Con «Every day» y la última copia de hace 23 h 59 min, dejo la app abierta pasada la medianoche y luego la reinicio. | Se crea una sola copia en el arranque, con la fecha del día nuevo en el nombre. | Disco |
| `AJU-150` | 2 | Z | `40·P1` + reloj a 05:59 | Con Settings › General abierta en «12 h», dejo pasar las 06:00 y las 00:00. | La muestra de hora no cambia de formato ni da errores; el formato elegido se mantiene. | Pantalla; consola |
| `AJU-151` | 2 | A | `40·P1` | Cambio la zona horaria de Windows de Madrid a Tokio con la app abierta y hago «Back up now». | El nombre del fichero usa una hora coherente (ISO). Ninguna copia automática se dispara ni se borra por el cambio. | Disco |
| `AJU-152` | 2 | A | `40·P1` + reloj | Arranco la app justo en el cambio a horario de invierno (25 de octubre de 2026, de 02:59 a 02:00) con «Every 6 hours» y la última copia a las 21:00. | Como mucho una copia nueva y sin nombres repetidos; la rotación no borra copias de más. | Disco |
| `AJU-153` | 3 | Z | `40·P1` + reloj | Con Sync abierto sin emparejar, adelanto el reloj 1 año. | La sección no cambia ni da errores (no hay último sync que calcular). | Pantalla; consola |

### §25.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| La hora de muestra del formato de hora está congelada al abrir la sección. | `src/renderer/src/components/layout/TimeFormatSlider.tsx` | `AJU-18` |
| Un valor de ambiente fuera de la lista se enseña como «After 3 minutes», y el proceso principal no lo acota. | `src/renderer/src/components/layout/AmbientSection.tsx`, `src/main/ipc/settings.ts` | `AJU-25`, `AJU-26` |
| El grabador de atajo ignora teclas no válidas sin decir por qué. | `src/renderer/src/components/layout/OverlaySection.tsx` | `AJU-33` |
| El grabador acepta combos globales peligrosos (Shift+letra, Alt+F4). | `src/renderer/src/components/layout/OverlaySection.tsx` | `AJU-34`, `AJU-35` |
| Quitar una carpeta de juegos no pide confirmación. | `src/renderer/src/components/layout/GameFoldersSection.tsx` | `AJU-43` |
| «Clean up» de Images borra sin confirmar. | `src/renderer/src/components/layout/ImagesSection.tsx` | `AJU-54` |
| El proceso principal no valida la ruta de un emulador. | `src/main/ipc/emulators.ts` | `AJU-62` |
| Quitar un emulador no pide confirmación. | `src/renderer/src/components/layout/EmulatorsSection.tsx` | `AJU-63` |
| Un escaneo de partidas fallido borra los resultados anteriores. | `src/renderer/src/components/layout/SavesScanSection.tsx` | `AJU-71` |
| «Clean up» de Local copies borra sin confirmar. | `src/renderer/src/components/layout/LocalSaveBackupsSection.tsx` | `AJU-74` |
| «Delete this PC's backups from the bucket» borra del bucket con un clic, sin confirmar. | `src/renderer/src/components/layout/CloudInventorySection.tsx` | `AJU-76` |
| Vaciar un campo y guardar borra la clave sin avisar (y con sync, en todos los PCs). | `src/renderer/src/components/layout/CredentialsSection.tsx`, `src/main/sync/credentialsBundle.ts` | `AJU-89` |
| «Use HTTPS for Plexy.» nombra un producto en un aviso genérico. | `src/renderer/src/components/layout/CredentialsSection.tsx` | `AJU-93` |
| «Configured» y «Ready» de Cloud saves miran el proveedor guardado, no el elegido. | `src/renderer/src/components/layout/CredentialsSection.tsx` | `AJU-96` |
| Exportar claves incluye las credenciales ocultas de la base 1.x, en claro. | `src/main/config/credentials.ts` | `AJU-100` |
| Glosario distinto en Sync y en la migración. | `src/renderer/src/lib/cutoverView.ts`, `src/renderer/src/components/layout/SyncSection.tsx` | `AJU-117` |
| «Write {año}» y «Write everything» gastan sin confirmación. | `src/renderer/src/components/stats/journey/RewritePanel.tsx` | `AJU-126` |
| El error de copia manual repetida sale en español. | `src/main/db/manualBackup.ts` | `AJU-131` |
| La copia automática solo se comprueba al arrancar. | `src/main/db/dailyBackup.ts` | `AJU-134` |
| «How often» se puede cambiar con el teclado estando apagado. | `src/renderer/src/components/layout/BackupSection.tsx` | `AJU-138` |
| «Open» (y «Open app folder») fallan en silencio. | `src/renderer/src/components/layout/AboutSection.tsx`, `CredentialsSection.tsx` | `AJU-144` |
| `config.json` ilegible vuelve a los valores de serie en silencio, y el siguiente cambio pisa el original. | `src/main/config/store.ts` | `AJU-146`, `AJU-147` |
