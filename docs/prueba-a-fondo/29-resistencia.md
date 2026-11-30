[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §29. Resistencia (`RES`)

### §29.1 Análisis

Qué hace la app cuando algo va mal en la máquina, no en la red de un servicio (eso va en §23). Lo que importa, por orden: que no se pierdan ni se inventen datos, que la app vuelva a arrancar, y que diga qué pasa en vez de callarse.

**La base** (`src/main/db/v2/connection.ts`, `runtime.ts`, `src/main/db/v2/appDb.ts`). VERIFICADO:

- SQLite local síncrono (`node:sqlite`), con `-wal` y `-shm`. Espera de 5 s si otro proceso tiene el candado (`BUSY_TIMEOUT_MS`).
- Al abrir aplica las migraciones que falten. **No** comprueba si la base es de una versión más nueva.
- Si existe el marcador `Afterplay2.db.importing` (importación a medias), **borra la base** y, si hay 1.x, la reimporta; si no, crea una vacía. Registro `[v2] la importación anterior no terminó: se repite`.
- Si no existe `Afterplay2.db`: con una `Afterplay.db` 1.x al lado, la app instalada va al corte de migración (§28); sin ella, crea una base vacía.
- Si abrir falla: diálogo en español «No se pudo preparar la base de datos. La app se va a cerrar.» + motivo, y la app sale (`src/main/bootstrap/startup.ts`).

**Ficheros de la carpeta de datos**:

| Fichero | Si está dañado | Fichero |
| --- | --- | --- |
| `config.json` | Arranca con valores de serie y lo dice en la consola (`[config] config.json ilegible…`): se pierden raíces de escaneo, posición de ventana, overlay, copias. Se escribe de forma atómica. | `src/main/config/store.ts` |
| `credentials.json` | Arranca sin claves; no reimporta ningún `.env` (`credentials.json existe pero no se pudo leer/parsear — NO se importa el .env legado. Re-introduce las claves en Ajustes.`). | `src/main/config/credentials.ts` |
| `machine-saves.json` | Con `.bak` bueno, lo usa en silencio. Sin él, diálogo «This PC's cloud-save identity file is damaged.» con «Keep this PC's identity (recommended)» (solo si la base sabe la identidad), «Create a new identity», «Quit»; aparta el dañado como `machine-saves.json.corrupt-<fecha>`. | `src/main/saves/machine.ts` |
| `scan-cache.json` | Se tira y se rehace. | `src/main/scan/cache.ts` |
| `backups\Afterplay2-*.db` | Copia local automática cada 24 h (5 en rotación por defecto), en el arranque y en el tic horario; nombre con la hora local. | `src/main/db/dailyBackup.ts` |

**Procesos y energía**: ver §16 (cierre tras corte en el último latido, reconciliación, bloqueo) y §10 (salir, apagar Windows, instancia única).

**Antes de cada caso destructivo** se guarda un punto de control o una copia de la carpeta de datos, y al acabar se vuelve a él (§4.6). Ningún caso de este capítulo toca la carpeta de datos con la app abierta salvo los que lo dicen.

### §29.2 Riesgos

1. **El marcador `.importing` borra la base** sin preguntar: un fichero suelto con ese nombre basta.
2. **Una base ausente o vacía arranca como instalación nueva** sin decir nada ni ofrecer las copias de `backups\`.
3. **Disco lleno**: SQLite falla a mitad; el vigilante solo aísla errores de la «puerta» de escritura, no de SQLite, así que el ciclo entero falla en silencio.
4. **Escrituras de ajustes que fallan** (carpeta de solo lectura) en manejadores de eventos de ventana: un error no capturado en el proceso principal.
5. **Reloj hacia atrás**: copias locales que dejan de hacerse; sesiones que no se cierran (§16).
6. **Base de una versión más nueva** (instalar una compilación anterior): se abre sin aviso.
7. **Apagado brusco** a mitad de escritura: depende de que WAL haga su trabajo.

### §29.3 Casos

#### §29.3.1 Matar la app y cortes de luz

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `RES-01` | 1 | A | `40·P1` | Sin juegos, `taskkill /F /IM Afterplay.exe`. Reabro. | Arranca normal; ningún diálogo; ningún proceso huérfano (`powershell.exe`, `fastlist`) queda de la ejecución anterior. | Procesos; pantalla |
| `RES-02` | 1 | A | `40·P1` | Lantern Hollow 3 min; mato Afterplay; cierro el juego; reabro. | Sesión cerrada en su último latido (≤ 5 s antes de matar). Igual que `SEG-58`; aquí se comprueba además `PRAGMA integrity_check` = `ok` en la copia. | Copia de la base |
| `RES-03` | 1 | Z | `40·P1` | Escribo una nota larga en un juego y mato Afterplay justo al pulsar guardar (el conductor mata en el mismo instante). Reabro. Repito 10 veces. | Cada vez, o la nota está entera o no está; nunca a medias. `integrity_check` = `ok`. | Pantalla; copia de la base |
| `RES-04` | 1 | Z | `40·P1` | Igual que RES-03 añadiendo un juego con «Add game». | El juego existe entero (con su playthrough) o no existe. | Copia de la base |
| `RES-05` | 2 | A | `40·P1` | Mato Afterplay mientras se ve la pantalla de carga. Reabro. | Arranca normal. | Pantalla |
| `RES-06` | 2 | A | `50·P2` | Borro la última copia de `backups\` para que toque hacer una. Abro la app y la mato a los 2 s (con la base grande, la copia tarda). Reabro. | **SOSPECHA:** queda un `Afterplay2-<fecha>.db` a medio escribir que cuenta como copia y entra en la rotación. Lo correcto: no dejar copias rotas, o no contarlas. | Disco (tamaño y apertura de la copia) |
| `RES-07` | 1 | A | `40·P1` | Lantern Hollow 3 min. Apago la máquina de golpe desde Hyper-V («Apagar»). Arranco Windows y Afterplay. | La app abre; la sesión queda cerrada con ~3 min (último latido); `integrity_check` = `ok`. | Copia de la base |
| `RES-08` | 1 | Z | `40·P1` | Apago de golpe la máquina mientras el conductor guarda una nota (igual que RES-03). | Al volver, la nota está entera o no está; la base abre. | Copia de la base |
| `RES-09` | 2 | A | `50·P2` | Apago de golpe durante un «Rescan» largo del escaneo (§13). | La app arranca; el escaneo siguiente funciona. | Pantalla |
| `RES-10` | 2 | A | `40·P1` | Mato el proceso renderer de la ventana principal (subproceso `Afterplay.exe --type=renderer`) desde el Administrador de tareas. | **SOSPECHA:** la ventana se queda en blanco y no se recupera (no hay manejador para la principal). Lo correcto: recargar sola o avisar. Se comprueba que el vigilante sigue midiendo. | Captura; copia de la base |

#### §29.3.2 Disco

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `RES-11` | 1 | A | `40·P1` | Lleno `C:` hasta dejar < 1 MB libre. Lanzo Lantern Hollow 2 min y lo cierro. Libero espacio y reabro. | **SOSPECHA:** la sesión no se guarda y la app no lo dice (el ciclo del vigilante falla con `[watcher] Error en el ciclo de sondeo:`). Lo correcto: guardar o avisar. La base sigue sana tras liberar espacio. | Copia de la base; registro de la app; pantalla |
| `RES-12` | 1 | A | `40·P1` | Con `C:` lleno, escribo una nota en un juego. | Un error visible y comprensible; nada se queda a medias. | Pantalla |
| `RES-13` | 2 | A | `40·P1` | Con `C:` lleno, abro la app. | Arranca o explica por qué no; nunca se queda colgada en la pantalla de carga más de 12 s sin decir nada. | Capturas |
| `RES-14` | 1 | A | `40·P1` | Glasswork (#15) en marcha desde `G:`. Desconecto `G:` desde el anfitrión. Espero 2 min. | Se apunta si el proceso muere o sigue. Si muere, la sesión se cierra en ≤ 5 s y la app no da error; si sigue, la sesión sigue. La app no se cuelga. | Procesos; copia de la base |
| `RES-15` | 1 | M | `40·P1` | Con `G:` desconectada, pulso Play en Glasswork. | `Couldn’t find the executable — it may have been moved or uninstalled. Check the path in Edit.`; ninguna sesión. Su página dice que falta el ejecutable. | Pantalla |
| `RES-16` | 2 | M | `40·P1` | Reconecto `G:` y pulso Play. | Arranca y se mide como siempre, sin reiniciar la app. | Copia de la base |

#### §29.3.3 Windows

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `RES-17` | 1 | M | `40·P1` | App abierta con la ventana a la vista y una nota a medio escribir; cierro la sesión de Windows. Vuelvo a entrar y abro la app. | Windows cierra sin quedarse esperando a Afterplay (o se apunta el mensaje). La base abre sana. Se apunta qué pasó con la nota. | Capturas; copia de la base |
| `RES-18` | 2 | M | `40·P1` | App en la bandeja toda la noche (8 h reales) con la pantalla bloqueada. Desbloqueo por la mañana. | La app responde al primer clic; el vigilante vuelve (`reanudado`); ninguna sesión durante la noche. | Pantalla; copia de la base; registro de la app |
| `RES-19` | 1 | M | `30·P0` | Ejecuto el acceso directo diez veces seguidas lo más rápido posible. | Un solo árbol de procesos y una sola ventana. | Procesos |

#### §29.3.4 La base

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `RES-20` | 1 | A | `40·P1` | Con la app cerrada, sustituyo `Afterplay2.db` por un fichero de texto. Abro la app. | Diálogo título «Afterplay» con el motivo y la app se cierra. **SOSPECHA:** el texto está en español («No se pudo preparar la base de datos. La app se va a cerrar.») en una app en inglés y no dice qué hacer (las copias de `backups\`). | Captura |
| `RES-21` | 1 | A | `40·P1` | Con la app cerrada, trunco `Afterplay2.db` a la mitad. Abro. | Lo mismo que RES-20, o arranca con un aviso; nunca arranca enseñando datos a medias sin decir nada. | Captura; pantalla |
| `RES-22` | 1 | A | `40·P1` | Con la app cerrada, borro `Afterplay2.db` (y `-wal`, `-shm`). Abro. | **SOSPECHA:** arranca como recién instalada (biblioteca vacía, «Your library starts here») sin decir que había datos ni ofrecer la copia de `backups\`. Lo correcto: avisar. | Pantalla |
| `RES-23` | 1 | A | `40·P1` | Con la app cerrada, dejo `Afterplay2.db` con 0 bytes. Abro. | Igual que RES-22 (SQLite trata un fichero vacío como base nueva). | Pantalla |
| `RES-24` | 1 | A | `40·P1` | Con la app cerrada, creo un fichero vacío `Afterplay2.db.importing` junto a la base (sin `Afterplay.db` 1.x). Abro. | **SOSPECHA:** la app **borra la base** y arranca vacía (`runtime.ts`). Lo correcto: no destruir una base válida por un marcador suelto, o preguntar. | Pantalla; disco; registro de la app (`la importación anterior no terminó`) |
| `RES-25` | 1 | A | `40·P1` | Abro la base con otra herramienta y dejo una transacción exclusiva abierta. Abro Afterplay. | Espera hasta 5 s y luego el diálogo de RES-20 con un motivo de «base bloqueada»; o arranca si la herramienta suelta antes. Se apunta el texto. | Captura |
| `RES-26` | 1 | A | `40·P1` | Con Afterplay abierta, otra herramienta bloquea la base 30 s mientras Lantern Hollow está en marcha. | Se apunta qué pasa con los latidos y el cierre. Lo correcto: la sesión acaba bien al soltar el bloqueo. | Registro de la app; copia de la base |
| `RES-27` | 2 | A | `40·P1` | Abro la base de la persona con una compilación posterior que añada una migración (o, si no hay, añado a mano una fila en la tabla de migraciones con fecha futura) y vuelvo a la compilación actual. | **SOSPECHA:** abre sin aviso una base de una versión más nueva. Lo correcto: negarse o avisar antes de escribir en ella. | Pantalla |

#### §29.3.5 Ficheros de ajustes y carpeta de datos

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `RES-28` | 2 | A | `40·P1` | Con la app cerrada, basura en `config.json`. Abro. | Arranca con los valores de serie: ventana 1280×768 centrada, sin raíces de escaneo, overlay apagado. Ningún diálogo. Se apunta como roce que se pierdan los ajustes sin aviso. | Pantalla; registro de la app (`config.json ilegible`) |
| `RES-29` | 1 | A | `40·P1` | Con la app cerrada, pongo `config.json` en solo lectura. Abro y muevo la ventana. Cambio un ajuste. | **SOSPECHA:** guardar la posición lanza un error no capturado en el proceso principal (diálogo «A JavaScript error occurred in the main process» o similar). Lo correcto: seguir funcionando y avisar al cambiar un ajuste. | Capturas |
| `RES-30` | 1 | A | `30·P0` con claves inventadas | Con la app cerrada, basura en `credentials.json`. Abro. | Arranca sin claves (Integrations vacía), sin diálogo; no aparece ningún `.env` importado. | Pantalla; disco |
| `RES-31` | 1 | M | `40·P1` | Basura en `machine-saves.json` y borro su `.bak`. Abro. | Diálogo «This PC's cloud-save identity file is damaged.» con los tres botones. Queda `machine-saves.json.corrupt-<fecha>`. | Captura; disco |
| `RES-32` | 1 | M | `40·P1` | En RES-31 elijo «Keep this PC's identity (recommended)». | Arranca con los mismos datos y el mismo dispositivo. | Pantalla; copia de la base |
| `RES-33` | 2 | M | `40·P1` | En RES-31 elijo «Create a new identity». | Arranca; se apunta qué cambia (dispositivo nuevo, juegos instalados «en otro PC», sesiones de «otro PC»). | Pantalla; copia de la base |
| `RES-34` | 2 | M | `40·P1` | En RES-31 elijo «Quit». | Sale el diálogo de base («No se pudo preparar la base de datos…») con el motivo de la identidad, y la app se cierra. **SOSPECHA:** dos diálogos y el segundo en español. | Capturas |
| `RES-35` | 2 | A | `40·P1` | Borro `machine-saves.json` dejando el `.bak`. Abro. | Arranca sin diálogo con la misma identidad. | Pantalla |
| `RES-36` | 1 | A | `40·P1` | Con la app cerrada, quito el permiso de escritura a la carpeta de datos de Afterplay. Abro. | Un error claro y la app se cierra, o arranca en solo lectura avisando. Nunca un arranque que parece normal y luego pierde lo que se haga. | Capturas |
| `RES-37` | 2 | A | `40·P1` | Con la app cerrada, borro la carpeta de datos entera. Abro. | Arranca como instalación nueva (§10, primer arranque). Se apunta como dato. | Pantalla |
| `RES-38` | 2 | A | `40·P1` | Pongo la variable de entorno de usuario `AFTERPLAY_E2E_USER_DATA` apuntando a una carpeta vacía y abro la app. | **SOSPECHA:** la app instalada la respeta: usa esa carpeta (biblioteca vacía), no hace copias de fondo ni cierre ordenado. Lo correcto: ignorarla fuera de los tests. | Pantalla; disco |

#### §29.3.6 Reloj y red

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `RES-39` | 1 | A | `40·P1 + sin red` | Con la app abierta y sin juegos, atraso el reloj 1 año. Edito una nota. Lo devuelvo. | La app sigue funcionando; la nota se guarda. | Pantalla; copia de la base |
| `RES-40` | 2 | A | `40·P1 + sin red` | Adelanto el reloj 1 año, abro la app (hace una copia local con esa fecha), la cierro y vuelvo a la hora real. Abro la app cada día durante 3 días (viaje de reloj). | **SOSPECHA:** no se hace ninguna copia nueva porque la «última» está en el futuro. Lo correcto: detectar la fecha imposible. | Disco (`backups\`) |
| `RES-41` | 1 | M | `40·P1 + sin red` | Arranco la app sin red. Juego a Lantern Hollow 2 min. | Arranque y seguimiento normales; ningún diálogo de error. | Pantalla; copia de la base |
| `RES-42` | 2 | M | `40·P1` | Con la app abierta, quito la red 10 min y la devuelvo. | Ningún diálogo; nada del seguimiento cambia. | Pantalla; registro de la app |

### §29.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| Un marcador `.importing` suelto borra una base válida. | `src/main/db/v2/runtime.ts` (`openAppDatabase`) | `RES-24` |
| Base ausente o vacía arranca como nueva sin avisar ni ofrecer las copias. | `runtime.ts`; `src/main/db/v2/connection.ts` | `RES-22`, `RES-23` |
| No hay comprobación de base de una versión más nueva. | `connection.ts` (`migrate`) | `RES-27` |
| El diálogo de base en español y sin pista de qué hacer. | `src/main/bootstrap/startup.ts` (`openLocalDb`) | `RES-20`, `RES-34` |
| Disco lleno: el ciclo del vigilante falla entero y en silencio. | `src/main/watcher/watcher.ts` (`poll`); `queries/sessions/errors.ts` | `RES-11` |
| Guardar ajustes en un `config.json` de solo lectura lanza en un manejador de ventana. | `src/main/config/store.ts`; `src/main/lib/windowState.ts` | `RES-29` |
| La copia local a medio escribir cuenta como copia. | `src/main/db/dailyBackup.ts` | `RES-06` |
| Con la última copia fechada en el futuro no se hacen más. | `dailyBackup.ts` | `RES-40` |
| Sin manejador si muere el renderer de la ventana principal. | `src/main/windows/mainWindow.ts` | `RES-10` |
| `AFTERPLAY_E2E_USER_DATA` vale también en la app instalada. | `src/main/lib/e2e.ts` | `RES-38` |
