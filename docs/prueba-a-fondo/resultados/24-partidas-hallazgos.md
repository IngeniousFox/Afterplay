[← Resultados §24](24-partidas.md) · [Capítulo §24](../24-partidas-guardadas.md) · [Hallazgos](../HALLAZGOS.md)

# Hallazgos §24 · Partidas guardadas (`PAR-H…`)

Compilación `2.0.0-playtest.10`, máquina `afterplay-playtest`, 2026-12-01. Evidencia en `D:\AfterplayPlaytest\salida\2026-12-01\par-…`.

Las gravedades siguen §7.5. La regla del encargo para esta ronda manda: **una copia perdida, sobrescrita sin preguntar, restaurada al sitio equivocado o dada por hecha sin haberse hecho es G1**. Cuando una tarjeta se clasifica G1 solo por esa regla (sin pérdida real de datos) se dice.

## Resumen por gravedad

| Gravedad | Tarjetas                                                                                                                                                                                             |
| -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1       | `PAR-H1` (aviso de copia hecha cuando no se hizo, 3 pruebas), `PAR-H2` (fichero bloqueado, 2), `PAR-H3` (historial de la nube borrado, 1 de 4), `PAR-H4` (restauración que no escribió nada, 2 de 2) |
| G2       | `PAR-H5` (restauración exacta con un sobrante bloqueado), `PAR-H6` (la «otra carpeta» pasa a ser sitio de partidas)                                                                                  |
| G3       | `PAR-H7` (errores técnicos con prefijo, IP y puerto), `PAR-H8` (juego en marcha: aviso tardío), `PAR-H9` (destinos prohibidos incompletos), `PAR-H10` (motor ausente sin avisar hasta reiniciar)     |
| G4       | `PAR-H11` (roces sueltos)                                                                                                                                                                            |

No se refilan hallazgos de `HALLAZGOS.md`. Se citan las sospechas de lectura del capítulo que quedaron confirmadas: `S-SAVES-4` (`PAR-H2`), `S-SAVES-5` (`PAR-H4`), `S-SAVES-12` (`PAR-H9`), `S-SAVES-13` (`PAR-H7`).

---

## PAR-H1 · La ficha dice «Backed up just now» tras cerrar una sesión en la que no se copió nada

- **Tipo:** error de contenido (estado falso).
- **Gravedad:** G1 por la regla del encargo. Sin pérdida de datos: pasa con «Cloud backup» apagado a propósito o con la partida sin cambios, pero la ficha afirma una copia que no existe. Repetido: `PAR-30` 2 veces, `PAR-33` 1 vez; mismo mecanismo que `PAR-H2`.
- **Pasos exactos:**
  1. Juego con carpeta de partidas elegida a mano y «Cloud backup» en **Off** (`PAR-30`), o en On pero sin que la partida haya cambiado desde la última copia (`PAR-33`).
  2. Lanzar el juego con Play y dejar que se cierre (`exitAfter=20`).
  3. Mirar la pestaña «Saves» de su ficha durante los ~30 s siguientes.
- **Esperado:** con Off, nada («Off — nothing leaves this PC»); con la partida igual, «Nothing changed since the last backup.», como con «Back up now».
- **Observado:** a +1 s «Session closed — backing up shortly»; a +8 s «Backed up just now» con check verde. En Off además se anuncia que hay una copia en camino que nunca se hace. Debajo seguía «There are changes here that aren't backed up yet» (Off) o «Up to date». Bucket sin cambios (9 archivos / 8 KB antes y después), sin fila nueva en `save_backups` y sin zip nuevo en la copia local.
- **Evidencia:** `par-30-a`, `par-30-b`, `par-33-a`, `par-33-c`.
- **Sospecha de causa (leída, solo lectura):** `src/main/saves/sessionHook.ts`:
  - `scheduleSaveBackup` (líneas 42-44) avisa `scheduled` siempre que haya motor y destino, sin mirar si el juego tiene la copia encendida;
  - `runBackup` (líneas 97-104) sale con `notifySavesActivity({ phase: 'done', uploaded: 0, foundFiles: true })` cuando el juego no está activado;
  - `src/renderer/src/components/library/detail/SavesSection.tsx`, `ACTIVITY_META.done` (línea 869) y `ActivityBanner` (línea 881) pintan «Backed up just now» para cualquier `done` salvo `foundFiles === false`, sin mirar `uploaded`.

  El camino manual (`handleBackupNow`, línea 527) sí distingue `uploaded` de `foundFiles`.

## PAR-H2 · Un fichero de partida bloqueado se da por copiado

- **Tipo:** pérdida silenciosa de protección (la copia no se hace y se dice que sí).
- **Gravedad:** G1 (regla del encargo: dada por hecha sin haberse hecho; es la protección que el usuario cree tener). Repetido 2 veces.
- **Pasos exactos:**
  1. Saltmarsh con «Cloud backup» On y `slot1.sav` con un cambio sin copiar.
  2. Un PowerShell abre `slot1.sav` en exclusiva (`FileShare.None`) durante 75 s.
  3. Lanzar el juego con Play y dejar que se cierre.
- **Esperado:** aviso de que el fichero no se pudo copiar y no «Backed up just now» (`S-SAVES-4`).
- **Observado:** «Uploading this save…» y «Backed up just now» con check verde; el estado sigue «Up to date». No hay versión nueva, ni zip nuevo, ni aviso. La consola solo dice «[saves] backup automatico de … (0 versiones nuevas)». El cambio no está en ninguna copia. En la segunda repetición el fichero ya tenía el cambio (`500` / `cambiado-antes-del-bloqueo`); en la primera no había cambio previo y el resultado fue el mismo.
- **Evidencia:** `par-42-a`, `par-42-b`.
- **Sospecha de causa:** no verificada en esta ronda (el plan cita `src/main/saves/service.ts:39-42,318-324`, errores por fichero de ludusavi ignorados; no se leyó). Junto con `PAR-H1`, el aviso final es siempre «hecho».

## PAR-H3 · Seis versiones de la nube desaparecieron tras un `mapping.yaml` local roto (no reproducido)

- **Tipo:** pérdida de datos del usuario (versiones borradas del bucket y del índice sin preguntar).
- **Gravedad:** G1. **Se observó 1 vez de 4 intentos y no se reprodujo en las 3 repeticiones**, así que la causa es desconocida y puede depender de un estado previo.
- **Pasos exactos (primer intento):**
  1. Saltmarsh con 1 completo + 5 diferenciales en la copia local y las mismas 6 versiones en el bucket (la ficha las lista).
  2. Con la app abierta, sustituir `…\Afterplay\save-backups\<juego>\mapping.yaml` por un YAML inválido (`name: [roto` + línea de basura).
  3. En la ficha, «Back up now».
- **Esperado:** «The local backup index for "…" couldn't be read, so nothing was uploaded or deleted…» y bucket intacto.
- **Observado (primer intento):** sin aviso. La carpeta local pasó a tener un único zip completo nuevo (282 B) y un `mapping.yaml` válido de 342 B; las 6 versiones anteriores quedaron con lápida en el índice y «Read the bucket» pasó a contar menos copias de este PC. Perdidas del bucket sin preguntar.
- **Repeticiones:** con 1 completo + 3 diferenciales (dos veces) y con 2 completos + 5 diferenciales, el mismo gesto dio el aviso esperado y no tocó nada. Lo único distinto del primer intento era el estado previo: justo antes hubo dos cierres de sesión con la partida bloqueada (`PAR-42`), y el índice local tenía exactamente 1 completo + 5 diferenciales.
- **Evidencia:** `par-43-a` (primer intento), `par-43-b`, `par-43-c`, `par-43-d`, `par-43-e`, `par-43-f`.
- **Sospecha de causa (solo la parte comprobada en código):** `src/main/saves/orchestrator.ts`, `backupGameToCloudDetailed` (línea 483) llama a ludusavi **antes** de que `syncGameToR2` lea el índice con `readLocalMappingStrict` (línea 164). Si ludusavi reescribe el `mapping.yaml` roto antes de esa lectura, la guarda ya no ve un índice ilegible y el espejo da por caducado lo anterior. Por qué solo ocurrió una vez no se pudo determinar. Se recomienda repetirlo con el estado exacto (1 + 5) en otra ronda.
- Aparte, el mensaje de la guarda lleva un prefijo técnico: ver `PAR-H7`.

## PAR-H4 · «Done — 1 file restored.» cuando la carpeta de destino no deja escribir

- **Tipo:** error de contenido grave (restauración dada por hecha sin escribir).
- **Gravedad:** G1 (regla del encargo). Repetido 2 de 2.
- **Pasos exactos:**
  1. `icacls C:\Prueba\solo-lectura /deny "jugador:(OI)(CI)(W,WD,AD,WEA,WA)"` (el usuario no puede escribir).
  2. En la ficha de Saltmarsh, «Restore» de una versión › «Another folder on this PC» › «Choose…» › esa carpeta › «Show me what will happen» › «Restore for real».
- **Esperado:** aviso de que no se escribió (`S-SAVES-5`).
- **Observado:** vista previa normal, «Done — 1 file restored.» con enlace «Open the folder», y la carpeta sigue **vacía** (`dir /s /b` no devuelve nada). Dos intentos con versiones distintas.
- **Evidencia:** `par-57-a`, `par-57-b`, `par-57-c`.
- **Sospecha de causa:** no verificada (el plan cita `orchestrator.ts:728-730`).

## PAR-H5 · Restauración exacta: un sobrante bloqueado no se borra y no se dice

- **Tipo:** error de contenido.
- **Gravedad:** G2.
- **Pasos exactos:** `extra.sav` junto a `slot1.sav`, bloqueado en exclusiva 90 s; restaurar con la casilla «Leave the save folder exactly as in this version (deletes save files it doesn't have)» marcada.
- **Esperado:** aviso de que `extra.sav` no se pudo borrar; lo demás, restaurado.
- **Observado:** la vista previa lista el fichero en «Will be deleted · 3 files»; el resultado es «Done — 1 file restored.», sin aviso, y `extra.sav` sigue en disco. `slot1.sav` sí se restauró. Dice que la carpeta quedó «exactamente como en esta versión» y no es verdad.
- **Evidencia:** `par-56-a`.

## PAR-H6 · «Another folder on this PC» convierte esa carpeta en un sitio de partidas del juego

- **Tipo:** efecto colateral no anunciado.
- **Gravedad:** G2: una restauración exacta posterior puede borrar ficheros que el usuario puso allí.
- **Pasos exactos:**
  1. Restaurar una versión con «Another folder on this PC» a `C:\Prueba\otra` (`PAR-53`).
  2. Abrir otra vez «Restore» en la misma ficha, «Where it belongs» y marcar la restauración exacta.
- **Esperado:** el texto de la opción («For when the game lives on a different drive here. Remembered for next time.») promete solo recordar la carpeta para la siguiente restauración.
- **Observado:** la ficha pasa a listar `C:/Prueba/otra` en «Where it saves on this PC» como «Found automatically» y «Restores to» dice «A folder of your choice · C:/Prueba/otra». La restauración exacta de después lista entre los ficheros a borrar `C:/Prueba/otra/slot1.sav` (el de la prueba anterior) y, al confirmar, lo borró junto con `extra.sav` y `subcarpeta\dentro.sav`. Antes se sube una copia de seguridad, pero el aviso «Will also delete 3 save file(s)» no dice que uno está fuera de la carpeta del juego.
- **Evidencia:** `par-55-a`, `par-55-b`.

## PAR-H7 · Errores técnicos con prefijo del sistema, IP y puerto en la interfaz

- **Tipo:** error de contenido (texto interno al usuario).
- **Gravedad:** G3.
- **Dónde:**
  - **Prefijo «Error invoking remote method 'saves:…': Error:»** delante del mensaje en: la negativa de restaurar con el juego en marcha (`PAR-50`), «Back up now» con el índice ilegible (`PAR-43`), los tres destinos prohibidos (`PAR-58`), restaurar sin saber dónde vive el juego (`PAR-60`), «Scan my games» sin motor (`PAR-46`: «The scan failed: Error invoking remote method 'saves:scanLibrary': LudusaviUnavailableError: …») y restaurar sin red (`PAR-62`).
  - **Dirección IP y puerto** («connect EACCES <IP privada>:443») en el aviso de copia fallida (`PAR-38`, `PAR-39`) y en la restauración sin red (`PAR-62`).
  - **Error del analizador JSON** («Expected property name or '}' in JSON at position 2 (line 1 column 3)») en el diálogo nativo de identidad dañada (`PAR-76`).
- **Esperado:** frases sin nombres de canales internos, IPs ni errores de analizador (regla de diseño: nada técnico al usuario). El plan acepta «texto crudo» solo para el error de red de `PAR-08`.
- **Observado:** lo de arriba, en rojo o en el cuerpo del diálogo.
- **Evidencia:** `par-38-pantalla`, `par-43-d`, `par-46-b`, `par-50-c`, `par-58-b`, `par-60-b`, `par-62-b`, `par-76-dialogo`.

## PAR-H8 · Con el juego en marcha, la restauración no avisa hasta el último paso

- **Tipo:** error de contenido / orden de la información.
- **Gravedad:** G3 (la guarda funciona; el aviso llega tarde y técnico).
- **Pasos exactos:** Saltmarsh lanzado desde Play (cronómetro y «Stop» a la vista); pestaña «Saves» › «Restore» de cualquier versión › «Where it belongs» › «Show me what will happen».
- **Esperado (plan, `PAR-50`):** en la ficha, «The game is running — close it before restoring.», y la restauración no se abre.
- **Observado:** los botones «Restore» y el diálogo se abren sin ningún aviso; solo al pulsar «Show me what will happen» aparece, en rojo, «Error invoking remote method 'saves:restore': Error: The game is running right now. Close it before restoring.». «Save a copy to…» no se pudo comprobar.
- **Evidencia:** `par-50-b`, `par-50-c`.

## PAR-H9 · Destinos de restauración peligrosos que no se bloquean

- **Tipo:** protección incompleta (`S-SAVES-12`).
- **Gravedad:** G3.
- **Pasos exactos:** en la restauración, «Another folder on this PC» › «Choose…» › `G:\Program Files\x` y, por separado, `\\localhost\c$\Prueba\unc` › «Show me what will happen».
- **Esperado:** rechazo como con la raíz de una unidad, `C:\Windows\System32` o la carpeta de datos de Afterplay.
- **Observado:** la vista previa se acepta («Writes into G:/Program Files/x», «Writes into //localhost/c$/Prueba/unc»). No se llegó a restaurar.
- **Evidencia:** `par-59-1-b`, `par-59-2-b`.

## PAR-H10 · Si el motor desaparece con la app abierta no hay aviso hasta reiniciar

- **Tipo:** estado incoherente.
- **Gravedad:** G3.
- **Pasos exactos:** con la app abierta, renombrar `resources\ludusavi\ludusavi.exe`; abrir una ficha y Settings › Saves; pulsar «Scan my games».
- **Esperado (plan, `PAR-46`):** «The save-backup engine isn't available in this install — an antivirus may have quarantined it…» y «Scan my games» desactivado.
- **Observado:** sin reiniciar, nada de eso: «Scan my games» sigue activo y la ficha dice «Up to date» con «The save on this disk couldn't be checked, so local changes aren't taken into account.». Al pulsar el botón sale el error crudo de `PAR-H7` y un `pageerror` sin texto en la consola de la ventana (el único error de consola de toda la ronda). Tras reiniciar la app los avisos sí salen y el botón queda desactivado. Los backups automáticos seguirían intentándose contra un motor que no existe.
- **Evidencia:** `par-46-a`, `par-46-b`, `par-46-c`, `par-46-d`.

## PAR-H11 · Roces sueltos

- **Tipo:** roces.
- **Gravedad:** G4.
- **Lista:**
  - **«Clean up» sin confirmar** (`PAR-64`): libera 754 MB al instante y el «Freed 754 MB» dura ~5 s. Es el mismo patrón que el plan ya marca como roce.
  - **Rutas largas** (`PAR-27`): la carpeta de 294 caracteres se guarda con nombres cortos 8.3 (`CARPET~1/…`), no con la ruta real; si el volumen no genera nombres 8.3, la ruta guardada dejaría de existir.
  - **Fichero llamado «folder»** (`PAR-20`): el botón de quitar un fichero suelto se llama «Stop backing up this folder».
  - **Aviso automático sin la frase completa** (`PAR-34`): «No save files found where Afterplay is looking» sin «— nothing was backed up.».
  - **Aviso de borrado de copias ajenas** (`PAR-69`): dice «Deletes 1 version of <clave numérica> from every PC» (nombra una clave, no un juego).
  - **Estado «Up to date» con cambios sin copiar** (`PAR-28`, `PAR-42`): tras cerrar una sesión que cambió la partida, la ficha sigue en «Up to date» hasta recalcular.
  - **«Done — 1 file restored.»** (`PAR-55`) no cuenta los ficheros borrados por la restauración exacta.
  - **Diálogo nativo de carpeta:** hay que pulsar Intro dos veces (la primera entra en la carpeta); no es de Afterplay.

## Casos del plan mal especificados

| Caso               | Qué dice el plan                                                          | Qué pasa en esta compilación                                                                                                                                                   |
| ------------------ | ------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `PAR-09`, `PAR-70` | Listar el bucket para ver `mapping.yaml` y `machines/<deviceId>.json`.    | La prueba no habla con el bucket con herramienta propia; solo se ve lo que cuenta «Read the bucket» (que no cuenta `machines/`). Conviene pedir un listado hecho por el dueño. |
| `PAR-30`           | «No sube nada; la ficha dice “Off — nothing leaves this PC”».             | Cierto, pero falta cubrir el aviso falso de `PAR-H1` en el «Qué debe pasar».                                                                                                   |
| `PAR-34`           | «No save files found where Afterplay is looking — nothing was backed up.» | Esa frase es la de «Back up now»; el aviso del cierre es la corta.                                                                                                             |
| `PAR-37`           | Una partida de 50 MB para que la subida siga en curso al salir.           | En esta LAN 50 MB suben en menos de 4 s: hace falta del orden de 700 MB.                                                                                                       |
| `PAR-47`           | «Tras 10 backups… como mucho 3 completos y 5 diferenciales».              | Con 5 diferenciales el siguiente abre un completo nuevo; el tope de 3 completos solo se ve con más de 10 backups.                                                              |
| `PAR-50`           | En la ficha sale «The game is running — close it before restoring.».      | El aviso aparece solo tras «Show me what will happen» (`PAR-H8`).                                                                                                              |
| `PAR-51`           | El patrón 22 «que el seguimiento no detecta».                             | Esta compilación sí lo detecta; hace falta otro lanzamiento no visible para probar `S-SAVES-6`.                                                                                |
| `PAR-52`           | Lanzar el juego mientras escribe «Restore for real».                      | La escritura dura milisegundos; no es reproducible con el conductor.                                                                                                           |
| `PAR-68`           | «La papelera de otra máquina (creada en `PAR-77`)».                       | `PAR-77` necesita una segunda instalación; sin ella solo hay una máquina ajena del dueño, que no se debe borrar.                                                               |
| `PAR-69`           | Borrar un juego de la biblioteca con copias.                              | El encargo prohíbe borrar juegos: solo se vio el diálogo.                                                                                                                      |
| `PAR-14`           | Alternar R2 / S3 «sin guardar».                                           | Aun sin guardar, es manipular el proveedor; la política de la ronda lo veta.                                                                                                   |
| `PAR-79`…`PAR-91`  | Migración con segundo bucket.                                             | Imposible sin cambiar claves; conviene una visita del dueño con una copia de la configuración.                                                                                 |
