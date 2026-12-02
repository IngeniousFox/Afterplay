# Comprobación de la `2.0.0-playtest.17` · instalador, desinstalador y arranque

Fecha: 2026-12-02 · Compilación: `2.0.0-playtest.17` (commit `94b65ead`) · Máquina: `afterplay-playtest` (`AP-PLAYTEST`) desde `25-app-v14-sin-claves` (`.14`, perfil vacío, sin claves) · Evidencia: `D:\AfterplayPlaytest\salida\2026-12-02\m1-v17-*`

Estado: **hecho**. Lo que solo una pasada real del instalador podía confirmar: `INS-H1` a `INS-H4`, `V15-1` y `V15-3`. Las claves inventadas están en `43-claves-inventadas.md`.

## Máquina

- Instalador `D:\AfterplayPlaytest\builds\2.0.0-playtest.17\Afterplay-2.0.0-playtest.17-setup.exe` (159 354 116 B, SHA-256 `694180BC…B0E3`, igual dentro y fuera) copiado a `C:\Playtest\`. Nunca se ejecutó en el anfitrión. Los instaladores `.14` (para el punto de partida de la prueba 1) ya estaban dentro.
- El instalador se lanzó siempre con el ayudante (`/lanza`, integridad media, sin foco) o, para ver cómo lo abre una persona, con `explorer.exe <instalador>` tras hacer clic en el escritorio.
- Reloj de dentro a menos de 1,5 s del anfitrión sin tocarlo. Todo se hizo con la app abierta como la abre una persona (ventana a la vista), salvo cuando se dice.

## 1 · Instalador `.17` encima de la `.14` con la ventana a la vista (`INS-H3`)

La `.14` no conoce la petición de cerrar, así que se espera el aviso a los ~15 s. Tres pasadas:

| Pasada                                    | Lo visto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 (lanzado con el ayudante, 11:14:17)     | La ventanita «Instalación de Afterplay · Instalando, espera un momento…» sale **encima** de la ventana de Afterplay con su barra a medias; el aviso **«Afterplay está activa. Haz clic en Aceptar para cerrarla. Si no se cierra, inténtalo manualmente.»** (Aceptar, Cancelar) salió entre las 11:15:00 y las 11:15:05, es decir, ~45 s después de lanzar (el desempaquetado va antes de la espera). Encima de todo, pero **sin el foco**: la ventana en primer plano era la de desbordamiento de la bandeja y **Intro** no lo aceptó (abrió Seguridad de Windows, que estaba en esa bandeja). |
| 2 (lanzado con `explorer.exe`, 11:30)     | A los 90 s **no se veía ni el aviso ni la ventana del instalador**: solo un segundo botón de Afterplay en la barra de tareas, parpadeando, y la ventana de Afterplay delante. Un clic en ese botón los sacó (el aviso, con la barra a medias detrás). Es exactamente lo que dijo `INS-H3`.                                                                                                                                                                                                                                                                                                      |
| 3 (lanzado con `explorer.exe`, tras clic) | La ventana de progreso a la vista desde el primer segundo y el aviso **encima** a los ~42 s; primer plano: «Program Manager» (el escritorio); **Intro** sin efecto en 6 s.                                                                                                                                                                                                                                                                                                                                                                                                                      |

- Tras «Aceptar» (con el ratón) la app se cerró a los ~3 s, el instalador terminó y la `.17` se abrió sola en Integrations (~35 s en total).
- Veredicto: **`INS-H3` no está arreglado del todo.** El aviso salió encima 2 de 3, detrás 1 de 3, y **nunca con el foco** (la pasada 1 con el ayudante tenía además la bandeja abierta). Ver `V17-1`.

## 2 · Instalador `.17` encima de la `.17`, interactivo, con la ventana a la vista

- Lanzado a las 11:17:46: la app (4 procesos) pasó a 0 a los **~3,5 s**, sin ningún aviso; la ventana de progreso salió a los ~5 s y a los ~19–20 s la instalación había terminado y la app estaba abierta otra vez (Integrations). Evidencia: `m1-v17-ins2\hoja.png`.
- **Repetición con un juego cronometrado: no se hizo.** Esta compilación sigue sin permitir añadir un juego sin claves de IGDB (`SCK-H1`). Queda por comprobar que la sesión sigue siendo una sola.
- Aparte, `Afterplay.exe --afterplay-quit` (la petición nueva) cierra la app completa en 1,3 s; se usó para cerrarla entre pruebas.

## 3 · `/S` encima de la app abierta

- Instalador `/S`: la app se cerró a los ~4 s, **sin aviso**; código de salida 0 a los 18 s; la app **no** se reabre (como cabe esperar con `/S`). Evidencia: `m1-v17-ins3`.

## 4 · «Aplicaciones instaladas» y arranque en frío (`INS-H1`, `INS-H2`)

- **`INS-H1`: arreglado.** `HKCU\…\Uninstall\037a9b0b-…`: `Publisher = Afterplay`, `Comments = «Afterplay keeps track of the games you play, while you play them.»`, `HelpLink`, `URLInfoAbout`, `URLUpdateInfo` y `Readme` = `https://github.com/IngeniousFox/Afterplay`. El ejecutable: `CompanyName = Afterplay`, `FileDescription = Afterplay`, `FileVersion = 2.0.0-playtest.17`. Inicio › Aplicaciones instaladas: «Afterplay · 2.0.0-playtest.17 · Afterplay · 02/12/2026 · 599 MB». Evidencia: `m1-v17-ins4\apps0.png`, `m1-v17-ins4-registro.txt`.
- **`INS-H2`: arreglado en lo que se pudo medir.** Tres arranques con el acceso directo del escritorio, miniaturas de 960×540 cada ~0,36 s (`m1-v17-ins4\arranque1..3`): ninguna con un cuadrado blanco. En `arranque3` el primer fotograma con algo de la app es de los 725 ms: una tarjeta **oscura** de unos 190×175 con el logotipo y «AFTERPLAY» ya pintados; a los 1,08 s la ventana principal empieza a aparecer (se funde) y a los 1,4 s está a la vista. En `arranque2` igual (tarjeta a los ~0,8 s, ventana a los 1,2 s); en `arranque1` el muestreo no cazó la tarjeta y la ventana salió a los 3,3 s. **Reserva:** ninguno de los tres fue un arranque con el disco frío (el que enseñó el cuadrado blanco de 1,4 s en la `.14`); no hay manera limpia de enfriar el disco sin reiniciar. El fotograma blanco puede seguir apareciendo en frío.

## 5 · «Start with Windows» y reinstalar encima

- Settings › General › «Start with Windows» encendido (`com.afterplay.app = "…\Afterplay.exe" --hidden` en `HKCU\…\Run`). `.17` instalada encima de la `.17` (interactivo, ~20 s): **la entrada sigue** y el interruptor sigue encendido. El gancho de desinstalar no corre en una actualización.

## 6 · Desinstalar (`INS-H4`)

El desinstalador (`Uninstall Afterplay.exe /currentuser`) hace **dos** preguntas seguidas, en idiomas distintos:

1. «**¿Seguro que quieres desinstalar Afterplay?**» (en español, el de electron-builder; Aceptar / Cancelar). Tras «Aceptar», **la app se cierra** (~3 s).
2. La pregunta nueva, en **inglés**, sin icono de aviso y con su botón por defecto en **No**: «Your library, sessions and settings are kept in: `C:\Users\jugador\AppData\Roaming\Afterplay` · If you install Afterplay again, it opens them as they were. · Also delete your library and settings? This can't be undone. · Yes: uninstall and delete them. · No: uninstall and keep them. · Cancel: don't uninstall.» Botones «Sí», «No» (resaltado) y «Cancelar» (los tres del sistema en español).

| Respuesta                             | Resultado                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **No**                                | Desinstala en ~2 s: ya no hay `Afterplay.exe`, ni carpeta de programas, ni accesos, ni clave de desinstalación, ni **entrada de inicio** (`Run` solo tiene OneDrive), ni `%LOCALAPPDATA%\afterplay-updater`. `%APPDATA%\Afterplay` intacta (26 elementos, con `Afterplay2.db`). Queda una carpeta `~nsu.tmp` en `%TEMP%` (la del propio desinstalador). Reinstalada la `.17` con `/S`: el interruptor «Start with Windows» sale apagado (coherente con la entrada quitada). |
| **Cancelar** (con la app abierta)     | No desinstala nada: `Afterplay.exe`, `Run`, el updater y la carpeta de datos siguen. **Pero la app ya se había cerrado** (a los ~3 s de la primera pregunta, antes de la segunda) y **no se reabre**.                                                                                                                                                                                                                                                                       |
| **Sí**                                | Desinstala y `%APPDATA%\Afterplay` desaparece entera; no queda ninguna carpeta de Afterplay en `Roaming` ni en `Local`.                                                                                                                                                                                                                                                                                                                                                     |
| **`/S`** (con la app abierta y datos) | No pregunta nada. El proceso devuelve 0 a 1 s pero el desinstalador sigue en segundo plano (~30 s); al acabar: sin `Afterplay.exe`, sin `Run`, sin `afterplay-updater`, **datos conservados** (30 elementos) y la app cerrada.                                                                                                                                                                                                                                              |

- Veredicto: **`INS-H4` arreglado** (la entrada de inicio y los 159 MB del instalador se limpian; la pregunta dice dónde están los datos y que se conservan por defecto). Dos defectos nuevos al lado: `V17-2`.
- La `.17` se reinstaló al final de cada vuelta y quedó instalada para el resto de la pasada.

## 7 · Arranque con la biblioteca ausente (`V15-1`, `V15-3`)

- Copia automática: `%APPDATA%\Afterplay\backups\Afterplay2-AAAA-MM-DD_HH-MM.db`; había una de las 11:28 (hecha al primer arranque de la `.17`), así que no hizo falta «Back up now».
- Con la app cerrada con `--afterplay-quit` y `Afterplay2.db` movida aparte: al abrir con el acceso del escritorio sale **«Afterplay couldn't find your library.»** («The library file C:\Users\jugador\AppData\Roaming\Afterplay\Afterplay2.db is missing, but Afterplay has been used on this PC before. Nothing has been changed yet. · Your newest automatic backup is from December 2, 2026 at 11:28. Backups are in …\backups. · Whatever you choose, anything left of the old file is kept next to it with today's date, so nothing is deleted.») con los botones «Use the backup from December 2, 2026 at 11:28» (el de por defecto), «Start with an empty library» y «Quit». Evidencia: `m1-v17-c1\01-dialogo.png`.
- **`V15-3` sigue.** Con el arranque desde el acceso directo (lanzado por `explorer.exe` tras un clic en el escritorio): la ventana en primer plano es «Program Manager», el botón de la barra de tareas parpadea, y **Intro no hace nada** (el diálogo seguía a los 3 s y la base sin ponerse). Hace falta un clic en el diálogo. Lo mismo que con el arranque desde el ayudante; así ya son 2 de 2 desde la `.15` y 1 de 1 con el acceso directo.
- **`V15-1`: arreglado.** «Use the backup from December 2, 2026 at 11:28» (clic): la base se pone (450 560 B, la de la copia) y la app abre con su ventana a los 12 s, sin diálogo de error de JavaScript y con la biblioteca vacía de siempre. Evidencia: `m1-v17-c1\03-usar-copia.png`.
- «Start with an empty library» (clic): la app abre con su ventana y una base nueva (4096 B más su `-wal`). No quedó nada que «guardar con la fecha» porque el fichero viejo lo había apartado yo.
- Devuelto: con la app cerrada, la base original de la máquina (450 560 B) puesta otra vez en su sitio, la nueva movida aparte.

## Veredictos

| Id                 | Antes                   | Ahora                                                                                                             |
| ------------------ | ----------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `INS-H1`           | en curso                | **arreglado** (editor y enlaces de la app; la entrada de «Aplicaciones instaladas» sale como «Afterplay»)         |
| `INS-H2`           | en curso                | **arreglado, con reserva** (tarjeta oscura desde su primer fotograma; sin disco frío no se pudo ver el peor caso) |
| `INS-H3`           | en curso                | **no arreglado** (`V17-1`)                                                                                        |
| `INS-H4`           | en curso                | **arreglado** (más `V17-2`)                                                                                       |
| Cierre cooperativo | (lo que dice el commit) | **confirmado**: la `.17` sobre la `.17` y `/S` no preguntan y cierran en ~4 s                                     |
| `V15-1`            | abierto                 | **arreglado**                                                                                                     |
| `V15-3`            | sin confirmar           | **confirmado** (y con el acceso directo)                                                                          |

## Encontrado al comprobar

### V17-1 · El aviso del instalador sigue sin el foco y a veces queda detrás de la ventana de Afterplay (`INS-H3`)

- Tipo y gravedad: Roce · G3
- Pasos: con la `.14` abierta y su ventana a la vista, abrir el instalador de la `.17` (como lo abriría una persona, con `explorer.exe`, o desde el ayudante) y esperar ~45 s.
- Esperado: el aviso «Afterplay está activa…» a la vista, encima y con el foco (Intro = Aceptar).
- Ocurre: encima 2 de 3 veces y **detrás de la ventana 1 de 3** (solo un botón parpadeando en la barra de tareas; con el ratón sobre ese botón se ve); en ninguna con el foco: el primer plano sigue siendo el escritorio o la bandeja y **Intro no actúa**. El instalador espera sin fin hasta que alguien lo pulsa con el ratón. Es el caso de una actualización desde una versión anterior a la `.17`, que no sabe cerrarse sola; de la `.17` en adelante ya no hace falta (apartado 2).
- Evidencia: `m1-v17-ins1`, `ins1b`, `ins1c`.
- Se repite: 3 de 3 sin foco; 1 de 3 detrás.
- Estado: abierto

### V17-2 · Desinstalar: la app se cierra antes de la segunda pregunta y Cancelar la deja cerrada

- Tipo y gravedad: Roce · G4
- Pasos: con la app abierta, `Uninstall Afterplay.exe /currentuser`, «Aceptar» en «¿Seguro que quieres desinstalar Afterplay?», y en la pregunta de la biblioteca «Cancelar».
- Esperado: Cancelar no cambia nada (la app sigue abierta).
- Ocurre: la app ya se ha cerrado antes de que salga la segunda pregunta (a los ~3 s de la primera «Aceptar») y no se vuelve a abrir. No se desinstala nada, pero la persona se queda sin la app que tenía abierta. Además las dos preguntas van en idiomas distintos (la primera en español, la de la biblioteca en inglés con sus botones en español) y la primera es redundante con la segunda («Cancel: don't uninstall»).
- Evidencia: `m1-v17-ins6\01-pregunta.png`, `04.png`, `11-cancel-q2.png`, `12-cancel-fin.png`, `m1-v17-ins6-cancel.txt`.
- Se repite: 2 de 2
- Sospecha de causa: el cierre de la app (`customCheckAppRunning`) corre antes que la pregunta de la biblioteca (`customUnInit`) en el desinstalador de una sola ventana; `build/installer.nsh` está pensado al revés. No se ha mirado más.
- Estado: abierto

## Dónde se paró

Hecho todo el encargo salvo: la repetición del apartado 2 con un juego cronometrado (no se puede añadir un juego sin claves de IGDB) y un arranque en frío de verdad para `INS-H2`.
