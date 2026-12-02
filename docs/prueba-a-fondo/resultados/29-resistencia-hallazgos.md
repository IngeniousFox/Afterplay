# Hallazgos del capítulo 29 · Resistencia

Compilación `2.0.0-playtest.10` · 2026-12-02 · Resultados en `29-resistencia.md` (pasada parcial, biblioteca real de la máquina).

## Resumen por gravedad

| Id        | Gravedad | Resumen                                                                                                                     |
| --------- | -------- | --------------------------------------------------------------------------------------------------------------------------- |
| `RES-H1`  | G3       | Si muere el renderer de la ventana principal, la ventana se queda blanca y no se recupera.                                  |
| `RES-H2`  | G3       | Los diálogos de «no se pudo preparar la base» están en español, enseñan jerga o SQL y no dicen que hay copias.              |
| `RES-H3`  | G3       | Un `Afterplay2.db.importing` suelto borra una base válida.                                                                  |
| `RES-H4`  | G3       | Una base de una versión más nueva se abre y se escribe sin aviso.                                                           |
| `RES-H5`  | G3       | Con la base borrada o vacía la app arranca como nueva sin avisar ni ofrecer las copias.                                     |
| `RES-H6`  | G4       | Un `config.json` ilegible se reescribe con valores de serie sin decirlo.                                                    |
| `RES-H7`  | G3       | Con `config.json` en solo lectura salen errores de JavaScript del proceso principal y los ajustes no se guardan sin avisar. |
| `RES-H8`  | G4       | «Keep this PC's identity (recommended)» acaba en «Cloud backups paused».                                                    |
| `RES-H9`  | G3       | «Create a new identity» apaga el seguimiento de todos los juegos sin decirlo.                                               |
| `RES-H10` | G3       | Con la carpeta de datos sin permiso de escritura la app muere sin ninguna ventana ni mensaje.                               |
| `RES-H11` | G4       | La app instalada respeta `AFTERPLAY_E2E_USER_DATA`.                                                                         |
| `RES-H12` | G3       | Una copia local con fecha futura deja de hacer copias automáticas.                                                          |

Casos de §29.4 que **no** se dan: disco lleno (`RES-11`, `RES-12`) no pierde la sesión en esta máquina; la copia a medias (`RES-06`) no se pudo probar sin la base de P2.

## RES-H1 · La ventana principal queda en blanco si muere su renderer

- Tipo y gravedad: Fallo · G3
- Caso: `RES-10`
- Compilación: 2.0.0-playtest.10 · Punto de control: `30-con-claves` (más datos del dueño de la prueba) · Persona: biblioteca real
- Pasos:
  1. Con Mothlight en marcha, matar el subproceso `Afterplay.exe --type=renderer`.
  2. Esperar más de un minuto.
- Esperado: la ventana se recarga sola o avisa.
- Ocurre: ventana blanca de 1663 × 1025 sin contenido ni mensaje. El conductor ya no ve ninguna página. El proceso principal y el vigilante siguen (la sesión de Mothlight se cerró bien, 46 s). Solo matar la app y reabrir lo arregla (también «Quit» de la bandeja).
- Evidencia: `m2-res-10\a-tras-matar.png`, `m2-res-10\b-sin-juego.png`
- Se repite: 1 de 1
- Sospecha de causa: no hay manejador de `render-process-gone` (`src/main/windows/mainWindow.ts`).
- Estado: abierto

## RES-H2 · Los diálogos de «no se pudo preparar la base» no ayudan

- Tipo y gravedad: Roce · G3
- Caso: `RES-20`, `RES-21`, `RES-25`, `RES-34`
- Pasos: dañar `Afterplay2.db` (texto, truncada) o bloquearla; abrir la app. O elegir «Quit» en el diálogo de la identidad.
- Esperado: un texto en inglés (el idioma de la app) que diga qué pasó y qué hacer: las copias de `backups\`.
- Ocurre: «No se pudo preparar la base de datos. La app se va a cerrar.» más el motivo en crudo: `database disk image is malformed`, `database is locked` o, con la base truncada, `Failed query: select max("syncUpdated") from "games"`. Ninguna mención de las copias. Con «Quit» en el diálogo de identidad salen dos diálogos seguidos, el segundo en español con una frase en inglés. Enter no cierra el diálogo; hay que hacer clic en «Aceptar».
- Evidencia: `m2-res-20\a-dialogo.png`, `m2-res-21\a.png`, `m2-res-25\a.png`, `m2-res-34\a-tras-quit.png`
- Se repite: siempre
- Sospecha de causa: `src/main/bootstrap/startup.ts` (`openLocalDb`).
- Estado: abierto

## RES-H3 · Un marcador `.importing` suelto borra una base válida

- Tipo y gravedad: Fallo · G3 (la causa real es rara; la pérdida es total y silenciosa)
- Caso: `RES-24`
- Pasos: con la app cerrada, crear un `Afterplay2.db.importing` vacío junto a una base de 1,9 MB; abrir la app.
- Esperado: no destruir una base válida por un marcador, o preguntar.
- Ocurre: la base se borra y la app arranca vacía (base de 4 KB). Consola: `[v2] la importación anterior no terminó: se repite`. La copia de `backups\` quedó intacta.
- Evidencia: `m2-res-24\a.png`
- Se repite: 1 de 1
- Sospecha de causa: `src/main/db/v2/runtime.ts` (`openAppDatabase`).
- Estado: abierto

## RES-H4 · Una base de una versión más nueva se abre sin aviso

- Tipo y gravedad: Fallo · G3
- Caso: `RES-27`
- Pasos: añadir a `__drizzle_migrations` una fila con `created_at` = 1900000000000 y abrir la app.
- Esperado: negarse o avisar antes de escribir.
- Ocurre: abre con normalidad, sin ningún diálogo, y sigue escribiendo.
- Evidencia: `m2-res-27\a.png`
- Se repite: 1 de 1
- Sospecha de causa: `src/main/db/v2/connection.ts` (`migrate`).
- Estado: abierto

## RES-H5 · Con la base borrada o vacía la app arranca como nueva

- Tipo y gravedad: Roce · G3
- Caso: `RES-22`, `RES-23`
- Pasos: con la app cerrada, borrar `Afterplay2.db` (y `-wal`, `-shm`) o dejarla en 0 bytes; abrir.
- Esperado: avisar de que había datos y ofrecer la copia de `backups\` (había una).
- Ocurre: «Your library starts here» y el paso a paso de recién instalada. Un `-wal` huérfano de 1,4 MB se descarta sin decir nada.
- Evidencia: `m2-res-22\a.png`, `m2-res-23\a.png`
- Se repite: siempre
- Estado: abierto (relacionado con `DAT-H1`: no hay forma de restaurar una copia)

## RES-H6 · Un `config.json` ilegible se reescribe sin decirlo

- Tipo y gravedad: Roce · G4
- Caso: `RES-28`
- Esperado: aviso de que los ajustes se han perdido; conservar el fichero dañado aparte (como se hace con `machine-saves.json`).
- Ocurre: arranca con los de serie, escribe uno nuevo encima (740 B frente a 1254 B) y el original desaparece. Solo la consola lo cuenta.
- Evidencia: `m2-res-28`
- Se repite: 1 de 1
- Estado: abierto

## RES-H7 · Con `config.json` en solo lectura, errores del proceso principal y ajustes que no se guardan

- Tipo y gravedad: Fallo · G3
- Caso: `RES-29`
- Pasos: poner `config.json` en solo lectura, abrir, mover la ventana, pulsar «12 h» en Settings › General.
- Esperado: seguir funcionando y avisar al cambiar un ajuste.
- Ocurre: dos diálogos «A JavaScript error occurred in the main process» (`Uncaught Exception: Error: EPERM: operation not permitted, rename`), uno por movimiento; «Aceptar» los cierra. Cambiar la hora a «12 h» no avisa y el ajuste vuelve a «24 h».
- Evidencia: `m2-res-29\a-tras-mover.png`, `m2-res-29\d-cambio-desktop.png`
- Se repite: 2 de 2 movimientos
- Sospecha de causa: `src/main/config/store.ts` (`writeFileAtomicSync`, llamado desde un temporizador) y `src/main/lib/windowState.ts`.
- Estado: abierto

## RES-H8 · «Keep this PC's identity (recommended)» acaba con las copias en la nube pausadas

- Tipo y gravedad: Roce · G4
- Caso: `RES-32`
- Pasos: dañar `machine-saves.json` sin `.bak`; abrir; elegir «Keep this PC's identity (recommended)».
- Esperado: seguir como antes (el diálogo dice que la app «can keep using it»).
- Ocurre: los datos están (91 sesiones, un dispositivo) pero a los 10 s `machine-saves.json` recibe una marca `duplicate` y Settings › Saves dice «Another Afterplay installation is using this PC's identity… Cloud backups and cleanup are paused on this PC» hasta pulsar «This PC is the original». El texto culpa a otra instalación cuando no la hay. Consola: `id duplicado: el valor publicado en devices no es el de esta instalación`.
- Evidencia: `m2-res-32\b-saves.png`
- Se repite: 1 de 1
- Estado: abierto

## RES-H9 · «Create a new identity» apaga el seguimiento de todos los juegos

- Tipo y gravedad: Roce · G3
- Caso: `RES-33`
- Esperado: que el diálogo diga qué pasará con los juegos vinculados.
- Ocurre: se crea un dispositivo nuevo; las sesiones y las 19 instalaciones quedan en el viejo; los 19 juegos pasan a «Not installed on this PC»; con Portal 2 abierto 16 s no se apunta sesión alguna. El diálogo habla de la nube y de «another PC», no de que el tiempo deja de medirse hasta vincular cada juego otra vez.
- Evidencia: `m2-res-33\juego.png`
- Se repite: 1 de 1
- Estado: abierto

## RES-H10 · Con la carpeta de datos sin escritura la app muere sin decir nada

- Tipo y gravedad: Fallo · G3
- Caso: `RES-36`
- Pasos: denegar escritura al usuario sobre `%APPDATA%\Afterplay`; abrir.
- Esperado: un error claro y cerrar, o arrancar en solo lectura avisando.
- Ocurre: el proceso termina a los pocos segundos sin ventana ni diálogo (Chromium: `Lock file can not be created: Acceso denegado`). Para quien hace doble clic, «no pasa nada».
- Evidencia: `m2-res-36\a.png`
- Se repite: 1 de 1
- Estado: abierto

## RES-H11 · La app instalada respeta `AFTERPLAY_E2E_USER_DATA`

- Tipo y gravedad: Roce · G4
- Caso: `RES-38`
- Ocurre: con la variable puesta, la app usa esa carpeta (biblioteca vacía, 71 ficheros) y hace copia local en ella. Lo correcto: ignorarla fuera de los tests.
- Evidencia: `m2-res-38\b.png`
- Se repite: 1 de 1
- Sospecha de causa: `src/main/lib/e2e.ts`.
- Estado: abierto

## RES-H12 · Una copia local con fecha futura deja de hacer copias

- Tipo y gravedad: Fallo · G3
- Caso: `RES-40`
- Pasos: reloj +1 año, abrir la app (copia `Afterplay2-2027-12-02_…`), volver a la hora real, abrir; repetir con el reloj en +1, +2 y +3 días.
- Esperado: detectar la fecha imposible y seguir haciendo copias.
- Ocurre: no se hace ninguna copia nueva en los tres días, aunque pasan más de 24 h desde la última real. La red de seguridad queda parada hasta que la fecha futura llegue.
- Evidencia: lista de `backups\` en `m2-res-40` (texto de la pasada)
- Se repite: 1 de 1
- Sospecha de causa: `src/main/db/dailyBackup.ts`.
- Estado: abierto

## Casos mal especificados

- `RES-11`, `RES-12`: con el `-wal` ya reservado las escrituras pequeñas no necesitan espacio nuevo; para provocar el fallo hace falta escribir más que el `-wal` (una base grande, P2). La sospecha de «ciclo del vigilante falla en silencio» no se pudo reproducir.
- `RES-12` y `RES-03`: «escribo una nota» es un modal con «Save notes»; el caso debería decirlo.
- `RES-20`: el diálogo es una caja de error de Windows con título «Error»; «Afterplay» es el encabezado, no el título de la ventana.
- `RES-15`: el texto real lleva «.» y no «—» («Couldn’t find the executable. It may have been moved…»).
- `RES-18` pide 8 h reales; no cabe en una pasada.
