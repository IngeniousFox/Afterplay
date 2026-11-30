[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §12. Añadir y planear un juego (`ALT`)

### §12.1 Análisis

Para la persona, añadir un juego es **una sola puerta**: el diálogo «Add game» (§2.5). Desde él, un juego entra en la biblioteca («I have it») o en el Plan («I want to play it»). Un juego que ya estaba en el Plan pasa a la biblioteca con el mismo diálogo, en modo *promote*. El componente es `src/renderer/src/components/library/AddGameModal.tsx` y los pasos están en `src/renderer/src/components/library/add-game/`. VERIFICADO.

**Puertas de entrada** (todas abren el mismo diálogo, VERIFICADO salvo donde se indica):

| Puerta | Qué abre | Fichero |
| --- | --- | --- |
| Botón «Add game» de la barra superior (bajo 1280 px, solo icono) | Diálogo en el paso de búsqueda | `src/renderer/src/components/shell/TopBar.tsx` |
| «+» y paso 3 del onboarding (biblioteca vacía) | Igual | `src/renderer/src/components/library/LibraryOnboarding.tsx` |
| Ctrl K → «Add game» / «Plan a game» | Destino biblioteca / Plan | `src/renderer/src/lib/paletteCommands.ts` |
| Ctrl K → fila del catálogo + Enter | Formulario con el juego ya elegido (`preselected`) | `src/renderer/src/components/shell/CommandPalette.tsx` |
| Ctrl K → «See all results for “…”» o botón «Add game» del vacío | Búsqueda con ese texto (`initialQuery`) | idem |
| Carátula de un juego que no tienes en la saga, y el radar | Modo Plan con el juego ya elegido | `src/renderer/src/components/library/detail/SagaSection.tsx` (DEDUCIDO para el radar, por `e2e/usability.spec.ts`) |
| «Add to library» en la ficha de un juego del Plan | Modo promote | `src/renderer/src/screens/PlanGameDetail.tsx` |
| Fila «In your Plan» del escaneo | Promote con carpeta, tamaño y exe | `src/renderer/src/components/library/add-game/FolderScanStep.tsx` |

**Destino por defecto** (`src/renderer/src/lib/addGame.ts`, VERIFICADO): Plan si la pantalla es `/plan` o `/plan/*`, biblioteca en el resto. Manda lo que pida la puerta, y el destino no se recuerda entre aperturas. El selector «Where does it go?» se oculta en promote, al asignar una sesión pendiente y en el alta de emulado. Al crear, la app navega a `/games/:id` o `/plan/:id`.

**Paso 1, encontrar el juego:**
- **Catálogo IGDB** (`add-game/SearchStep.tsx`, `src/renderer/src/hooks/igdb.ts`):
  - debounce de 300 ms y consulta recortada a 150 caracteres en el main (`src/main/igdb/api.ts`);
  - como mucho 25 resultados; ↑/↓ y Enter para elegir;
  - cruza lo que ya tienes por `igdbId` y por `steamAppId`.
- **Respaldo de Steam** (`add-game/SteamFallback.tsx`, `src/main/steam/store.ts`): solo si IGDB devuelve cero resultados. Cualquier error devuelve una lista vacía.
- **Escaneo de carpetas** (`add-game/FolderScanStep.tsx`): solo con destino biblioteca y con claves de IGDB. El escaneo en sí es §13; aquí solo se prueba lo que pasa al elegir un resultado. Al elegir una carpeta se escriben siempre carpeta, tamaño y exe (`AddGameModal.tsx:678-689`). VERIFICADO.

**Paso 2, formulario** (VERIFICADO en `AddGameModal.tsx` y `add-game/types.ts`):

| Bloque | Campos y por defecto | Validación |
| --- | --- | --- |
| Imágenes | «Cover & hero image», selector `CoverPicker`, «SteamGridDB ID» plegado | El ID de SteamGridDB no se valida |
| «Steam App ID» (solo biblioteca, no promote) | «Override Steam app ID», vacío | Entero de 1 a 4294967295 sin ceros a la izquierda; si no, «Enter a valid numeric App ID.» y botón bloqueado |
| «Your playthrough» (no en Plan) | «Platform you play on» = «Steam» (31 opciones, con buscador), «Origin» = «Purchased», «Format» = «Digital» | — |
| Gasto (solo Purchased) | «Money spent (€) · saved as a purchase» vacío; «Purchased on» = hoy | `type=number`, min 0, paso 0.01; 0 o vacío no se guarda (`src/main/db/v2/queries/games/initialPlaythrough.ts:91`) |
| «Game type» | «Endless game», «Emulated game», desmarcadas | Emulated pone la plataforma en «Emulated» y oculta el exe (`AddGameModal.tsx:464-468`) |
| «History» | «I played this before, outside the app» desmarcada; al marcar, el estado por defecto es **Beaten** | Elegir Playing vacía «Finished / left»; no hay validación de orden de fechas |
| Playthroughs extra | «Add another playthrough»: Label, fechas, horas, estado (Beaten), Platform (Steam), Format, Origin | No en endless |
| «Launch & install» | «Find in my game folders», «Executable (this PC) · optional», «Install directory (this PC) · optional» | No se comprueba que el exe exista |
| «Notes» | «Add notes» (editor rico) y «Note · saved to status history» | — |

**Qué escribe el guardado** (`add-game/handleSave.ts:39-80`, `initialPlaythrough.ts`, VERIFICADO):
- **Plan:** un `createPlanned` con nota (`plan_entries.note`), notas del juego (`games.notes`), carátula, hero e id de SteamGridDB. Sin playthrough.
- **Biblioteca:** juego + playthrough (`playthroughs.playedPlatform/origin/format/manualHours`) + gasto (`spend_events`, tipo `purchase`, moneda de la configuración) + eventos de estado.
  - Estado inicial: el elegido si «played before»; si no, `resting` en endless y **ninguno** en normal (Unplayed).
  - Un estado distinto de `started` con fecha de inicio escribe antes un `started`.
  - La nota va en el evento del estado elegido. Sin estado, no se escribe evento y **la nota se pierde** (`initialPlaythrough.ts:102`).
- **Fechas:** a medianoche local (cicatriz en `handleSave.ts:27-30`).
- **Duplicados:** el main rechaza un `igdbId` que ya existe con un texto en español, «Este juego ya está en tu biblioteca o en el Plan.» (`src/main/ipc/games.ts:92-93`). Solo comprueba `igdbId`, no `steamAppId`.
- **Guardado parcial:** si algo falla a mitad, la app recuerda lo ya creado para no repetir el alta (cicatriz «revienta contra la unicidad de games.igdbId», `AddGameModal.tsx` ~313) y quita del formulario los playthroughs extra ya creados (`:570-576`).
- **Claude:** un alta en la biblioteca genera las curiosidades del juego con Claude si hay clave (`src/main/ipc/games.ts`, §2.2), así que **gasta** sin más acción que «Add to library». Planear no gasta. VERIFICADO.

**Selector de fecha** (`add-game/DateWithPrecisionPicker.tsx`, `MonthGrid.tsx`, `YearGrid.tsx`, `precisionDate.ts`):
- Precisión «Day» / «Month» / «Year». Cambiarla conserva la fecha.
- Calendario de enero de 1970 hasta hoy, con días futuros deshabilitados y siempre 6 filas.
- «Hoy» se recalcula en cada render (cicatriz: con la app abierta pasada la medianoche, el día de hoy salía deshabilitado).
- VERIFICADO por el inventario A, ficheros citados.

**Tiempos:** IGDB y Steam con debounce de 300 ms y timeout de 10 s; React Query reintenta 3 veces (unos 7 s de esqueleto antes del error, DEDUCIDO). SteamGridDB, 10 s. Transición de paso, 300 ms.

**Servicios:**
- IGDB (claves de Twitch): sin ellas, el diálogo bloquea el paso 1.
- SteamGridDB: `STEAMGRIDDB_API_KEY` en el entorno del main; sin ella, solo imágenes de IGDB y sin aviso.
- Tienda de Steam y HowLongToBeat: sin clave.

### §12.2 Riesgos

1. **Heredar la carpeta o el exe de otro juego** con «Change» tras elegir desde el escaneo, o con «Find in my game folders» cuando la carpeta no trae exe. El vigilante asignaría sesiones al juego equivocado (G1). Es la misma familia que una cicatriz ya arreglada.
2. **Perder lo escrito.** Esc dentro de un desplegable, Esc a secas, la X o el clic fuera cierran y vacían el formulario sin preguntar.
3. **Datos que se guardan distintos de lo que se ve:** la nota perdida en un alta Unplayed, las notas guardadas con «Add notes» desmarcado, el tamaño de una carpeta anterior, «Since» de un endless.
4. **Duplicados:** juegos solo de Steam (sin `igdbId`) que el main no detecta; el error del main en español.
5. **Fechas:** Finished antes que Started, precisiones de mes y año por debajo de 1970, cruce de medianoche.
6. **Fallos de red que parecen «no existe»:** el respaldo de Steam convierte cualquier error en «Nothing found…».
7. **Números sin validar:** horas y dinero negativos, «1e3», el ID de SteamGridDB decimal.
8. **Rutas raras del banco:** acentos, CJK, más de 260 caracteres, segunda unidad, acceso directo.

### §12.3 Casos

#### §12.3.1 Puertas y cabecera

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ALT-01` | 1 | M | 30·P0 | En Home vacío, pulso «Add game» en la barra superior. | Se abre un único diálogo titulado «Add game», con el foco en «Search a game» y el destino «I have it» marcado. | Pantalla |
| `ALT-02` | 2 | Z | 30·P0 | En la biblioteca vacía pulso el «+» del onboarding. Cierro. Pulso el botón del paso 3 «Add your first game». | Las dos puertas abren el mismo diálogo «Add game» con destino «I have it». | Pantalla |
| `ALT-03` | 1 | Z | 40·P1 | Voy a «Plan» y pulso «Add game» en la barra. | El destino marcado es «I want to play it» y el subtítulo «Find it and add a note if you like — it waits on your Plan» (`src/renderer/src/lib/addGame.ts`). | Pantalla |
| `ALT-04` | 2 | Z | 40·P1 | Abro la ficha de un juego del Plan (`/plan/:id`) y pulso «Add game» en la barra. | Destino «I want to play it»: cuenta como pantalla del Plan. | Pantalla |
| `ALT-05` | 2 | Z | 40·P1 | En Plan, elijo «I have it», cierro con «Cancel» y vuelvo a abrir «Add game». | Vuelve a salir «I want to play it»: el destino no se recuerda entre aperturas. | Pantalla |
| `ALT-06` | 2 | Z | 40·P1 | Ctrl K, escribo «plan a», Enter sobre «Plan a game». | Se abre el diálogo con destino Plan. | Pantalla |
| `ALT-07` | 1 | Z | 40·P1 | Ctrl K, escribo el nombre de un juego del catálogo que no tengo (uno ya salido, con carátula). Enter sobre su fila de «Not in Afterplay yet». | El diálogo abre ya en el formulario con ese juego en la ficha resumen, sin pasar por la búsqueda. | Pantalla |
| `ALT-08` | 2 | Z | 40·P1 | Ctrl K, escribo un texto con más de 5 resultados del catálogo y elijo «See all results for “…”». | El diálogo abre en la búsqueda con ese texto ya escrito y sus resultados. | Pantalla |
| `ALT-09` | 2 | Z | 40·P1 | En la ficha de un juego con saga, pulso la carátula de un capítulo que no tengo. | Se abre «Add game» en modo Plan con ese capítulo elegido. Al guardar, la app navega a su ficha `/plan/:id`. | Pantalla; copia de la base: `plan_entries` |
| `ALT-10` | 2 | Z | 40·P1 | Con la ventana a 1200 px de ancho, miro el botón de la barra. Lo paso a 1300 px. | Bajo 1280 px solo se ve el icono, con tooltip «Add game»; desde 1280 px, icono y texto. Ninguno se corta. | Pantalla |
| `ALT-11` | 2 | Z | 40·P1 | Cambio de «I have it» a «I want to play it» con las flechas del teclado dentro del grupo «Where does it go?». | Las flechas alternan entre las dos opciones y el botón principal pasa de «Add to library» a «Add to Plan». | Pantalla |
| `ALT-12` | 2 | Z | 40·P1 | Elijo un juego del catálogo y, ya en el formulario, cambio el destino a Plan y luego otra vez a biblioteca. | El juego elegido no se pierde en ningún cambio. En Plan desaparecen «Your playthrough», «Steam App ID» y la línea «Will be added with status …». | Pantalla |
| `ALT-13` | 3 | Z | 40·P1 | Comparo los subtítulos del diálogo: sin juego, con juego, en Plan y en promote. | Son, en ese orden: «Find it in the catalog or on your disk, then fill the details», «Fill the details, then add it», «Find it and add a note if you like — it waits on your Plan», «Fill the details — it moves out of your Plan». | Pantalla |

#### §12.3.2 Buscar en el catálogo

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ALT-14` | 1 | Z | 30·P0 | Escribo el título de un juego conocido del catálogo, con un año de salida y varias plataformas. | En menos de 2 s salen como mucho 25 resultados, con la cabecera «{n} results» y «↑ ↓ to browse · ↵ to pick». Cada fila lleva carátula, título, año, hasta 2 géneros, hasta 3 plataformas y un resumen de 2 líneas. | Pantalla |
| `ALT-15` | 2 | Z | 30·P0 | Escribo muy deprisa 8 letras seguidas. | Solo sale una consulta, 300 ms después de la última tecla (`src/renderer/src/hooks/igdb.ts`). | Pantalla; consola de la ventana |
| `ALT-16` | 2 | Z | 30·P0 | Con resultados, pulso ↓ tres veces, ↑ una vez y Enter. | Queda elegido el segundo resultado. ↑ en el primero no sale de la lista. | Pantalla |
| `ALT-17` | 3 | Z | 30·P0 | Con un resultado resaltado, añado una letra al texto. | El resaltado desaparece: Enter ya no elige nada hasta volver a mover. | Pantalla |
| `ALT-18` | 3 | Z | 30·P0 | Abro el diálogo sin escribir. | Se ve «Find a game to add» y «Type a title and pick it from the IGDB catalog — cover, genres and release year come filled in.». | Pantalla |
| `ALT-19` | 3 | Z | 30·P0 | Escribo un solo carácter y miro el área de resultados durante el primer medio segundo. | **SOSPECHA:** hay unos 300 ms en blanco, sin vacío ni esqueletos (`SearchStep.tsx`). Lo correcto es que nunca quede en blanco. | Pantalla, captura cada 100 ms |
| `ALT-20` | 2 | Z | 30·P0 | Pego en la búsqueda un texto de unos 13 000 caracteres. | No hay error: el main lo recorta a 150 caracteres y contesta (cicatriz en `src/main/igdb/api.ts`, un 400 por 13 KB de traza). | Pantalla |
| `ALT-21` | 2 | Z | 30·P0 | Busco un título con acentos y otro con dos puntos, escritos sin ellos. | Los dos aparecen entre los resultados. | Pantalla |
| `ALT-22` | 2 | Z | 30·P0 | Busco el nombre de un juego que tiene dos ediciones en el catálogo. | Salen las dos ediciones como filas distintas, cada una con su año. | Pantalla |
| `ALT-23` | 2 | Z | 30·P0 | Busco un juego del catálogo que aún no ha salido y lo añado a la biblioteca. | Se añade sin error. La fila de búsqueda no muestra año, o muestra el previsto. | Pantalla; copia de la base: `games`, `game_metadata.releaseYear` |
| `ALT-24` | 1 | Z | 30·P0 + sin red | Corto la red y busco un título. | Tras los reintentos sale «Couldn't reach the catalog — check your connection and try again.», nunca un área en blanco (cicatriz en `SearchStep.tsx`). Se mide cuántos segundos hay de esqueletos. | Pantalla; cronómetro |
| `ALT-25` | 3 | Z | 30·P0 + sin red | Mido el tiempo desde que dejo de escribir hasta el mensaje de error. | **SOSPECHA:** unos 7 s de esqueletos por los 3 reintentos. Lo correcto es avisar en menos de 3 s o decir que sigue intentándolo. | Cronómetro |
| `ALT-26` | 2 | Z | 30·P0 | Busco, borro el texto con la X «Clear search» y vuelvo a escribir. | La X vacía el campo y vuelve el vacío inicial; el foco sigue en el campo. | Pantalla |

#### §12.3.3 Lo que ya tienes y los duplicados

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ALT-27` | 1 | Z | 40·P1 | Busco un juego que ya está en mi biblioteca. | Su fila lleva «In your library» y la pista «Already in your library — pick it to open its page.». Al elegirlo se cierra el diálogo y se abre su ficha. No se crea nada. | Pantalla; copia de la base: `games` sin fila nueva |
| `ALT-28` | 1 | Z | 40·P1 | Con destino biblioteca, busco un juego que tengo en el Plan y lo elijo. | Lleva «On your Plan» y «Already on your Plan — pick it to move it into your library.». Al elegirlo, el diálogo pasa a «Add to library» (promote). | Pantalla |
| `ALT-29` | 2 | Z | 40·P1 | Con destino Plan, busco un juego que tengo en el Plan. | «Already on your Plan — pick it to open its page.». Elegirlo abre su ficha del Plan. | Pantalla |
| `ALT-30` | 2 | Z | 40·P1 | Con destino Plan, busco un juego que tengo en la biblioteca. | La fila sale apagada con «Already in your library.» o lleva a su ficha, nunca a un alta nueva. | Pantalla |
| `ALT-31` | 1 | Z | 40·P1 | Añado un juego del catálogo a la biblioteca. Desde Ctrl K abro «Add game» con ese mismo juego elegido (fila del catálogo, antes de que la caché se refresque) y pulso «Add to library». | No se crea un segundo juego. El aviso es «Couldn't add the game — …». **SOSPECHA:** el texto que sigue está en español, «Este juego ya está en tu biblioteca o en el Plan.» (`src/main/ipc/games.ts:93`); lo correcto es en inglés. | Pantalla; copia de la base: `games.igdbId` una sola vez |
| `ALT-32` | 1 | Z | 40·P1 | Añado a la biblioteca un juego que solo está en Steam (por el respaldo). Repito el alta del mismo juego desde el respaldo de Steam. | En el segundo intento la fila dice que ya lo tengo y no deja crear otro. | Pantalla; copia de la base: `games.steamAppId` una sola vez |
| `ALT-33` | 1 | Z | 40·P1 | Planeo desde Ctrl K (Ctrl Enter) un juego solo de Steam que ya tengo en la biblioteca. | **SOSPECHA:** el main solo comprueba `igdbId` (`src/main/ipc/games.ts:92`) y la paleta cruza solo por `igdbId`: puede crearse un duplicado. Lo correcto es «… is already in your library.». | Copia de la base: `games` con el mismo `steamAppId` |
| `ALT-34` | 2 | Z | 40·P1 | Con una sesión de emulador pendiente, abro «Assign» y elijo crear un juego nuevo. En la búsqueda aparece uno que ya tengo. | El destino no se ofrece y los juegos que ya tengo no se pueden elegir. | Pantalla |

#### §12.3.4 Respaldo de Steam

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ALT-35` | 1 | Z | 30·P0 | Busco el título de un juego recién anunciado que IGDB aún no tiene, pero Steam sí. | Primero «IGDB doesn't have it — asking Steam…». Después «Not in IGDB yet — found on Steam», el párrafo «Newly announced games take a while to reach IGDB…» y filas con «Steam · {appId}». | Pantalla |
| `ALT-36` | 1 | Z | 30·P0 | Elijo esa fila de Steam y añado el juego a la biblioteca. | Se crea con su `steamAppId`, sin `igdbId`, sin año ni géneros, y con la plataforma oficial «PC (Microsoft Windows)». | Copia de la base: `games.steamAppId`, `games.igdbId` null, `game_metadata.officialPlatforms` |
| `ALT-37` | 2 | Z | 30·P0 | Busco un texto inventado que no existe en ningún sitio. | «Nothing found in IGDB or on Steam — try another title.». | Pantalla |
| `ALT-38` | 2 | Z | 30·P0 + Steam caído | Corto solo `store.steampowered.com` (§4.8) y busco un título que IGDB no tiene. | **SOSPECHA:** sale «Nothing found in IGDB or on Steam — try another title.» porque cualquier error se convierte en lista vacía (`src/main/steam/store.ts`). Lo correcto es un aviso de que Steam no contesta. | Pantalla |
| `ALT-39` | 3 | Z | 30·P0 | Escribo un título que IGDB no tiene, lo borro y escribo otro distinto. | El texto del respaldo corresponde siempre a la última búsqueda. | Pantalla |

#### §12.3.5 Desde el escaneo de carpetas (lo que se ve en el alta)

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ALT-40` | 1 | Z | 30·P0 | Con `C:\Juegos` añadida, en «Scan your folders» elijo el resultado de Lantern Hollow (con su emparejamiento del catálogo) y lo añado. | El formulario trae «Install directory» `C:\Juegos\Lantern Hollow`, su tamaño «… on disk» y el exe `LanternHollow.exe`. Al guardar, quedan en la base. | Copia de la base: `game_installs.installDirectory`, `installSizeBytes`, `executablePath` |
| `ALT-41` | 1 | Z | 30·P0 | Elijo la carpeta de Brassline en el escaneo. Abro el selector «{n} found» / «Which one launches the game?». | Se ofrecen `Launcher.exe` y `bin\Brassline-Win64.exe` como rutas relativas, con una marcada «best guess». Lo que se elige es lo que se guarda. | Pantalla; copia de la base: `game_installs.executablePath` |
| `ALT-42` | 1 | Z | 30·P0 | Elijo la carpeta A (Lantern Hollow) en el escaneo. Pulso «Change» en la ficha resumen y elijo en el catálogo otro juego distinto. Guardo. | **SOSPECHA:** el juego nuevo hereda la carpeta y el exe de Lantern Hollow (`AddGameModal.tsx:773-776` solo vacía imágenes y appid). Lo correcto es que «Change» vacíe también carpeta, tamaño y exe. | Pantalla («Launch & install»); copia de la base: `game_installs` del juego nuevo |
| `ALT-43` | 1 | Z | 30·P0 | Tras ALT-42 (si se guardó con la ruta heredada), lanzo Lantern Hollow desde fuera. | Si hay hallazgo en ALT-42, la sesión se asigna al juego equivocado. Se apunta a cuál. Lo correcto es que la sesión sea de Lantern Hollow. | Registro del juego falso; copia de la base: `sessions.playthroughId` |
| `ALT-44` | 1 | Z | 30·P0 | Elijo en el escaneo la carpeta de Dos iguales A; cierro sin guardar. Vuelvo a abrir y elijo Dos iguales B. | El exe del formulario es `…\Dos iguales B\game.exe`, nunca el de A (cicatriz `AddGameModal.tsx:680-688`). | Pantalla; copia de la base: `game_installs.executablePath` |
| `ALT-45` | 2 | Z | 40·P1 | Con un juego en el Plan instalado en una carpeta escaneada, pulso su fila «In your Plan» / «Planned and already installed — move it into your library.». | Se abre el modo promote, «Add to library», con carpeta, tamaño y exe ya puestos. Al guardar, el juego sale del Plan. | Copia de la base: `plan_entries` (lápida), `games.promotedAt`, `game_installs` |
| `ALT-46` | 2 | Z | 30·P0 | Elijo un resultado del escaneo cuya carpeta no tiene ningún exe. | El formulario muestra «No executable found — set it later if you want the watcher.» y el exe queda vacío. | Pantalla; copia de la base: `game_installs.executablePath` null |
| `ALT-47` | 2 | Z | 40·P1 | En el escaneo, cambio el destino a «I want to play it». | El diálogo sale del escaneo y vuelve a la búsqueda del catálogo; el conmutador «Search the catalog / Scan your folders» desaparece. | Pantalla |

#### §12.3.6 Plan y promote

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ALT-48` | 1 | Z | 40·P1 | Con destino Plan, elijo un juego del catálogo, escribo la nota «Me lo recomendaron» y pulso «Add to Plan». | El botón pasa a «Adding…». La app navega a `/plan/:id` y el juego está en el Plan con esa nota, sin playthrough ni estado. | Pantalla; copia de la base: `plan_entries.note`, ninguna fila en `playthroughs` |
| `ALT-49` | 2 | Z | 40·P1 | En modo Plan miro los placeholders de la nota. | La nota del Plan muestra un ejemplo de recomendación (el texto literal nombra un juego real: se apunta como roce de §2.3 si aplica). En biblioteca: «e.g. Birthday gift · GOG winter sale…». | Pantalla |
| `ALT-50` | 1 | Z | 40·P1 | En la ficha de un juego del Plan, pulso «Add to library», elijo «Origin» «Gift» y guardo. | Título «Add to library», sin selector de destino ni «Change» ni «Steam App ID». El botón dice «Moving…». La app navega a `/games/:id`. El juego deja el Plan y su playthrough tiene origen Gift. | Pantalla; copia de la base: `plan_entries` (lápida), `playthroughs.origin` |
| `ALT-51` | 2 | Z | 40·P1 | Promuevo un juego del Plan que tenía notas del juego. | Las notas siguen en la ficha de la biblioteca. | Copia de la base: `games.notes` |
| `ALT-52` | 1 | Z | 40·P1 | Añado al Plan un juego que aún no ha salido. | Se añade sin error y sin crear playthrough ni gasto. | Copia de la base: `plan_entries`, `spend_events` sin filas nuevas |
| `ALT-53` | 1 | A | 40·P1 + clave de Claude | Planeo un juego. Luego lo promuevo. Miro las llamadas a Claude de cada paso. **(gasta)** | Planear no llama a Claude; promover genera las curiosidades una vez (`src/main/ipc/games.ts`). Se apunta el coste en la bitácora. | Copia de la base: `game_curiosities`; salida de consola |

#### §12.3.7 Imágenes, SteamGridDB y Steam App ID

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ALT-54` | 2 | Z | 30·P0 | En el formulario, sin tocar imágenes, guardo un juego del catálogo con carátula y hero. | El juego sale con la primera carátula de IGDB y el primer hero. | Pantalla (Library y ficha) |
| `ALT-55` | 2 | Z | 30·P0 | Pulso la carátula, elijo otra en «Choose cover» y guardo. | La carátula guardada es la elegida. | Copia de la base: `games.coverOverride` |
| `ALT-56` | 2 | Z | 30·P0 | Abro «Choose hero image» de un juego con heroes en SteamGridDB. | Rejilla de 2 columnas que mezcla IGDB y SteamGridDB sin repetidas; mientras llegan, «Loading more from SteamGridDB…». | Pantalla |
| `ALT-57` | 2 | Z | 30·P0 sin clave de SteamGridDB | Abro «Choose cover». | Solo salen candidatas de IGDB y no hay aviso. **SOSPECHA:** lo correcto sería decir que falta la clave de SteamGridDB. | Pantalla |
| `ALT-58` | 3 | Z | 30·P0 | Elijo un juego del catálogo sin ninguna imagen y abro «Choose cover». | «No images found for this game.» y «Back» vuelve al formulario. | Pantalla |
| `ALT-59` | 3 | Z | 30·P0 | Miro la carátula y el hero sin pasar el ratón. | **SOSPECHA:** «Change», «Choose hero» y «No hero image» solo aparecen al pasar el ratón; incumple §2.5. Lo correcto es verlos siempre. | Pantalla |
| `ALT-60` | 2 | Z | 30·P0 | Despliego «SteamGridDB ID», escribo «5219» y guardo. | El texto de ayuda es «Optional — overrides the automatic match by name and year.». El juego guarda ese id. | Copia de la base: `games.sgdbId`, `games.sgdbIdSource` |
| `ALT-61` | 3 | Z | 30·P0 | En «SteamGridDB ID» escribo «-3» y luego «2.5». Guardo. | **SOSPECHA:** se acepta sin validación. Lo correcto es rechazar lo que no sea un entero positivo. | Pantalla; copia de la base: `games.sgdbId` |
| `ALT-62` | 2 | Z | 30·P0 | Cierro el diálogo con «SteamGridDB ID» desplegado y lo vuelvo a abrir. | Vuelve plegado. | Pantalla |
| `ALT-63` | 1 | Z | 30·P0 | En «Override Steam app ID» escribo «abc», «0», «012» y «4294967296», uno cada vez. | Con cada uno sale «Enter a valid numeric App ID.» y el botón principal se deshabilita. | Pantalla |
| `ALT-64` | 1 | Z | 30·P0 | Escribo «4294967295» y guardo. | Se acepta y se guarda como fuente manual. | Copia de la base: `games.steamAppId`, `games.steamAppIdSource` |
| `ALT-65` | 2 | Z | 30·P0 | Dejo «Override Steam app ID» vacío. | El placeholder muestra el appid detectado o «Detect automatically». Guardar usa el detectado. | Pantalla; copia de la base: `games.steamAppIdSource` |
| `ALT-66` | 2 | Z | 30·P0 | Escribo «abc» en «Override Steam app ID» y cambio el destino a «I want to play it». | **SOSPECHA:** el campo se oculta pero «Add to Plan» sigue deshabilitado sin motivo visible. Lo correcto es ignorarlo en Plan o mostrar el error. | Pantalla |
| `ALT-67` | 2 | Z | 30·P0 | Con un juego elegido, escribo un Steam App ID y elijo otra carátula. Pulso «Change» y elijo otro juego. | Carátula, hero, id de SteamGridDB y Steam App ID vuelven a vacío. | Pantalla |

#### §12.3.8 Tu playthrough, gasto y tipo de juego

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ALT-68` | 1 | Z | 30·P0 | Añado un juego sin tocar nada del formulario. | Línea «Will be added with status Unplayed». Se crea un playthrough Steam / Purchased / digital sin eventos de estado ni gasto. | Copia de la base: `playthroughs`, `state_events` vacío, `spend_events` vacío |
| `ALT-69` | 2 | Z | 30·P0 | En «Platform you play on» escribo «swi» en «Type to filter…». | Se ven solo las opciones que lo contienen («Switch», «Switch 2»). Con «zzz»: «No matches.». | Pantalla |
| `ALT-70` | 2 | Z | 30·P0 | Elijo «Nintendo 64», origen «Subscription» y formato «Physical», y guardo. | El playthrough guarda esos tres valores. | Copia de la base: `playthroughs.playedPlatform`, `origin`, `format` |
| `ALT-71` | 1 | Z | 30·P0 | Con «Purchased», escribo «19.99» en «Money spent (€)» y dejo «Purchased on» en hoy. | Se crea una compra de 19,99 con fecha de hoy y precisión de día. | Copia de la base: `spend_events.amount`, `type`, `currency`, `occurredAt`, `datePrecision` |
| `ALT-72` | 2 | Z | 30·P0 | Escribo «0» en «Money spent (€)». Guardo. | No se crea ningún gasto (`initialPlaythrough.ts:91`). | Copia de la base: `spend_events` |
| `ALT-73` | 2 | Z | 30·P0 | Escribo «19,99» con coma, como en un Windows en español. | Se guarda 19,99, o el campo avisa de que no lo entiende. Nunca se guarda 1999 ni 0 en silencio. | Pantalla; copia de la base: `spend_events.amount` |
| `ALT-74` | 2 | Z | 30·P0 | Escribo «-5» en «Money spent (€)» (con el teclado, saltando el mínimo). Guardo. | **SOSPECHA:** se guarda un gasto negativo (`add-game/types.ts:4-9`, sin validación en el main). Lo correcto es rechazarlo. | Copia de la base: `spend_events.amount` |
| `ALT-75` | 3 | Z | 30·P0 | Escribo «1e3» en «Money spent (€)». Guardo. | **SOSPECHA:** se guarda 1000. Lo correcto es rechazarlo o mostrar 1000 antes de guardar. | Copia de la base: `spend_events.amount` |
| `ALT-76` | 2 | Z | 30·P0 | Escribo «19.99», cambio «Origin» a «Gift» y guardo. | El campo de dinero desaparece y no se guarda ningún gasto. | Copia de la base: `spend_events` |
| `ALT-77` | 2 | Z | 30·P0 | Con el foco en «Money spent (€)» con «68», giro la rueda del ratón. | El campo pierde el foco y el valor sigue en 68 (cicatriz «metí 68 y se guardó 65», `src/renderer/src/components/ui/number-input.tsx`). | Pantalla; copia de la base |
| `ALT-78` | 1 | Z | 30·P0 | Marco «Endless game» y guardo sin «played before». | Línea «Will be added with status Resting». El juego queda endless con un evento `resting`. | Copia de la base: `games.endless`, `state_events.type` |
| `ALT-79` | 2 | Z | 30·P0 | Marco «I played this before», elijo Beaten y después marco «Endless game». | El estado salta a una opción válida de endless (Playing, Resting o Dropped), nunca queda en Beaten (`AddGameModal.tsx:452-458`). | Pantalla |
| `ALT-80` | 1 | Z | 30·P0 | Marco «Emulated game». | La plataforma pasa a «Emulated» y desaparece «Executable (this PC)». | Pantalla |
| `ALT-81` | 2 | Z | 30·P0 | Marco «Emulated game», cambio la plataforma a «SNES» y desmarco. | La plataforma sigue en «SNES»: solo vuelve a «Steam» si seguía en «Emulated» (`AddGameModal.tsx:464-468`). | Pantalla |
| `ALT-82` | 1 | Z | 30·P0 | Pongo el exe de Lantern Hollow, marco «Emulated game» y guardo. | El juego se guarda emulado y sin exe: el valor oculto no viaja (`add-game/handleSave.ts:71`). | Copia de la base: `games.isEmulated`, `game_installs.executablePath` null |

#### §12.3.9 «I played this before» y playthroughs extra

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ALT-83` | 1 | Z | 30·P0 | Marco «I played this before, outside the app». | Aparece el panel con «Started», «Finished / left», «Hours played · outside the app» y «Status», con **Beaten** preseleccionado. | Pantalla |
| `ALT-84` | 1 | Z | 30·P0 | Pongo Started marzo de 2024 (mes), Finished 17 de abril de 2024 (día), 42 horas y Beaten. Guardo. | Se escriben `started` (marzo de 2024, precisión mes) y `completed` (17-04-2024, precisión día), y 42 horas manuales. | Copia de la base: `state_events.type`, `occurredAt`, `datePrecision`; `playthroughs.manualHours` |
| `ALT-85` | 2 | Z | 30·P0 | Pongo Finished y luego cambio el estado a «Playing». | «Finished / left» se oculta y su valor se vacía (cicatriz en `PlaythroughDatesHoursStatus.tsx`). Al guardar no hay fecha de fin. | Pantalla; copia de la base |
| `ALT-86` | 1 | Z | 30·P0 | Pongo Finished el 1-1-2020 y Started el 1-6-2023, estado Beaten. Guardo. | **SOSPECHA:** se acepta un fin anterior al inicio. Lo correcto es impedirlo o avisar. | Pantalla; copia de la base: `state_events.occurredAt` |
| `ALT-87` | 2 | Z | 30·P0 | Marco «played before», elijo Dropped sin ninguna fecha. Guardo. | Un solo evento `dropped` con la fecha del alta y precisión `unknown`. | Copia de la base: `state_events.datePrecision` = `unknown` |
| `ALT-88` | 2 | Z | 30·P0 | Escribo «-10» en «Hours played · outside the app». Guardo. | **SOSPECHA:** se guardan −10 horas y el total puede bajar de cero. Lo correcto es rechazarlo. | Copia de la base: `playthroughs.manualHours`; ficha |
| `ALT-89` | 2 | Z | 30·P0 | Escribo «Infinity» en las horas (pegando el texto). Guardo. | **SOSPECHA:** `parseOptionalNumber` lo acepta. Lo correcto es rechazarlo; si entra, se apunta qué muestra la ficha. | Pantalla; copia de la base |
| `ALT-90` | 2 | Z | 30·P0 | Marco «Endless game» y «played before». Miro «Since» sin tocarlo y guardo. | **SOSPECHA:** «Since» muestra hoy pero guarda null (`PlayedBeforePanel.tsx`). Se comprueba la fecha del evento `resting`; lo correcto es que lo visto y lo guardado coincidan. | Pantalla; copia de la base: `state_events.occurredAt` |
| `ALT-91` | 1 | Z | 30·P0 | En «played before», pulso «Add another playthrough» dos veces. En la tarjeta 2 pongo Label «Segunda vuelta», 10 h, Dropped. En la 3, 5 h, Beaten. Guardo. | Tres playthroughs; el segundo con la etiqueta «Segunda vuelta» y sus horas, el tercero con la etiqueta automática. | Copia de la base: `playthroughs.customLabel`, `manualHours`; `state_events` |
| `ALT-92` | 2 | Z | 30·P0 | Añado una tarjeta extra y pulso «Remove». | La tarjeta desaparece y las demás se renumeran. | Pantalla |
| `ALT-93` | 2 | Z | 30·P0 | Con tarjetas extra, marco «Endless game». | Las tarjetas extra y «Add another playthrough» desaparecen; al guardar no se crean. | Pantalla; copia de la base |
| `ALT-94` | 2 | Z | 30·P0 | En una tarjeta extra pongo «Started» con fecha y estado Beaten sin fecha de fin. | Se escriben `started` en esa fecha y `completed` en la misma (`add-game/handleSave.ts:131-147`). | Copia de la base: `state_events` |

#### §12.3.10 Selector de fecha con precisión

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ALT-95` | 2 | Z | 30·P0 | Abro «Started» sin valor. | El botón dice «Not set». Precisión «Day», calendario con 6 filas en el mes actual, días posteriores a hoy deshabilitados. | Pantalla |
| `ALT-96` | 2 | Z | 30·P0 | Elijo el 17-3-2024 y cambio la precisión a «Month» y luego a «Year». | El botón pasa de «March 17, 2024» a «March 2024» y a «2024»; al volver a «Day» sigue siendo el 17. | Pantalla |
| `ALT-97` | 2 | Z | 30·P0 | En «Day», uso el desplegable de año e intento ir antes de 1970 y después del año actual. | El calendario va de enero de 1970 a diciembre del año en curso. | Pantalla |
| `ALT-98` | 3 | Z | 30·P0 | En «Month» y en «Year», pulso la flecha izquierda hasta pasar de 1970. | **SOSPECHA:** se puede bajar de 1970 sin límite (`MonthGrid.tsx`, `YearGrid.tsx`), mientras el día empieza en 1970. Lo correcto es el mismo límite. | Pantalla |
| `ALT-99` | 2 | Z | 30·P0 | En «Month», miro los meses del año en curso posteriores al actual y la flecha derecha. | Los meses futuros están deshabilitados y la flecha derecha bloqueada. | Pantalla |
| `ALT-100` | 2 | Z | 30·P0 | Abro a la vez el desplegable de mes y el de año del calendario. | Solo puede estar abierto uno. | Pantalla |
| `ALT-101` | 2 | Z | 30·P0 | Pongo «Started» en junio de 2023 y abro «Finished / left». | El calendario de Finished se abre en junio de 2023, no en el mes actual (cicatriz en `DateWithPrecisionPicker.tsx`). | Pantalla |
| `ALT-102` | 1 | Z | 30·P0 + reloj a 23:58 | Con el reloj de la máquina a las 23:58, abro «Add game» y el selector de «Purchased on». Espero a pasar las 00:00 y vuelvo a mirar. | El nuevo día de hoy está habilitado (cicatriz «el día de HOY salía deshabilitado», `precisionDate.ts`). | Pantalla |
| `ALT-103` | 2 | Z | 30·P0 + reloj a 31-12 23:58 | Igual que ALT-102 cruzando al año nuevo, en precisión «Year» y «Month». | Aparece el año nuevo y su enero queda habilitado. | Pantalla |
| `ALT-104` | 2 | Z | 30·P0 | Pongo una fecha y la borro con la X «Clear Started». | Vuelve a «Not set» y al guardar no hay fecha. | Pantalla; copia de la base |
| `ALT-105` | 1 | Z | 30·P0 + reloj a 00:30 | Elijo «Started» con el día de hoy y guardo. | `occurredAt` es la medianoche local de hoy, no la del día anterior (cicatriz de medianoche UTC, `add-game/handleSave.ts:27-30`). | Copia de la base: `state_events.occurredAt` en hora local |

#### §12.3.11 Ejecutable y carpeta de instalación (banco §6.3)

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ALT-106` | 1 | Z | 30·P0 | En «Executable (this PC) · optional» pulso «Browse» y elijo `LanternHollow.exe`. Guardo y lanzo el juego desde fuera. | La ruta queda en el campo y en la base. En 10 s el juego figura como en marcha. | Copia de la base: `game_installs.executablePath`; pantalla |
| `ALT-107` | 2 | Z | 30·P0 | En «Browse» del exe miro los filtros del selector. | Se ofrecen «Executables» (*.exe) y «All files»; cancelar no cambia nada. | Pantalla |
| `ALT-108` | 1 | Z | 30·P0 | Con «Browse» vinculo el exe de Cañón Ñandú, guardo y lo lanzo. | La ruta con espacios, acentos y eñes se guarda tal cual y se detecta. | Copia de la base; registro del juego falso |
| `ALT-109` | 1 | Z | 30·P0 | Vinculo el exe de 夜明けの塔, guardo y lo lanzo. | La ruta CJK se guarda tal cual y se detecta. | Copia de la base; registro del juego falso |
| `ALT-110` | 2 | Z | 30·P0 | Vinculo el exe de «Ruta larga» (más de 260 caracteres). | O se guarda y se detecta, o la app avisa. Nunca un fallo mudo. | Pantalla; copia de la base |
| `ALT-111` | 2 | Z | 30·P0 | Vinculo Glasswork en `G:`, guardo y desconecto `G:`. | El alta queda hecha; al abrir la ficha avisa de que el exe ya no está (§14). | Pantalla |
| `ALT-112` | 2 | Z | 30·P0 | Con «All files», vinculo el acceso directo `.lnk` de Lantern Hollow y lanzo el juego. | Se apunta qué guarda y si detecta. Lo correcto es avisar o resolver el destino del acceso directo. | Copia de la base; registro del juego falso |
| `ALT-113` | 2 | Z | 30·P0 | Escribo a mano en el exe una ruta que no existe y guardo. | Se guarda sin aviso: no se comprueba (VERIFICADO). Se anota como posible roce. | Copia de la base |
| `ALT-114` | 1 | Z | 30·P0 | En «Install directory» pulso «Browse» y elijo `C:\Juegos\Tidewatch`. | El botón pasa a «Calculating…» y luego se ve «{size} on disk». | Pantalla; copia de la base: `game_installs.installSizeBytes` |
| `ALT-115` | 2 | Z | 30·P0 | Tras ALT-114, cambio a mano la ruta por `C:\Juegos\Pinwheel` y guardo. | **SOSPECHA:** se guarda el tamaño de Tidewatch con la ruta de Pinwheel. Lo correcto es recalcular o vaciar el tamaño. | Copia de la base: `installDirectory` / `installSizeBytes` |
| `ALT-116` | 1 | Z | 30·P0 | Con `C:\Juegos` añadida a las carpetas, elijo en el catálogo un juego emparejado con Lantern Hollow y pulso «Find in my game folders». | Encuentra la carpeta, muestra su tamaño y rellena el exe. | Pantalla |
| `ALT-117` | 1 | Z | 30·P0 | Escribo a mano el exe de Brassline y luego uso «Find in my game folders» con un juego cuya carpeta no tiene exe. | **SOSPECHA:** la carpeta cambia pero el exe de Brassline se queda (`ScanAutofillRow.tsx:52-55`). Lo correcto es vaciarlo. | Pantalla; copia de la base |
| `ALT-118` | 2 | Z | 30·P0 | Uso «Find in my game folders» con un juego que no está en ninguna carpeta. | «Nothing matching in your game folders — add or scan them from the search step, or fill the paths below by hand.». | Pantalla |
| `ALT-119` | 2 | Z | 30·P0 + sin acceso a la caché de escaneo | Uso «Find in my game folders» con la caché de escaneo dañada. | «Couldn't search your game folders — try again, or fill the paths below by hand.» (cicatriz en `ScanAutofillRow.tsx`). `BLOQ por entorno` si no se puede dañar la caché de forma controlada. | Pantalla |

#### §12.3.12 Notas, guardado y errores

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ALT-120` | 1 | Z | 30·P0 | Marco «played before», Beaten, escribo en «Note · saved to status history» «Regalo» y guardo. | La nota queda en el evento `completed`. | Copia de la base: `state_events.note` |
| `ALT-121` | 1 | Z | 30·P0 | Sin «played before» y sin endless, escribo «Regalo» en la nota y guardo. | **SOSPECHA:** la nota se pierde: no hay evento donde guardarla (`initialPlaythrough.ts:102`). Lo correcto es guardarla o no ofrecer el campo. | Copia de la base: `state_events` |
| `ALT-122` | 2 | Z | 30·P0 | Marco «Add notes», escribo «## Mis notas» con una lista y guardo. | Las notas quedan en Markdown y la ficha las pinta como título y lista. | Copia de la base: `games.notes`; ficha |
| `ALT-123` | 2 | Z | 30·P0 | Marco «Add notes», escribo un texto, desmarco «Add notes» y guardo. | **SOSPECHA:** el texto oculto se guarda igual (`add-game/handleSave.ts:66`). Lo correcto es no guardar lo que ya no se ve. | Copia de la base: `games.notes` |
| `ALT-124` | 2 | Z | 30·P0 | Escribo en la nota un texto de 2000 caracteres con comillas, emoji y texto árabe. Guardo. | Se guarda íntegro y se ve entero en el historial, sin cortar. | Copia de la base; ficha |
| `ALT-125` | 1 | Z | 30·P0 | Pulso «Add to library» dos veces muy rápido. | Se crea un solo juego; el botón queda deshabilitado con «Adding…» tras el primer clic. | Copia de la base: `games` |
| `ALT-126` | 1 | Z | 30·P0 + red cortada al guardar | Con dos playthroughs extra, corto la red justo después de pulsar «Add to library». Cuando sale el error, devuelvo la red y pulso otra vez. | El primer intento muestra «Couldn't add the game — …» y el diálogo sigue abierto (cicatriz «abierto y CALLADO»). El segundo no crea un juego duplicado ni playthroughs repetidos (cicatriz `AddGameModal.tsx` ~313 y :570-576). | Pantalla; copia de la base: `games`, `playthroughs` |
| `ALT-127` | 1 | Z | 30·P0 + sin red | En modo Plan, elijo un juego y corto la red antes de «Add to Plan». | Sale «Couldn't add the game — …» y el diálogo sigue abierto; no queda un rechazo sin aviso en la consola (sin try/catch en modo Plan). | Pantalla; consola de la ventana |
| `ALT-128` | 2 | Z | 30·P0 | Tras guardar un juego, miro la animación del botón. | Se ve un destello de confirmación y la app navega a la ficha del juego nuevo. | Pantalla |

#### §12.3.13 Cancelar y perder lo escrito

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ALT-129` | 1 | Z | 30·P0 | Relleno el formulario (played before, 2 playthroughs extra, notas). Abro el desplegable «Platform you play on» y pulso Esc. | **SOSPECHA:** Esc cierra el desplegable y también el diálogo, perdiendo todo (`add-game/Dropdown.tsx:49-52` sin `stopPropagation`). Lo correcto es que solo se cierre el desplegable. | Pantalla |
| `ALT-130` | 1 | Z | 30·P0 | Igual con el desplegable «Status» de «played before». | Igual que ALT-129. | Pantalla |
| `ALT-131` | 1 | Z | 30·P0 | Relleno el formulario y pulso Esc con el foco en un campo de texto. | **SOSPECHA:** el diálogo se cierra sin confirmar y al reabrirlo está vacío. Lo correcto es preguntar antes de descartar datos escritos. | Pantalla |
| `ALT-132` | 1 | Z | 30·P0 | Relleno el formulario y hago clic fuera del diálogo. | Igual que ALT-131. | Pantalla |
| `ALT-133` | 2 | Z | 30·P0 | Relleno el formulario y pulso «Cancel». Reabro «Add game». | Se cierra y al reabrir el formulario está vacío, en la búsqueda. Es lo esperado con «Cancel»; se anota si no hay confirmación. | Pantalla |
| `ALT-134` | 2 | Z | 30·P0 | Pulso «Cancel» mientras el botón dice «Adding…». | «Cancel» está bloqueado mientras guarda. | Pantalla |
| `ALT-135` | 2 | Z | 30·P0 | Con el desplegable de «Platform you play on» abierto, hago clic en otra parte del formulario. | El desplegable se cierra y el diálogo sigue abierto (cicatriz «antes solo se cerraba eligiendo una opción»). | Pantalla |

#### §12.3.14 Sin claves de IGDB y vocabulario

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ALT-136` | 1 | M | 20 | Sin claves de IGDB, pulso «Add game». | Sale «Game search needs your IGDB keys.» con «Add your Twitch/IGDB credentials in Settings (the gear at the top right), under Integrations — takes a minute and it's free. Until then the catalog can't be searched.». | Pantalla |
| `ALT-137` | 2 | M | 20 | Sin claves de IGDB, con `C:\Juegos` añadida desde el onboarding, intento llegar a «Scan your folders» en «Add game». | **SOSPECHA:** no hay forma de llegar al escaneo sin claves. Lo correcto es poder vincular carpetas aunque el emparejado espere a las claves. | Pantalla |
| `ALT-138` | 2 | M | 20 | Sin claves de IGDB, el texto del aviso dice «the gear at the top right». Lo busco. | El engranaje existe arriba a la derecha y lleva a Settings. | Pantalla |
| `ALT-139` | 2 | M | 20 | Sin claves, intento añadir a mano un juego sin catálogo. | No hay forma de añadir un juego sin catálogo. Se apunta como hallazgo de tipo I si la persona no puede añadir nada. | Pantalla |
| `ALT-140` | 3 | Z | 40·P1 | Recorro todos los textos del diálogo buscando dos nombres para lo mismo: «Plan», «library» o «Library», «playthrough». | Una sola palabra por cosa (§2.5). Se apunta cada variante encontrada; por ejemplo, el título «Add to library» en promote frente a «Add game». | Pantalla |
| `ALT-141` | 3 | Z | 40·P1 | Comparo el formato de fecha del selector («March 17, 2024») con el de la ficha del juego. | Se apunta si hay dos formatos distintos para la misma fecha. | Pantalla |

### §12.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| «Change» tras elegir desde el escaneo conserva carpeta, tamaño y exe del anterior | `src/renderer/src/components/library/AddGameModal.tsx` (773-776) | `ALT-42`, `ALT-43` |
| «Find in my game folders» deja el exe anterior si la carpeta nueva no trae uno | `src/renderer/src/components/library/add-game/ScanAutofillRow.tsx` (52-55) | `ALT-117` |
| Esc dentro de un desplegable cierra el diálogo entero | `src/renderer/src/components/library/add-game/Dropdown.tsx` (49-52), `src/renderer/src/components/ui/modal-shell.tsx` | `ALT-129`, `ALT-130` |
| Esc, X y clic fuera descartan el formulario sin confirmar | `src/renderer/src/components/ui/modal-shell.tsx` | `ALT-131`, `ALT-132` |
| La nota «saved to status history» se pierde en un alta Unplayed | `src/main/db/v2/queries/games/initialPlaythrough.ts` (102) | `ALT-121` |
| Error de duplicado en español | `src/main/ipc/games.ts` (93) | `ALT-31` |
| El main solo detecta duplicados por `igdbId` | `src/main/ipc/games.ts` (92) | `ALT-33` |
| El respaldo de Steam convierte un fallo de red en «Nothing found» | `src/main/steam/store.ts` | `ALT-38` |
| Hueco en blanco tras la primera tecla | `src/renderer/src/components/library/add-game/SearchStep.tsx` | `ALT-19` |
| Unos 7 s de esqueletos antes del error de catálogo | `src/renderer/src/lib/queryClient.ts`, `src/renderer/src/hooks/igdb.ts` | `ALT-25` |
| Steam App ID inválido oculto que bloquea «Add to Plan» | `src/renderer/src/components/library/AddGameModal.tsx` | `ALT-66` |
| Id de SteamGridDB sin validar | `src/renderer/src/components/library/add-game/ImagesField.tsx` | `ALT-61` |
| CoverPicker sin clave de SteamGridDB, sin aviso | `src/main/sgdb/client.ts` | `ALT-57` |
| Pistas de imagen solo al pasar el ratón | `src/renderer/src/components/library/add-game/ImagesField.tsx` | `ALT-59` |
| Horas y dinero aceptan negativos, «1e3» e «Infinity» | `src/renderer/src/components/library/add-game/types.ts` (4-9) | `ALT-74`, `ALT-75`, `ALT-88`, `ALT-89` |
| Finished anterior a Started se acepta | `src/renderer/src/components/library/add-game/DateWithPrecisionPicker.tsx` | `ALT-86` |
| Mes y año bajan de 1970 | `src/renderer/src/components/library/add-game/MonthGrid.tsx`, `YearGrid.tsx` | `ALT-98` |
| «Since» de endless muestra hoy y guarda null | `src/renderer/src/components/library/add-game/PlayedBeforePanel.tsx` | `ALT-90` |
| Tamaño de carpeta obsoleto al escribir la ruta a mano | `src/renderer/src/components/library/add-game/InstallDirectoryField.tsx` | `ALT-115` |
| «Add notes» desmarcado guarda las notas | `src/renderer/src/components/library/add-game/handleSave.ts` (66) | `ALT-123` |
| Modo Plan sin try/catch al guardar | `src/renderer/src/components/library/AddGameModal.tsx` | `ALT-127` |
| Sin claves no se llega al escaneo | `src/renderer/src/components/library/AddGameModal.tsx` | `ALT-137` |
