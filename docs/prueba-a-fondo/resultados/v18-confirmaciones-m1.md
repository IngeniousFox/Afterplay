# Comprobación de la `2.0.0-playtest.18` · sync, web móvil, alta a mano, sesión que cruza el cierre, fecha de año

Fecha: 2026-12-02 · Compilación: `2.0.0-playtest.18` (commits `7581a727` y `ed34395a`) · Máquina: `afterplay-playtest` (`AP-PLAYTEST`) desde `99-emparejada-v16` (`.16`, emparejada con el hub de pruebas por `127.0.0.1:8787`, con las claves reales) · Evidencia: `D:\AfterplayPlaytest\salida\2026-12-02\m1-v18-*` (capturas) y `C:\Playtest\salida\v18\*.txt` dentro de la máquina (muestreos de la pastilla y de la base cada 2 s).

Estado: **hecho**, con tres cosas sin comprobar o parciales (ver «Veredictos»). Defectos nuevos: `V18-1` a `V18-3` (todos G4).

## Máquina e instalación

- Punto de control `100-antes-de-playtest18` creado a las 12:09 con la app cerrada (matada con el ayudante; sin sesión abierta). No se borró ningún punto.
- Instalador `D:\AfterplayPlaytest\builds\2.0.0-playtest.18\Afterplay-2.0.0-playtest.18-setup.exe` (159 363 307 B, SHA-256 `F4879EE5…00A7`, igual dentro y fuera) copiado a `C:\Playtest\`. Nunca se ejecutó en el anfitrión. `/S`, código 0 en 92 s. Settings › About: **Afterplay 2.0.0-playtest.18**.
- Cuentas vivas antes → después de instalar y arrancar (`Start-PlaytestApp`, puerto 9222): 32 juegos, 278 sesiones, 8 del Plan, 0 abiertas → **iguales**; filas totales (con borradas) 42 / 308 / 21 → iguales; 0 filas sucias.
- **Primer sync tras la actualización del hub**: al arrancar, `lastPushAt`/`lastPullAt` a los pocos segundos, sin error, `hubId` el mismo, `pullCursor` 1150 → 1151 (una fila bajada del hub, sin pérdida ni duplicados). Settings › Sync: «Up to date · Paired with 127.0.0.1:8787 · last sync just now». Hub por la web: 278 sesiones, 24 juegos de biblioteca + 8 del Plan = 32, igual que el PC.
- Nota del montaje: la ventana de Edge de la web móvil que ya estaba abierta de antes seguía con el paquete viejo (`index-DcURhQK7.js`); hasta recargar no se ve la web nueva (`index-B2-Lvadc.js`). No hay service worker. Es lo normal en una pestaña abierta, pero explica un primer pase con formatos viejos.

## `SYN-H5` · el sync se queda sin reintentar tras un corte con ediciones: **arreglado**

El corte se hace borrando el reenvío de puerto (`netsh interface portproxy delete`), nunca parando el hub. Ojo: **borrar el reenvío no corta una conexión ya abierta**: en un primer intento (no válido) las ediciones se subieron por la conexión viva y no hubo corte hasta ~30 s después; por eso las ediciones se hacen ≥ 25 s después de quitarlo. Horas en UTC (las del muestreador).

| Pasada                       | Corte                              | Ediciones                                                                                           | Pastilla y Ajustes durante el corte                                                                                                                                               | Recuperación (sin tocar nada)                                                                                                                                                                                                           |
| ---------------------------- | ---------------------------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1                            | 11:15:40 → 11:16:20 (≈ 40 s)       | nota (11:15:48) y fijar en el Plan (11:16:04); el cambio de estado falló por un fallo mío del guion | «Offline»; «Can't reach the hub. Afterplay will keep trying. 2 changes on this PC not sent yet. Next try in under a minute.»                                                      | Subió y bajó a las 11:16:27, **7 s** después de devolver el reenvío (11:16:20); «Synced», 0 sucias                                                                                                                                      |
| 2                            | 11:17:02 → 11:19:36 (≈ 2 min 34 s) | nota (11:17:22), estado (11:17:50), fijar (11:18:18)                                                | «Syncing» (11:17:24) → «Offline» (11:17:28); tarjeta con «3 changes … not sent yet. Next try in under a minute.» y, a partir de 11:18:42, «Next try in about 2 min»               | Reintento programado a las 11:20:01 (80 s tras el fallo de las 11:18:41): **25 s** después de devolver el reenvío; «Synced», 0 sucias                                                                                                   |
| 3 (con la ventana al frente) | 11:23:39 → 11:29:46 (≈ 6 min)      | nota, estado y fijar a las 11:24:12–18, ventana minimizada a las 11:24:19                           | Intentos fallidos a las 11:24:19, :29, :49, 11:25:29, 11:26:49 y 11:29:29: espera **5, 10, 20, 40, 80 y 160 s** (se dobla, como dice el código); 3 cambios sin subir todo el rato | Reenvío devuelto a las 11:29:46, ventana restaurada y al frente a las 11:29:49: **subió a las 11:29:48,3** (≈ 2 s tras el reenvío, 19 s tras el último intento fallido; el siguiente programado era a las 11:32:09). «Synced», 0 sucias |
| 4 (sin ediciones)            | 11:30:05 → 11:31:20 (≈ 75 s)       | ninguna                                                                                             | «Offline» a las 11:30:48; «Next try in under a minute»                                                                                                                            | Reintento programado a las 11:31:23,5: 3,5 s tras devolver el reenvío; «Synced»                                                                                                                                                         |

- La espera máxima observada fue de 160 s; **el techo de 5 min no se llegó a tocar** (habría hecho falta un corte de ≥ 10 min).
- Una pasada intermedia (reenvío devuelto a los 9 s del último fallo y ventana al frente a los 8 s) no se adelantó: el código no empuja si el último intento empezó hace menos de 15 s (`nudgeMinGapMs`); a las 11:22:36 subió por su turno. Es lo diseñado, no un fallo; la pasada 3 lo confirma con 19 s.
- Veredicto: **arreglado**. Cuatro de cuatro pasadas con recuperación sola (antes: 2 de 2 atascadas). «Mirar la ventana» adelanta el intento cuando han pasado ≥ 15 s.

## `SYN-H2` · «Synced» con cambios pendientes: **arreglado** (TV: parcial)

- Ráfaga de 20 cambios de valoración (uno cada ~0,12 s, en una sola fila): la pastilla pasa a «Syncing» a los 0,3 s del primer cambio y se queda así hasta ~3,4 s después del último (la subida sale 2 s tras el último cambio); entonces «Synced». Antes: «Synced» en 32 de 32 muestras.
- Con la ráfaga a medias, el desplegable de la pastilla dice **«Changes to send · 1 change on this PC not sent yet. Last synced just now · Hub 127.0.0.1:8787 · Sync now · Open sync settings»**. Cuenta filas, no cambios: 20 pulsaciones sobre una sola valoración son «1 change». En el corte, tres filas distintas dieron «3 changes».
- «Everything on this PC has been sent.» solo con 0 pendientes (visto «Synced» + 0 sucias al final de cada pasada).
- TV (Big Picture): la pastilla («Synced» y la hora) está arriba a la derecha y dice «Synced» en reposo. **No se vio «Syncing» ni la cuenta en TV** porque en TV no hay ediciones que provocar: parcial.
- Evidencia: `m1-v18-h2\pill-pending.png`.

## `SYN-H7` y `SYN-H6` · bloqueo por intentos y dirección que no es un hub: **no comprobado** (pendiente: necesita un dispositivo sin emparejar)

Con la máquina emparejada, Settings › Sync solo ofrece «Unpair» y «Sync now»; el formulario de emparejado no está. No se desempareja esta máquina. Lo harán la máquina 2 u otro estado sin emparejar.

## Web móvil (hub puesto al día, web recargada)

- **`SYN-H1`: arreglado.** Sessions en la web: página 1 «Today 3h 7m»; página 2, que arranca con sesiones de las 05:56, enseña **«Today 3h 7m»** (las sesiones de hoy que caen en la página 2) y debajo «Yesterday 13h 45m»; antes «2h 39m» y «0h 36m». El total de hoy coincide con el del escritorio (Sessions › diciembre › «Wed 2 · 3h 7m»). Los días se cortan a las 06:00: las 05:56 son «Yesterday». Primera pasada, con menos de 20 sesiones hoy: «Today 2h 59m» en ambos sitios (DB: 10 718 s). Ver `V18-1` para ayer.
- **`SYN-H3`: arreglado.** Cada fila lleva «10:58 to 11:05 · Phone» o «10:40 to 10:41 · AP-PLAYTEST».
- **`SYN-H8`: arreglado.** Con la red del navegador cortada, Plan (pantalla no cargada) dice «You're offline» y «No connection · Afterplay on the web needs a connection to read and write your library. It loads by itself when you are back.» con «Try again»; al volver la red cargó sola en **1,8 s**. Evidencia: `m1-v18-web\web-offline.png`.
- **Formatos**: duraciones «7m», «2h 2m», «under 1m», «26h 47m» (ya no «0h 7m»); fechas «7 Dec 2018», «2 Dec 2026 · 12:41»; «Today/Yesterday» por día de juego. Home de la web: «26h 47m» igual que el escritorio.
- **Sesión que cruza el cierre, vista desde la web**: mientras la sesión seguía abierta tras reabrir, la web decía «Session running» con el cronómetro; ver el apartado de abajo para lo que pasa con Afterplay cerrada.

## Juegos añadidos a mano (`SCK-H1`, rama con claves)

| Camino                                                                        | Resultado                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| ----------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Library: «Add game» › «I have it» › título inexistente («Zorzal Manual Uno»)  | «Nothing found in IGDB or on Steam. Try another title, or add it by hand.» y botón «Add it by hand» → título → formulario («Added by hand: no cover and no catalog details.») con ejecutable. Añadido: `igdbId` nulo, instalación con su ruta. En su ficha: «Added without the catalog: no cover or catalog details yet. Find it in the catalog to fill them in; your sessions, hours and everything you wrote stay.» + «Find it in the catalog» |
| «Play» sobre él                                                               | Sesión `play` de 34 s, `closedBy=owner`, `syncDirty` 0                                                                                                                                                                                                                                                                                                                                                                                           |
| Plan: «I want to play it» › título inexistente («Zorzal Manual Dos») › a mano | Entra en el Plan, ficha del Plan con el mismo aviso. Fijar en «Up next» y «Remove from Plan» + «Undo» funcionan sobre él                                                                                                                                                                                                                                                                                                                         |
| Escaneo de carpeta (`C:\EscaneoV18`, dos subcarpetas sin coincidencia)        | «0 games to add · 2 to match by hand»; cada fila dice «No match found — search the catalog yourself», al abrirla «Nothing found — try fewer words.» y «Add it by hand»; el formulario trae ya el ejecutable y la carpeta. Añadido «Quimera Escaneo». «Zorzal Cuatro» se dejó sin añadir                                                                                                                                                          |
| «Find it in the catalog» sobre «Zorzal Manual Uno» con «Outer Wilds»          | Pasa a «Outer Wilds» (igdb 11737, portada, datos, logros 1/31, tiempos HLTB) y **conserva la sesión (1 antes, 1 después) y la instalación**; aviso «Outer Wilds is linked to the catalog.»                                                                                                                                                                                                                                                       |

Dónde se ve el juego a mano: Library (casilla con las iniciales «QE» sobre un fondo rayado), Plan (icono de mando en la casilla), Sessions (icono en la fila), Stats › Journey («Started Quimera Escaneo»), TV (Home y Library con «QE»), web (Home, Plan y ficha con el icono de mando). **Home**: la portada grande del juego a mano es un rectángulo oscuro vacío, sin iniciales ni icono: `V18-2`. Sin cajas rotas en el resto. Capturas: `m1-v18-hand\*`, `m1-v18-tv\*`, `m1-v18-web\*`.

La ruta **sin claves** no se probó (esta máquina tiene claves): queda para otra máquina en estado sin claves.

Juegos añadidos en esta pasada: 3 en el estado final (Zorzal Manual Uno → ahora «Outer Wilds», Zorzal Manual Dos, Quimera Escaneo). La carpeta `C:\EscaneoV18` quedó como carpeta vigilada en Settings › Library.

## Sesión que cruza el cierre de Afterplay (`7581a727`)

Juego: «Quimera Escaneo» (juego falso, su registro `Quimera.log`). Aviso al salir con la sesión en marcha (bandeja › Quit), texto exacto, encima de todo y con foco en la ventana de aviso:

> **Quimera Escaneo is still being timed.** — If the game is still running when you start Afterplay again within 12 hours, its session carries on and the time in between counts, except while the PC sleeps. Otherwise the session ends at the moment you quit. — [Keep Afterplay open] [Quit]

| Caso                                                                                                                                                                                     | Visto                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Cruza el cierre**: Play a las 11:41:10, Quit a las 11:42:30 (la sesión se cierra en base a los 79 s, `closedBy=owner`), juego abierto; Afterplay cerrada 62 s; arranque a las 11:43:32 | **La misma sesión** (mismo `id`) vuelve a estar abierta (`endedAt` y `closedBy` nulos) y sigue contando (Home: «Playing now: 00:03:07 this session»). Cerrado el juego (WM_CLOSE) a las 11:44:38,6: sesión de **213 s** (11:41:10 → 11:44:43). Registro del juego: 11:41:10,03 → 11:44:38,59 = 208,6 s. Diferencia 4,4 s, dentro de la tolerancia. La web decía «Session running» tras reabrir |
| Quit, cerrar el juego, abrir Afterplay                                                                                                                                                   | Sesión acabada a la hora de salir (45 s, `closedBy=owner`); no se abre otra                                                                                                                                                                                                                                                                                                                    |
| Quit, cerrar el juego, abrirlo otra vez, abrir Afterplay                                                                                                                                 | La vieja termina en el Quit (38 s); la nueva (watcher) empieza a las 11:47:41, la hora del **nuevo** arranque del juego (Afterplay arrancó a las 11:47:54)                                                                                                                                                                                                                                     |
| «Stop timing» (sesión de 56 s, `closedBy=user`), Quit (sin aviso, ya no hay nada cronometrado), abrir con el juego aún abierto                                                           | La sesión parada no se reabre; **sí empieza otra sesión inmediatamente** (11:49:15, el arranque de Afterplay), por la regla normal de «juego en marcha ⇒ sesión»                                                                                                                                                                                                                               |
| Matar el proceso de Afterplay (crash) con el juego abierto y volver a abrir                                                                                                              | La sesión sigue abierta con el mismo `id` y sigue contando; cerrado el juego: 102 s, `closedBy=owner`                                                                                                                                                                                                                                                                                          |

- **Desde la web mientras Afterplay estaba cerrada**: la sesión se había cerrado y subido en el Quit (con su `endedAt`); no se miró la web durante esos 62 s (solo el Plan). Tras reabrir, la web volvió a ver la sesión «Session running». No comprobado: lo que dice la web exactamente durante el cierre.
- El aviso de salida salió siempre encima y legible; no se pudo comprobar con foco de teclado (todos los clics fueron con el ratón).

## Fecha de año (`7581a727`): **arreglado**

«Celeste Classic» (Beaten, sin sesiones). Edit › Finished: se puso un día de julio («15 Jul 2026») y se pasó a «Year», con «Started» el 10 Mar 2025:

- Base: `completed` con `occurredAt` 1 767 222 000 000 = 2025-12-31 23:00 UTC = **1 de enero de 2026 00:00 (Madrid)**, `datePrecision = year`. El día de julio se guardó antes como 2026-07-14 22:00 UTC, `day`.
- Stats › Journey: «Sometime in 2026 · Dated by the year only, so it sits under no month. · Celeste Classic Finished», no bajo ningún mes. La ficha dice «Beaten in 2026», «Finished 2026, after 1 year» y la tarjeta «Finished · 2026».
- Nota: con «Started» el 10 Mar 2026 (mismo año), el «año» se guarda el día del inicio (no el 1 de enero) porque no puede ser anterior al inicio; con «Started» borrado se guardó la hora del evento «started». Coherente con una restricción de orden; apuntado por si no es intencionado.
- Home y la balda de acabados no se miraron expresamente para este juego.

## Restos

| Id                                                    | Veredicto     | Visto                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| ----------------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `V16-1` (vecino «Not started» de un Beaten sin horas) | no comprobado | En esta biblioteca no se llegó a mostrar «Celeste Classic» (Beaten sin horas) como vecino de otra ficha; Inscryption no está Beaten aquí. Queda                                                                                                                                                                                                                                                                                                                                                                           |
| `V16-2` (cifras tras borrar una sesión retenida)      | arreglado     | Lantern › Sessions › «Delete session»: la pestaña pasa de «Sessions 125» a «Sessions 124» al instante, con el aviso «Undo»; «Undo» la devuelve a 125. El diálogo dice «You can undo it for 10 seconds; after that it can't be undone.»                                                                                                                                                                                                                                                                                    |
| `V16-3` («4 wk» cortado en la pila)                   | arreglado     | Con 5 fijados la regla de la pila lee «now · 20 h · 40 h · 60 h · 80 h» enteras y las losas son tarjetas con portada, no una raya. No se pudo reproducir la etiqueta «4 wk» concreta. Evidencia `m1-v18-leftovers\pile-zoom.png`                                                                                                                                                                                                                                                                                          |
| `V16-4` («Remove from Plan» con «Undo»)               | arreglado     | «Zorzal Manual Dos» (fijado): diálogo «…leaves your Plan, with the note you wrote when you planned it… You can undo it for 10 seconds.»; aviso «Zorzal Manual Dos is off your Plan.» con «Undo»; «Undo» devuelve la **misma entrada** (`id`, `pinnedAt` y `plannedAt` intactos). No se probó con la nota de la entrada (la de este juego estaba vacía); con una nota del juego el botón «Remove from Plan» ya no se ofrece (solo «Delete game»). Antes de pulsarlo, la base seguía con la entrada viva (borrado retenido) |
| Diálogo de arranque con ventana propietaria           | parcial       | Con la base apartada y la copia más reciente, el aviso «Afterplay couldn't find your library.» sale **a la vista y encima del escritorio** (arrancado desde el ayudante). Pero **sin foco de teclado**: Esc e Intro no hicieron nada; hubo que pulsar «Quit» con el ratón. Es lo de `V15-3` (visible, no enfocado). Se devolvió la base original: 2 027 520 B, el mismo fichero                                                                                                                                           |

## Veredictos

| Id                                                              | Antes        | Ahora                                                                |
| --------------------------------------------------------------- | ------------ | -------------------------------------------------------------------- |
| Sync tras la actualización del hub                              | —            | **bien** (cuentas iguales, nada perdido ni duplicado)                |
| `SYN-H5`                                                        | abierto (G2) | **arreglado** (4/4 con recuperación sola)                            |
| `SYN-H2`                                                        | abierto      | **arreglado** (TV: parcial)                                          |
| `SYN-H1`                                                        | abierto      | **arreglado** (`V18-1` aparte)                                       |
| `SYN-H3`                                                        | abierto      | **arreglado**                                                        |
| `SYN-H8`                                                        | abierto      | **arreglado**                                                        |
| `SYN-H7`, `SYN-H6`                                              | abierto      | **no comprobado** (pendiente: necesita un dispositivo sin emparejar) |
| Alta a mano con claves, Plan, escaneo, «Find it in the catalog» | `SCK-H1`     | **arreglado** (ruta sin claves: pendiente)                           |
| Sesión que cruza el cierre y sus casos negativos                | —            | **arreglado / confirmado** (5 de 5)                                  |
| Fecha de año                                                    | —            | **arreglado**                                                        |
| `V16-2`, `V16-3`, `V16-4`                                       | abiertos     | **arreglados**                                                       |
| `V16-1`                                                         | abierto      | **no comprobado**                                                    |
| Aviso de arranque con ventana propietaria                       | `V15-3`      | **parcial** (encima, sin foco)                                       |

## Encontrado al comprobar

### V18-1 · La web suma el día sin las horas anotadas a mano y no cuadra con el escritorio

- Tipo y gravedad: Roce · G4
- Pasos: Web › Sessions › página 2 (el día «Yesterday») frente al escritorio › Sessions › diciembre › «Tue 1».
- Esperado: el mismo total de ese día.
- Ocurre: web «Yesterday 13h 45m» (coincide con la suma de sesiones de la base, 49 477 s); escritorio «Tue 1 · 18h 14m». La diferencia son las horas anotadas a mano (TV: «December so far 21h 21m · incl. 4h 30m logged by hand»). Hoy sí coincide (sin horas a mano).
- Evidencia: `m1-v18-web\web-s2.png`; Home de TV `m1-v18-tv\tv-home.png`.
- Estado: abierto

### V18-2 · Home enseña un rectángulo oscuro vacío como portada de un juego a mano

- Tipo y gravedad: Roce · G4
- Pasos: añadir un juego a mano (sin portada) y tenerlo delante en Home.
- Esperado: el mismo marcador que en otros sitios (iniciales «QE» en Library y TV, icono de mando en Plan, web y Sessions).
- Ocurre: la portada grande de Home es un rectángulo oscuro de ~200 × 290 px sin nada dentro.
- Evidencia: `m1-v18-hand\quitB.png`, `scan2.png`.
- Estado: abierto

### V18-3 · «Sessions 1 · over 1 day» para una sola sesión

- Tipo y gravedad: Roce · G4
- Pasos: ficha de «Outer Wilds» (recién enlazado, 1 sesión de 34 s): cabecera de la pestaña «Sessions».
- Ocurre: «1 · Sessions · over 1 day» y la banda «1 day, under 1m»; una sesión de menos de un minuto no dura un día. El mismo texto aparece en «Quimera Escaneo».
- Evidencia: `m1-v18-hand\find4.png`.
- Estado: abierto

## Dónde se paró y cómo queda todo

- Hecho todo el encargo salvo: `SYN-H7`/`SYN-H6` (pendientes), la ruta sin claves del alta a mano, `V16-1`, la pastilla en TV con cambios pendientes y la vista de la web con Afterplay cerrada.
- **Estado final**: `2.0.0-playtest.18` instalada y en marcha en Home con `--remote-debugging-port=9222`; **emparejada** y al día (Settings › Sync «Up to date»); reenvío de puerto en su sitio; ningún juego en marcha ni sesión abierta; reloj sin tocar; base original puesta en su sitio tras el caso del diálogo de arranque. Cuentas vivas: 35 juegos, 284 sesiones, 9 del Plan, 0 abiertas (antes 32 / 278 / 8). La web (Edge en modo aplicación, puerto 9223) sigue abierta dentro de la máquina.
- Cambios de datos que quedan: Lantern en «On Hold» (el guion alternó su estado) y con texto añadido a su nota («h5-run…»); «Hades» fijado en «Up next» junto a «Coffee Talk» y «Zorzal Manual Dos»; «Celeste Classic» con inicio 10 Mar 2025 y final «2026» (año); «Outer Wilds», «Quimera Escaneo» y «Zorzal Manual Dos» nuevos; carpeta vigilada `C:\EscaneoV18`; `C:\Juegos\Zorzal ManualUno`, `Zorzal ManualDos` y `C:\EscaneoV18\*` con ejecutables falsos.
- No se tocaron claves, `credentials.json` ni `config.json`, ni se leyó la consola del proceso principal. No se usaron `afterplay-playtest-2` ni `afterplay-dev` salvo el hub de pruebas por el reenvío. Ningún código de emparejado usado.
