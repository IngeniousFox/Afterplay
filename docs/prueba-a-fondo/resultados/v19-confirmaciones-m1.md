# Comprobación de la `2.0.0-playtest.19` · instalador nuevo, alta a mano sin claves y biblioteca emparejada

Fecha: 2026-12-02 · Compilación: `2.0.0-playtest.19` · Máquina: `afterplay-playtest` (`AP-PLAYTEST`) · Evidencia: `D:\AfterplayPlaytest\salida\2026-12-02\m1-v19-*`

Estado: **en curso** (se va completando por partes: A instalador y desinstalador, B sin claves, C biblioteca emparejada).

## Máquina y método

- La máquina estaba en la `.18`, emparejada con el hub de pruebas (`127.0.0.1:8787`) y al día. Se cerró con `Afterplay.exe --afterplay-quit` (1,09 s; es la misma salida ordenada que «Quit» de la bandeja, no se hizo con el ratón) y se creó el punto **`102-emparejada-v18`** (15:37:57).
- Luego se aplicó `25-app-v14-sin-claves` (`.14`, perfil vacío, sin claves, sin emparejar). Nada más volver, el reloj de dentro iba 8 h por detrás (07:46 frente a 15:38); tras apagar y encender la integración de hora tardó **unos 10-15 s** en quedar a menos de 0,5 s del anfitrión (a los 8 s todavía no). Equipo `AP-PLAYTEST` comprobado. Cada vuelta posterior a un punto de control repitió esa comprobación.
- Los instaladores `.19` y `.16` se copiaron a `C:\Playtest\` (SHA-256 de la `.19` igual dentro y fuera: `6BB4F0BA…C644`). **Aviso de método:** al volver a un punto de control se pierden los instaladores copiados; dos pasadas mías «no hicieron nada» por eso (`explorer.exe` abrió Documentos en vez de ejecutar un `.exe` que ya no existía). Se recopiaron y todo lo de abajo es de pasadas con el instalador presente.
- El instalador se abrió **como lo abre una persona**: clic en el escritorio y `explorer.exe <instalador>` lanzado por el ayudante (`explorer` tarda entre 0,1 y 13 s en arrancarlo; los tiempos de abajo cuentan desde que el proceso del instalador existe). Una pasada con el ayudante directo (sin `explorer`). Los muestreos son de un guion mío (`m19-samp.ps1`, fuera del repo) que apunta cada ~0,25 s los procesos de Afterplay y del instalador, la ventana en primer plano y las ventanas visibles, con miniaturas de la pantalla entera cada 0,5 s.
- Ninguna clave real: nada se tecleó ni se abrió de `credentials.json` / `config.json`. Consola del proceso principal: no se copió ni se leyó.

## Parte A · Instalador y desinstalador

### A1 · Actualizar desde una build vieja (`INS-H3`, `V17-1`)

| Pasada | Lo visto (tiempos desde que existe el proceso del instalador) |
| ------ | ------------------------------------------------------------- |
| `.14` con la ventana a la vista | Los 4 procesos de la app desaparecen a **+0,9 s**, **sin ningún aviso**; la ventanita «Instalación de Afterplay · Instalando…» sale a +1,4 s (a los 10 s la barra sigue) y desaparece a +10,4 s; **la app nueva arranca a +33,5 s** (hay ~23 s sin ninguna ventana a la vista entre que se va el progreso y vuelve la app) y su ventana está al frente a +34,5 s. Primer plano siempre: el escritorio. De pulsar el instalador a ver la app: ~39 s. Evidencia: `m1-v19-ins1\a-14visible` (`linea.txt` y miniaturas, hoja `_hoja.png`). |
| `.14` escondida en la bandeja | Igual: la app se va en **0,7 s**, sin aviso; progreso de +1,2 a +8,7 s; app nueva a +15,3 s, ventana al frente a +16,3 s (~7 s sin ventana). Evidencia: `m1-v19-ins1\b-14bandeja`. |
| desde la `.16` (instalada con su instalador, `/S`, y abierta) | La app se va en **0,7 s**, sin aviso; progreso de +1,1 a +9,4 s; app nueva a +16,0 s; ventana al frente a +17,2 s (~7 s sin ventana). Evidencia: `m1-v19-ins1\c-16visible`. |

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

## Encontrado al comprobar

(Se completa al final.)
