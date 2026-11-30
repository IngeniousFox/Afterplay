[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §13. Escaneo de carpetas e instalaciones (`ESC`)

### §13.1 Análisis

Para la persona: señalar una vez dónde tiene los juegos («Scan your folders» en «Add game») y que la app le proponga cada juego con su `.exe` encontrado; que lo que instale después aparezca solo; y que un juego que ya tenía en la biblioteca quede vinculado a su carpeta sin hacer nada.

**Pantalla** (`src/renderer/src/components/library/add-game/FolderScanStep.tsx`, VERIFICADO):

| Elemento | Texto |
| --- | --- |
| Pista | «One level per folder — each subfolder is a game.» |
| Añadir raíz | «Choose a games folder» (sin raíces) / «Add another» |
| Quitar raíz | botón con nombre accesible «Remove this folder» |
| Botón | «Scan» (sin resultados) / «Rescan» / «Scanning your folders…» |
| Estado | «Updated <just now / N min ago / yesterday / N days ago> · watching N folder(s) for new games» |
| Vacío | «Add games from your disk» y «Point at the folders where your games live. Each subfolder is looked up in IGDB by its name, and the game's executable is found for you — you pick which ones to add.» |
| Sin subcarpetas | «No subfolders found there. Point at the folder that CONTAINS your games, not at one game.» |
| Errores | «Couldn't scan your folders — <msg>», «Couldn't update your folders — <msg>» |
| Resultados | «N game(s) to add»; sin candidato: «No match found — search the catalog yourself» con «Search the catalog…»; «Other matches» / «Click a cover to use it»; «In your Plan», «Planned and already installed — move it into your library.», «To library», «Use this»; «Already in your library» y, por fila, «Linked on this PC». |
| Formulario manual | «Find in my game folders»; sin nada: «Nothing matching in your game folders — add or scan them from the search step, or fill the paths below by hand.» |

**Por dentro** (VERIFICADO salvo marca):

| Regla | Valor | Fichero |
| --- | --- | --- |
| Raíces en `config.json` (`scanFolders`), por PC, no se sincronizan. Cambiarlas reengancha la vigilancia y lanza un ciclo ya. | — | `src/main/ipc/scan.ts`; `src/main/config/store.ts` |
| Vigilancia `fs.watch` de cada raíz, **sin** recursión: solo altas y bajas de carpetas de primer nivel. Tras el último evento, se espera. | 20 s | `src/main/scan/watcher.ts` |
| Barrido de seguridad (disco que vuelve, cambios dentro de una carpeta, lo que pasó con la app cerrada). Primer ciclo tras arrancar. | 5 min; 5 s | `scan/watcher.ts` |
| Tope de carpetas procesadas (orden alfabético) y nuevas por ciclo; mientras queden, otro ciclo. | 300; 25; 15 s | `scan/watcher.ts` |
| Raíz ilegible (disco quitado): sus entradas **no** se borran de la caché. | — | `scan/watcher.ts` |
| Carpetas ignoradas: empiezan por `.` o `$`, o se llaman workshop, downloads, temp, tmp, redist, commonredist, _commonredist, steamvr, steamworks shared, soundtrack(s), ost, saves, savegames, backups, mods, tools, crack, _crack. | — | `src/main/scan/folders.ts` |
| Búsqueda del `.exe`: hasta 5 niveles y 4000 entradas; no entra en _commonredist, commonredist, redist, _redist, directx, dotnet, vcredist, _crack, crack, engine, content, plugins, mods, saves, savegames, screenshots, logs, cache. Descarta nombres o rutas internas con unins, uninstall, setup, install, redist, vcredist, directx, dxsetup, dotnet, crashreport, crashhandler, crash_report, error, report, launcher_installer, benchmark, config, settings, editor, server, dedicated, anticheat, easyanticheat, battleye, activation, keygen, patch — descontando antes el nombre de la carpeta (≥ 4 letras) y sin mirar la ruta por encima de la carpeta del juego. Puntúa: nombre igual a la carpeta +100, `shipping` +45, `win64` +10, tamaño, −3 por nivel. Hasta 6 candidatos. 4 carpetas a la vez. | — | `src/main/scan/executable.ts`; `folders.ts` |
| Catálogo: consultas de la más fiel a la más recortada (nombre, camelCase separado, sin ruido de repacks y versiones, sin palabras de edición, quitando palabras del final). 2 búsquedas a la vez, 600 ms entre lotes, un reintento a 1,5 s. Sin claves o sin red, la carpeta queda «sin preguntar» y se reintenta. | 10 min | `src/main/scan/matcher.ts`, `folderTitle.ts`, `cache.ts` |
| Caché `scan-cache.json` en la carpeta de datos. Una carpeta sin `.exe` se vuelve a mirar durante 2 h desde que se vio por primera vez. «Sin resultados» caduca a las 24 h; con resultados, nunca. Tope 2000 entradas. Se escribe **sin** escritura atómica. | 2 h / 24 h / 2000 | `src/main/scan/cache.ts` |
| «Ya en la biblioteca»: parecido de Dice ≥ 0,82 tras limpiar edición y ruido. | 0,82 | `folderTitle.ts` |
| **Vinculación**: al **leer** el informe (abrir la pantalla o «Rescan»), un juego de la biblioteca (no del Plan) sin instalación en este PC, con la misma ficha de IGDB o el mismo título exacto tras limpiar, y con `.exe` encontrado, recibe la instalación de este PC (ruta, carpeta, tamaño). Una carpeta por juego y pasada. Con homónimos, solo si la ficha señala a uno. Si alguno ya está instalado aquí, nada. | — | `src/main/scan/linkInstalls.ts`; `ipc/scan.ts` |
| «Find in my game folders»: sale solo de la caché: primero por ficha de IGDB, luego por nombre. | — | `ipc/scan.ts` |

Sin claves de IGDB (P0 antes de la visita del dueño, o con claves inventadas) ninguna carpeta tiene candidato del catálogo; el listado, los `.exe` y la vinculación por título exacto funcionan igual. Los juegos del banco tienen títulos inventados: el catálogo no los encontrará nunca. Para probar el emparejado con el catálogo se crea, **solo dentro de la máquina**, alguna carpeta con el nombre de un juego real del catálogo; en este documento se describe por su tipo.

### §13.2 Riesgos

1. **La vinculación escribe en la base al abrir una pantalla**, sin confirmación, y lo escrito se sincroniza. Un falso positivo es una ruta equivocada en un juego.
2. **El `.exe` propuesto**: un lanzador, un desinstalador o un editor propuesto como juego deja el seguimiento midiendo otra cosa (§16).
3. **Discos que van y vienen** (`G:`): borrar o conservar la caché al quitar el disco.
4. **Bibliotecas grandes**: el troceado por rondas y el tope de 300 (orden alfabético).
5. **La caché no atómica**: un corte a mitad la tira entera (solo cuesta tiempo y consultas).
6. **Sin red / sin claves**: distinguir «no es un juego» de «no se pudo preguntar».

### §13.3 Casos

#### §13.3.1 Señalar carpetas y ver la lista

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ESC-01` | 2 | Z | `20` (sin claves) | «Add game» › «Scan your folders» sin raíces. | Estado vacío con «Add games from your disk» y su texto; «Scan» deshabilitado. | Pantalla |
| `ESC-02` | 1 | M | `20` (sin claves) | «Choose a games folder» › `C:\Juegos`. | La raíz aparece como chip; en ≤ 10 s la lista de carpetas del banco; «Updated just now · watching 1 folder for new games». `config.json` › `scanFolders` contiene la ruta. | Pantalla; `config.json` |
| `ESC-03` | 1 | Z | `20` (sin claves) | Miro la fila de Lantern Hollow (#1). | «No match found — search the catalog yourself» y la carpeta con su ruta; el `.exe` propuesto es `LanternHollow.exe`. | Pantalla |
| `ESC-04` | 1 | Z | `30·P0` | Creo dentro de la máquina `C:\Juegos\<título de un juego real del catálogo>\` con un `.exe` del juego falso. «Rescan». | La carpeta sale con su candidato del catálogo y su portada. | Pantalla |
| `ESC-05` | 2 | Z | `30·P0` | Igual con el nombre del juego más «Complete Edition» y `[Repack] v1.2.3`. | Encuentra la misma ficha (las consultas recortadas quitan edición y ruido). | Pantalla |
| `ESC-06` | 2 | Z | `20` | Añado `C:\Juegos con espacios y acentos` como segunda raíz. | Cañón Ñandú (#11) aparece con su `.exe`; «watching 2 folders». | Pantalla |
| `ESC-07` | 2 | Z | `20` | Añado `C:\Juegos\Lantern Hollow` (una carpeta de juego, no una raíz) como única raíz. | «No subfolders found there. Point at the folder that CONTAINS your games, not at one game.» (si no tiene subcarpetas). | Pantalla |
| `ESC-08` | 2 | Z | `20` | Añado `C:\Juegos` y también `C:\` como raíces. | Ninguna carpeta repetida. Las carpetas de sistema que empiezan por `$` no salen. Se apunta cuánto tarda y si avisa del tope de 300. | Pantalla; registro de la app (`[scan] N carpetas encontradas; se procesan las 300 primeras`) |
| `ESC-09` | 2 | Z | `20` | Creo en `C:\Juegos` las carpetas `Saves`, `Mods`, `Tools`, `.oculta` y `$basura`. «Rescan». | Ninguna de las cinco sale en la lista. | Pantalla |
| `ESC-10` | 2 | Z | `20` | «Remove this folder» sobre `C:\Juegos`; vuelvo a añadirla. | Al quitarla, sus carpetas desaparecen de la lista; al volver a añadirla, reaparecen en el acto (la caché se conserva). | Pantalla |
| `ESC-11` | 3 | Z | `20` | Pulso «Rescan» dos veces muy seguidas. | Un solo escaneo visible; sin error. | Pantalla |

#### §13.3.2 El ejecutable propuesto

Para estos casos se prepara `C:\Juegos\Prueba Exe\` con varios `.exe` copiados del juego falso (tamaños distintos rellenando el fichero).

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ESC-12` | 1 | Z | `20` | `Prueba Exe\` con `PruebaExe.exe`, `unins000.exe`, `Setup.exe`, `UnityCrashHandler64.exe`, `Config.exe`. | Propone `PruebaExe.exe`. Ninguno de los otros cuatro figura entre los candidatos. | Pantalla |
| `ESC-13` | 1 | Z | `20` | Brassline (#4): `Launcher.exe` en la raíz y `bin\Brassline-Win64.exe` (más grande). | Se apunta cuál propone y en qué orden salen los dos. Si propone el lanzador, es un roce: el seguimiento mediría el lanzador (SEG-16). | Pantalla |
| `ESC-14` | 2 | Z | `20` | `Prueba Exe\Engine\Binaries\Otro.exe` y `Prueba Exe\Content\Otro2.exe` como únicos `.exe`. | Ningún `.exe` propuesto (esas carpetas no se recorren). | Pantalla |
| `ESC-15` | 2 | Z | `20` | Un `.exe` a 6 niveles de profundidad y nada más. | Ningún `.exe` propuesto (máximo 5 niveles). | Pantalla |
| `ESC-16` | 2 | Z | `20` | `Prueba Exe\Binaries\Win64\PruebaExe-Win64-Shipping.exe` y `Prueba Exe\PruebaExe.exe` pequeño. | Propone el `Shipping` o el homónimo; los dos salen como candidatos para elegir. | Pantalla |
| `ESC-17` | 1 | Z | `20` | Raíz `C:\Installed Games\` con `Falso B\FalsoB.exe`. | Propone `FalsoB.exe` (la palabra «Install» de la raíz no descalifica). [CICATRIZ, `executable.ts`] | Pantalla |
| `ESC-18` | 2 | Z | `20` | `C:\Juegos\PatchFalso\` con `PatchFalso.exe`, `PatchFalsoServer.exe` y `PatchFalso_Setup.exe`. | Propone `PatchFalso.exe`; los otros dos no salen. [CICATRIZ, `executable.ts`] | Pantalla |
| `ESC-19` | 2 | Z | `20` | Ember Atlas (#17): `EmberAtlas.exe` y `EmberAtlas-Editor.exe`. | Propone `EmberAtlas.exe`; el editor no sale. | Pantalla |
| `ESC-20` | 3 | Z | `20` | Una carpeta con 10 000 ficheros pequeños y el `.exe` al final del orden alfabético. | El escaneo no tarda más de unos segundos por esa carpeta (corta a 4000 entradas). Se apunta si encuentra el `.exe`. | Pantalla; tiempo |

#### §13.3.3 Lo que cambia en el disco

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ESC-21` | 1 | A | `20` | Con la pantalla de escaneo abierta, copio una carpeta de juego nueva a `C:\Juegos`. No pulso nada. | Aparece en la lista sola, en ≤ 40 s (20 s de espera + escaneo). | Pantalla; reloj |
| `ESC-22` | 2 | A | `20` | Creo `C:\Juegos\A medias\` vacía; a los 60 s copio dentro su `.exe`. | Primero sale sin `.exe`; en ≤ 5 min (siguiente barrido) sale con su `.exe`. | Pantalla |
| `ESC-23` | 2 | A | `20` | Borro `C:\Juegos\Tidewatch`. | Desaparece de la lista en ≤ 40 s. | Pantalla |
| `ESC-24` | 1 | A | `20` | Glasswork (#15): raíz `G:\Biblioteca`. Tras escanear, desconecto `G:`. «Rescan». Reconecto `G:` y espero 5 min. | Con `G:` fuera, Glasswork **sigue** en la lista (sin error visible o con un error claro; se apunta). Al volver `G:`, sigue sin repetir consultas al catálogo. | Pantalla; registro de la app (`[scan] no se pudo leer G:\Biblioteca`) |
| `ESC-25` | 2 | A | `20` | Con la app cerrada, instalo una carpeta nueva en `C:\Juegos`. Abro la app y la pantalla de escaneo a los 10 s. | La carpeta nueva ya está (ciclo a los 5 s del arranque). | Pantalla |
| `ESC-26` | 2 | A | `20` | Genero 320 carpetas con `.exe` en `C:\Muchas`. La añado como raíz y espero. | Las 300 primeras por orden alfabético se procesan en tandas de 25 cada ~15 s, sin bloquear la app. **SOSPECHA:** las 20 últimas no se describen nunca; lo correcto sería procesarlas o decirlo en pantalla. | Pantalla; registro de la app (`[scan] N carpetas por revisar; 25 en este ciclo`) |
| `ESC-27` | 3 | A | `20` | Raíz en una carpeta compartida de red (`\\…`). Copio dentro una carpeta nueva. | Aparece como mucho en 5 min (barrido), aunque `fs.watch` no avise. Si la máquina no tiene recurso de red: `BLOQ por entorno`. | Pantalla |

#### §13.3.4 Biblioteca, Plan y vinculación

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ESC-28` | 1 | M | `20` | Añado a mano el juego «Tidewatch» sin ruta. Con `C:\Juegos` ya escaneada, abro «Scan your folders». | Tidewatch sale en «Already in your library» con «Linked on this PC». Su página ya tiene ruta y Play. `game_installs` de este PC tiene la ruta de `Tidewatch.exe`. | Pantalla; copia de la base (`game_installs`) |
| `ESC-29` | 1 | A | `20` | Tras ESC-28, lanzo `Tidewatch.exe` 1 min. | Se abre sesión (el vínculo hace que se vigile en ≤ 5 s). | Copia de la base (`sessions`) |
| `ESC-30` | 1 | M | `20` | **SOSPECHA:** antes de ESC-28 copio la base; después de solo abrir la pantalla, otra copia. | Lo correcto según el diseño: el vínculo se escribe al abrir la pantalla, sin pedirlo; se apunta como roce si la persona no lo espera. Se comprueba que solo cambió `game_installs` de este PC. | Dos copias de la base |
| `ESC-31` | 1 | M | `20` | Juego «Lantern» en la biblioteca, sin ruta; carpeta `C:\Juegos\Lantern Hollow`. | No se vincula (parecido no basta: título exacto o ficha). Puede salir como «Already in your library» si el parecido pasa de 0,82; se apunta. | Pantalla; copia de la base |
| `ESC-32` | 1 | M | `20` | Juego «Lantern Hollow» ya con ruta en este PC a otra carpeta. Abro el escaneo. | No se toca su instalación. | Copia de la base |
| `ESC-33` | 2 | M | `20` | Dos juegos «Tidewatch» en la biblioteca (duplicados, sin ruta). Abro el escaneo. | No se vincula ninguno. | Copia de la base |
| `ESC-34` | 2 | M | `30·P0` | Un juego real del catálogo en el Plan y su carpeta en `C:\Juegos` (ESC-04). Abro el escaneo. | La fila dice «Planned and already installed — move it into your library.» con «To library». No se vincula sola (los del Plan siguen su camino). | Pantalla; copia de la base |
| `ESC-35` | 2 | M | `30·P0` | Pulso «To library» en ESC-34. | El juego pasa a la biblioteca con la carpeta y el `.exe` del escaneo rellenos. | Pantalla; copia de la base |
| `ESC-36` | 2 | M | `30·P0` | Juego real en la biblioteca como «<título>»; carpeta «<título> Complete Edition». | Sale en «Already in your library» (Dice ≥ 0,82), no como juego nuevo para añadir. | Pantalla |
| `ESC-37` | 1 | M | `20` | En el formulario manual de «Add game», con Tidewatch como título, pulso «Find in my game folders». | Rellena la carpeta, el tamaño y la ruta de `Tidewatch.exe`. | Pantalla |
| `ESC-38` | 2 | M | `20` | Lo mismo con un título que no tiene carpeta. | «Nothing matching in your game folders — add or scan them from the search step, or fill the paths below by hand.» | Pantalla |

#### §13.3.5 Caché, red y fallos

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `ESC-39` | 2 | M | `20` | Tras escanear, «Quit», reabro y abro el escaneo. | La lista sale al instante con «Updated N min ago», sin volver a recorrer el disco. | Pantalla |
| `ESC-40` | 2 | A | `20` | Con la app cerrada, escribo basura en `scan-cache.json`. Abro la app y el escaneo. | Ningún error visible; la lista se reconstruye sola (o con «Scan»). | Pantalla; registro de la app |
| `ESC-41` | 2 | A | `30·P0 + sin red` | Escaneo una carpeta nueva sin red; a los 11 min devuelvo la red. | Sin red: «No match found…» sin error. Con red, en el siguiente barrido (≤ 5 min tras pasar los 10 min) la carpeta recibe su candidato sin pulsar nada. | Pantalla |
| `ESC-42` | 2 | M | `30·P0 + sin red` | «Rescan» sin red. | Termina sin error; las carpetas que ya tenían candidato lo conservan. | Pantalla |
| `ESC-43` | 3 | A | `20` | Con la app cerrada, pongo `scan-cache.json` en solo lectura. Escaneo una carpeta nueva. | El escaneo funciona; la caché no se guarda (`[scan] no se pudo guardar la cache:`); ningún error en pantalla. | Registro de la app; pantalla |
| `ESC-44` | 2 | A | `20` | Durante un «Rescan» largo (ESC-26), mato Afterplay. Reabro. | La app arranca; la caché, completa o vacía, nunca rompe el escaneo siguiente. | Pantalla |

### §13.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| Leer el informe (abrir la pantalla) escribe vínculos en la base, que además se sincronizan. | `src/main/ipc/scan.ts` (`buildReport`) | `ESC-30` |
| Las carpetas más allá de la 300.ª por orden alfabético no se procesan nunca y nada lo dice. | `src/main/scan/watcher.ts` (`MAX_FOLDERS`) | `ESC-26` |
| `scan-cache.json` se escribe sin escritura atómica. | `src/main/scan/cache.ts` (`write`) | `ESC-40`, `ESC-44` |
| Un lanzador puede salir como `.exe` propuesto. | `src/main/scan/executable.ts` (`score`) | `ESC-13` |
| `fs.watch` no es fiable en red; solo el barrido de 5 min. | `scan/watcher.ts` | `ESC-27` |
