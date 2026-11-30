[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §20. Sessions (`SES`)

### §20.1 Análisis

Sessions es el historial de partidas. La pantalla vive en `/sessions` (`src/renderer/src/screens/Sessions.tsx`, VERIFICADO). Su concepto es «tu edificio de noche»:

- un **piso por día**, que va de las 06:00 a las 06:00 del día siguiente;
- una **ventana por hora**;
- cada **luz** es una sesión medida, del color de su juego.

Los tres últimos meses se ven «de cerca», piso a piso. Los anteriores se ven «de lejos» en un lienzo de 6 px por piso y se acercan de uno en uno.

A la derecha del edificio está el **Diary**, la lista de sesiones por días. Luego viene el carril **«Your numbers»**. Encima del edificio, el marcador **«This period»**.

**Cómo se llega** (VERIFICADO salvo donde se indica):
- la pestaña «Sessions» de la barra superior (`src/renderer/src/components/shell/TopBar.tsx`), con una cifra ámbar si hay sesiones de emulador pendientes;
- Ctrl K → «Sessions» (palabras clave `history`, `diary`, `played`, `building`; `src/renderer/src/lib/paletteCommands.ts`);
- el aviso de Home «Assign in Sessions»;
- los enlaces de Stats (`?device=`, `?day=`);
- la ficha de un juego (`/sessions?game=<id>`).

**Qué NO se puede hacer en la 2.0** (VERIFICADO: `src/main/ipc/sessions.ts`, comentario «fuera sessions:add»):
- añadir una sesión a mano;
- editar la duración, la hora o la fecha de una sesión.

Sobre una sesión solo se puede escribir o borrar su nota, borrarla entera, o asignarla si es una pendiente de emulador (eso es §17). Las horas jugadas fuera de la app se apuntan en la página del juego, en «Edit», con el campo «Hours played · outside the app» (`src/renderer/src/components/library/add-game/HoursPlayedField.tsx`). Quedan «written down by hand», sin ventanas. Lo dice el propio estado vacío de Sessions.

#### Reglas que usan los casos

| Regla | Valor | Fichero | Grado |
|---|---|---|---|
| Piso de una sesión | El día en que EMPIEZA; si empieza antes de las 06:00, el del día anterior | `components/sessions/tower/towerTime.ts` | VERIFICADO |
| Luz que pasa de las 06:00 | Se recorta en el borde del piso; el total cuenta entero | `towerTime.ts` (`clamp` a 1) | VERIFICADO |
| Periodos Week / Month / Year | Medianoche de calendario; la semana empieza en lunes | `components/sessions/journalFilters.ts` | VERIFICADO |
| Arranque corto (se pliega en el Diary) | < 120 s, sin nota, sin logro y no en vivo | `tower/towerModel.ts` | VERIFICADO |
| Sentada real para media y mediana | ≥ 300 s | `towerModel.ts` | VERIFICADO |
| Piso de apertura | El último con una sesión ≥ 3600 s (o en vivo); si no hay, el último con algo | `towerModel.ts` | VERIFICADO |
| Tramos del Diary | ≥ 60 sesiones, siempre días de calendario enteros | `tower/Diary.tsx`, `src/main/db/v2/queries/stats/sessionsJournal.ts` | VERIFICADO |
| «Most played» visible | 9 juegos a ≥ 1700 px; 5 en banda | `tower/NumbersRail.tsx` | VERIFICADO |
| Selector de juego | Solo juegos con sesiones, orden por última partida, máximo 60 | `components/sessions/JournalFilterBar.tsx` | VERIFICADO |
| Nota vacía o solo espacios | Se guarda como null: borra la nota | `src/main/db/v2/queries/sessions/edit.ts` | VERIFICADO |
| Borrar una sesión abierta | Prohibido (botón deshabilitado y el main lo rechaza) | `edit.ts`, `tower/DiaryRow.tsx` | VERIFICADO |
| Borrar | Lápida (`sessions.syncDeleted`), no borrado físico | `src/main/db/v2/schema.ts` | VERIFICADO |
| Bloquear o suspender el PC | Cierra la sesión YA; al volver se abre otra | `src/main/watcher/watcher.ts` | VERIFICADO |

#### Tiempos

| Qué | Valor | Fichero |
|---|---|---|
| «Ahora» de la pantalla | Cada 30 s, **solo si hay alguna sesión viva**; si no, queda fijo desde que se montó la pantalla | `Sessions.tsx` |
| Contador de una fila viva | Cada 1 s; se pausa con la ventana oculta | `hooks/useLiveTimer.ts` |
| Tooltip de una luz | 120 ms de retraso | `tower/TowerParts.tsx` |
| Toast de sesión cerrada | 15 s; se pausa con el ratón encima o el foco dentro; tras guardar la nota se cierra a los 900 ms | `hooks/useSessionClosedToast.tsx` |
| Luz viva que «respira» | 1,4 s; baliza del tejado 2,4 s; las dos solo con movimiento permitido | `TowerParts.tsx` |
| «No signal» de otro PC | Más de 3 min sin latido | `src/shared/liveSession.ts` |
| Haz de la tarjeta del mes | Cada 9 s | `components/sessions/MonthStoryCard.tsx` |

#### Datos y dependencias

- **Persistencia**: los filtros viven en la URL (`?game=&device=&period=&day=`) y se escriben con `replace`: no crean historial y no sobreviven a un reinicio. El formato de hora (`24h` de serie) afecta a todas las horas de la pantalla. Los colores de las luces se guardan en el almacenamiento local de la ventana (`afterplay:game-lights:v1`).
- **Red**: la pantalla funciona sin red (todo es SQLite local).
- **Servicios**:
  - los logros (puntos dorados, insignias) necesitan Steam o RetroAchievements;
  - la tarjeta del mes necesita un resumen ya generado;
  - lo de otro PC necesita sync (§27, PA-03).

### §20.2 Riesgos

1. **Las 00:00-06:00 y los bordes de periodo.** El edificio usa la regla de las 06:00; los periodos, el Diary y su paginación usan la medianoche de calendario. Las cifras de los tres sitios pueden no cuadrar justo en esas horas.
2. **La app abierta de un día para otro sin sesión viva.** El «ahora» se congela: no sale el piso nuevo y el periodo, las rachas y el tejado se quedan en el día anterior.
3. **Sesiones que cruzan las 06:00, duran más de 24 h o se parten por un bloqueo de pantalla.** La luz se recorta, aparecen dos luces donde la persona jugó una, o se cierra en el último latido.
4. **Cambio de hora y de zona.** Todo se pinta en hora local al vuelo: una sesión cambia de piso si cambia la zona de Windows.
5. **Pendientes de emulador vistas desde Sessions.** Cuentan para «Days lit» y las rachas pero no para «Played», y desaparecen con el filtro de dispositivo.
6. **Datos escritos a mano** (precisión día, mes o año). Pueden dar un edificio falsamente vacío y la etiqueta rota «Also in : …».
7. **La nota.** Vaciarla la borra sin preguntar, Escape en el toast la pierde, y el borrador no se resincroniza si la nota cambia desde el overlay.
8. **Volumen (P2).** La fachada trae todo el historial de golpe; el Diary pagina por tramos que pueden partir un piso.

### §20.3 Casos

#### §20.3.1 Llegar, estructura y estados de la pantalla

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SES-01` | 2 | Z | `40·P1` | Pulso la pestaña «Sessions» de la barra superior. | La URL es `#/sessions`. Se ven el H1 «Sessions» y el subtítulo «Your building, one floor per day. A light is on when you were playing.» | Pantalla |
| `SES-02` | 2 | Z | `40·P1` | Ctrl K, escribo «building» y pulso Enter. | Abre `#/sessions`. | Pantalla, URL |
| `SES-03` | 2 | Z | `40·P1` | En la ficha de Lantern Hollow sigo su enlace a Sessions. | La URL lleva `?game=<id>`. Solo las luces de Lantern Hollow están encendidas y sale la línea «Only Lantern Hollow’s lights are on.» | Pantalla, URL |
| `SES-04` | 2 | Z | `30·P0` | Abro Sessions sin ninguna sesión. | Seis pisos a oscuras hasta hoy. Tejado «No lights yet». Aside «How it lights up» con sus tres párrafos (el último dice «Hours you played before Afterplay go on the game's own page, under Edit…»). La calle dice «The street is quiet. Nothing has been timed yet.» | Pantalla |
| `SES-05` | 2 | Z | `30·P0` | En el estado vacío pulso «Open your library». | Navega a `#/games`. | URL |
| `SES-06` | 3 | Z | `50·P2` | Abro Sessions en frío y capturo cada 100 ms hasta que se pinta. | Mientras carga, el tejado dice «Turning the lights on» y el Diary «Loading your diary…». **SOSPECHA:** la calle dice «The street is quiet. Nothing has been timed yet.» durante la carga; lo correcto es no afirmar que no hay nada mientras se carga. | Capturas seguidas |
| `SES-07` | 2 | Z | `50·P2` | Hago fallar la consulta de la fachada (por ejemplo, base dañada a propósito en una copia) y abro Sessions. | Sale «Something went wrong loading your sessions. Try again in a moment.» con «Try again». Se ocultan el Diary, el marcador y los números. **SOSPECHA:** los chips «Jump to» («Today») y la bandeja Pending siguen visibles; lo correcto es esconderlos con el error. `BLOQ por entorno` si no hay forma de forzar el fallo sin dobles: haría falta una base con la tabla `sessions` ilegible. | Pantalla |
| `SES-08` | 3 | Z | `50·P2` | Ventana a 1920 px de ancho. | Tres columnas: edificio, Diary y «Your numbers». El carril de números es fijo y tiene su propio scroll. | Captura |
| `SES-09` | 3 | Z | `50·P2` | Ventana a 1500 px. | Edificio y Diary arriba; los números en una banda debajo, a 4 columnas desde 1400 px. | Captura |
| `SES-10` | 3 | Z | `50·P3` | Ventana a 1200 px, con un juego de título de 150 caracteres y otro en árabe. | Las columnas del edificio se estrechan. Ningún texto informativo se corta ni se pisa (§2.5); los títulos largos bajan de línea. | Captura |

#### §20.3.2 El edificio y la regla de las 06:00

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SES-11` | 1 | M | `40·P1` | Con el reloj a las 20:00, lanzo Lantern Hollow con `exitAfter=120` y espero a que cierre. Abro Sessions. | Una luz en el piso de hoy, en la ventana de las 20. El tooltip dice «Lantern Hollow» y «20:00 to 20:02, 2m» (±5 s en los extremos). | Pantalla; registro del juego falso; copia de la base: `sessions.startedAt`, `endedAt`, `durationSec` |
| `SES-12` | 2 | M | `40·P1` | Lanzo Lantern Hollow con `exitAfter=30`. | El tooltip de su luz dice «under a minute». La luz mide al menos 3 px. | Pantalla |
| `SES-13` | 1 | M | `40·P1` + reloj a 23:09 | Lanzo Lantern Hollow. Adelanto el reloj a las 01:40 con el juego abierto y lo cierro. | Una sola luz, entera en el piso del día en que empezó (`towerTime.ts`). El piso siguiente no tiene nada de esa sesión. El Diary la pone en el día de inicio con «23:09 to 01:40». | Pantalla, copia de la base |
| `SES-14` | 1 | M | `40·P1` + reloj a 04:00 | Lanzo un juego y lo cierro a las 05:30 (viaje de reloj con el juego abierto). | La luz está en el piso del día ANTERIOR, en la zona de madrugada. El total de ese piso suma 1h 30m. | Pantalla |
| `SES-15` | 1 | M | `40·P1` + reloj a 05:59 | Lanzo un juego y lo cierro a las 06:01. | La sesión pertenece al piso del día anterior. **SOSPECHA:** la luz se corta en el borde (solo se ve hasta las 06:00) aunque el total del piso diga 2m; lo correcto es que se vea entera o que siga en el piso siguiente. | Pantalla |
| `SES-16` | 1 | M | `40·P1` + reloj a 06:00:05 | Lanzo un juego y lo cierro 2 min después. | La luz está en el piso de HOY, no en el de ayer. | Pantalla |
| `SES-17` | 1 | Z | `50·P3` | Busco la sesión de P3 de 04:00 a 09:00. | **SOSPECHA:** solo se pintan 2 h de luz (04:00-06:00) en el piso de la víspera y nada en el siguiente, aunque el total del piso diga 5h; lo correcto es que se vean las 5 h. | Pantalla, copia de la base |
| `SES-18` | 1 | Z | `50·P3` | Busco la sesión de 40 h. | El total del piso suma 40h. **SOSPECHA:** la luz se recorta a un solo piso; lo correcto es que la luz no mienta sobre cuánto duró (que siga o lo indique). | Pantalla |
| `SES-19` | 2 | Z | `50·P3` | Busco la sesión de 0 s y la de 1 s. | Las dos existen en el Diary. En el edificio cada una tiene una luz de al menos 3 px y el tooltip dice «under a minute». | Pantalla |
| `SES-20` | 2 | Z | `40·P1` | Pulso un piso con luces. | La URL gana `day=YYYY-MM-DD`. El piso queda marcado (`data-selected`) y el Diary baja hasta ese día, con borde ámbar (`data-picked`). | Pantalla, URL |
| `SES-21` | 3 | Z | `40·P1` | Pulso una luz. | Elige su piso igual que en SES-20. | Pantalla, URL |
| `SES-22` | 2 | Z | `50·P2` | Pongo el foco en un piso y pulso ↓ varias veces, pasando de un mes a otro. | Cada pulsación mueve el foco un piso, lo elige y cambia `day=` en la URL. Cruza la cornisa del mes sin perder el foco. | Pantalla, URL |
| `SES-23` | 2 | Z | `40·P1` | Con el foco en un piso con dos luces, pulso → dos veces, luego ← dos veces. | → entra en la primera luz y luego en la segunda, con su tooltip visible por teclado. ← desde la primera vuelve al piso. | Pantalla |
| `SES-24` | 3 | Z | `40·P1` | Con el foco en una luz, pulso Esc. Repito con ↑. Luego Enter sobre una luz. | Esc y ↑ devuelven el foco a su piso. Enter elige el piso. | Pantalla |
| `SES-25` | 2 | Z | `50·P2` | Pulso un mes lejano («Look closer at <Month>»). Después, otro mes lejano. | El primero se acerca y muestra sus pisos. Al acercar el segundo, el primero vuelve a «de lejos»: solo hay uno acercado a la vez. | Pantalla |
| `SES-26` | 2 | Z | `50·P2` | Abro `#/sessions?day=` con un día de hace dos años. | Ese mes se acerca solo y la página baja hasta su piso, que queda elegido. | Pantalla |
| `SES-27` | 3 | Z | `50·P2` | Miro la cornisa de un mes del año en curso, la de un mes del año pasado y la de un mes sin luces. | «November» con «<dur> across N days»; «November 2025» con su año; «No lights» en el mes vacío. | Pantalla |
| `SES-28` | 3 | Z | `50·P2` | Miro el tejado en All time, en Week, en Month y en Year. | «All time» con «since <d Month yyyy>»; «This week» con «<d> to <d> <Month>»; «<Month> <yyyy>» con «1 to 30 <Month>»; «<yyyy>» con su rango (`tower/towerSays.ts`). | Pantalla |
| `SES-29` | 3 | Z | `50·P2` | Filtro por un juego y miro el tejado. | El tejado lleva el título del juego y debajo «<Periodo>, <tramo>»; en All time, solo el tramo. | Pantalla |
| `SES-30` | 2 | Z | `50·P2` | Paso el ratón por la luz de una sesión con dos logros. | Hay dos puntos dorados en sus minutos. El tooltip acaba en «. 2 achievements». | Pantalla |
| `SES-31` | 2 | Z | `40·P1` | Escribo una nota en una sesión y miro su luz. | La luz lleva una banderita blanca arriba a la izquierda. El tooltip acaba en «. With a note». | Pantalla |
| `SES-32` | 2 | Z | `50·P3` | Busco el juego con horas escritas a mano con precisión de día. | En su piso hay una marca rayada (`data-hand`) con el tooltip «<dur> written down by hand, <título>». Cuenta en el total del piso. | Pantalla |
| `SES-33` | 2 | Z | `50·P3` | Busco las horas a mano con precisión de mes (marzo). | Al pie de marzo: «Also in March: <h> written down by hand, in one game.», o «in N games» si son varios. | Pantalla |
| `SES-34` | 2 | Z | `30·P0` | Añado un juego con un playthrough a mano solo con año, el año en curso, y «Hours played · outside the app» = 9. Lo pongo también en otro mes con alguna sesión medida. Abro Sessions. | **SOSPECHA:** la nota sale «Also in : 9h written down by hand…», con el hueco vacío (`Sessions.tsx`, el recorte de `endsWith`); lo correcto es «Also in 2026: 9h…». | Pantalla |
| `SES-35` | 1 | Z | `30·P0` | Sin ninguna sesión medida, añado dos juegos con horas a mano de precisión mes y año. Abro Sessions. | **SOSPECHA:** el edificio sale vacío («No lights yet»), no hay Diary y las notas al pie se pierden (`towerModel.ts` exige al menos una sesión con día); lo correcto es enseñar esas horas escritas a mano en algún sitio de la pantalla. | Pantalla |
| `SES-36` | 3 | Z | `50·P3` | Llego al final del edificio (la calle). | «<d Month yyyy>: the first timed session.». Si lo escrito a mano antes suma ≥ 1h: «Before it, <h> across N games were written down by hand.»; si no, «Nothing was written down by hand before it.» | Pantalla |
| `SES-37` | 2 | Z | `50·P3` | Busco el día en que se acabó un juego con fecha de precisión día, y el de uno acabado con precisión de mes. | El primero tiene el cartel «Finished <título>» sobre su piso. El de mes no tiene cartel. | Pantalla |
| `SES-38` | 3 | Z | `50·P2` | Miro un lunes y un sábado. | El forjado del lunes es más grueso. La etiqueta del sábado es azulada. | Captura |
| `SES-39` | 2 | Z | `50·P2` | Con un resumen del mes pasado ya generado en la base, miro ese mes (sin filtro de dispositivo) y pulso la tarjeta. | Sale «Your <Month> story is ready», con el titular y «Read it in your Journey →». Al pulsar navega a `#/stats?view=journey&month=YYYY-MM`. `BLOQ` si la base no trae ningún resumen (generarlo gasta, §2.2). | Pantalla, URL |
| `SES-40` | 3 | Z | `50·P2` | Lo mismo con un dispositivo elegido en el filtro. | La tarjeta del mes no aparece. | Pantalla |

#### §20.3.3 Filtros, URL y «Jump to»

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SES-41` | 1 | Z | `50·P3` | Elijo «Week» en el control «Period». | La URL lleva `period=week`. Los pisos de fuera de lunes a domingo se atenúan. El marcador «Played» = suma de `durationSec` de las sesiones cuyo piso cae en esa semana (valor de §6.4). | Pantalla, copia de la base |
| `SES-42` | 1 | Z | `50·P3` | Elijo «Month» y luego «Year». | El marcador cambia a la suma del mes natural y luego del año natural (valores de §6.4). Las cifras cuentan desde la anterior (Ticker). | Pantalla, copia de la base |
| `SES-43` | 2 | Z | `50·P2` | Elijo «All time». | `period` desaparece de la URL. El marcador da el total histórico. | URL, pantalla |
| `SES-44` | 2 | Z | `50·P2` | Abro el chip «All games». | Se abre el selector con el campo «Find a game» enfocado y la fila «All games» arriba. Lista como mucho 60 juegos, solo con sesiones, ordenados por la última partida. Cada fila lleva su número de sesiones (tooltip «N sessions»). | Pantalla |
| `SES-45` | 2 | Z | `50·P2` | En «Find a game» escribo tres letras y pulso Enter. | Se elige el primer resultado. La URL lleva `game=`. | Pantalla, URL |
| `SES-46` | 3 | Z | `50·P2` | En «Find a game» escribo «zzzz». | «No played game matches.» | Pantalla |
| `SES-47` | 3 | Z | `40·P1` | Busco en el selector un juego con 0 sesiones de la biblioteca. | No aparece. | Pantalla |
| `SES-48` | 2 | Z | `50·P2` | Con un juego elegido, pulso «Show every game». | `game` sale de la URL y se encienden todas las luces. | Pantalla, URL |
| `SES-49` | 2 | Z | `50·P2` | Con un juego elegido, miro las demás luces y el marcador. | Las luces de los otros juegos quedan apagadas (al 10 %). El marcador no tiene «Games» y «Longest sitting» no lleva el juego debajo. | Pantalla |
| `SES-50` | 2 | Z | `40·P1` | Con un solo dispositivo, miro la barra de filtros. | No hay selector de dispositivo. Las filas del Diary no llevan etiqueta de dispositivo. | Pantalla |
| `SES-51` | 2 | Z | `50·P2` con dos dispositivos en la base | Abro el chip de dispositivo y elijo el otro PC. | Opciones «All devices» y «<nombre> (this PC)». La URL gana `device=`. El edificio solo enseña las sesiones de ese PC. `BLOQ` si la base generada solo tiene un dispositivo. | Pantalla, URL |
| `SES-52` | 2 | Z | `50·P2` | Abro `#/sessions?device=` con un id que no existe. | **SOSPECHA:** el chip dice «All devices» pero el edificio sale vacío y filtrado; lo correcto es ignorar el id desconocido o decir que ese dispositivo no existe. | Pantalla |
| `SES-53` | 2 | Z | `40·P1` | Filtro por un juego, lo borro desde su ficha y vuelvo atrás a Sessions con esa URL. | **SOSPECHA:** el chip dice «All games» y la línea «Only A game's lights are on.»; lo correcto es quitar el filtro o avisar de que el juego ya no existe. | Pantalla |
| `SES-54` | 3 | Z | `40·P1` | Cambio el periodo dos veces y elijo un juego. Pulso Atrás del ratón o Alt+←. | Los filtros no crean historial (`replace`): Atrás sale de Sessions en vez de deshacer el último filtro. Se apunta como roce si confunde. | URL |
| `SES-55` | 2 | Z | `50·P2` | Pulso «All time» y, sin esperar, elijo un juego en el selector. | La URL lleva los dos: `game=` y sin `period`. El periodo viejo no vuelve (cicatriz `journalFilters.ts`). | URL |
| `SES-56` | 3 | Z | `40·P1` | Elijo un piso y miro el chip de día. Pulso su ✕. | Chip «Mon, Nov 30» con aria «… Show every day». Con ✕, `day` sale de la URL y el piso elegido vuelve al de apertura. | Pantalla, URL |
| `SES-57` | 3 | Z | `40·P1` | Abro `#/sessions?day=2026-02-31`. | **SOSPECHA:** se elige el 3 de marzo sin aviso; lo correcto es ignorar una fecha imposible. | Pantalla |
| `SES-58` | 3 | Z | `40·P1` | Pulso el chip «Today» de «Jump to» estando abajo. | La página sube al principio (suave; instantáneo con reduced motion), con un margen de 34 px. | Pantalla |
| `SES-59` | 3 | Z | `40·P1` | Con datos de un solo año, miro «Jump to». | Hay un chip por cada mes. | Pantalla |
| `SES-60` | 3 | Z | `50·P2` | Con seis años, pulso el chip de 2023. | Va al mes lejano más nuevo de 2023. | Pantalla |
| `SES-61` | 2 | Z | `50·P2` | En `/sessions` con un periodo y un día elegidos, Ctrl K, escribo un juego y pulso Enter. | El placeholder es «Filter Sessions by game, or jump to a screen…». Navega a `/sessions?game=<id>`. **SOSPECHA:** se pierden `period`, `device` y `day`; lo correcto es cambiar solo el juego. | Pantalla, URL |
| `SES-62` | 3 | Z | `50·P2` | En `/sessions` con Week y un juego, Ctrl K → «All games» («Clear the game filter in Sessions»). | **SOSPECHA:** navega a `/sessions` y quita también el periodo; lo correcto es quitar solo el juego. | URL |
| `SES-63` | 3 | Z | `40·P1` | En `/sessions`, Ctrl K, elijo un juego con Ctrl Enter. | Abre la ficha del juego en vez de filtrar. | Pantalla |

#### §20.3.4 Diary

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SES-64` | 2 | Z | `40·P1` | Miro la cabecera del Diary con All time y luego con un juego elegido. | «Diary» y «N sessions», donde N es el total del filtro (cuadra con la copia de la base). | Pantalla, copia de la base: filas vivas de `sessions` |
| `SES-65` | 2 | Z | `40·P1` | Pulso el título de un día («Saturday 14 November»). | El edificio baja hasta ese piso; el Diary no se mueve. | Pantalla |
| `SES-66` | 2 | Z | `40·P1` | Miro una fila de sesión cerrada. | Carátula (o inicial sobre el color del juego), título como botón, «HH:MM to HH:MM» y la duración a la derecha con el formato `2h 30m` (§2.5). | Pantalla |
| `SES-67` | 2 | Z | `40·P1` | Pulso el título de una fila. | Abre la ficha de ese juego. | Pantalla |
| `SES-68` | 2 | M | `40·P1` | Hoy lanzo Pinwheel (`exitAfter=10`) tres veces, a las 18:00, 18:05 y 18:30. | Las tres se pliegan en «And three starts of under two minutes, at 18:00, 18:05 and 18:30.». Al pulsarlo se abren y el botón dice «Hide the short starts» (`aria-expanded`). | Pantalla |
| `SES-69` | 3 | M | `40·P1` | Igual con cuatro arranques cortos el mismo día. | El pliegue no lista las horas (solo con tres o menos). | Pantalla |
| `SES-70` | 2 | M | `40·P1` | A uno de esos arranques cortos le escribo una nota. | Deja de plegarse: sale como fila propia. | Pantalla |
| `SES-71` | 2 | Z | `50·P2` | Bajo el Diary hasta el final pulsando «Show older days». | Cambia a «Loading older days…» con spinner y añade días enteros. Al final: «That is all, 6000 sessions.» (o el total real). | Pantalla, copia de la base |
| `SES-72` | 2 | Z | `50·P2` | Bajo el Diary con la rueda sin pulsar nada. | Los tramos se cargan solos al acercarse al final. | Pantalla |
| `SES-73` | 1 | Z | `50·P3` | Busco en P3 un día con una sesión a las 02:00 (piso del día anterior) y otra a las 20:00, justo en el borde entre dos tramos del Diary. | **SOSPECHA:** antes de cargar el siguiente tramo, ese día del Diary sale a medias (total y número de sesiones menores que los del piso); lo correcto es que el día del Diary siempre esté completo. | Pantalla, comparar Diary con el tooltip del piso |
| `SES-74` | 3 | Z | `50·P3` | Busco en el Diary las horas a mano con precisión de mes y de año. | Grupos «November, written down by hand» y «2024, written down by hand», sin botón. | Pantalla |
| `SES-75` | 2 | Z | `50·P3` | Miro el día en que se acabó un juego y hubo logros. | Fila «What happened» con «N achievements unlocked» y «Finished <título>». | Pantalla |
| `SES-76` | 3 | Z | `50·P3` | Busco la primera sesión de un juego, una tras una pausa larga, la más larga, una que cruza 100 h de total y la número 100. | Insignias «First session», «Back after <X>», «Longest session yet», «Crossed 100h total» y «Session #100». | Pantalla |
| `SES-77` | 3 | Z | `50·P2` | Paso el ratón por el icono de un logro de una fila y lo pulso. | Tooltip «<nombre>» y «<X> of players have it · Click to open». Al pulsar abre la ficha del juego con ese logro parpadeando. | Pantalla |
| `SES-78` | 3 | Z | `50·P2` | Bajo el Diary despacio. | El día de arriba del Diary se marca en el edificio (`data-marked`, barra ámbar) y cambia al bajar. | Pantalla |
| `SES-79` | 2 | Z | `50·P3` | Elijo «Week» con una sesión el lunes a las 02:00. Miro el Diary, el marcador y el edificio. | **SOSPECHA:** el Diary incluye la sesión (filtra por medianoche) y el marcador no (su piso es el domingo, fuera de la semana); lo correcto es que los tres cuenten lo mismo. | Pantalla |
| `SES-80` | 3 | Z | `50·P2` | Con «Week» elegido, pulso un piso de hace dos meses (atenuado). | **SOSPECHA:** el Diary no se mueve y nada dice por qué; lo correcto es ir al día o explicar que está fuera del periodo. | Pantalla |
| `SES-81` | 3 | Z | `40·P1` | Elijo un piso y abro el diálogo de borrar de una de sus sesiones. Comparo los formatos de fecha. | **SOSPECHA:** el chip de día y el diálogo dicen «Mon, Nov 30» o «Nov 30, 2026» (en-US); el Diary dice «Monday 30 November»; lo correcto es un solo formato en toda la pantalla. | Pantalla |
| `SES-82` | 3 | Z | `50·P3` | El mismo día termino dos juegos de título idéntico, con dos logros de nombre idéntico. | **SOSPECHA:** los carteles «Finished» o las insignias de logros se pierden o se duplican (claves repetidas); lo correcto es dos de cada. Además, error de consola de clave duplicada. | Pantalla, consola de la ventana |
| `SES-83` | 2 | Z | `50·P3` | Miro en el Diary y en el tooltip una sesión del juego de título en árabe y la del juego con emoji. | Se leen enteros, de derecha a izquierda el árabe, sin romper la fila. | Pantalla |

#### §20.3.5 La nota de una sesión y borrar

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SES-84` | 1 | Z | `40·P1` | En una fila pulso «Add a note», escribo «left off at the bridge» y pulso Enter. Cierro y reabro la app. | El input enfocado tenía el placeholder «Where did you leave off?». La nota se ve en la fila y la luz lleva su banderita. Tras reabrir, sigue. | Pantalla; copia de la base: `sessions.note` |
| `SES-85` | 2 | Z | `40·P1` | Igual, pero pulso el ✓ «Save note» en vez de Enter. | Se guarda igual. | Pantalla |
| `SES-86` | 2 | Z | `40·P1` | Escribo una nota y pulso Escape (o ✕ «Cancel»). | No se guarda nada; la fila sigue sin nota. | Pantalla, `sessions.note` |
| `SES-87` | 1 | Z | `40·P1` | En una sesión con nota pulso «Edit note». | El input se abre CON el texto actual, no vacío (cicatriz `SessionNote.tsx`). Enter sin cambios deja la nota igual. | Pantalla, `sessions.note` |
| `SES-88` | 2 | Z | `40·P1` | En «Edit note» borro todo el texto y pulso Enter. | La nota desaparece (null, `edit.ts`). **SOSPECHA:** no hay confirmación ni «Undo»; lo correcto es poder deshacerlo. | Pantalla, `sessions.note` |
| `SES-89` | 2 | Z | `40·P1` | Guardo como nota solo tres espacios. | Se guarda como null: no hay banderita. | `sessions.note` |
| `SES-90` | 2 | Z | `40·P1` | Guardo una nota de 2000 caracteres con emoji, comillas, barras y una línea en árabe. | Se guarda íntegra (la misma cadena en la base). La fila la enseña sin romper el diseño. | Pantalla, `sessions.note` |
| `SES-91` | 2 | Z | `40·P1` | Hago fallar el guardado de la nota y pulso Enter. | Toast «Could not save the note — try again.». El editor sigue abierto con lo escrito (cicatriz `SessionNote.tsx`). `BLOQ por entorno`: no hay forma de forzar el fallo sin dobles; haría falta una base de solo lectura con la app abierta. | Pantalla |
| `SES-92` | 2 | M | `40·P1` + overlay activado | Con el editor de nota abierto en Sessions, abro el overlay en un juego en marcha y cambio la nota de esa misma sesión. Vuelvo a Sessions y pulso Enter. | **SOSPECHA:** el editor de Sessions guarda su borrador viejo encima de la nota del overlay sin avisar (`hooks/sessions.ts`); lo correcto es avisar o resincronizar. | Pantalla, `sessions.note` |
| `SES-93` | 1 | Z | `40·P1` | En una fila pulso el icono «Delete session». Leo el diálogo y pulso «Delete session». | Diálogo «Delete session» con «This permanently deletes <Juego — Nov 30, 2026 · 1h 27m> and its tracked time. Hours and stats will update; the status history stays untouched. This can't be undone.». Al confirmar, la fila y su luz desaparecen. Las horas del juego bajan esa duración. | Pantalla; copia de la base: `sessions.syncDeleted` no nulo |
| `SES-94` | 2 | Z | `40·P1` | Abro el diálogo de borrar y pulso «Cancel». | No se borra nada. | Pantalla, base |
| `SES-95` | 2 | Z | `40·P1` | En el diálogo pulso «Delete session» dos veces seguidas muy rápido. | Pasa a «Deleting…» y no se puede cerrar mientras borra. Solo se borra una sesión. Sin errores de consola. | Pantalla, consola, base |
| `SES-96` | 1 | Z | `40·P1` | Borro la única sesión del día en que acabé un juego. | El historial de estados sigue igual: el juego sigue acabado en esa fecha (`state_events` sin cambios). | Ficha del juego, copia de la base |
| `SES-97` | 1 | M | `40·P1` | Con Lantern Hollow en marcha, miro su fila en el Diary. | El botón «Delete session» está deshabilitado, con el tooltip «A session in progress cannot be deleted». | Pantalla |
| `SES-98` | 3 | Z | `40·P1` | Provoco un error al borrar una sesión y luego abro el diálogo de otra. | El error «Couldn't delete the session — <msg>» no reaparece en el diálogo de la segunda (cicatriz `DeleteSessionDialog.tsx`). **SOSPECHA:** el mensaje del main puede salir en español («La sesión sigue abierta…»); lo correcto es en inglés. `BLOQ por entorno` si no se puede forzar el error. | Pantalla, consola (promesa sin capturar) |

#### §20.3.6 «Your numbers» y el marcador «This period»

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SES-99` | 1 | Z | `50·P3` | Con All time, leo el marcador. | «Played», «Sessions», «Games», «Longest sitting» (con el juego debajo), «Best run» («Nd») y «Days lit» coinciden con los valores de §6.4: suma de `durationSec`; número de sesiones medidas; juegos distintos; la sesión más larga; la racha más larga de pisos con luz; pisos con luz. | Pantalla, copia de la base |
| `SES-100` | 2 | Z | `40·P1` | Juego hoy y ayer y miro «Best run». | Debajo pone «🔥 2 days running» mientras la racha sigue viva. | Pantalla |
| `SES-101` | 2 | Z | `50·P2` | En «Most played» pulso una fila. Vuelvo a pulsarla. | La primera vez solo se encienden las luces de ese juego (`aria-pressed`, `data-legend`). La segunda, se quita el filtro. | Pantalla, URL |
| `SES-102` | 2 | Z | `50·P2` | En «Most played» pulso «Open» de una fila. | Abre la ficha de ese juego. | Pantalla |
| `SES-103` | 3 | Z | `50·P2` | A 1920 px pulso «And N more games» y luego «Show fewer». | Primero se ven 9 filas; tras «And N more games», todas; tras «Show fewer», 9 otra vez. A 1500 px son 5. | Pantalla |
| `SES-104` | 3 | Z | `50·P2` | Filtro por un juego que está en el puesto 20 de «Most played». | **SOSPECHA:** salen todas las filas y desaparece «Show fewer»; lo correcto es poder plegar igual. | Pantalla |
| `SES-105` | 3 | Z | `50·P2` | Miro «When you play». | Semana Mon…Sun × 24 bahías desde las 06. Frases «Most light around 21:00.» y «<Weekday>s are the brightest: <dur> in all.». | Pantalla |
| `SES-106` | 2 | Z | `50·P2` | Pongo el formato de hora en 12h y vuelvo a Sessions. | La regla dice «6 AM», «9 AM»…; «Most light around 9 PM.»; los tooltips y el Diary usan «AM» y «PM». | Pantalla |
| `SES-107` | 2 | Z | `50·P3` | Miro «How long you sit». | «average» y «median» calculados solo con las sentadas ≥ 300 s (valor de §6.4). Histograma con `<30m`, `30m–1h`, `1–2h`, `2–4h` y `4h+`. | Pantalla, copia de la base |
| `SES-108` | 3 | M | `30·P0` | Juego tres veces a Lantern Hollow menos de 5 min cada vez y abro Sessions. | **SOSPECHA:** «How long you sit» aparece con «average 0m» y «median 0m»; lo correcto es no enseñar el bloque o decir que no hay sentadas largas. | Pantalla |
| `SES-109` | 2 | Z | `50·P2` | En «What the lights say», pulso cada frase. | Cada una («Longest run», «Lit right now», «Longest sitting», «Brightest day», «Longest dark stretch») elige su piso y baja el Diary a ese día. «Lit right now» solo sale si la racha es de más de 1 día y no es la misma que «Longest run». | Pantalla |
| `SES-110` | 3 | M | `40·P1` | Con Lantern Hollow en marcha, miro durante 2 min el contador de la fila, el total del piso y el marcador. | **SOSPECHA:** el contador de la fila avanza cada segundo, pero el piso y el marcador solo cada 30 s; lo correcto es que no se vean cifras contradictorias a la vez. | Capturas cada 5 s |

#### §20.3.7 Lo que se ve en Sessions de la bandeja Pending (asignar y borrar son §17)

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SES-111` | 2 | M | `40·P1` + emulador falso | Lanzo y cierro el emulador falso dos veces. Miro la barra superior y Sessions. | La pestaña «Sessions» lleva una cifra ámbar «2» con el tooltip «2 pending sessions». En Sessions sale «Pending sessions» con «Emulator time that isn't linked to a game yet. Assign it to the game you were playing.» y dos filas. | Pantalla |
| `SES-112` | 2 | M | `40·P1` + emulador falso | Miro el piso de una de esas sesiones. | Hay una luz rayada gris con el tooltip «EmuFalso, not linked to a game yet». | Pantalla |
| `SES-113` | 2 | Z | `50·P2` con dos dispositivos y una pendiente | Elijo un dispositivo en el filtro. | **SOSPECHA:** la bandeja Pending y las luces rayadas desaparecen aunque la pendiente sea de ese PC; lo correcto es enseñar las pendientes de ese dispositivo. | Pantalla |
| `SES-114` | 1 | M | `30·P0` + emulador falso | Juego un día solo con el emulador (pendiente sin asignar) y otro día con Lantern Hollow. Miro el marcador. | **SOSPECHA:** «Days lit» dice 2 y «Played» solo cuenta Lantern Hollow; lo correcto es que un día con solo tiempo sin asignar no cuente como encendido, o que «Played» lo incluya. | Pantalla, copia de la base |
| `SES-115` | 2 | A | `50·P2` con sync de prueba | Con una pendiente en vivo en otro PC cuyo reloj va adelantado, miro su fila en la bandeja. | **SOSPECHA:** sale «Live» y la duración puede ser negativa («running for -00:…»), sin la etiqueta de otro PC; lo correcto es no bajar de 0 y decir de qué PC es. `BLOQ` hasta PA-03 (hub de pruebas). | Pantalla |

#### §20.3.8 Sesiones en vivo, bloqueo y toast de cierre

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SES-116` | 1 | M | `40·P1` | Lanzo Lantern Hollow y abro Sessions. | La fila lleva `data-live`, fondo rojizo, «Playing now, since HH:MM» y un contador HH:MM:SS que avanza cada segundo. La luz llega hasta «ahora». | Pantalla, registro del juego falso |
| `SES-117` | 2 | M | `40·P1` | Con el juego en marcha, miro la luz durante 65 s. | La luz crece a saltos de 30 s. Respira cada 1,4 s, salvo con reduced motion. | Capturas |
| `SES-118` | 2 | M | `40·P1` | Con el juego en marcha, minimizo Afterplay 2 min y la restauro. | El contador muestra el tiempo correcto en el primer fotograma, sin enseñar el valor viejo (cicatriz `useLiveTimer.ts`). | Captura inmediata |
| `SES-119` | 1 | M | `40·P1` | Con Lantern Hollow en marcha, bloqueo la pantalla 3 min, desbloqueo y lo cierro 2 min después. | Hay dos sesiones: una hasta el bloqueo y otra desde el desbloqueo. El tiempo bloqueado no cuenta, ni tampoco el de teclear para desbloquear (cicatriz `watcher.ts`). Se apunta como roce que una partida se vea partida en dos luces. | Pantalla, registro del juego, base |
| `SES-120` | 2 | A | `50·P2` con sync de prueba | Otro PC tiene una sesión viva que deja de latir 4 min. | La fila dice «Playing on <PC>, since HH:MM» con la marca «No signal for 4 min». A los 3 min justos todavía no. `BLOQ` hasta PA-03. | Pantalla |
| `SES-121` | 2 | M | `40·P1` | Estando en Sessions, cierro Lantern Hollow tras 2 min. | Toast «Session ended» con el título, la duración y «· <h> total», más «Add note», «Open game» y ✕ «Dismiss». Dura 15 s y se pausa con el ratón encima. | Pantalla, cronómetro |
| `SES-122` | 2 | M | `40·P1` | En el toast pulso «Add note», escribo y guardo. | «Saved — you'll see it when you come back.». El toast se cierra a los 900 ms y la fila del Diary muestra la nota sin recargar. | Pantalla, `sessions.note` |
| `SES-123` | 2 | M | `40·P1` | En el toast pulso «Add note», escribo y pulso Escape. | **SOSPECHA:** el toast se cierra y lo escrito se pierde; lo correcto es guardar o avisar. | Pantalla, `sessions.note` |
| `SES-124` | 3 | M | `40·P1` | Cierro dos juegos con 3 s de diferencia. | El segundo toast sustituye al primero; solo hay uno a la vez. | Pantalla |
| `SES-125` | 3 | M | `40·P1` + reduced motion | Cierro un juego con «Mostrar animaciones» desactivado. | El toast entra con un fundido, sin power-on. La barra de cuenta atrás sigue corriendo: se apunta si choca con §2.5. | Pantalla |

#### §20.3.9 Lo que la 2.0 no deja hacer (qué encuentra la persona)

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SES-126` | 2 | M | `40·P1` | Como persona que jugó en casa de un amigo, intento añadir una sesión de 2 h desde Sessions: busco un botón, un menú y el clic derecho. | No existe ningún control para añadir una sesión. Se apunta cuánto tarda en dar con la vía real (la página del juego, «Edit») y si algo en Sessions se la indica fuera del estado vacío. Si no la encuentra en 2 min, roce. | Pantalla, notas del recorrido |
| `SES-127` | 2 | Z | `40·P1` | Ctrl K y escribo «add session», «log time» y «manual». | Ningún resultado promete crear una sesión. Se apunta qué ofrece. | Pantalla |
| `SES-128` | 2 | M | `40·P1` | Intento cambiar la hora de inicio o la duración de una sesión: clic y doble clic en «HH:MM to HH:MM» y en la duración, y clic derecho. | No hay nada editable ni menú contextual. Solo existen «Add a note» / «Edit note» y «Delete session». | Pantalla |
| `SES-129` | 1 | Z | `40·P1` | Sigo la vía real: en la ficha de Saltmarsh Tales, «Edit», pongo «Hours played · outside the app» = 5 con fecha del día 10. Vuelvo a Sessions. | Las 5 h aparecen como marca rayada «written down by hand» en el piso del día 10, sin ventanas, y cuentan en el total de ese piso. No aparece ninguna luz medida. | Pantalla, copia de la base: `sessions.source` y `datePrecision` |
| `SES-130` | 2 | M | `40·P1` | Una sesión quedó mal (por ejemplo, la mitad de una partida partida por un bloqueo). Intento corregirla. | La única salida es «Delete session». Se apunta como idea si la persona esperaba unir o editar. | Notas del recorrido |

#### §20.3.10 Bordes de día con la app abierta (reloj de la máquina)

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SES-131` | 1 | M | `40·P1` + reloj a 05:58, sin red | Sin ningún juego en marcha, dejo Sessions abierta y paso las 06:00 (espero 3 min). | **SOSPECHA:** no aparece el piso nuevo ni cambia el tejado hasta salir y volver; lo correcto es que a las 06:00 aparezca el piso de hoy. | Capturas antes y después |
| `SES-132` | 1 | M | `40·P1` + reloj domingo 23:58, sin red | Con «Week» elegido y sin juego en marcha, dejo pasar la medianoche. | **SOSPECHA:** el periodo sigue siendo la semana vieja; lo correcto es pasar a la nueva al cambiar el día, o avisar. | Pantalla |
| `SES-133` | 1 | M | `40·P1` + reloj lunes 02:00 | Con un juego en marcha desde el domingo 23:30, elijo «Week». | **SOSPECHA:** el piso actual (el del domingo, con la partida en curso) queda fuera del periodo y atenuado, y el marcador no lo cuenta; lo correcto es que la partida en curso cuente en la semana que se enseña. | Pantalla |
| `SES-134` | 1 | M | `40·P1` + reloj día 1 a las 03:00 | Juego de 02:30 a 03:00 y elijo «Month». | **SOSPECHA:** la sesión cae en el piso del día 31 del mes anterior y el mes nuevo la excluye del marcador mientras el Diary la incluye; lo correcto es un único criterio. | Pantalla |
| `SES-135` | 1 | M | `40·P1` + reloj 1 de enero a las 03:00 | Juego de 01:00 a 02:00 y elijo «Year». | Igual que SES-134 con el año: el marcador del año nuevo y el Diary deben contar lo mismo. **SOSPECHA** si discrepan. | Pantalla |
| `SES-136` | 2 | M | `40·P1` + reloj 31 a las 23:55, sin red | Dejo Sessions abierta sin juego en marcha y paso al mes siguiente. | **SOSPECHA:** la tarjeta del mes y los meses cercanos siguen siendo los del mes viejo (la tarjeta usa el reloj real y el resto el congelado); lo correcto es que todo cambie a la vez. | Pantalla |
| `SES-137` | 2 | M | `40·P1` + reloj a 05:55 | Con un juego en marcha desde las 05:40, paso las 06:00 y lo cierro a las 06:10. | La sesión es de un solo piso (el anterior). Con el juego vivo, la pantalla sí avanza cada 30 s, y tras las 06:00 aparece el piso nuevo vacío. | Capturas |
| `SES-138` | 1 | M | `40·P1` | Juego a las 22:00. Cierro la app, cambio la zona de Windows de Madrid a Nueva York y la reabro. | Se apunta en qué piso y a qué hora sale la sesión. Lo esperado (DEDUCIDO: todo se pinta en hora local) es que se mueva 6 h. La duración no cambia. Si queda en otro día del calendario, se apunta como dato para el dueño. | Pantalla, base: `startedAt` igual |
| `SES-139` | 1 | M | `40·P1` + reloj 29-mar-2026 01:30, sin red | Lanzo un juego y lo cierro a las 03:30 locales (1 h real: las 02:00 no existen). | Duración 1h, en el piso del 28. La luz cubre de 01:30 a 03:30 de reloj sin hueco raro; el tooltip dice «01:30 to 03:30, 1h». | Pantalla, registro del juego (UTC), base |
| `SES-140` | 1 | M | `40·P1` + reloj 25-oct-2026 02:30 (primera vez), sin red | Lanzo un juego y lo cierro a las 02:30 de la segunda vez (1 h real). | Duración 1h, no 0 ni 2h. El tooltip no dice «02:30 to 02:30, 1h» sin explicación; si lo dice, se apunta como roce. | Pantalla, registro del juego, base |
| `SES-141` | 2 | Z | `50·P3` | Miro las sesiones de P3 que cruzan el fin de mes y el fin de año. | Cada una está entera en el piso de su día de inicio, en el mes o año de inicio. Las cornisas de los dos meses suman bien (valores de §6.4). | Pantalla |

#### §20.3.11 Volumen, accesibilidad y movimiento

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SES-142` | 1 | Z | `50·P2` | Abro Sessions con 6000 sesiones y bajo hasta la calle. | Se llega a la primera sesión de 2021. Los meses lejanos se pintan como lienzo. El total «N sessions» del Diary cuadra con la base. | Pantalla, base |
| `SES-143` | 2 | Z | `50·P2` | Con P2 cambio de periodo diez veces seguidas deprisa. | La pantalla responde a cada cambio y el último periodo elegido es el que se ve. Sin errores de consola. | Pantalla, consola |
| `SES-144` | 2 | Z | `40·P1` + reduced motion | Recorro Sessions con «Mostrar animaciones» desactivado: «Today», elegir un piso, el Diary. | Los scrolls son instantáneos. No hay respiración, baliza ni transición de luz. | Capturas |
| `SES-145` | 2 | Z | `40·P1` | Recorro la pantalla solo con Tab y Mayús+Tab. | Se alcanzan los filtros, «Jump to», los pisos, el Diary («Add a note», «Delete session», títulos) y «Your numbers», con foco visible siempre. Las acciones de cada fila están a la vista sin pasar el ratón. | Pantalla |
| `SES-146` | 3 | Z | `40·P1` | Borro el almacenamiento local de la ventana (colores de luces) y vuelvo a Sessions. | Las luces siguen teniendo color: el derivado del id hasta que se recalcula el de la carátula. Ninguna luz sin color. | Pantalla |

### §20.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| El «hoy» de la pantalla es de calendario y el piso de hoy es de las 06:00: entre las 00:00 y las 06:00 la partida en curso queda fuera del periodo | `src/renderer/src/screens/Sessions.tsx`, `components/sessions/tower/towerModel.ts` | `SES-133`, `SES-134`, `SES-135` |
| El reloj de la pantalla se congela sin sesiones vivas: no sale el piso nuevo ni cambia el periodo | `screens/Sessions.tsx` | `SES-131`, `SES-132`, `SES-136` |
| El Diary filtra el periodo por medianoche y el edificio y el marcador por pisos de 06:00 | `screens/Sessions.tsx` | `SES-79`, `SES-134` |
| Los tramos del Diary se cortan a medianoche pero agrupan por 06:00: un día sale a medias | `src/main/db/v2/queries/stats/sessionsJournal.ts`, `tower/Diary.tsx` | `SES-73` |
| Las sesiones que pasan de las 06:00 o duran más de 24 h se recortan en el borde del piso | `tower/towerTime.ts` | `SES-15`, `SES-17`, `SES-18` |
| Solo horas a mano de mes o año → edificio vacío y notas perdidas | `tower/towerModel.ts` | `SES-35` |
| Nota de solo año del año en curso → «Also in : …» | `screens/Sessions.tsx` | `SES-34` |
| Los días con solo una pendiente cuentan en «Days lit» y las rachas, pero no en «Played» | `tower/towerModel.ts` | `SES-114` |
| Pendiente viva de otro PC con segundos negativos y sin marca de PC; la bandeja desaparece con el filtro de dispositivo | `tower/towerLights.ts`, `screens/Sessions.tsx` | `SES-115`, `SES-113` |
| Errores del main en español en la interfaz y promesas sin capturar al borrar o asignar | `src/main/db/v2/queries/sessions/edit.ts`, `components/sessions/DeleteSessionDialog.tsx` | `SES-98` |
| Dispositivo o juego desconocido en la URL: el chip dice «All…» pero el edificio sale filtrado | `components/sessions/JournalFilterBar.tsx` | `SES-52`, `SES-53` |
| Ctrl K en Sessions borra periodo, dispositivo y día | `components/shell/CommandPalette.tsx` | `SES-61`, `SES-62` |
| Nota sin protección: vaciar la borra, Escape en el toast la pierde, el borrador no se resincroniza desde el overlay | `components/sessions/SessionNote.tsx`, `components/SessionClosedToast.tsx`, `hooks/sessions.ts` | `SES-88`, `SES-123`, `SES-92` |
| Enter en el modal de asignar no hace nada sin resaltar antes (pertenece a §17; aquí solo se cita) | `components/sessions/AssignSessionModal.tsx` | `SES-111` (se ve la bandeja; el modal se prueba en §17) |
| Formatos de fecha mezclados en la misma pantalla; la tarjeta del mes usa el reloj real | `JournalFilterBar.tsx`, `DeleteSessionDialog.tsx`, `MonthStoryCard.tsx` | `SES-81`, `SES-136` |
| Claves React duplicadas con logros o juegos del mismo nombre | `components/sessions/SessionAchievements.tsx`, `tower/TowerParts.tsx`, `tower/Diary.tsx` | `SES-82` |
| «How long you sit» con todo < 5 min enseña 0m / 0m | `screens/Sessions.tsx` | `SES-108` |
| Mientras carga, la calle dice que no hay nada; con error se ven «Jump to» y la bandeja | `screens/Sessions.tsx` | `SES-06`, `SES-07` |
| Clic en un piso fuera del periodo o del juego: el Diary no se mueve y no dice nada | `tower/Diary.tsx` | `SES-80` |
| `day=` imposible se convierte en otra fecha | `components/sessions/journalFilters.ts` | `SES-57` |
| Ritmos distintos de la misma sesión viva (1 s frente a 30 s) | `screens/Sessions.tsx`, `hooks/useLiveTimer.ts` | `SES-110` |
| «Most played» con el juego filtrado más allá del límite pierde «Show fewer» | `tower/NumbersRail.tsx` | `SES-104` |
