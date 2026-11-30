[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §15. Home (`HOM`)

### §15.1 Análisis

**Qué es para la persona.** Home es la pantalla de inicio (`#/home`, pestaña «Home»): una estantería de noche.

- **Dónde está cada juego dice su estado:**
  - en tus manos, lo que juegas;
  - en la pila, lo que has fijado del Plan;
  - en la puerta, lo que acaba de salir;
  - «On order», lo que está por salir;
  - en la balda del año, lo que has terminado este año;
  - «Plugged in», los juegos sin final.
- **El grosor es el tiempo.**
- **La luz es la atención.**
- **Una ciudad tras la ventana** dibuja cada partida terminada como un edificio.

Desde Home se juega, se empieza un juego del Plan, se marca un juego como terminado o se aparca, y se apunta dónde lo dejaste. «Step back» abre el mueble entero con todo lo terminado desde el primer año.

Diseño: `docs/AFTERPLAY-2.0.md`, líneas 1489 a 1502. Componente de entrada: `src/renderer/src/screens/Home.tsx`. Cálculo puro: `buildShelf` en `src/shared/domain/home/shelf.ts`. Todo VERIFICADO salvo lo que se marca DEDUCIDO.

**Vistas y estados de la pantalla** (`src/renderer/src/screens/Home.tsx`)

| Situación | Qué se pinta | Grado |
| --- | --- | --- |
| Biblioteca vacía y carga terminada | Onboarding de Library («Add your API keys», «Point at your game folders», «Add your first game»), sin avisos ni escena. Los juegos del Plan **no cuentan**: `games:getAll` los excluye (`src/main/db/queries/games/getGames.ts`). | VERIFICADO |
| Cargando | La escena, con datos vacíos (no hay estado de carga) | VERIFICADO |
| Error de la consulta | No hay rama de error: la escena queda vacía | DEDUCIDO |
| Con juegos | Avisos (`HomeNotices`) y la escena `ShelfScene`, o el mueble `Bookcase` | VERIFICADO |
| Vista del mueble | Estado local. Al salir de Home y volver, siempre se abre la estantería | VERIFICADO |

**Sitios de la escena y qué entra en cada uno** (`src/shared/domain/home/shelf.ts`)

| Sitio | Rótulo | Qué entra | Tope y orden |
| --- | --- | --- | --- |
| Manos | «In your hands» | Estado Playing y no endless | Sin tope. Primero la sesión viva de este PC, luego la de otro PC, luego el último jugado y por último el título |
| Enchufados | «Plugged in» | Endless no `dropped` con una sesión medida en los últimos **45** días (≤ 45) | 4. El último jugado primero |
| Pila | la torre | Juegos del Plan con `pinnedAt` | Sin tope. Por `pinnedAt` ascendente y luego título |
| Puerta | «At the door» | Juegos del Plan **sin fijar**, con fecha de día, salidos hoy o hace como mucho **60** días | 8, el más reciente primero |
| Pedidos | «On order» | Igual que la puerta, pero salen dentro de **1 a 90** días | 4, el más cercano primero |
| Balda del año | lomos | Cada playthrough de un juego no endless con evento `completed` fechado (precisión distinta de `unknown`) **este año natural local** | Por fecha |

**Qué no sale en Home:** dropped; On Hold y Resting no endless; Unplayed; endless sin sesión en más de 45 días; juegos del Plan sin fijar sin día exacto, o salidos hace 61 días o más, o que salen dentro de 91 o más; terminados sin fecha.

**Umbrales con su comparación exacta** (VERIFICADO)

| Regla | Valor | Comparación | Fichero |
| --- | --- | --- | --- |
| Juego en tus manos apagado (`cold`) | 60 días | apagado si `idle > 60`; `idle` = días desde la última partida, o desde `started` si nunca se jugó; nunca con sesión viva | `src/shared/domain/home/shelf.ts` (`COLD_DAYS`) |
| Enchufado visible | 45 días | entra si ≤ 45 | `PLUGGED_WINDOW_DAYS` |
| Luz del enchufado | 14 / 30 | `lit` ≤ 14, `warm` ≤ 30, `off` > 30 | `PLUGGED_LIT_DAYS`, `PLUGGED_WARM_DAYS` |
| Puerta | 60 días | `0 ≤ días desde la salida ≤ 60` | `DOOR_WINDOW_DAYS` |
| Pedidos | 90 días | `1 ≤ días hasta la salida ≤ 90` | `ORDER_WINDOW_DAYS` |
| Grúa que trabaja | 3 días | sesión viva, o `daysSinceLast ≤ 3` | `src/shared/domain/home/windowLife.ts` (`CRANE_WORK_DAYS`) |
| Avión | 90 días | aterriza si algo sale hoy; con algo entre 1 y 90 días, vuela más bajo cuanto más cerca | `PLANE_WINDOW_DAYS` |
| Racha de tardes de un enchufado | 3 días | se corta con huecos de más de 3 días | `STRETCH_GAP_DAYS` |

Los días son días de calendario locales (`calendarDays`).

**Grosor** (`src/shared/domain/home/shelf.ts`, `src/renderer/src/components/home/shelf/spineSize.ts`, `PileTower.tsx`)

- **Escala:** `SHELF_PX_PER_HOUR = 2.4`. El mueble en torres usa la mitad.
- **Lomo:** ancho = máx(2, round(h × 2,4)).
  - `wide` (título y horas en horizontal) desde 64 px, unas 26,7 h.
  - `art` (solo carátula) por debajo de 15 px, unas 6,2 h.
  - Entre medias, `vertical`, pero solo si cabe el título entero; si no, `art`. El tipo queda en `data-spine`.
- **Losa de la pila:**
  - Con tiempo: máx(3, round(«yours» × 2,4)).
  - Sin tiempo o sin salir: 12 px.
- **«Yours»** = HLTB main × la mediana de horas/HLTB de tus terminados.
  - Solo con **8 o más** terminados (`RATIO_MIN_SAMPLE`). Si no, ratio 1 y el texto «at the usual length».
- **Una tarde:** mediana de las sesiones medidas de 5 min o más, con 5 o más sesiones.
- **Horas por semana:**
  - Mediana de 3 o más terminados medidos al 90 %.
  - Si no hay muestra: horas de las últimas 8 semanas ÷ 8.

**Acciones de cada caja** (`src/renderer/src/components/home/shelf/describe.ts`, `BoxDialog.tsx`; «Put it back» cierra siempre)

| Pieza | Botones |
| --- | --- |
| Manos | «Continue» («Start» con 0 h; solo si hay exe en este PC y no hay sesión viva), «Bring it to the front» (si no es la de delante), «Finished it», «Set it down» |
| Enchufado | «Play» (con las mismas condiciones) |
| Pila | «Start it» (si ya salió), «Move it to the top» (si no es la primera), «Take it off the pile», enlace «Open in Plan» |
| Puerta | «Put it on the pile», «Start it» |
| Pedido | «Put it on the pile» |
| Lomo de este año, edificio, caja del mueble | ninguno; enlace «Open game» |

**Arrastres** (`src/renderer/src/components/home/shelf/shelfDrag.ts`)

- Solo con ratón o lápiz y el botón principal. No hay arrastre táctil.
- Umbral de 7 px. Uno solo a la vez.
- Combinaciones permitidas:
  - pila → manos: empezar, **con confirmación**;
  - pila → pila: reordenar;
  - pila → puerta: quitar de la pila;
  - puerta → pila: fijar en la posición de la marca;
  - puerta → manos: empezar, con confirmación;
  - pedido → pila: fijar;
  - manos → balda del año: terminar, **sin confirmación**.
- El resto vuelve a su sitio con «It went back where it was.».
- No se pueden arrastrar los lomos, los enchufados ni los nombres de las losas finas.

**Tiempos** (VERIFICADO salvo marca)

| Qué | Valor |
| --- | --- |
| Reloj de Home | 15 s; la estantería se recalcula una vez por minuto |
| Mensaje de la línea de estado | 12 s, salvo los fijos |
| Toast con «Undo» | 10 s |
| Precarga del módulo de arrastre | 2 s, o el primer `pointerdown` |
| Resalte de un año en el mueble | 1,8 s |
| Aparición de la ciudad | 450 ms + inactividad (1 s como mucho), o inmediata con el modelo guardado |
| Subida de los edificios | 0,9 s, escalonada en 420 ms como mucho. Una vez por sesión de la app |
| Chispas de tejado | 2,6 s, solo si el terminado llega menos de 30 s después de terminarlo |
| Redimensionar | 160 ms quieto y luego 280 ms de deslizamiento |
| Vida del cielo | El primero entre 20 y 55 s; después cada 35-100 s; parada con la ventana oculta |
| Grúa | Giro de 46 s; luz de 1,7 s |

**Persistencia**

- `localStorage['afterplay-city-model']`: el modelo de la ciudad.
- IndexedDB `afterplay-city`, versión 2, almacén `thumbs`: las miniaturas.
- El juego de delante se recuerda en memoria del módulo: sobrevive a salir de Home, pero no a reiniciar la app.
- El modo del mueble no se guarda.

**Servicios**

- Carátulas y heroes: IGDB, SteamGridDB y el CDN de Steam, a través de la caché del proceso principal. Sin red, fondos lisos.
- HLTB: aporta el grosor y la probabilidad.
- El mueble y la ciudad usan `stats:getInsights`.
- El aviso de claves solo mira las de IGDB (Twitch).

**Regla de diseño §2.5** («En Home no hay nada abandonado; sin letra pixelada»)

- **Cumplimiento** (VERIFICADO buscando en `src/renderer/src/components/home` y `src/shared/domain/home`): ningún texto visible dice abandoned, dust ni forgotten, y los juegos dejados no salen.
- **Tres puntos rozan la regla y se prueban:**
  - El juego en tus manos sin tocar más de 60 días se pinta apagado: `brightness-60 saturate-[.55]` y resplandor al 10 % (`HandsBay.tsx`, `data-cold`).
  - El mueble destiñe los lomos viejos y lo anuncia con la leyenda «faded with the years» (`Bookcase.tsx`, `BookShelves.tsx`).
  - «Set it down» pasa un juego normal a Resting y lo saca de Home.

### §15.2 Riesgos

1. **Arrastrar y soltar cambia el estado del juego sin red de seguridad.**
   - Soltar sobre la torre de la pila puede caer en la ventana y empezar el juego.
   - «Finished it» por arrastre no pide confirmación, ni con sesión viva.
   - El Undo dura 10 s.
2. **Los errores de jugar desde la caja se pierden.** La caja se cierra aunque el lanzamiento falle (`ShelfScene.tsx`).
3. **Umbrales de días con comparaciones distintas** (≤ 45, > 60, ≤ 60, 1-90, ≤ 3) y días de calendario locales. Son fáciles de equivocar en un borde, a medianoche o con cambio de hora.
4. **Estados de carga y vacío.** Se pinta el vacío mientras carga, y con solo juegos en el Plan sale el onboarding en lugar de la pila.
5. **El Undo de empezar** no devuelve la fecha de entrada al Plan. Lo advierte, pero cambia los días de espera.
6. **Volumen.** Sin tope en las manos ni en la pila; un tooltip por pieza; la ciudad con cientos de edificios.
7. **Números que no cuadran entre la estantería y el mueble** («Step back: all N»).
8. **Plataforma por defecto «Steam»** al empezar desde Home un juego del Plan sin playthroughs.
9. **Vocabulario:** «pile» frente a «Up next», «Set it down» frente a «Rest», «evenings» frente a «sessions».

### §15.3 Casos

#### §15.3.1 Carga, vacío y onboarding

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `HOM-01` | 1 | M | 30·P0 | Abro la app recién estrenada y voy a «Home». | Sale el onboarding con «Add your API keys», «Point at your game folders» y «Add your first game». No sale la escena ni ningún aviso de Home (`src/renderer/src/screens/Home.tsx`). | Pantalla |
| `HOM-02` | 1 | Z | 30·P0 | Con «Add game», «I want to play it», apunto un juego del catálogo en el Plan. Lo fijo en «Up next» desde su página. Vuelvo a «Home». | **SOSPECHA:** Home enseña el onboarding como si no tuviera nada (`src/main/db/queries/games/getGames.ts` excluye los planeados). Lo correcto: la escena con ese juego en la pila. | Pantalla; copia de la base: `plan_entries.pinnedAt` no nulo |
| `HOM-03` | 2 | Z | 50·P2 | Cierro la app. La arranco con el conductor grabando capturas cada 100 ms desde que aparece la ventana hasta que se ve la estantería. | **SOSPECHA:** durante la carga aparecen «Nothing finished yet this year. Drag a game from your hands onto this shelf when the credits roll.», «The pile is empty.», «Nothing at the door. Plan games land here the day they come out.» o «nothing on the go». Lo correcto: no enseñar textos de vacío antes de tener datos. | Capturas numeradas |
| `HOM-04` | 2 | Z | 40·P1 | Dejo un solo juego en Playing y ningún otro en Playing, en el Plan ni terminado este año. Abro «Home». | En tus manos: la caja grande, la línea junto a ella y el papel, sin cajas pequeñas. El rótulo dice «In your hands — one on the go». | Pantalla |
| `HOM-05` | 2 | Z | 40·P1 | Dejo sin juegos en Playing a una biblioteca con juegos en otros estados. Abro «Home». | El alféizar dice «In your hands — nothing on the go» y la ventana no enseña texto. | Pantalla |
| `HOM-06` | 2 | Z | 50·P2 | Pongo 25 juegos en Playing con la interfaz. Abro «Home» a 1920×1080 y a 1280×800. | **SOSPECHA:** las cajas pequeñas, de 44 px como mínimo y solapadas, desbordan hacia la pila o dejan de distinguirse (`HandsBay.tsx`). Lo correcto: todas alcanzables, sin pisar otra zona y sin scroll horizontal. | Pantalla; ancho del documento frente al de la ventana |
| `HOM-07` | 2 | Z | 50·P2 | Con un juego en Playing sin carátula en caché y sin red, abro «Home» y abro su caja. | La caja sale con fondo oscuro liso y el panel izquierdo negro. La pantalla no tiene huecos rotos ni icono de imagen rota. | Pantalla + sin red |
| `HOM-08` | 3 | Z | 50·P2 | Abro «Home» con la red cortada y después la vuelvo a poner sin salir de la pantalla. | Sin red, ninguna pieza ni la ciudad dan error. Tras volver a montar Home (ir a «Library» y volver), aparecen las carátulas que faltaban (`src/renderer/src/hooks/useImageSrc.ts`). | Pantalla + sin red |
| `HOM-09` | 2 | Z | 40·P1 | Paso de «Library» a «Home» diez veces seguidas lo más rápido que pueda. | Ningún error de consola. La escena acaba igual cada vez. | Consola de la ventana |

#### §15.3.2 En tus manos y su caja

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `HOM-10` | 2 | Z | 40·P1 | Con tres juegos en Playing jugados en días distintos y sin sesión viva, miro el orden de las cajas. | Delante está el jugado más recientemente; después, de más reciente a más antiguo. | Pantalla; copia de la base: `sessions.startedAt` |
| `HOM-11` | 2 | Z | 40·P1 | Pulso una caja pequeña de las manos. | Pasa delante. La línea dice «<título> is in front.». No se abre ninguna caja. | Pantalla |
| `HOM-12` | 2 | Z | 40·P1 | Tras `HOM-11`, voy a «Library» y vuelvo a «Home». | El juego elegido sigue delante. | Pantalla |
| `HOM-13` | 3 | M | 40·P1 | Tras `HOM-11`, cierro la app desde la bandeja con «Quit» y la vuelvo a abrir. | Delante vuelve a estar el jugado más recientemente: la elección no se guarda (`ShelfScene.tsx`, `rememberedHero`). | Pantalla |
| `HOM-14` | 2 | Z | 40·P1 | Pulso la caja grande de delante. | Se abre la caja con «In your hands», el título, el texto, «Played», «Usual length» y los botones «Continue», «Finished it», «Set it down» y «Put it back». No sale «Bring it to the front». | Pantalla |
| `HOM-15` | 2 | Z | 40·P1 | Abro la caja de un juego de las manos que no está delante. | Los botones son «Continue», «Bring it to the front», «Finished it» y «Set it down». Al pulsar «Bring it to the front», la caja se cierra, el juego pasa delante y la línea dice «<título> is in front.». | Pantalla |
| `HOM-16` | 2 | Z | 40·P1 | Abro la caja de un juego en Playing con 0 h y exe en este PC. | El botón principal dice «Start», no «Continue». El texto es «Just off the pile. No evenings yet.» o, si se puso en Playing a mano, «Nothing measured here. N days in your hands.». | Pantalla |
| `HOM-17` | 2 | Z | 40·P1 | Abro la caja de un juego en Playing con horas a mano y ninguna sesión medida. | El texto dice «<hm> in it, none of it timed by Afterplay.», con la duración en formato `12h` / `1h 33m`. | Pantalla |
| `HOM-18` | 2 | Z | 40·P1 | Abro la caja de un juego con dos tardes medidas y duración HLTB, sin pasarla. | El texto dice «Two evenings in, the last on <día de la semana día mes> for <hm>.» y «You are NN% of the way through the usual X hours, about <span> from the credits.». El porcentaje es igual a horas ÷ HLTB main redondeado. | Pantalla; copia de la base: `sessions.durationSec`, `games.hltbMain` |
| `HOM-19` | 2 | Z | 50·P3 | Abro la caja de un juego en Playing con más horas que su HLTB main. | Dice «The usual credits come at X hours and you are <hm> past them.». | Pantalla |
| `HOM-20` | 2 | Z | 40·P1 | Abro la caja de un juego en Playing sin exe en este PC. | No hay «Continue». Junto a la caja de delante, y en el texto de la caja, dice «Not installed on this PC» / «It is not installed on this PC.». | Pantalla |
| `HOM-21` | 2 | Z | 40·P1 | Abro la caja de un juego con 3 o más notas de sesión. | Salen como citas las 3 notas más recientes, no más (`NOTES_MAX`). | Pantalla; copia de la base: `sessions.note` |
| `HOM-22` | 2 | Z | 50·P2 | Abro la caja de un juego en Playing a mitad de su duración, con 5 o más juegos terminados en ese tramo de avance. | Sale «NN%» con la frase «You finish NN% of the games you take halfway.» o equivalente. Con menos de 5 juegos en el grupo no sale porcentaje (`ODDS_MIN_GROUP`). | Pantalla |
| `HOM-23` | 2 | Z | 40·P1 | Abro una caja y la cierro con «Put it back», luego con Escape y luego con un clic fuera. | Las tres formas cierran sin cambiar nada. El contenido no desaparece mientras se anima el cierre. | Pantalla; copia de la base sin cambios en `state_events` |
| `HOM-24` | 1 | Z | 40·P1 | En la caja de un juego en tus manos pulso «Finished it». | La caja se cierra. El juego pasa a la balda del año. La línea dice «<título> is on the shelf, and its building has its roof: N finished this year.». Sale un toast con «Undo». | Pantalla; copia de la base: `state_events.type = 'completed'` nuevo |
| `HOM-25` | 1 | Z | 40·P1 | En la caja de un juego normal en tus manos pulso «Set it down». | Desaparece de Home. La línea dice «<título> is set down. It leaves the shelf and stays in your library.». En «Library» figura como «Resting». | Pantalla; copia de la base: `state_events.type = 'resting'` |
| `HOM-26` | 2 | Z | 40·P1 | Lanzo Lantern Hollow desde fuera de la app y vuelvo a «Home». | Ese juego pasa delante aunque yo hubiera elegido otro. No tiene «Continue». El papel dice «Playing now: HH:MM:SS this session» y cuenta cada segundo. | Pantalla; registro del juego falso |
| `HOM-27` | 2 | Z | 40·P1 | Con Lantern Hollow en marcha, abro su caja. | El texto dice «Playing right now.». No hay «Continue». «Finished it» y «Set it down» siguen ahí. | Pantalla |

#### §15.3.3 Jugar desde Home

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `HOM-28` | 1 | M | 40·P1 | Con Lantern Hollow vinculado y delante, pulso «Continue» junto a su caja. Lo cierro a los 60 s. | El botón dice «Launching…» mientras arranca. Se abre una sola sesión. Al cerrar queda una sesión de entre 55 y 70 s. | Registro del juego falso; copia de la base: `sessions` (una fila nueva, `startedBy`, `durationSec`) |
| `HOM-29` | 1 | M | 40·P1 | Abro la caja de Lantern Hollow y pulso «Continue». | La caja se cierra y el juego arranca. Hay una sola sesión, no dos, aunque el seguimiento también lo vea. | Copia de la base: `sessions`; procesos |
| `HOM-30` | 2 | Z | 40·P1 | Vinculo un juego, muevo su `.exe` a otra carpeta y pulso «Continue» junto a su caja de delante. | Junto a la caja sale «Couldn’t find the executable. It may have been moved or uninstalled. Check the path in Edit.». No se abre ninguna sesión (`src/renderer/src/components/home/shelf/usePlay.ts`). | Pantalla; copia de la base sin sesión nueva |
| `HOM-31` | 2 | Z | 40·P1 | Igual que `HOM-30`, pero pulso «Continue» dentro de la caja abierta. | **SOSPECHA:** la caja se cierra y el error no se ve en ningún sitio si el juego no es el de delante (`ShelfScene.tsx`). Lo correcto: que la caja siga abierta con el error, o que el error se vea en otro sitio. | Pantalla |
| `HOM-32` | 2 | Z | 40·P1 | Con un endless vinculado y enchufado, muevo su `.exe` y pulso «Play» en su caja. | **SOSPECHA:** la caja se cierra y no se dice nada. Lo correcto: ver «Couldn’t find the executable…». | Pantalla |
| `HOM-33` | 1 | M | 40·P1 | Con Cinder and Oak (revienta a los 3 s) en Playing y delante, pulso «Continue». | Se abre una sesión. Cuando el proceso muere, se cierra con una duración de unos 3 s más la tolerancia de sondeo (como mucho 10 s). No queda ninguna sesión abierta. | Registro del juego falso; copia de la base: `sessions.endedAt` no nulo |
| `HOM-34` | 3 | Z | 40·P1 | Provoco los dos errores de lanzar de `HOM-30` y el de «Couldn't launch the game: <message>» (un `.exe` vacío de 0 bytes) y comparo los apóstrofos. | **SOSPECHA:** el primero usa ’ y el segundo ' (`usePlay.ts`). Lo correcto: el mismo apóstrofo en toda la app. | Pantalla |

#### §15.3.4 Enchufados (juegos sin final)

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `HOM-35` | 2 | Z | 40·P1 | Tengo un endless en Resting jugado hoy. Abro «Home». | Sale como cartucho en la base «Plugged in», con el nombre accesible «<título>, plugged in». No está en tus manos. | Pantalla |
| `HOM-36` | 2 | Z | 40·P1 | Tengo un endless en Dropped jugado ayer. | No sale en ningún sitio de Home. | Pantalla |
| `HOM-37` | 2 | Z | 50·P2 | Tengo seis endless jugados en los últimos 45 días. | Salen 4 cartuchos (`PLUGGED_MAX`): los cuatro jugados más recientemente. | Pantalla |
| `HOM-38` | 2 | Z | 40·P1 | Abro la caja de un enchufado con varias tardes seguidas. | Dice «Plugged in» y «<hm> in total. … N evenings, from X to Y. There are no credits to reach, so it takes no room on the shelf.». Specs «Played» y «Last time». El único botón es «Play»: no hay «Finished it» ni «Set it down». | Pantalla |
| `HOM-39` | 3 | Z | 40·P1 | Paso el ratón por un cartucho. | El tooltip dice «<N>h, last on <día mes>». | Pantalla |

#### §15.3.5 Pila, puerta y pedidos

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `HOM-40` | 1 | Z | 40·P1 | Fijo tres juegos del Plan en «Up next» en este orden: A, B, C. Abro «Home». | La pila tiene A arriba, luego B y luego C, igual que el orden de «Up next» en «Plan». | Pantalla; copia de la base: `plan_entries.pinnedAt` |
| `HOM-41` | 2 | Z | 40·P1 | Abro la caja de la segunda losa de la pila, de un juego ya salido y con HLTB. | Dice «On the pile, second from the top» y botones «Start it», «Move it to the top» y «Take it off the pile», más el enlace «Open in Plan». | Pantalla |
| `HOM-42` | 2 | Z | 40·P1 | Abro la caja de la primera losa. | No tiene «Move it to the top». | Pantalla |
| `HOM-43` | 2 | Z | 40·P1 | Fijo un juego del Plan que aún no ha salido y abro su caja. | Dice «Pinned, out on <fecha>. …» o «Pinned, with no release date yet. It takes no room until it is out.». No hay «Start it». La losa mide 12 px. | Pantalla; DOM: alto de la losa `data-slab` |
| `HOM-44` | 2 | Z | 40·P1 | Fijo un juego salido sin duración HLTB y abro su caja. | Dice «Nobody has timed this one yet, so the shelf cannot draw how thick it is.». La losa mide 12 px y el tooltip dice «nobody has timed it yet». | Pantalla; DOM |
| `HOM-45` | 1 | Z | 40·P1 | En la caja de la tercera losa pulso «Move it to the top». | La losa queda arriba. La línea dice «<título> is on top of the pile.». Toast con «Undo». | Pantalla; copia de la base: `plan_entries.pinnedAt` |
| `HOM-46` | 1 | Z | 40·P1 | En la caja de una losa pulso «Take it off the pile». | Sale de la pila. La línea dice «<título> is off the pile. It stays in your Plan.». En «Plan» sigue, sin «Up next». | Pantalla; copia de la base: `plan_entries.pinnedAt` nulo, la fila viva (`syncDeleted` nulo) |
| `HOM-47` | 1 | Z | 40·P1 | En la caja de una losa salida pulso «Start it». | No pide confirmación. El juego pasa a tus manos y delante. La línea dice «<título> is in your hands. The pile closed up behind it.». En «Library» figura como «Playing». | Pantalla; copia de la base: `plan_entries.syncDeleted` no nulo, `state_events.type = 'started'` |
| `HOM-48` | 2 | Z | 40·P1 | Tras `HOM-47` con un juego del Plan sin playthroughs y sin plataforma oficial, miro la plataforma del playthrough creado. | **SOSPECHA:** es «Steam» (`src/renderer/src/components/home/shelf/shelfMoves.ts`), aunque cambiar a Playing desde su página da la primera plataforma oficial o «PC» (`src/renderer/src/lib/statusChange.ts`). Lo correcto: la misma regla en las dos puertas. | Copia de la base: `playthroughs.playedPlatform` |
| `HOM-49` | 2 | Z | 40·P1 | Apunto en el Plan, sin fijar, un juego salido hace 10 días con fecha de día. Abro su caja en la puerta. | Dice «At the door», «Out since <fecha>, 10 days ago. It has been in your Plan for N days.». Botones «Put it on the pile» y «Start it». | Pantalla |
| `HOM-50` | 1 | Z | 40·P1 | En esa caja pulso «Put it on the pile». | Va a la pila al final. La línea dice «<título> is on the pile, <ordinal> from the top.». | Pantalla; copia de la base: `plan_entries.pinnedAt` |
| `HOM-51` | 1 | Z | 40·P1 | En la caja de un juego de la puerta pulso «Start it». | Pasa a tus manos sin confirmación. La línea dice «<título> went straight from the door into your hands.». | Pantalla; copia de la base: `state_events` |
| `HOM-52` | 2 | Z | 40·P1 | Apunto en el Plan, sin fijar, un juego que sale dentro de 20 días con fecha de día. Abro su caja. | Dice «On order» y «Out on <fecha>, in 20 days. It will be at the door that morning.». Botón «Put it on the pile». | Pantalla |
| `HOM-53` | 2 | Z | 50·P2 | Tengo 10 juegos del Plan sin fijar salidos en los últimos 60 días. | La puerta enseña 8, repartidos en dos montones. Faltan los dos más antiguos. | Pantalla |
| `HOM-54` | 2 | Z | 50·P2 | Tengo 6 juegos del Plan sin fijar que salen en los próximos 90 días. | Salen 4 pedidos, los más cercanos. | Pantalla |
| `HOM-55` | 2 | Z | 40·P1 | Apunto en el Plan un juego con fecha de salida de mes o año, sin fijar. | No sale ni en la puerta ni en los pedidos. | Pantalla |
| `HOM-56` | 3 | Z | 40·P1 | Recorro con el ratón un pedido, un paquete de la puerta y una losa con tiempo. | Tooltips «<fecha>, in N days», «out N days ago» (o «out today») y «about X hours for you, <span>» (o «…at the usual length…»). | Pantalla |
| `HOM-57` | 2 | Z | 50·P2 | Abro la caja de una losa con tiempo y la de debajo con tiempo. | La de debajo dice «Started tonight, the credits would come around <fecha>.» y «<A> would land before that.», nombrando las losas de encima. | Pantalla |
| `HOM-58` | 2 | Z | 50·P2 | Busco una losa tan fina que su nombre va aparte, a la derecha. Pulso el nombre. | Abre la caja de esa losa. | Pantalla |

#### §15.3.6 Arrastrar y soltar

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `HOM-59` | 1 | Z | 40·P1 | Arrastro una losa salida de la pila hasta el alféizar. | Mientras arrastro, el alféizar y la ventana tienen contorno a trazos y la línea dice «Let go here to start it.». Al soltar sale «Start <título>?» con «Not now» y «Start it». | Pantalla |
| `HOM-60` | 1 | Z | 40·P1 | Tras `HOM-59`, pulso «Start it». | El juego pasa a tus manos. La línea dice «<título> is in your hands. The pile closed up behind it.». | Pantalla; copia de la base: `state_events.type = 'started'` |
| `HOM-61` | 1 | Z | 40·P1 | Tras `HOM-59`, pulso «Not now». Repito y cierro con Escape. Repito y cierro con un clic fuera. | Las tres veces la línea dice «<título> stays where it was.». Nada cambia. | Pantalla; copia de la base sin cambios |
| `HOM-62` | 1 | Z | 40·P1 | Arrastro una losa de la pila a la ventana, encima del cielo (no al alféizar). | Se comporta igual que el alféizar: pide «Start <título>?». | Pantalla |
| `HOM-63` | 1 | Z | 40·P1 | A 1920 px (pila a la derecha, sobre la ventana), arrastro la cuarta losa hacia arriba y la suelto un poco por encima de la primera, para ponerla arriba del todo. | **SOSPECHA:** sale «Start <título>?» porque esa zona es la ventana (`PileTower.tsx`, `ShelfWindow.tsx`). Lo correcto: que se reordene arriba del todo, o que la zona no acepte. | Pantalla |
| `HOM-64` | 1 | Z | 40·P1 | Arrastro la tercera losa entre la primera y la segunda. | Aparece una marca ámbar de inserción. Al soltar, la losa queda segunda y la línea dice «<título> is second on the pile.». | Pantalla; copia de la base: `plan_entries.pinnedAt` |
| `HOM-65` | 2 | Z | 40·P1 | Arrastro una losa y la suelto en su mismo sitio. | No pasa nada: ni mensaje ni toast. | Pantalla |
| `HOM-66` | 1 | Z | 40·P1 | Arrastro una losa a la balda de la puerta. | La línea dice «Let go here to take it off the pile.». Al soltar dice «<título> is off the pile. It stays in your Plan.». | Pantalla; copia de la base: `plan_entries.pinnedAt` nulo |
| `HOM-67` | 1 | Z | 40·P1 | Arrastro un paquete de la puerta a la pila, entre dos losas. | Queda fijado en esa posición. La línea dice «<título> is on the pile, <ordinal> from the top.». | Pantalla; copia de la base |
| `HOM-68` | 1 | Z | 40·P1 | Arrastro un paquete de la puerta al alféizar y confirmo. | La línea dice «<título> went straight from the door into your hands.». | Pantalla; copia de la base |
| `HOM-69` | 2 | Z | 40·P1 | Arrastro un pedido (aún sin salir) a la pila. | Se fija aunque no haya salido. | Pantalla; copia de la base |
| `HOM-70` | 2 | Z | 40·P1 | Arrastro una losa sin salir al alféizar. | El alféizar no se marca como válido. Al soltar dice «It went back where it was.». No se crea ningún evento. | Pantalla; copia de la base |
| `HOM-71` | 1 | Z | 40·P1 | Arrastro el juego de delante de tus manos a la balda del año. | La línea dice «Let go on the shelf: finished.». Al soltar, el juego pasa a la balda **sin pedir confirmación**, salen chispas y la línea dice «<título> is on the shelf, and its building has its roof: N finished this year.». | Pantalla; copia de la base: `state_events.type = 'completed'` |
| `HOM-72` | 1 | M | 40·P1 | Con Lantern Hollow en marcha, arrastro su caja a la balda del año. | **SOSPECHA:** lo marca Beaten sin confirmación con la sesión abierta. Lo correcto: que pida confirmación al menos con una sesión viva. Apuntar también qué pasa con la sesión. | Pantalla; copia de la base: `state_events`, `sessions.endedAt` |
| `HOM-73` | 2 | Z | 40·P1 | Arrastro una caja de tus manos a la pila. Después a la puerta. | Ninguna zona se marca. Al soltar dice «It went back where it was.». | Pantalla |
| `HOM-74` | 2 | Z | 40·P1 | Intento arrastrar un lomo de la balda, un cartucho enchufado y el nombre aparte de una losa fina. | No arrastra ninguno. El lomo y el nombre abren su caja al soltar; el cartucho también. | Pantalla |
| `HOM-75` | 2 | Z | 40·P1 | Arrastro una losa por la pantalla y, sin soltar, pulso Escape. | El arrastre se cancela. La línea dice «It went back where it was.». La caja no se abre ni Home cambia de vista. | Pantalla |
| `HOM-76` | 2 | Z | 40·P1 | Pulso una losa y muevo el ratón 5 px antes de soltar. | Cuenta como clic: abre la caja (umbral de 7 px, `shelfDrag.ts`). | Pantalla |
| `HOM-77` | 3 | Z | 40·P1 | Arrastro una losa y la suelto fuera de cualquier zona. | Mientras está fuera la línea dice «Carry it to a place with a dashed outline.». Al soltar, «It went back where it was.». | Pantalla |
| `HOM-78` | 3 | Z | 40·P1 | Justo al soltar una losa ya movida, compruebo que no se abre su caja. | No se abre: el clic tras un arrastre se ignora. | Pantalla |
| `HOM-79` | 3 | M | 40·P1 | Intento arrastrar una losa con el dedo en una pantalla táctil. | BLOQ por entorno: la máquina no tiene pantalla táctil. Haría falta un toque real. Esperado: el toque abre la caja y no arrastra. | — |
| `HOM-80` | 2 | Z | 40·P1 | Mientras un movimiento está en curso (justo tras soltar), intento arrastrar otra pieza y abrir otra caja. | No arranca otro arrastre. En la caja abierta, los botones salen desactivados hasta que acaba el movimiento. | Pantalla |

#### §15.3.7 Mensajes, Undo y línea de estado

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `HOM-81` | 1 | Z | 40·P1 | Tras empezar desde la pila (`HOM-60`), pulso «Undo» en el toast. | El juego vuelve a su sitio en la pila. La línea y un toast dicen «<título> is back on the pile. Its days in your Plan start counting again today.». | Pantalla; copia de la base: el `started` creado ya no existe, `plan_entries` viva con `plannedAt` de hoy |
| `HOM-82` | 1 | Z | 40·P1 | Tras empezar un juego de la puerta, pulso «Undo». | Dice «<título> is back in your Plan. Its days there start counting again today.». Vuelve a la puerta. | Pantalla; copia de la base: `plan_entries.plannedAt` |
| `HOM-83` | 1 | Z | 40·P1 | Tras «Finished it» (`HOM-24`), pulso «Undo». | Vuelve a tus manos en Playing. Dice «<título> is back where it was.». | Pantalla; copia de la base: el `completed` ya no existe |
| `HOM-84` | 1 | Z | 40·P1 | Tras «Set it down», pulso «Undo». | Vuelve a tus manos en Playing. | Pantalla; copia de la base |
| `HOM-85` | 2 | Z | 40·P1 | Tras quitar una losa de la pila, pulso «Undo». | Vuelve a su sitio. Dice «<título> is back on the pile, in its place. The pile now counts one pin as made today.». | Pantalla; copia de la base: `plan_entries.pinnedAt` |
| `HOM-86` | 2 | Z | 40·P1 | Tras reordenar la pila, pulso «Undo». | El orden vuelve a ser el de antes. | Pantalla; copia de la base |
| `HOM-87` | 2 | Z | 40·P1 | Tras un movimiento, espero sin tocar nada y cronometro el toast. | El toast con «Undo» desaparece a los 10 s (± 1 s). | Pantalla, cronometrada |
| `HOM-88` | 2 | Z | 40·P1 | Tras un movimiento, cronometro el mensaje ámbar de la línea de estado. | Desaparece a los 12 s (± 1 s) y la línea vuelve a sus enlaces. | Pantalla, cronometrada |
| `HOM-89` | 2 | Z | 40·P1 | Pulso «Undo» dos veces seguidas, muy rápido. | Deshace una sola vez. No hay error ni un segundo deshacer. | Pantalla; copia de la base |
| `HOM-90` | 2 | Z | 40·P1 | Con P1 jugado hoy, miro la línea de estado sin mensajes. | Enlaces «Played today», «Last two weeks: <horas> in N games» y la racha. Cada uno lleva a «Sessions» o «Stats». | Pantalla |
| `HOM-91` | 2 | Z | 40·P1 + reloj +3 días | Sin jugar en tres días, miro la línea de estado. | El primer enlace dice «3 days since your last session». | Pantalla |
| `HOM-92` | 2 | Z | 40·P1 | Comparo la cifra de «Last two weeks» con la suma de las sesiones medidas de hoy y los 13 días anteriores. | Coinciden (`src/shared/domain/home/homeCommon.ts`). | Pantalla; copia de la base: suma de `sessions.durationSec` con `source = 'measured'` |
| `HOM-93` | 3 | Z | 40·P1 | Juego solo hoy, después de no haber jugado ayer, y miro la racha. | **SOSPECHA:** dice «On a 1-day run» (`homeCommon.ts`). Lo correcto: no hablar de racha con un solo día. | Pantalla |
| `HOM-94` | 2 | Z | 40·P1 | Tras tres días seguidos de juego y uno sin jugar, miro la racha anterior. | Dice «Last run: 3 days in a row, <mes> <d1> to <d3>». | Pantalla |
| `HOM-95` | 2 | Z | 50·P3 | Con un logro de fecha fiable en un juego reciente, pulso «Latest achievement: <nombre>, <juego>». | Abre la página del juego en la pestaña de logros, con ese logro a la vista y parpadeando. | Pantalla |
| `HOM-96` | 3 | Z | 30·P0 + un juego Unplayed | Con un solo juego sin sesiones, logros ni rachas, miro la línea de estado. | Dice «Drag a game to another place, or click one to turn its box over.». | Pantalla |

#### §15.3.8 Notas en el papel

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `HOM-97` | 1 | Z | 40·P1 | En el papel del juego de delante, que tiene sesiones, escribo «Second boss, left door» y pulso «Save». | La nota sale en el papel con su fecha. El campo pasa a decir «Written. Anything else?». | Pantalla; copia de la base: `sessions.note` de la última sesión |
| `HOM-98` | 1 | Z | 40·P1 | Escribo otra nota en el mismo juego sin jugar entre medias. | Se añade debajo de la anterior en la misma sesión, separada por un salto de línea. | Copia de la base: `sessions.note` con dos líneas |
| `HOM-99` | 2 | Z | 40·P1 | Intento guardar una nota vacía y otra de solo espacios. | No se guarda nada. | Copia de la base sin cambios |
| `HOM-100` | 2 | Z | 40·P1 | Pego un texto de 300 caracteres con comillas, emoji y letras no latinas. | El campo se queda en 200 caracteres. Se guarda exactamente lo que se ve. | Copia de la base: `sessions.note` |
| `HOM-101` | 2 | Z | 40·P1 | Miro el papel de un juego delantero sin sesiones. | Dice «Notes go on a session. Play it once and the slip is yours.» y no hay campo. | Pantalla |
| `HOM-102` | 2 | Z | 40·P1 | Con un juego con 4 notas en sesiones distintas, miro el papel. | Salen las 2 más recientes, la más vieja arriba. | Pantalla |
| `HOM-103` | 2 | Z | 40·P1 | Con la base en solo lectura (BLOQ por entorno si no se puede provocar un fallo de escritura), guardo una nota. | **SOSPECHA:** no hay ningún aviso (`HandsBay.tsx`, sin `onError`). Lo correcto: un error visible y el texto conservado. | Pantalla |

#### §15.3.9 Umbrales de días, con el reloj de la máquina

Cada fila mueve el reloj (§4.7) sin red cuando el salto pasa de unos días. Al acabar, se vuelve a la hora real.

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `HOM-104` | 2 | Z | 40·P1 + reloj +59 días, sin red | Un juego en Playing jugado por última vez «hoy» (antes del salto). Abro «Home». | Su caja **no** está apagada: sin `data-cold`. | DOM: `data-cold`; pantalla |
| `HOM-105` | 2 | Z | 40·P1 + reloj +60 días, sin red | Igual. | Sigue sin apagar (la regla es «más de 60», `shelf.ts`). | DOM |
| `HOM-106` | 2 | Z | 40·P1 + reloj +61 días, sin red | Igual. | Se pinta apagada (`data-cold`, brillo bajado). Sus botones y su título siguen enteros y legibles. | DOM; pantalla |
| `HOM-107` | 2 | Z | 40·P1 + reloj +61 días, sin red | Lanzo ese juego desde fuera. | Mientras está vivo deja de estar apagado. | DOM |
| `HOM-108` | 2 | Z | 40·P1 + reloj +44 días, sin red | Un endless en Resting jugado «hoy». | Sigue enchufado. | Pantalla |
| `HOM-109` | 2 | Z | 40·P1 + reloj +45 días, sin red | Igual. | Sigue enchufado (≤ 45). | Pantalla |
| `HOM-110` | 2 | Z | 40·P1 + reloj +46 días, sin red | Igual. | Ya no sale en Home. | Pantalla |
| `HOM-111` | 3 | Z | 40·P1 + reloj +13, +14 y +15 días | Miro el tono del cartucho de ese endless en cada salto. | Encendido con 13 y 14 días; templado con 15. | Pantalla, comparando capturas |
| `HOM-112` | 3 | Z | 40·P1 + reloj +29, +30 y +31 días, sin red | Igual. | Templado con 29 y 30; apagado con 31. | Pantalla |
| `HOM-113` | 2 | Z | 40·P1 | Apunto sin fijar un juego que salió hace 59 días, con fecha de día. | Sale en la puerta: «out 59 days ago». | Pantalla |
| `HOM-114` | 2 | Z | 40·P1 + reloj +1 día | Tras `HOM-113`. | Sale en la puerta con «out 60 days ago». | Pantalla |
| `HOM-115` | 2 | Z | 40·P1 + reloj +2 días | Tras `HOM-113`. | Ya no sale ni en la puerta ni en los pedidos. Sigue en «Plan». | Pantalla |
| `HOM-116` | 2 | Z | 40·P1 + reloj a las 23:59 del día antes de la salida | Un juego apuntado sin fijar que sale mañana, con fecha de día. Espero a que pase la medianoche sin tocar nada. | Antes de la medianoche está en «On order» con «in 1 day». Como mucho un minuto después de la medianoche pasa a la puerta con «out today» y el avión aterriza. | Pantalla; DOM: `data-plane-course` |
| `HOM-117` | 2 | Z | 40·P1 | Apunto sin fijar un juego que sale dentro de 90 días, con fecha de día. | Sale en «On order» con «in 90 days». | Pantalla |
| `HOM-118` | 2 | Z | 40·P1 | Igual, con uno que sale dentro de 91 días. | No sale en Home. | Pantalla |
| `HOM-119` | 3 | Z | 40·P1 + reloj +2, +3 y +4 días | Un juego delantero jugado «hoy». Miro la grúa de su obra en la ciudad. | `data-crane="working"` con 2 y 3 días; `"still"` con 4. | DOM: `data-crane` |

#### §15.3.10 Grosor, ritmo y balda del año

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `HOM-120` | 2 | Z | 50·P3 | Mido con el DOM el ancho del lomo de un terminado con 10 h. | 24 px (10 × 2,4, `shelf.ts`). | DOM: ancho del botón `data-spine` |
| `HOM-121` | 2 | Z | 50·P3 | Comparo dos lomos de este año con 26 h y 27 h. | El de 26 h (62 px) no es `wide`; el de 27 h (65 px) es `wide`, con título y horas en horizontal (`spineSize.ts`). | DOM: `data-spine` |
| `HOM-122` | 2 | Z | 50·P3 | Comparo dos lomos con 6 h y 6,5 h. | El de 6 h (14 px) es `art`; el de 6,5 h (16 px) es `vertical` si su título cabe entero, y si no, `art`. | DOM: `data-spine` |
| `HOM-123` | 2 | Z | 50·P3 | Mido una losa de la pila con HLTB main de 100 h y ratio 1. | 240 px. | DOM: alto de `data-slab` |
| `HOM-124` | 2 | Z | 40·P1 | Con 7 juegos terminados con HLTB y horas, abro la caja de una losa con tiempo. Termino un octavo y la vuelvo a abrir. | Con 7 dice «at the usual length» y no hay spec «For you». Con 8 dice «for you» y aparece «For you» (`RATIO_MIN_SAMPLE`). | Pantalla |
| `HOM-125` | 2 | Z | 50·P3 | Abro la caja de una losa con 4 o menos tardes de duración estimada, y otra con más. | La primera habla en tardes («three evenings»); la segunda, en semanas («six and a half weeks»). | Pantalla |
| `HOM-126` | 2 | Z | 50·P3 | Miro la balda con un juego terminado dos veces este año. | Salen dos lomos de ese juego. | Pantalla; copia de la base: dos `state_events.type = 'completed'` en dos playthroughs |
| `HOM-127` | 2 | Z | 50·P3 | Miro la balda con un juego terminado el año pasado. | No está en la balda del año. Sí está en el mueble («Step back»). | Pantalla |
| `HOM-128` | 2 | Z | 50·P3 | Miro un juego terminado este año con precisión de fecha «unknown» (sin fecha). | No sale en la balda. | Pantalla; copia de la base: `state_events.datePrecision` |
| `HOM-129` | 2 | Z | 40·P1 + reloj a 31-dic 23:58 | Termino un juego con «Finished it» a las 23:59. Espero a la medianoche. | Antes: lomo en la balda de ese año. Tras la medianoche, la balda es del año nuevo y está vacía; el lomo está en el mueble, en el año anterior. | Pantalla |
| `HOM-130` | 3 | Z | 40·P1 + reloj a 31-dic | Miro el hueco del final de la balda. | Dice «room for the last day of <año>» si cabe. En otro día dice «room for the N days left in <año>». | Pantalla |
| `HOM-131` | 2 | Z | 50·P2 | Con muchos terminados este año, miro la balda. | Hace scroll horizontal y empieza por el final, con lo último terminado a la vista. La página no tiene scroll horizontal. | Pantalla |
| `HOM-132` | 2 | Z | 50·P3 | Con un juego cuyo playthrough tiene `completed` y después `started` en el mismo playthrough (fila a propósito), miro Home. | **SOSPECHA:** sale a la vez en tus manos y en la balda (`shelf.ts`, `completionOf` coge el último `completed` aunque haya eventos después). Lo correcto: un solo sitio. | Pantalla; copia de la base: `state_events` |

#### §15.3.11 La ciudad y el cielo

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `HOM-133` | 2 | Z | 40·P1 | Con la app recién abierta, voy a «Home» la primera vez. | Los edificios suben una vez (unos 0,9 s). `data-city-arrival` termina en hecho. | Pantalla; DOM |
| `HOM-134` | 2 | Z | 40·P1 | Tras `HOM-133`, voy a «Library» y vuelvo. | Los edificios no vuelven a subir. | Pantalla; DOM |
| `HOM-135` | 2 | Z | 40·P1 | Cierro la app y la vuelvo a abrir. | La ciudad aparece al instante desde el modelo guardado (`data-city-source`). Solo suben los edificios nuevos. | DOM; `localStorage['afterplay-city-model']` en la ventana |
| `HOM-136` | 2 | Z | 40·P1 | Borro `afterplay-city-model` de `localStorage` y la base IndexedDB `afterplay-city` con la consola del conductor. Recargo. | La ciudad se reconstruye sin errores y el modelo se vuelve a escribir en unos 2 s. | DOM; consola |
| `HOM-137` | 2 | Z | 40·P1 | Termino un juego con «Finished it» y miro su edificio en los 30 s siguientes. | El edificio tiene tejado y salen chispas de tejado una vez. | Pantalla |
| `HOM-138` | 2 | Z | 50·P2 | Cambio el tamaño de la ventana durante 3 s seguidos y suelto. | La ciudad no se recoloca mientras dura el cambio. Se asienta una sola vez, sin volver a subir. | Pantalla; DOM: `data-resized` |
| `HOM-139` | 2 | Z | 40·P1 | Paso el ratón por un edificio de este año, por la obra del juego de delante y por la torre de un endless. Pulso cada uno. | Tooltips «<hm>, finished <fecha>», «going up: …» y «<hm> and no roof: there are no credits to reach». Cada clic abre su caja (lomo, juego en tus manos, enchufado). | Pantalla |
| `HOM-140` | 2 | Z | 50·P2 | Pulso un edificio de un año anterior. | Abre la caja del mueble con «On the bookcase, <año>». | Pantalla |
| `HOM-141` | 3 | Z | 50·P2 | Con la ciudad guardada, recargo y pulso un edificio de un año anterior en el primer segundo. | **SOSPECHA:** el tooltip sale pero el clic no abre nada hasta que llegan los datos del mueble (`City.tsx`). Lo correcto: que abra o que no parezca pulsable. | Pantalla |
| `HOM-142` | 2 | Z | 40·P1 | Con Tab recorro toda la estantería. | Llego a todas las piezas y botones de la escena. **SOSPECHA:** no hay forma de abrir un edificio con teclado (la ventana es `aria-hidden`); confirmar además que ningún elemento enfocable queda dentro de ella. | Pantalla; árbol de accesibilidad |
| `HOM-143` | 3 | Z | 40·P1 | Dejo Home abierta 3 minutos sin tocar nada (con el ambiente a 0). | El primer evento del cielo llega entre 20 y 55 s; los siguientes, separados entre 35 y 100 s; nunca dos iguales seguidos. | DOM: `data-sky-moment` con hora |
| `HOM-144` | 3 | Z | 40·P1 | Minimizo la ventana 2 minutos y la vuelvo a abrir. | Mientras estaba oculta no hubo eventos del cielo. | DOM |
| `HOM-145` | 3 | Z | 40·P1 + reloj a una noche de luna llena y luego de luna nueva | Abro «Home» en cada fecha. | `data-moon` cambia con la fecha y la luna dibujada coincide con la fase de esa noche. | DOM: `data-moon`; pantalla |
| `HOM-146` | 3 | Z | 40·P1 | Con un juego del Plan que sale hoy, miro el avión. | Aterriza (`data-plane-course` de aterrizaje). Sin nada en los próximos 90 días, pasa alto. | DOM |

#### §15.3.12 El mueble («Step back»)

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `HOM-147` | 2 | Z | 50·P2 | Pulso «Step back: all N». | Sale «The bookcase» arriba del todo, con el foco en «Back to tonight». | Pantalla; foco |
| `HOM-148` | 2 | Z | 50·P2 | En el mueble pulso Escape. Repito con «Back to tonight». | Las dos vuelven a la estantería. El foco queda en «Step back», a la vista. | Pantalla; foco |
| `HOM-149` | 2 | Z | 50·P2 | En el mueble abro una caja y pulso Escape una vez. | Se cierra solo la caja; sigo en el mueble. Un segundo Escape vuelve a la estantería. | Pantalla |
| `HOM-150` | 2 | Z | 50·P2 | En el mueble abro Ctrl K y pulso Escape. | Se cierra la paleta; sigo en el mueble. | Pantalla |
| `HOM-151` | 2 | Z | 50·P2 | Cuento las cajas del mueble y las comparo con la N de «Step back». | Coinciden. **SOSPECHA** si no: la N sale de la estantería y el mueble de Stats (`src/shared/domain/home/bookcase.ts` frente a `shelf.ts`). | Pantalla |
| `HOM-152` | 2 | Z | 50·P3 | Con terminados cuya fecha es posterior a hoy (reloj atrasado un año tras terminarlos), comparo «Step back» y el mueble. | **SOSPECHA:** el mueble alarga los años hasta el futuro y la N no cuenta esos juegos. Lo correcto: las mismas cajas en los dos. | Pantalla |
| `HOM-153` | 2 | Z | 50·P3 | Con todos los terminados sin fecha, busco «Step back». | **SOSPECHA:** no aparece y el aviso «N finished games have no date, so they have no place here.» queda inalcanzable. Lo correcto: una forma de ver el aviso. | Pantalla |
| `HOM-154` | 2 | Z | 50·P2 | Cambio a «In towers» y vuelvo a «On the shelves». Salgo y entro otra vez. | Cambia la disposición. Al volver a entrar está en «On the shelves» (no se guarda). | Pantalla |
| `HOM-155` | 2 | Z | 50·P2 | En «In towers» pulso la etiqueta de un año. | Pasa a «On the shelves», centra la pestaña de ese año y adelanta sus lomos durante unos 1,8 s. | Pantalla, cronometrada |
| `HOM-156` | 2 | Z | 50·P2 | En «On the shelves», con el foco en un lomo, uso ←, →, ↑, ↓, Inicio y Fin. | ←/→ van al anterior o siguiente (pestañas de año incluidas); ↑/↓ a la balda de encima o de debajo; Inicio y Fin a la primera y la última. Tab sale del mueble con una sola parada. | Foco |
| `HOM-157` | 2 | Z | 50·P2 | En «In towers» uso las flechas. | ↑/↓ cambian de piso y ←/→ de torre, al piso más cercano en altura. Las etiquetas de año se alcanzan con Tab normal. | Foco |
| `HOM-158` | 2 | Z | 50·P3 | Abro la caja de un juego terminado por segunda vez, emulado y con todos los logros. | Dice «This is the second time you finished it. …», «You played it on an emulator, which is why it stands in a short grey case.» y «Every achievement unlocked: that is the gold line on its spine.». Specs «Played», «Usual length» y «Achievements X of Y», más «Open game». No hay botones de acción. | Pantalla |
| `HOM-159` | 3 | Z | 50·P2 | Con más de 16 años de terminados (P2 lleva seis; se añaden en P3), miro «In towers». | Las etiquetas se acortan a «’24». El texto informativo no se trunca. | Pantalla |
| `HOM-160` | 3 | Z | 50·P2 + reducir movimiento | Activo «reducir movimiento» en Windows y entro en el mueble. | No hay animación de entrada ni botón «Light it again» / «Build them again». | Pantalla |
| `HOM-161` | 2 | Z | 30·P0 + un juego Playing | Con nada terminado, miro la balda y busco «Step back». | No hay «Step back». La balda dice «Nothing finished yet this year. …». | Pantalla |
| `HOM-162` | 2 | Z | 50·P2 | Tamaño de ventana 1000×700 en la estantería y en el mueble. | Ni la estantería ni el mueble tienen scroll horizontal de página. | Pantalla |

#### §15.3.13 Avisos, reglas de diseño y vocabulario

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `HOM-163` | 2 | Z | 40·P1 + dos sesiones de EmuFalso sin asignar | Abro «Home». | Arriba sale «2 emulator sessions are waiting for their game», «Assign them so their time counts for the right game.» y «Assign in Sessions», que lleva a «Sessions». Con una sola, en singular. | Pantalla |
| `HOM-164` | 2 | Z | 40·P1 + claves de IGDB borradas en Settings (volver al punto de control después) | Abro «Home». | Sale «Game search needs your IGDB keys», «Without them Afterplay cannot look up games or fetch their artwork.» y «Open Integrations», que abre Settings › Integrations. | Pantalla |
| `HOM-165` | 3 | Z | 40·P1 | Busco cómo cerrar o descartar los avisos de Home. | No se pueden descartar: desaparecen solo al resolverse la causa. Si se ve como roce, apuntarlo. | Pantalla |
| `HOM-166` | 2 | Z | 50·P2 | Recorro la estantería, todas las cajas, la línea de estado, el mueble y sus cajas, buscando palabras como abandoned, dust, forgotten, neglected o stale. | No aparece ninguna (§2.5). | Texto visible de la pantalla |
| `HOM-167` | 2 | Z | 40·P1 + reloj +61 días, sin red | Miro la caja apagada de `HOM-106` y su caja dada la vuelta. | El juego apagado no se presenta como abandonado: el texto habla de días en tus manos, no de olvido. **SOSPECHA:** el apagado (brillo al 60 %) puede leerse como «abandonado»; se apunta como roce si una persona lo lee así. | Pantalla |
| `HOM-168` | 3 | Z | 50·P2 | Miro la leyenda del mueble «faded with the years» y el color de los lomos de seis años atrás. | Recuperan el color con el ratón y con el foco. **SOSPECHA:** «faded» roza la regla de §2.5; se apunta si comunica abandono. | Pantalla |
| `HOM-169` | 2 | Z | 40·P1 | Tras «Set it down» de un juego normal, busco ese juego en Home. | No está en ningún sitio de Home. Tiene que seguir en «Library» como «Resting», sin perder horas ni sesiones. | Pantalla; copia de la base: `sessions` intactas |
| `HOM-170` | 2 | Z | 50·P2 | Busco en Home un juego dropped con muchas horas. | No sale en ningún sitio, ni apagado (`shelf.ts`). | Pantalla |
| `HOM-171` | 3 | Z | 50·P2 | Recorro Home y el mueble buscando letra pixelada. | Ninguna fuente es de mapa de bits ni pixelada. | Pantalla, ampliada |
| `HOM-172` | 2 | Z | 40·P1 + reducir movimiento | Activo «reducir movimiento» en Windows y abro «Home». Hago un movimiento y un «Finished it». | Sin vida del cielo, sin subida de la ciudad, sin chispas, sin parpadeo de la grúa ni giro; la escena queda quieta. | Pantalla; DOM: `data-sky-life` |
| `HOM-173` | 3 | Z | 40·P1 | Abro la caja de una losa, pulso «Open in Plan» y miro cómo se llama allí lo mismo. | **SOSPECHA de vocabulario:** en Home es «the pile» / «pinned» / «Take it off the pile» y en «Plan» es «Up next». Lo correcto (§2.5, una palabra por cosa): el mismo nombre en las dos. | Pantalla |
| `HOM-174` | 3 | Z | 40·P1 | Comparo «Set it down» de Home con el estado que queda en la página del juego. | **SOSPECHA de vocabulario:** Home dice «Set it down»; la página dice «Resting» y su formulario, «Rest». Lo correcto: una palabra. | Pantalla |
| `HOM-175` | 3 | Z | 40·P1 | Comparo «evenings» de la caja con «sessions» en «Sessions» y «sitting» en la página del juego. | **SOSPECHA de vocabulario:** tres palabras para lo mismo. Apuntar si confunde. | Pantalla |
| `HOM-176` | 3 | Z | 40·P1 | Comparo el formato de duración en el tooltip de un lomo («<hm>») y en «Last two weeks: …». | Los dos siguen el formato único `2h 30m`, `45m`, `12h` (§2.5). Con cero horas, que ninguno diga «0h» donde el otro dice «0m». | Pantalla |
| `HOM-177` | 3 | Z | 40·P1 | Con el lector de pantalla (Narrador) recorro las piezas de la estantería. | Cada pieza tiene un nombre que dice qué es y dónde está, como «<título>, at the door». | Narrador |
| `HOM-178` | 3 | Z | 50·P2 | Con una losa fina, recorro con Tab la losa y su nombre aparte. | **SOSPECHA:** hay dos paradas de tabulación para la misma losa, y el nombre aparte no se puede arrastrar ni tiene nombre accesible propio. | Foco; árbol de accesibilidad |
| `HOM-179` | 3 | Z | 50·P2 | Con 60 lomos este año y 30 losas, paso el ratón de un extremo a otro de la balda en 1 s. | Los tooltips siguen al ratón sin tirones. **SOSPECHA:** un tooltip por pieza (`src/renderer/src/components/home/shelf/piece.ts`) podría ir lento. | Pantalla; rendimiento de la ventana |

### §15.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| Con solo juegos en el Plan, Home enseña el onboarding y esconde la pila | `src/renderer/src/screens/Home.tsx`, `src/main/db/queries/games/getGames.ts` | `HOM-02` |
| Durante la carga se pintan los textos de vacío | `src/renderer/src/screens/Home.tsx` | `HOM-03` |
| Muchas cajas en tus manos desbordan o se vuelven ilegibles | `src/renderer/src/components/home/shelf/HandsBay.tsx` | `HOM-06` |
| Un «Continue» o «Play» fallido desde la caja se pierde al cerrarse | `src/renderer/src/components/home/shelf/ShelfScene.tsx` | `HOM-31`, `HOM-32` |
| Apóstrofos mezclados en los errores de lanzar | `src/renderer/src/components/home/shelf/usePlay.ts` | `HOM-34` |
| Empezar desde Home pone la plataforma «Steam» | `src/renderer/src/components/home/shelf/shelfMoves.ts` | `HOM-48` |
| Soltar sobre la torre de la pila empieza el juego | `src/renderer/src/components/home/shelf/PileTower.tsx`, `ShelfWindow.tsx` | `HOM-63` |
| «Finished it» por arrastre sin confirmación, también con sesión viva | `src/renderer/src/components/home/shelf/shelfDrag.ts` | `HOM-71`, `HOM-72` |
| «On a 1-day run» | `src/shared/domain/home/homeCommon.ts` | `HOM-93` |
| Nota del papel sin aviso de error | `src/renderer/src/components/home/shelf/HandsBay.tsx` | `HOM-103` |
| Un juego terminado y retomado en el mismo playthrough sale en dos sitios | `src/shared/domain/home/shelf.ts` | `HOM-132` |
| Clic en un edificio antes de que lleguen los datos del mueble | `src/renderer/src/components/home/shelf/City.tsx` | `HOM-141` |
| Ciudad `aria-hidden` con disparadores de tooltip; sin teclado para abrir edificios | `src/renderer/src/components/home/shelf/City.tsx`, `ShelfWindow.tsx` | `HOM-142` |
| La N de «Step back» no coincide con el mueble | `src/shared/domain/home/bookcase.ts`, `src/shared/domain/home/shelf.ts` | `HOM-151`, `HOM-152` |
| Sin terminados fechados, el aviso de «no date» es inalcanzable | `src/renderer/src/components/home/bookcase/Bookcase.tsx` | `HOM-153` |
| Escape del mueble depende de un selector del DOM | `src/renderer/src/screens/Home.tsx` | `HOM-149`, `HOM-150` |
| El apagado a los 60 días y «faded with the years» rozan «nada abandonado» | `src/renderer/src/components/home/shelf/HandsBay.tsx`, `src/renderer/src/components/home/bookcase/Bookcase.tsx` | `HOM-167`, `HOM-168` |
| «pile» frente a «Up next»; «Set it down» frente a «Rest»; «evenings» frente a «sessions» | `src/renderer/src/components/home/shelf/describe.ts`, `words.ts` | `HOM-173`, `HOM-174`, `HOM-175` |
| Losa fina: nombre aparte sin `data-piece`, con doble parada de Tab | `src/renderer/src/components/home/shelf/PileTower.tsx` | `HOM-178` |
| Un tooltip por pieza, lento con muchas piezas | `src/renderer/src/components/home/shelf/piece.ts` | `HOM-179` |
