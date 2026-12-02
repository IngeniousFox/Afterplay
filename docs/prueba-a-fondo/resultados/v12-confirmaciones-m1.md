# Confirmaciones sobre 2.0.0-playtest.12 (máquina 1)

Fecha: 2026-12-02 · Compilación instalada: `2.0.0-playtest.12` · Máquina: `afterplay-playtest` (`AP-PLAYTEST`) · Evidencia: `D:\AfterplayPlaytest\salida\2026-12-02\m1-v12-*`

Estado: **parcial**. Hecho: instalación, A (guardadas) salvo PAR-H9 y la parte de red de PAR-H7, parte de B, D y F, H (V10-1) y lo visto de Home. Sin ejecutar: C (catálogo), E (Stats por tarjetas), el resto de B y de F, y las tarjetas HOM-H\* sobre el Home nuevo. Detalle abajo.

## Instalación

- Punto de control `60-antes-de-playtest12` creado con la app cerrada (2026-12-02 01:51).
- Instalador copiado a la máquina y ejecutado en silencio (`/S`, 20 s, código 0) sobre la `.10`. La app se arrancó con `Start-PlaytestApp` (puerto 9222).
- Versión que dice Settings › About: `Afterplay 2.0.0-playtest.12`. Arranca limpia: marcas `[startup]` normales, «VENTANA A LA VISTA» a 1,9 s, 0 errores de consola de la ventana. Única línea de error del proceso principal: «No published versions on GitHub» (actualizador, esperable sin releases).
- Cuentas antes y después (filas vivas, `syncDeleted` nulo): 28 juegos, 223 sesiones, 7 en el Plan; 1 sesión abierta (de un emulador sin juego, abierta desde 00:22 de hoy, ya estaba antes de instalar). Iguales.
- Estado heredado: Settings › Saves enseñaba «Another installation shares this PC's identity» y las copias estaban en pausa. Se resolvió con «This PC is the original» (el aviso decía que la otra instalación quedaría en pausa; no se tocó ninguna otra máquina). Sin eso no se podía probar nada de A.

## A · Partidas guardadas

Cuenta de versiones de este PC en el bucket (Settings › Saves › «Read the bucket», «AP-PLAYTEST»): 20 al empezar; 25 antes de PAR-H3; 26 después (la +1 es una copia legítima mía entre repeticiones). El PC `JONATHAN` del bucket no se tocó.

| Id      | Veredicto     | Lo visto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Repeticiones                                               |
| ------- | ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| PAR-H1  | arreglado     | Con «Cloud backup» Off, tras cerrar la sesión solo «Off — nothing leaves this PC», sin «Backed up just now». Con la partida sin cambios y On: «Nothing changed since the last backup (2 Dec 2026 · 01:58).» y 0 versiones nuevas. (La primera pasada con On sí subió una versión, legítima: era la primera copia tras arreglar la identidad.) Sigue saliendo un instante «Session closed — backing up shortly» antes.                                                                                                                                                                                                            | Off 1, sin cambios 1 (+1 con subida legítima)              |
| PAR-H2  | arreglado     | Con `slot1.sav` cambiado y bloqueado en exclusiva: «Couldn't back up — it'll retry after your next session. Couldn't read slot1.sav: another program is using it. Nothing was backed up.»; versiones del índice sin cambio (17 → 17). Roce: la ficha sigue en «Up to date» con el aviso «The save on this disk couldn't be checked…». Dos pasadas previas no cuentan: el bloqueo no se mantuvo (fallo del banco, no de la app).                                                                                                                                                                                                  | 2                                                          |
| PAR-H3  | arreglado     | `mapping.yaml` local roto (1 completo + 4 diferenciales en local, 17–18 versiones en el índice): «The local backup index for "Marsh" couldn't be read, so nothing was uploaded or deleted…», sin prefijo técnico. Bucket de este PC: 25 antes y 25 después (2 con la partida cambiada); 26 y 26 (2 con la partida sin cambios). Índice y ficheros locales sin cambios. No se reprodujo la pérdida de la `.10`. Nota: al devolver yo un `mapping.yaml` válido pero más viejo, la copia siguiente dejó fuera del índice una versión (el recuento del bucket no subió); es un estado que provoqué a mano, no el caso de la tarjeta. | 4                                                          |
| PAR-H4  | arreglado     | Restaurar a una carpeta sin permiso de escritura (`C:\Prueba\otra` con denegación): «Nothing was restored: Afterplay couldn't write into C:/Prueba/otra. … Your current files were not changed.» Carpeta sin ficheros.                                                                                                                                                                                                                                                                                                                                                                                                           | 2 (versiones distintas)                                    |
| PAR-H5  | arreglado     | Restauración exacta con `extra.sav` leído-permitido pero no borrable: «Done — 1 file restored. Couldn't delete 1 leftover save file (extra.sav), so the folder isn't exactly as in this version.» Con el sobrante bloqueado del todo, la copia de seguridad previa falla y no se restaura nada («Couldn't read extra.sav…»), que es lo que promete el texto. Sin bloqueo: «Done — 1 file restored and 1 leftover save file deleted.»                                                                                                                                                                                             | 1 con borrado impedido, 1 sin bloqueo, 1 con bloqueo total |
| PAR-H6  | arreglado     | Tras restaurar con «Another folder on this PC», «Where it saves on this PC» no lista esa carpeta (solo queda como «Restores to», recordada, como promete el texto nuevo: «it doesn't become a folder Afterplay backs up»). La restauración exacta posterior solo borró `extra.sav` de la carpeta de partidas; `C:\Prueba\otra` conservó `mio.sav` y `slot1.sav`. La entrada vieja heredada de la `.10` desapareció de la lista tras la primera copia.                                                                                                                                                                            | 1                                                          |
| PAR-H7  | parcial       | Sin prefijo «Error invoking remote method» ni IP en todo lo visto (índice ilegible, bloqueo, destino sin escritura, motor ausente, juego en marcha). No comprobados: restaurar sin red, los tres destinos prohibidos, «Scan my games» con error real y el diálogo de identidad dañada.                                                                                                                                                                                                                                                                                                                                           | —                                                          |
| PAR-H8  | arreglado     | Con el juego en marcha, en la pestaña Saves sale «The game is running — restoring is unavailable until you close it.» y los botones Restore están desactivados, antes de abrir nada.                                                                                                                                                                                                                                                                                                                                                                                                                                             | 1                                                          |
| PAR-H9  | no comprobado | Pide el selector nativo de carpetas (`G:\Program Files\x` y `\\localhost\c$\…`). Con Alt+Tab y teclado desde Hyper-V el selector se abrió, pero el texto salió sin los dos puntos y el intento acabó con una petición de UAC de `Afterplay.exe` (respondida «No») y con la ventana sin repintar (ver V12-2).                                                                                                                                                                                                                                                                                                                     | 0                                                          |
| PAR-H10 | arreglado     | Con `ludusavi.exe` renombrado y la app abierta, sin reiniciar: «The save-backup engine isn't available in this install — an antivirus may have quarantined it…» y «Scan my games» desactivado; en la ficha, «Restoring needs the save-backup engine, which is missing right now.» Motor devuelto a su nombre.                                                                                                                                                                                                                                                                                                                    | 1                                                          |

## B · Emuladores y ajustes

| Id                               | Veredicto              | Lo visto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| -------------------------------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AJU-H1, H7, H8                   | arreglado              | Con «Show the overlay in games» encendido: Shift+A, Shift+Espacio y Alt+F4 se rechazan con motivo («Shift alone is typing…», «That's a Windows shortcut (it closes the window in front)…»); el atajo sigue en Ctrl + Shift + Space. El texto fijo ya dice «press a new one with Ctrl, Alt or Win». Las teclas fueron eventos de la página, no del sistema. Ajuste devuelto a apagado. 1 repetición.                                                                                                                                                 |
| AJU-H6                           | arreglado (a la vista) | La muestra de «Time format» dice «e.g. 21:30», fija y rotulada como ejemplo.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| AJU-H5                           | arreglado              | Borrado a mano un fichero de `covers` en uso: tras recargar, Library lo vuelve a bajar y el fichero reaparece (611 ficheros). Después «Clean up» (el texto previo dice «deletes 805 files (38 MB)…»; no pide confirmar): covers 611 → 28, screenshots 0. Al visitar Home, Library, Plan, Sessions y la ficha, 0 imágenes rotas en las 5 pantallas y las capturas de la ficha se bajaron solas (6). Plan › Upcoming no tenía imágenes en el DOM en ese momento (0): **no comprobado** ahí, ni en el visor de capturas ni en la carátula del escaneo. |
| EMU-H1, H2, H3, AJU-H9, H10, H11 | no comprobado          | No llegué.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

## C · Catálogo

INT-H1 a INT-H5: no comprobado (no llegué; no se puso ninguna regla de cortafuegos).

## D · Sesiones y regla del día

- Sessions (todo el tiempo): «Tuesday 1 December · 225 sessions · 15h 23m» y «Wednesday 2 December · 3 sessions». La base da 225 sesiones con inicio entre el 1 a las 06:00 y el 2 a las 06:00 (21 de ellas entre 00:00 y 06:00 del día 2) y 3 desde las 06:00 del 2 (son de fecha futura, de pruebas de reloj anteriores). Las horas: 46 367 s medidos + 9 000 s de horas a mano de ese día = 15h 23m. Coincide.
- Stats: totales medidos 15h 42m = suma de las sesiones (56 529 s); «busiest month Dec 2026, 15h 12m» + 30 min de antes de diciembre. Coincide. No se miraron la cuadrícula por día ni las cifras por año una a una.
- Home («Played today» sin cifra a las 02:30) y la ficha del juego: no comparados con las sesiones de madrugada. Anotado como duda en V12-3.
- SES-H\*: no se repasaron una a una.

## F · Retoques y aviso de edición con el juego en marcha

- Aviso al editar un juego en marcha: con `CinderOak` en marcha, Edit › Status Beaten, el diálogo dice «Gestalt: Steam & Cinder is running right now. Saving ends this session.» Al guardar, la sesión se cerró en ese momento (`closedBy='user'`, 57 s: del arranque al guardado; el juego siguió vivo hasta los 100 s de su registro y no se abrió otra sesión). Estado devuelto a Playing.
- Roce V12-1: ese aviso está al final del formulario (y = 1160 con la ventana a 1032 de alto), fuera de la vista; quien cambia el estado arriba no lo ve sin desplazarse.
- Los quince retoques a tamaño normal y mínimo: no comprobados salvo lo visto de paso (Home, Sessions, Edit game, Settings, Saves).

## G · Home

Solo lectura general: a 1904×1032 y a 1000×700 (mínimo).

- A 1000×700 solo se ve la balda de arriba («In your hands»); la fila «Finished in 2026», el camino a casa y la pila quedan debajo y hay que desplazarse. Ahí «Played today» y las demás cifras de la barra inferior se ven.
- A tamaño grande: «On order» y «At the door» están vacíos con el texto «Nothing on its way / Nothing at the door»; la pila, «The pile is empty».
- «Played today» no lleva cifra a las 02:30 pese a haber sesiones (V12-3).
- Tarjetas HOM-H\*: no repetidas.

## H · V10-1

Cinco partidas con `exitAfter=2` (Play en la ficha). Vida del juego frente a sesión (inicio–fin): 2,05 s / 2,42 s; 2,07 / 2,46; 2,08 / 2,66; 2,06 / 2,68; 2,05 / 2,54. Las cinco sesiones terminan 0,3 a 0,6 s después de la salida y ninguna antes. **No se reproduce** (0 de 5). `.ini` devuelto a `crashAfter=3`.

## Encontrado al comprobar

### V12-1 · El aviso «Saving ends this session» queda fuera de la vista en Edit game

- Tipo y gravedad: Roce · G4
- Pasos: juego en marcha › Edit › cambiar Status a Beaten.
- Esperado: ver el aviso junto al campo de estado.
- Ocurre: el aviso está al final de la columna izquierda, a unos 130 px por debajo del borde visible a 1032 de alto.
- Estado: abierto

### V12-2 · Posible: la ventana deja de repintar tras el selector nativo de carpetas con Alt+Tab

- Tipo y gravedad: sospecha · G4
- Después de abrir el selector, Alt+Tab desde Hyper-V y una petición de UAC de `Afterplay.exe` (nadie la pidió a mano; respondida «No»), las capturas de Playwright caducaban («waiting for fonts to load») y las de Hyper-V enseñaban un fotograma viejo, mientras el DOM sí cambiaba. Se arregló reiniciando la app. No se sabe si es de la app o del banco (SendKeys sobre el escritorio). Sin repetir.
- Estado: sin confirmar

### V12-3 · «Played today» sin cifra en Home

- Tipo y gravedad: duda · G4
- A las 02:30 la barra de Home dice «Played today» sin cantidad, con sesiones medidas desde las 06:00 del día anterior. Puede ser que la regla de 06:00 la deje en 0 y lo calle; no se comprobó contra otro valor.
- Estado: sin confirmar

## Estado en que queda la máquina

- Build `.12` instalada, app en marcha con `--remote-debugging-port=9222` (consola en `C:\Playtest\salida\consola\playtest12b-*.log`), en Home. Sin juego en marcha, sin selector nativo abierto.
- Ajustes devueltos: overlay apagado, «Cloud backup» de Canyon en On, `Saltmarsh.ini` y `CinderOak.ini` como estaban, `Cañón.ini` (mío) borrado, denegaciones de `C:\Prueba` quitadas, `ludusavi.exe` en su sitio, sin bloqueos de ficheros. Quedan `C:\Prueba\otra\slot1.sav` y `extra`/versiones nuevas de Marsh (20 en el índice).
- Cambios que quedan: identidad de este PC confirmada como original; «Clean up» de imágenes ejecutado (covers 28); Marsh con 20 versiones; una sesión abierta de emulador ya existente; la entrada «Restores to» de Marsh sigue en `C:/Prueba/otra`.
- Sin reglas de cortafuegos mías (solo «Playtest ayudante», del banco). Reloj sin tocar. Punto de control `60-antes-de-playtest12` conservado.
