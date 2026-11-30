[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §19. Plan (`PLN`)

### §19.1 Análisis

El Plan es la lista de lo que la persona quiere jugar. Afterplay es esa lista de deseados: no lee la de nadie (§2.1). Tiene dos pestañas, una ficha por juego y un radar de secuelas.

**Rutas** (VERIFICADO: `src/renderer/src/router.tsx`):

| Ruta | Qué es | Componente |
| --- | --- | --- |
| `/plan` | La cola, «Your queue» | `src/renderer/src/screens/PlanToPlay.tsx` |
| `/plan?tab=upcoming` | El calendario de lanzamientos, «Upcoming» | `src/renderer/src/components/plan/upcoming/UpcomingTab.tsx` |
| `/plan/:id` | La ficha de un juego del Plan | `src/renderer/src/screens/PlanGameDetail.tsx` y `src/renderer/src/components/library/detail/elevation/PlanOverview.tsx` |

**Las tres estanterías de la cola** (VERIFICADO: `src/shared/planShelves.ts`, `src/renderer/src/lib/plan.ts`). Las comparte la web móvil.

- **Up next**: los fijados, por fecha de fijado ascendente y desempate por título. Se reordena a mano con arrastre, teclado o botones. Las lentes no los tocan.
- **Not out yet** (el horizonte): todos los planeados sin salir, **fijados o no**, mezclados con los descubrimientos del radar y ordenados por fecha de salida. Es la única estantería no excluyente: un fijado sin salir sale en Up next y aquí.
- **Your queue / The rest**: lo ya salido y no fijado, ordenado por una de cuatro lentes:

| Lente | Tooltip | Orden |
| --- | --- | --- |
| «Longest waiting» (por defecto) | «why is this still here?» | añadido ascendente |
| «Shortest» | «I've got tonight» | HLTB ascendente |
| «Best rated» | «which one's most worth it?» | mejor nota descendente |
| «Just added» | «what did I just note down?» | añadido descendente |

En todas las lentes, lo que no tiene el dato va al final, y el desempate es por título.

**Encima de todo, la cabecera de deuda** (VERIFICADO: `src/renderer/src/components/plan/PlanDebtHeader.tsx`, `computePlanDebt`):
- «N hours ahead» = suma de HLTB Main de los juegos no endless con estimación.
- «across N games on your Plan · M without an estimate». Los endless cuentan en N pero no suman horas ni entran en M.
- Tres cifras: «Up next», «Ready» y «Not out yet». Esta última solo aparece si hay algo sin salir en el Plan.

**Reglas de fecha de salida** (VERIFICADO: `src/shared/releaseDate.ts`). Todo en días de calendario local.

| Precisión | «¿Ha salido?» | Cuenta atrás |
| --- | --- | --- |
| Día | No ha salido mientras la fecha sea ≥ hoy: **el día del lanzamiento sigue en el horizonte** con «Out today!» | `días = fecha − hoy`. «OUT NOW» de −1 a −21; nada a −22 o menos; «Out today!» con 0; «Out tomorrow» con 1; «Out in N days» de 2 a 30 (en color de acento hasta 7); más de 30, solo la fecha |
| Mes | No ha salido mientras mes y año > los actuales | Nunca |
| Año | No ha salido mientras año > el actual | Nunca |
| Sin fecha (TBD) | Cuenta como salido: va a la cola, a la vista | Nunca; la chapa dice «No date yet» |

**Acciones de la pestaña cola:**

| Acción | Dónde | Efecto |
| --- | --- | --- |
| «Your queue» / «Upcoming» | SegmentedControl «Plan view» | `?tab=upcoming` con `replace` |
| «Refresh data» | Cabecera, solo con Plan no vacío | Vuelve a pedir notas, sinopsis, fechas y etiquetas de Steam del Plan. Progreso `done/total`, «Saving…» o «Refreshing…». El estado lo guarda el main |
| «Plan a game» | Solo en el estado vacío | Abre «Add game» en modo Plan |
| Clic en una fila o en su título | Cualquier estantería | Abre `/plan/<id>` |
| «Pin to Up next» / «Remove from Up next» | Cada fila, siempre visible | Fija o suelta |
| Asa (↑ ↓ con foco), arrastre, «Move up», «Move down» | Filas de Up next, con 2 o más | Reordena |
| «Open game», «Move down», «Remove from Up next» | Tarjeta «Up next · first in line» | Abre, cede el primer puesto, suelta |
| Cabecera de Up next o de Not out yet | — | Pliega o despliega. Up next arranca abierta; el horizonte, plegado |
| Las cuatro lentes | Cabecera de la cola | Reordenan con animación |
| Clic en una fila del radar | Horizonte | «Add game» en modo Plan con el juego elegido |
| «Not interested» | Fila del radar | Lo descarta para siempre |

**Upcoming** (VERIFICADO: `src/renderer/src/components/plan/upcoming/*`, `src/shared/upcoming.ts`, `src/main/upcoming/`):
- Caché local rellenada por una pasada de fondo:
  - 3 min tras arrancar, si la última carga buena tiene más de 20 h;
  - reintento a las 6 h tras un fallo;
  - ranking global de deseados de Steam cada 72 h.
- **Filtros**: chips «PC», «Switch», «Switch 2», «PS5» y «Xbox», guardadas por PC, de las que la última no se apaga; «For you», solo si Stats tiene muestra de etiquetas; «Hide ports».
- **Carril «Jump to»**: meses pasados (12) y «Now»: «These weeks», «Further out».
- **«These weeks»**: de hoy a +14 días. Se amplía a +35 y a −21. Tope de 8 portadas por día. Solo con interés: hype ≥ 3, ≥ 3 valoraciones o top-2500 de deseados.
- **Mes pasado**: hasta 10. **«Further out»**: hasta 24.
- **Panel «Release details»** con «Add to Plan» y «Watch trailer».
- El «hoy» de Upcoming es la medianoche UTC del día local, recalculada cada 60 s.

**Radar** (VERIFICADO: `src/main/radar/pass.ts`, `src/renderer/src/hooks/radar.ts`):
- Una pasada como mucho por semana, que busca entregas anunciadas de sagas que tienes y no tienes.
- La primera pasada no avisa; las siguientes lanzan un solo toast agrupado.
- La chapa «New» dura 7 días.

**Ficha `/plan/:id`:**
- Estado «On your Plan, since <día mes>».
- Botones «Add to library» (promocionar), «Pin to Up next» / «Up next», «Change cover / hero», «Refresh everything for this game» y «Delete game».
- Pestañas «Overview», «Achievements» y «Notes».
- El Overview tiene:
  - el solar en la calle de noche, con LengthChooser y dos vecinos terminados;
  - el titular («Out on …», «Xh for most people.» + «About Yh for you.»);
  - las cifras «Waiting», «Achievements to earn» y «Already spent»;
  - el panel «On your Plan» con su puesto en Up next, la fecha de salida y «Add spend»;
  - «Your notes»;
  - «For you», con «Talk about this game» y **lo último que Talk predijo de ese juego y su veredicto** (`src/renderer/src/components/talk/TalkGameEntry.tsx`: «What it told you, <fecha>», la frase y «It will check this against what you play.» / «Not played since …» / «It was right…» / «It was wrong…»). El veredicto se cambia en el cielo de Talk (§22).

**Ir y volver entre Plan y biblioteca:**
- «Add to library» abre el alta en modo promote y, al terminar, navega a `/games/<id>`.
- De la biblioteca al Plan se vuelve con «Move to Plan» en la ficha del juego (`src/renderer/src/components/library/detail/ActionBar.tsx`). Solo se ofrece si el juego cumple TODO esto (VERIFICADO: `src/main/db/v2/queries/common/canMoveToPlan.ts`):
  - como mucho un playthrough;
  - sin horas a mano, sin nota y sin contenido extra;
  - sin sesiones;
  - sin eventos de estado;
  - sin gastos.

**Servicios:**
- IGDB: notas, fechas, sinopsis, sagas, radar, Upcoming y alta.
- HowLongToBeat: HLTB Main, deuda y «for you».
- Tienda de Steam (pública): etiquetas, reseñas, deseados globales, demos y fechas de PC.
- Sin IGDB:
  - Upcoming dice «Upcoming needs your IGDB keys to load releases.»;
  - el radar no corre;
  - las filas dicen «No times or ratings yet — try Refresh data».

**Tiempos:**

| Qué | Valor |
| --- | --- |
| Llegada de una fila al fijar o soltar | 750 ms; la marca dura 1200 ms |
| Planeo al soltar un arrastre | 220 ms |
| Autoscroll | franja de 72 px, ≤ 16 px por frame |
| Ticker de la deuda | 900 ms |
| Montaje de la cola | 14 filas, luego tandas de 24 en tiempo libre (timeout 120 ms) |
| Haz de la tarjeta Next up | cada 10 s |
| Sondeo de Upcoming mientras corre | 3 s |
| «Hoy» de Upcoming | cada 60 s |
| `staleTime` del radar | 10 min |

### §19.2 Riesgos

1. **Bordes de fecha de salida.** Hay tres criterios de «hoy» distintos:
   - la fila y el horizonte usan días de calendario local (`releaseCountdown`);
   - la ficha usa `ceil` sobre el timestamp (`lot.ts`);
   - Upcoming usa la medianoche UTC del día local.

   Además, ni la pantalla del Plan ni la ficha tienen reloj: «hoy» se fija al montar.
2. **Reordenar Up next.** La geometría del arrastre está hecha a mano, con cicatrices de filas «volando» y puestos inalcanzables. El teclado y el arrastre fallan sin avisar (no hay `onError`). Casi no hay e2e.
3. **Un juego en dos estanterías** (fijado y sin salir) con mutaciones optimistas: un doble clic o un pin desde el horizonte con datos viejos.
4. **Upcoming con red real**: la primera carga es larga, el error puede llegar a medias y queda una caché vieja. El e2e solo usa una caché sembrada.
5. **Radar**: alta, descarte sin vuelta atrás y toast semanal. Ningún e2e.
6. **Volumen (P2, 60 en el Plan)**: el montaje por tandas, el scroll restaurado al volver de una ficha y la cicatriz del «Back to plan» que se congelaba 1-2 s.
7. **Promocionar y volver al Plan**: qué historial se conserva y la regla estricta de «Move to Plan».
8. **Reglas de diseño (§2.5)**:
   - la lente «Shortest» se anuncia con «I've got tonight»;
   - información solo en tooltips;
   - varias palabras para la misma cosa.

### §19.3 Casos

Para preparar fechas de salida concretas: en P1, los juegos del Plan se dan de alta desde el catálogo (sus fechas las pone IGDB); en P3 (§6.4) hay un juego del Plan para cada situación de fecha, con fechas generadas a propósito. Donde un caso dice «un juego del Plan con fecha de día D», es una fila de P3 o un juego de P1 al que se le mueve el reloj de la máquina (§4.7) hasta que su fecha quede a la distancia pedida. Los viajes de reloj de más de unos días van **sin red**.

#### §19.3.1 Entrar, pestañas y estados de la pantalla

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PLN-01` | 1 | Z | `30·P0` | Pulso «Plan» en la barra superior con el Plan vacío. | Se ve «0», «Nothing planned yet», «Add a game you want to play someday — it won't clutter your library.» y el botón «Plan a game». No hay «Refresh data». | Pantalla |
| `PLN-02` | 1 | Z | `30·P0` | Pulso «Plan a game». | Se abre «Add game» con «I want to play it» marcado. | Pantalla |
| `PLN-03` | 1 | Z | `30·P0` | Añado un juego del catálogo al Plan desde ese diálogo. | Desaparece el estado vacío. Se ve la cabecera de deuda y la cola con 1 fila. El H1 dice «1 game on your Plan». El juego no aparece en Games. | Pantalla; Games |
| `PLN-04` | 2 | Z | `40·P1` | Pulso «Add game» en la barra superior estando en el Plan. | El alta abre con «I want to play it» marcado (`src/renderer/src/screens/PlanToPlay.tsx`). | Pantalla |
| `PLN-05` | 2 | Z | `40·P1` | Pulso «Upcoming» en «Plan view». | La URL pasa a `#/plan?tab=upcoming`. Desaparecen el subtítulo y «Refresh data». | Barra de direcciones del conductor; pantalla |
| `PLN-06` | 2 | Z | `40·P1` | Desde Upcoming pulso «Your queue». Luego pulso Atrás (Alt+←). | Al pulsar «Your queue», la URL vuelve a `#/plan`. Atrás no vuelve a Upcoming: el cambio de pestaña usa `replace`. | Conductor |
| `PLN-07` | 2 | Z | `40·P1` | Estando en Upcoming, pulso «Plan» en la barra superior. | Vuelve a la cola (`/plan` sin parámetro). | Pantalla |
| `PLN-08` | 2 | Z | `40·P1` | Ctrl K, escribo «upcoming», Enter. | Abre `#/plan?tab=upcoming` (lugar «Plan › Upcoming»). | Pantalla |
| `PLN-09` | 2 | Z | `40·P1` | Ctrl K, escribo «up next», Enter. | Abre `#/plan` (lugar «Plan»). | Pantalla |
| `PLN-10` | 2 | Z | `40·P1` | Ctrl K, escribo tres letras de un juego del Plan, Enter. | Abre `#/plan/<id>` de ese juego, no `#/games/<id>`. | Pantalla |
| `PLN-11` | 2 | Z | `40·P1` | Abro el Plan con la app recién arrancada. | Mientras carga se lee «Loading your Plan…»; nunca aparece «Nothing planned yet» con juegos en el Plan. | Capturas cada 100 ms |
| `PLN-12` | 2 | A | `40·P1` | BLOQ por entorno: hace falta una forma de que falle la lectura del Plan sin dobles (base bloqueada o dañada, §29). Si se consigue: abro el Plan. | Se ve «Something went wrong loading your Plan. Try again in a moment.». «Try again» vuelve a pedir la lista. | Pantalla |
| `PLN-13` | 2 | Z | `40·P1` | Con todos los juegos del Plan sin salir y ninguno fijado, abro el Plan. | Se ve «Everything on your Plan is still to come.» y «Nothing here is playable tonight — open Not out yet above to see what's on the way.». La cabecera muestra «Ready» 0. | Pantalla |
| `PLN-14` | 3 | Z | `40·P1` | Abro el Plan con reducir movimiento activado en Windows. | Los bloques entran sin animación de desplazamiento; nada parpadea. | Capturas |

#### §19.3.2 Cabecera de deuda y «Refresh data»

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PLN-15` | 1 | Z | `50·P3` | Abro el Plan y leo la cifra grande. | «hours ahead» = suma de HLTB Main de los juegos del Plan no endless con estimación, con separador de miles en inglés (`1,234`). Fórmula: Σ `hltbMain` de los planeados con `endless = 0` y `hltbMain` no nulo; esperado (valor de §6.4). | Pantalla; copia de la base, tabla de juegos (`planned`, `endless`, `hltbMain`) |
| `PLN-16` | 1 | Z | `50·P3` | Leo «across N games on your Plan · M without an estimate». | N = todos los planeados, endless incluidos. M = no endless sin HLTB. Un endless sin HLTB no suma a M (`src/shared/planShelves.ts`). | Pantalla; copia de la base |
| `PLN-17` | 2 | Z | `40·P1` | Con todos los juegos del Plan con HLTB, miro la línea. | No aparece « · 0 without an estimate». | Pantalla |
| `PLN-18` | 2 | Z | `40·P1` | Fijo un juego de la cola y miro «Up next» y «Ready». | «Up next» sube 1 y «Ready» baja 1, contando desde el valor anterior en unos 900 ms. | Capturas |
| `PLN-19` | 2 | Z | `40·P1` | Sin juegos sin salir en el Plan pero con descubrimientos del radar, miro la cabecera. | No aparece la cifra «Not out yet»: el radar no cuenta en la deuda. | Pantalla |
| `PLN-20` | 2 | Z | `40·P1` | Paso el ratón por «Refresh data». | Tooltip «Re-fetch ratings, summaries, release dates and Steam tags for your Plan». | Pantalla |
| `PLN-21` | 1 | Z | `40·P1` | Pulso «Refresh data» con red. | El botón se deshabilita, el icono gira y la etiqueta pasa por `n/total`, «Saving…» o «Refreshing…». Al terminar vuelve a «Refresh data». Las filas sin datos ganan notas o HLTB si el catálogo los tiene. | Capturas; pantalla |
| `PLN-22` | 2 | Z | `50·P2` | Pulso «Refresh data», me voy a Stats y vuelvo al Plan antes de que acabe. | El botón sigue ocupado con su progreso; no vuelve a «Refresh data» hasta que el main termina. Cicatriz: `src/renderer/src/screens/PlanToPlay.tsx`, el estado viene del main. | Pantalla |
| `PLN-23` | 2 | Z | `50·P2` | Durante una pasada, intento pulsar otra vez el botón. | Está deshabilitado. No arranca una segunda pasada: el contador `done/total` no se reinicia. | Pantalla; salida de consola de la app |
| `PLN-24` | 2 | Z | `40·P1 + sin red` | Corto la red y pulso «Refresh data». | Si falla al arrancar: toast «Couldn't start the refresh.». Si falla la pasada: aparece un toast de error y el botón vuelve a su estado. Las filas conservan sus datos. | Pantalla |
| `PLN-25` | 3 | Z | `40·P1` | Con el Plan vacío pero con descubrimientos del radar, busco «Refresh data». | **SOSPECHA:** no está, porque se oculta con el Plan vacío aunque el horizonte tenga radar. Lo correcto sería explicar cómo refrescar o no necesitarlo. Apunto si es roce. | Pantalla |

#### §19.3.3 La fila de decisión y las lentes de la cola

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PLN-26` | 1 | Z | `40·P1` | Pulso en el hueco de una fila de la cola, fuera del título y de los botones. | Abre `#/plan/<id>` de ese juego. | Pantalla |
| `PLN-27` | 2 | Z | `40·P1` | Tabulo hasta el título de una fila y pulso Enter. | Abre su ficha. El título es un botón alcanzable con el teclado. | Pantalla |
| `PLN-28` | 2 | Z | `40·P1` | Paso el ratón por cada chip de una fila con todos los datos. | Tooltips: «Main Story» / «From HowLongToBeat»; «On your Plan since» con la fecha larga en inglés; «Critics · IGDB» con «From N reviews»; «Players · IGDB» con «From N ratings»; «Steam reviews» con «Positive, out of N reviews»; cada etiqueta, «Player tag on Steam». | Pantalla |
| `PLN-29` | 2 | Z | `40·P1` | Miro una fila de un juego ya salido sin notas ni HLTB. | Dice «No times or ratings yet — try Refresh data». En la columna derecha, «—» y «HLTB Main». | Pantalla |
| `PLN-30` | 2 | Z | `40·P1` | Miro la fila de un juego sin salir. | No lleva el chip «waiting …»; lleva su ReleaseBadge. | Pantalla |
| `PLN-31` | 2 | Z | `40·P1` | Escribo un porqué en las notas del Plan de un juego, con comillas y una línea de más de 200 caracteres, y vuelvo al Plan. | Se ve en cursiva con el icono de comillas, completo, sin cortar. | Pantalla |
| `PLN-32` | 3 | Z | `40·P1` | Miro la sinopsis de una fila. | Ocupa como mucho 2 líneas. La fila mide lo mismo al cargar que tras pintar la carátula. | Pantalla |
| `PLN-33` | 2 | Z | `40·P1` | Estrecho la ventana por debajo de 1024 px. | La columna grande «HLTB Main» desaparece y en la fila aparece el chip «HLTB Xh». No se pierde la cifra. | Capturas a dos anchos |
| `PLN-34` | 1 | Z | `50·P3` | Lente «Longest waiting» (la de serie). | Orden por fecha de alta en el Plan, la más antigua arriba; con la misma fecha, por título. | Pantalla; copia de la base (`addedAt`) |
| `PLN-35` | 1 | Z | `50·P3` | Pulso «Shortest». | Orden por HLTB Main ascendente. Los juegos sin HLTB, todos al final, ordenados por título. | Pantalla |
| `PLN-36` | 1 | Z | `50·P3` | Pulso «Best rated». | Orden por la mejor nota descendente. Los juegos sin ninguna nota, al final. | Pantalla |
| `PLN-37` | 2 | Z | `50·P3` | Pulso «Just added». | El más reciente arriba. | Pantalla |
| `PLN-38` | 2 | Z | `40·P1` | Cambio de lente dos veces seguidas muy rápido. | El orden final es el de la última lente; ninguna fila queda solapada ni a medio camino. | Capturas |
| `PLN-39` | 2 | Z | `40·P1` | Elijo «Best rated», abro una ficha y pulso «Back to Plan». | **SOSPECHA:** la lente vuelve a «Longest waiting» (no se guarda). Lo correcto sería conservar la elegida al volver. | Pantalla |
| `PLN-40` | 2 | Z | `40·P1` | Desde la paleta, en Ask your library, pido algo del Plan y pulso «Open in Plan». | Abre el Plan con la lente que pida la respuesta ya marcada (`state.lens`), también si el Plan ya estaba abierto. | Pantalla |
| `PLN-41` | 3 | Z | `40·P1` | Paso el ratón por «Shortest». | El tooltip dice «I've got tonight». **SOSPECHA:** choca con §2.5, que prohíbe recomendar o filtrar por el tiempo de esa noche. Lo correcto sería una pregunta sin «tonight». | Pantalla |
| `PLN-42` | 3 | Z | `40·P1` | Compruebo con Tab y aria-pressed los cuatro chips. | El grupo se llama «Sort the queue»; el chip activo tiene `aria-pressed=true` y solo uno a la vez. | Árbol de accesibilidad del conductor |

#### §19.3.4 Up next: fijar, soltar, reordenar

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PLN-43` | 1 | Z | `40·P1` | Pulso «Pin to Up next» en una fila de la cola sin fijados. | Aparecen la tarjeta «Up next · first in line» con ese juego y la sección «Up next» con 1 fila. La cola pasa a llamarse «The rest». La fila llega con su halo una sola vez. | Pantalla; capturas |
| `PLN-44` | 1 | Z | `40·P1` | Fijo tres juegos en orden A, B y C. | Up next: 1 A, 2 B, 3 C, en orden de fijado (`src/shared/planShelves.ts`). | Pantalla; copia de la base (`planPinnedAt`) |
| `PLN-45` | 1 | Z | `40·P1` | Cierro la app con «Quit» y la vuelvo a abrir. | Up next conserva el orden y los fijados. | Pantalla |
| `PLN-46` | 2 | Z | `40·P1` | Pulso «Remove from Up next» en la fila 2. | La fila vuelve a la cola con su halo **solo en la cola**, no en su sitio viejo. Cicatriz: `src/renderer/src/screens/PlanToPlay.tsx`, el parpadeo doble al fijar. | Capturas cada 50 ms |
| `PLN-47` | 2 | Z | `40·P1` | Doble clic rápido en «Pin to Up next» de una fila. | El estado final es coherente: o fijado, o no, igual en la lista y en la base, sin filas duplicadas. | Pantalla; copia de la base |
| `PLN-48` | 1 | Z | `40·P1` | Con 3 fijados, arrastro la 3 por el asa hasta el puesto 1. | Mientras arrastro, los vecinos se apartan. Al soltar, la fila planea a su hueco en unos 220 ms y el orden queda C, A, B, sin salto. | Capturas; pantalla |
| `PLN-49` | 1 | Z | `40·P1` | Con dos fijados de alturas distintas (uno con nota larga y otro sin nota), arrastro el de abajo al primer puesto, y luego el de arriba al último. | Los dos extremos son alcanzables. Cicatriz: `src/renderer/src/components/plan/UpNextList.tsx`, primer y último puesto inalcanzables con alturas distintas. | Pantalla |
| `PLN-50` | 2 | Z | `40·P1` | Suelto una fila y la vuelvo a agarrar al instante, mientras otra aún anima. | El destino es el que señalo; ninguna fila «vuela» hacia arriba antes de caer. Cicatriz: `UpNextList.tsx`, tops medidos con `offsetTop` y foto con transforms. | Capturas cada 50 ms |
| `PLN-51` | 2 | Z | `50·P2` | Con 12 fijados y la ventana a 800 px de alto, arrastro la última fila hasta pegarla al borde superior y la mantengo quieta. | La página se desplaza sola, más deprisa cuanto más metido en la franja de 72 px. La fila llega al puesto 1. | Capturas |
| `PLN-52` | 1 | Z | `40·P1` | Tabulo hasta el asa de la fila 2 y pulso ↑. | Pasa al puesto 1. El foco sigue en su asa. El lector oye «<título> moved to position 1 of N.». | Pantalla; región `aria-live` |
| `PLN-53` | 2 | Z | `40·P1` | Con el foco en el asa de la fila 1, pulso ↑. | No pasa nada y la página no se desplaza. | Pantalla |
| `PLN-54` | 2 | Z | `40·P1` | Pulso «Move down» en la fila 1 (botón de flecha). | Pasa al puesto 2. En la fila 1 «Move up» es invisible, y en la última, «Move down». | Pantalla |
| `PLN-55` | 2 | Z | `40·P1` | Con 2 o más fijados, pulso «Move down» en la tarjeta «Up next · first in line». | El 1.º y el 2.º se intercambian; la tarjeta enciende el título nuevo. | Pantalla |
| `PLN-56` | 2 | Z | `40·P1` | Con un solo fijado, miro la tarjeta y la fila. | No hay botón «Move down» en la tarjeta. La fila no tiene asa ni flechas. | Pantalla |
| `PLN-57` | 2 | Z | `40·P1` | Pulso «Remove from Up next» en la tarjeta con un solo fijado. | Desaparecen la tarjeta y la sección; la cola vuelve a llamarse «Your queue». El resto se desliza sin salto. | Capturas |
| `PLN-58` | 2 | Z | `40·P1` | Pulso «Open game» en la tarjeta. | Abre la ficha de ese juego. | Pantalla |
| `PLN-59` | 2 | Z | `40·P1` | Pliego Up next pulsando su cabecera; tabulo por la página. | La cabecera dice «first · <título>». El foco no entra en las filas plegadas (`inert`). | Pantalla; conductor |
| `PLN-60` | 3 | Z | `40·P1` | Con 8 fijados, miro la pista de la cabecera abierta. | Dice «if everything is a priority, nothing is». Con 7, «the ones you actually committed to». | Pantalla |
| `PLN-61` | 2 | Z | `40·P1 + sin red` | BLOQ por entorno salvo que cortar la red haga fallar la escritura local: hace falta forzar un fallo de `reorderUpNext`. Si se consigue: reordeno con ↑. | **SOSPECHA:** el orden vuelve atrás sin ningún aviso, mientras el anuncio ya dijo «moved to position…» (`UpNextList.tsx`, sin `onError`). Lo correcto: toast «Couldn't update Up next.» como en «Move down». | Pantalla |
| `PLN-62` | 2 | Z | `40·P1` | Fijo dos juegos y, en la copia de la base, compruebo que sus `planPinnedAt` son distintos. Después abro la ficha del segundo. | El panel dice «Second in Up next», igual que la lista. | Pantalla; copia de la base |
| `PLN-63` | 3 | Z | `50·P3` | En P3, dos juegos fijados con el mismo `planPinnedAt` y títulos en orden inverso a sus ids. Miro la lista y el panel «Up next» de la ficha de cada uno. | **SOSPECHA:** la lista desempata por título y la ficha por id; uno puede decir «First in Up next» siendo el segundo de la lista. Lo correcto: el mismo puesto en los dos sitios. | Pantalla |

#### §19.3.5 «Not out yet» (horizonte) y reglas de fecha con el reloj

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PLN-64` | 2 | Z | `40·P1` | Abro el Plan con juegos sin salir. | La sección «Not out yet» está plegada. Su cabecera lleva el recuento (planeados sin salir + radar). | Pantalla |
| `PLN-65` | 1 | Z | `50·P3` | Fijo un juego que aún no ha salido. | Aparece en Up next **y sigue** en «Not out yet» con su cuenta atrás. Cicatriz: `src/shared/planShelves.ts`, fijar lo hacía desaparecer del horizonte. | Pantalla |
| `PLN-66` | 2 | Z | `50·P3` | En el horizonte, pulso «Remove from Up next» en ese juego fijado. | Sale de Up next y sigue en el horizonte. | Pantalla |
| `PLN-67` | 1 | Z | `50·P3 + reloj a fecha − 31 días` | Pongo el reloj 31 días antes de la salida de un juego con fecha de día. | Su chapa enseña solo la fecha con el icono de calendario, sin «Out in». | Pantalla |
| `PLN-68` | 1 | Z | `50·P3 + reloj a fecha − 30 días` | Reloj 30 días antes. Reabro el Plan. | Chapa «Out in 30 days», en color apagado. | Pantalla |
| `PLN-69` | 2 | Z | `50·P3 + reloj a fecha − 8 días` | Reloj 8 días antes. | «Out in 8 days», en color apagado. | Pantalla |
| `PLN-70` | 1 | Z | `50·P3 + reloj a fecha − 7 días` | Reloj 7 días antes. | «Out in 7 days», en color de acento (fósforo). | Pantalla |
| `PLN-71` | 1 | Z | `50·P3 + reloj a fecha − 1 día, 23:58` | Reloj el día anterior a las 23:58. | «Out tomorrow». La cabecera plegada del horizonte dice «<título> · Out tomorrow». | Pantalla |
| `PLN-72` | 1 | Z | `50·P3 + reloj a fecha, 00:01` | Reloj el mismo día de la salida a las 00:01. Reabro el Plan. | El juego **sigue** en «Not out yet» con «Out today!». No está en la cola. Cicatriz: `src/shared/releaseDate.ts`, el `>=` del día de salida. | Pantalla |
| `PLN-73` | 1 | Z | `50·P3 + reloj a fecha, 23:59` | Mismo día a las 23:59. | Sigue con «Out today!» en el horizonte. | Pantalla |
| `PLN-74` | 1 | Z | `50·P3 + reloj a fecha + 1 día` | Reloj al día siguiente. Reabro el Plan. | El juego pasa a la cola con «OUT NOW» (verde, con destellos y sin la fecha). Sale del horizonte. Si estaba fijado, sigue en Up next con «OUT NOW». | Pantalla |
| `PLN-75` | 1 | Z | `50·P3 + reloj a fecha + 21 días` | Reloj 21 días después. | Sigue con «OUT NOW». | Pantalla |
| `PLN-76` | 1 | Z | `50·P3 + reloj a fecha + 22 días` | Reloj 22 días después. | Ya no tiene chapa: solo año y chips. Lleva el chip «waiting …». | Pantalla |
| `PLN-77` | 1 | Z | `50·P3 + reloj a 23:58 del día anterior a la salida` | Dejo el Plan abierto a las 23:58 del día anterior y espero a las 00:02 sin tocar nada. | **SOSPECHA:** la chapa sigue diciendo «Out tomorrow»: la pantalla no tiene reloj. Lo correcto: pasar a «Out today!» al cambiar el día, o como mucho en un minuto. | Capturas a las 23:59 y a las 00:02 |
| `PLN-78` | 1 | Z | `50·P3 + reloj a 23:58 del día de salida` | Plan abierto a las 23:58 del día de salida; espero a las 00:02. | **SOSPECHA:** el juego sigue en el horizonte con «Out today!» hasta repintar por otra causa. Lo correcto: pasa a la cola con «OUT NOW». | Capturas |
| `PLN-79` | 1 | Z | `50·P3` | Un juego del Plan con precisión de mes del mes que viene. | Está en el horizonte con «<Mes> <año>», sin cuenta atrás. | Pantalla |
| `PLN-80` | 1 | Z | `50·P3 + reloj al día 1 de ese mes` | Reloj al día 1 del mes de salida de ese juego. | Pasa a la cola sin chapa «OUT NOW» (no tiene día). Un juego «<Mes>» no ha salido en el mes anterior aunque su timestamp ya haya pasado. | Pantalla |
| `PLN-81` | 2 | Z | `50·P3 + reloj al 31 de diciembre` | Un juego con precisión de año del año que viene. Reloj al 31-12 a las 23:58; abro el Plan; cambio el reloj al 1-1 a las 00:01 y reabro. | El 31 está en el horizonte con «<año>»; el 1 de enero, en la cola. | Pantalla |
| `PLN-82` | 1 | Z | `50·P3` | Un juego del Plan sin fecha (TBD) y sin año. | Está en la cola, no en el horizonte. Su chapa (si aparece) dice «No date yet». | Pantalla |
| `PLN-83` | 2 | Z | `50·P3` | Pliego el horizonte con un juego que sale mañana y otro, del radar, en 12 días. | La cabecera plegada dice «<juego> · Out tomorrow». | Pantalla |
| `PLN-84` | 2 | Z | `50·P3` | Horizonte plegado sin nada en 7 días o menos y con 2 descubrimientos del radar. | La cabecera dice «2 from your sagas». | Pantalla |
| `PLN-85` | 2 | Z | `50·P3` | Despliego el horizonte. | Mezcla planeados y radar, ordenados por fecha de salida: lo que sale antes, arriba. Los de precisión gruesa se colocan en su día 1. | Pantalla |
| `PLN-86` | 1 | Z | `50·P3 + reloj a 00:30` | Un juego con fecha de día de mañana. Reloj a las 00:30 (Madrid). Comparo la fila del Plan, la ficha del juego y Upcoming. | La fila dice «Out tomorrow». **SOSPECHA:** la ficha («N days to go.», `lot.ts` con `ceil` sobre el timestamp) y Upcoming (medianoche UTC del día local) pueden decir otra cosa. Lo correcto: los tres cuentan los mismos días. | Pantalla, tres capturas |
| `PLN-87` | 1 | Z | `50·P3 + reloj a 23:30` | Lo mismo a las 23:30 del día anterior. | Igual que `PLN-86`: los tres sitios dicen lo mismo. | Pantalla |
| `PLN-88` | 2 | Z | `50·P3 + reloj al 28-mar-2027 23:58` | Juego con salida el 29 de marzo (cambio a horario de verano). Reloj el 28 a las 23:58 y luego el 29 a las 03:30. | El 28 dice «Out tomorrow»; el 29, «Out today!», sin saltos de «0 days» ni de «2 days». | Pantalla |
| `PLN-89` | 2 | Z | `50·P3 + zona a Nueva York` | Cambio la zona horaria de Windows a Nueva York con la app abierta y reabro el Plan. | La cuenta atrás se recalcula al día local nuevo. Lo apunto: es DEDUCIDO; un cambio de un día es correcto según la hora. | Pantalla |

#### §19.3.6 Radar de sagas

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PLN-90` | 2 | Z | `40·P1` | Con un juego de saga en la biblioteca y la primera pasada del radar hecha, despliego el horizonte. | Las filas del radar tienen borde punteado y el chip «From the <saga> series» (o «From one of your sagas»). Dicen «You don't have this one yet. Click to add it to your Plan or your library.». | Pantalla |
| `PLN-91` | 2 | M | `40·P1 + reloj` | Tras la primera pasada (que no avisa), adelanto el reloj 8 días con la app cerrada y la abro. | Si aparecen descubrimientos nuevos: un solo toast «A new entry in one of your sagas» o «N new entries in your sagas». Si no aparece ninguno: no hay toast. | Pantalla |
| `PLN-92` | 3 | M | `40·P1` | Leo la descripción de ese toast. | **SOSPECHA:** dice «They're waiting in Not out yet, at the bottom of your Plan.», pero el horizonte está encima de la cola y plegado. Lo correcto: decir dónde está de verdad. | Pantalla |
| `PLN-93` | 2 | Z | `40·P1` | Miro un descubrimiento de hace 7 días o menos y otro de hace más de 7. | El primero lleva la chapa «New»; el segundo no. | Pantalla; copia de la base (`discoveredAt`) |
| `PLN-94` | 1 | Z | `40·P1` | Pulso una fila del radar. | Se abre «Add game» con el juego ya elegido. Al añadirlo al Plan, navega a su ficha y la fila del radar desaparece sin duplicarse con el juego nuevo. | Pantalla |
| `PLN-95` | 2 | Z | `40·P1` | Tras `PLN-94`, abro la ficha del juego nuevo. | **SOSPECHA:** sin plataformas ni géneros hasta un refresco (el alta del radar los manda vacíos, `RadarRow.tsx`). Lo correcto: los mismos datos que un alta desde la búsqueda. | Pantalla |
| `PLN-96` | 2 | Z | `40·P1` | Pulso «Not interested» (tooltip «Stop showing this one here»). | La fila desaparece y no vuelve tras «Quit» y reabrir. | Pantalla |
| `PLN-97` | 3 | Z | `40·P1` | Busco cómo recuperar un descubrimiento descartado. | **SOSPECHA:** no hay forma, aunque el código promete «hasta que la recuperes desde la propia fila» (`src/renderer/src/hooks/radar.ts`). Apunto si es roce o idea. | Pantalla |
| `PLN-98` | 2 | Z | `40·P1 + sin red` | Sin red, pulso «Not interested». | **SOSPECHA:** si falla, no hay aviso (sin `onError`). Lo correcto: un toast de error y la fila sigue. | Pantalla |
| `PLN-99` | 2 | A | `30·P0` | Sin claves de IGDB, tras arrancar, espero 5 min y miro el horizonte. | No hay filas del radar ni errores visibles. | Pantalla; salida de consola de la app |

#### §19.3.7 Upcoming

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PLN-100` | 1 | Z | `20 → 30·P0 sin claves` | Abro Upcoming sin claves de IGDB. | Aviso «Upcoming needs your IGDB keys to load releases.» con «Add them in Settings → Integrations», que lleva a `#/settings/integrations`. No hay botón «Refresh». | Pantalla |
| `PLN-101` | 1 | Z | `30·P0` | Con claves y sin caché, antes de que pasen 3 min desde el arranque, abro Upcoming. | «No releases loaded yet», «The calendar fills in the background once a day…» y el botón «Load releases». | Pantalla |
| `PLN-102` | 1 | Z | `30·P0` | Pulso «Load releases». | «Loading releases…» con «Asking IGDB and the Steam store for twelve months back…». Al terminar aparecen los filtros, el carril y «These weeks». Mido cuánto tarda. | Pantalla; reloj |
| `PLN-103` | 2 | A | `30·P0` | Arranco la app sin caché y espero 3 min sin abrir Upcoming. | La pasada automática empieza sola a los 3 min (`src/main/upcoming/service.ts`). Al abrir Upcoming hay datos o «Loading releases…». | Pantalla; salida de consola |
| `PLN-104` | 2 | A | `40·P1 + reloj` | Con la caché cargada hace menos de 20 h, reinicio la app y espero 5 min. Repito adelantando el reloj 21 h. | Con menos de 20 h no hay pasada; con 21 h sí (`UPCOMING_AUTO_MIN_AGE_MS`). | Etiqueta «Refresh · loaded …»; salida de consola |
| `PLN-105` | 2 | Z | `40·P1` | Miro el botón con la caché cargada. | Dice «Refresh · loaded <hace…>» con tooltip «Ask IGDB and the Steam store again». Al pulsarlo: «Refreshing…» con el icono girando. | Pantalla |
| `PLN-106` | 2 | Z | `40·P1 + IGDB cortado` | Corto solo IGDB y pulso «Refresh». | Al terminar: aviso «The last refresh failed: <error> Showing what was saved <hace…>.». Las portadas anteriores siguen. | Pantalla |
| `PLN-107` | 2 | Z | `40·P1` | Apago la chip «PS5». Cierro con «Quit» y reabro. | «PS5» sigue apagada (se guarda por PC). Las portadas que solo salían en PS5 ya no están. | Pantalla |
| `PLN-108` | 2 | Z | `40·P1` | Apago todas las plataformas menos una e intento apagar la última. | No se apaga; tiene `aria-disabled`. Al pasar el ratón: «At least one platform stays on». **SOSPECHA:** el porqué solo se ve con el ratón (§2.5). Lo correcto: que se vea sin pasar el ratón o con el foco. | Pantalla; conductor |
| `PLN-109` | 2 | Z | `50·P2` | Con Stats con muestra de etiquetas, pulso «For you». | Las portadas que no comparten ninguna de tus 6 etiquetas principales ni son de una saga tuya se atenúan al 30 %. Al pasar el ratón por una atenuada, se aclara. | Pantalla |
| `PLN-110` | 2 | Z | `30·P0` | Sin muestra en Stats, miro los filtros. | No existe el chip «For you». | Pantalla |
| `PLN-111` | 2 | Z | `40·P1` | Pulso «Hide ports». | Desaparecen de «These weeks» los lanzamientos que en todas sus plataformas activas de ese día son ports. | Pantalla |
| `PLN-112` | 1 | Z | `40·P1` | Miro «These weeks» y cuento los días. | Solo días de hoy a +13; cada cabecera «Monday, Nov 23» con «Today», «Tomorrow» o «In N days». Como mucho 8 portadas por día; si hay más, «8 of N with interest». | Pantalla |
| `PLN-113` | 2 | Z | `40·P1` | Pulso «Show three more weeks». | Aparecen días hasta +34 y el botón desaparece. | Pantalla |
| `PLN-114` | 2 | Z | `40·P1` | Pulso «Show the last three weeks». | Se añaden encima los 21 días anteriores con opacidad reducida y «N days ago». La vista se coloca en el primer día de hoy en adelante. Aparece «Back to today», pegado arriba. | Pantalla |
| `PLN-115` | 2 | Z | `40·P1` | Subo hasta lo pasado y pulso «Back to today». | La vista vuelve al día de hoy. | Pantalla |
| `PLN-116` | 2 | Z | `40·P1` | Pulso un mes pasado en «Jump to». | Título «<Mes> <año>» y «What came out, by how many people rated it». Como mucho 10 portadas; nota coloreada solo con ≥ 3 valoraciones. El mes tiene la barra fósforo en el carril. | Pantalla |
| `PLN-117` | 2 | Z | `40·P1` | Pulso «Further out». | Como mucho 24 portadas con su chapa de fecha (día, «Q3 2027», año o «To be announced»). | Pantalla |
| `PLN-118` | 1 | Z | `40·P1` | Pulso una portada que aún no está en el Plan y luego «Add to Plan». Completo el alta. | Toast «<título> is on your Plan.». La portada pasa a llevar «In your Plan» y el panel muestra «In your Plan», sin botón. El H1 suma uno a «N upcoming on your Plan». | Pantalla |
| `PLN-119` | 2 | Z | `40·P1` | Elijo una portada de un juego que ya tengo en la biblioteca. | Chapa «In your library» y, en el panel, «In your library» sin botón de alta. | Pantalla |
| `PLN-120` | 2 | Z | `40·P1` | Elijo un lanzamiento con tráiler y pulso «Watch trailer». | Se abre el visor a pantalla completa, delante de todo; Escape lo cierra. | Pantalla |
| `PLN-121` | 3 | Z | `40·P1` | Elijo un lanzamiento sin IGDB ni Steam (si el feed tiene alguno). | «Add to Plan» deshabilitado con la frase «No IGDB or Steam entry to add it from yet.» visible bajo el botón. | Pantalla |
| `PLN-122` | 2 | Z | `40·P1` | Abro Upcoming sin tocar nada. | El panel ya tiene elegido el lanzamiento con más interés que aún no ha salido (no port). | Pantalla |
| `PLN-123` | 2 | Z | `40·P1 + reloj a 23:59` | Upcoming abierto a las 23:59; espero a las 00:01. | En un minuto como mucho, «Today» pasa al día siguiente y el de ayer pasa a «Yesterday» (`useNow` de 60 s, `localTodayUtc`). | Capturas a las 00:00 y a las 00:01 |
| `PLN-124` | 3 | Z | `40·P1` | Estrecho la ventana por debajo de 1280 px. | El carril se tumba en una fila encima de la vista; el panel de detalles sigue visible. Ningún texto se corta. | Capturas |

#### §19.3.8 Ficha de un juego del Plan

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PLN-125` | 2 | Z | `40·P1` | Abro `#/plan/abc` a mano (id ilegible). | «Couldn't load this game.» con «Back to Plan». | Pantalla |
| `PLN-126` | 2 | Z | `40·P1` | Abro la ficha de un juego ya salido y planeado hace 40 días. | Cabecera «On your Plan, since <día mes>». Cifra «Waiting» «40 days». Titular «<Xh> for most people.» y «About <Yh> for you.». | Pantalla |
| `PLN-127` | 2 | Z | `50·P3` | Ficha de un juego sin salir con fecha de día dentro de 10 días. | Cabecera «On your Plan, not out yet». Titular «Out on <d Month yyyy>.» y «10 days to go.». Cartel del solar «Out on …». | Pantalla |
| `PLN-128` | 2 | Z | `50·P3` | Ficha de un juego ya salido sin HLTB. | Titular «On your Plan.». Cartel «Not timed yet» con «Nobody has timed it yet, so there is no telling how tall its building will be.». | Pantalla |
| `PLN-129` | 2 | Z | `40·P1` | Elijo otra duración en el LengthChooser, salgo y vuelvo. | El solar cambia de altura; al volver, vuelve la duración por defecto (no se guarda). | Pantalla |
| `PLN-130` | 2 | Z | `40·P1` | Pulso «Pin to Up next» en la ficha. | Toast «Pinned to Up next». El botón pasa a «Up next», encendido, con tooltip «Remove from Up next». El panel dice «First in Up next» (o el puesto que toque). | Pantalla |
| `PLN-131` | 2 | Z | `40·P1` | Pulso «Up next» en la ficha. | Toast «Removed from Up next»; el panel dice «Not pinned to Up next». | Pantalla |
| `PLN-132` | 2 | Z | `40·P1` | En el panel, «+ Add spend»: apunto 9,99 de una reserva. | Aparece la cifra «Already spent» con ese importe. | Pantalla |
| `PLN-133` | 2 | Z | `40·P1` | Pulso la cifra «Achievements to earn». | Cambia a la pestaña «Achievements». | Pantalla |
| `PLN-134` | 3 | Z | `40·P1` | Pestaña «Achievements» de un juego sin catálogo de logros. | «No achievements found for this game.». | Pantalla |
| `PLN-135` | 2 | Z | `40·P1` | «Refresh everything for this game». | El icono gira mientras dura y queda deshabilitado; al acabar, las notas o el HLTB se actualizan si el catálogo cambió. | Pantalla |
| `PLN-136` | 2 | Z | `40·P1` | «Change cover / hero», elijo otra portada. | La portada cambia en la ficha y en la fila del Plan. | Pantalla |
| `PLN-137` | 1 | Z | `40·P1` | «Delete game» y confirmo. | Vuelve al Plan; el juego ya no está ni en la cola ni en Up next, y la deuda baja. | Pantalla; copia de la base |
| `PLN-138` | 2 | Z | `50·P2` | Bajo la cola hasta la fila 50, abro una ficha y pulso «Back to Plan». | Vuelvo a la misma posición de scroll, en menos de 1 s, sin pantalla congelada. Cicatriz: `PlanToPlay.tsx`, el «Back to plan» que se congelaba 1-2 s. | Capturas; reloj |
| `PLN-139` | 2 | Z | `50·P2` | Abro el Plan con 60 juegos y bajo deprisa hasta el final. | Todas las filas llegan a montarse; ninguna queda en blanco más de 200 ms. | Capturas |

#### §19.3.9 Predicciones de Talk y su veredicto en la ficha

Necesitan Talk encendido y una charla real (**gasta**, §2.2) o un historial con predicciones de P3.

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PLN-140` | 2 | Z | `40·P1` | Con Talk apagado, abro la ficha de un juego del Plan. | No hay «Talk about this game» ni predicción. | Pantalla |
| `PLN-141` | 2 | Z | `40·P1` | Con Talk encendido y sin predicciones del juego, abro la ficha. | Solo el botón «Talk about this game». | Pantalla |
| `PLN-142` | 2 | Z | `40·P1` | Pulso «Talk about this game». | Abre `#/talk?game=<id>` con la caja de ese juego elegida; no manda nada. | Pantalla |
| `PLN-143` | 2 | Z | `50·P3` | Ficha de un juego con predicción abierta y jugado después. | «What it told you, <fecha>», la frase y «It will check this against what you play.». | Pantalla |
| `PLN-144` | 2 | Z | `50·P3` | Ficha de un juego con predicción abierta y sin jugar desde entonces. | «Not played since <fecha>.». | Pantalla |
| `PLN-145` | 2 | Z | `50·P3` | En `#/talk/notebook`, cambio el veredicto de una predicción resuelta (botón con tooltip «Change the verdict: …») de acertada a fallada y vuelvo a la ficha del juego. | La ficha dice «It was wrong…». Al volver a cambiarlo, «It was right…». | Pantalla |

#### §19.3.10 Del Plan a la biblioteca y vuelta

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PLN-146` | 1 | Z | `40·P1` | En la ficha de un planeado con nota y un gasto, pulso «Add to library» y completo el alta. | Navega a `#/games/<id>`. El juego está en Games y no en el Plan. Conserva la nota y el gasto. La historia del juego muestra «Added to Plan» y «Left the Plan» (`src/renderer/src/components/library/detail/HistoryList.tsx`). | Pantalla; copia de la base |
| `PLN-147` | 2 | Z | `40·P1` | Abro «Add to library» y cierro el diálogo sin completar. | El juego sigue en el Plan, sin cambios. | Pantalla |
| `PLN-148` | 1 | Z | `40·P1` | Añado un juego a la biblioteca sin jugarlo (sin sesiones, sin estado, sin gasto) y abro su ficha. | Se ofrece «Move to Plan». Al pulsarlo: «Moving…» y el juego vuelve al Plan, a la cola. | Pantalla |
| `PLN-149` | 1 | Z | `40·P1` | Con un juego de la biblioteca con una sesión, abro su ficha. | No se ofrece «Move to Plan» (`canMoveToPlan.ts`). | Pantalla |
| `PLN-150` | 2 | Z | `40·P1` | Con un juego de la biblioteca sin sesiones pero con un gasto apuntado, abro su ficha. | No se ofrece «Move to Plan». Apunto si confunde no saber por qué (roce). | Pantalla |
| `PLN-151` | 2 | Z | `40·P1` | Con un juego de la biblioteca con horas a mano («Hours played · outside the app») y sin sesiones, abro su ficha. | No se ofrece «Move to Plan». | Pantalla |
| `PLN-152` | 2 | Z | `40·P1` | Promociono un juego fijado en Up next. | Sale de Up next y de la deuda; el siguiente fijado pasa a la tarjeta «first in line». | Pantalla |
| `PLN-153` | 2 | Z | `40·P1` | Tras `PLN-148`, vuelvo a promocionar el mismo juego. | Vuelve a la biblioteca sin duplicarse (un solo juego en Games y en la base). En la historia aparecen «Added to Plan» y «Left the Plan»; apunto cuántas veces aparecen. DEDUCIDO: la historia del Plan se deriva de una sola fecha de alta y otra de salida, así que quizá solo recuerde la última ida y vuelta. Si es así, es un roce. | Pantalla; copia de la base |

#### §19.3.11 Coherencia y glosario

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PLN-154` | 3 | Z | `40·P1` | Leo los nombres de la misma estantería en la cabecera de deuda y en la sección. | **SOSPECHA:** «Ready» en la deuda frente a «Your queue» / «The rest» en la sección: dos palabras para la misma cosa (§2.5). Lo correcto: una sola. | Pantalla |
| `PLN-155` | 2 | Z | `50·P3` | Comparo el recuento del H1 («N games on your Plan»), el de la deuda y la suma de las secciones (Up next + cola + horizonte sin repetir los fijados sin salir). | Los tres cuadran: N = Up next + cola + planeados sin salir no fijados. | Pantalla |
| `PLN-156` | 2 | Z | `40·P1` | Desde el horizonte, pulso dos veces seguidas el pin de un juego fijado sin salir, muy deprisa. | **SOSPECHA:** con los datos de la fila aún viejos durante la mutación, puede fijar y soltar. Lo correcto: el estado final coincide con el último gesto y en la base. | Pantalla; copia de la base |
| `PLN-157` | 3 | Z | `40·P1` | Recorro la pantalla solo con el teclado, de la cabecera a la última fila. | Se alcanzan con Tab: «Plan view», «Refresh data», cada cabecera plegable, cada título, cada pin, cada asa y las lentes. Ninguna acción queda solo al ratón. | Conductor |

### §19.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| La lente «Shortest» se anuncia con «I've got tonight», contra §2.5 | `src/renderer/src/lib/plan.ts` | `PLN-41` |
| El toast del radar dice «at the bottom of your Plan», y el horizonte está encima de la cola | `src/renderer/src/hooks/radar.ts` | `PLN-92` |
| «Not interested» no tiene vuelta atrás aunque el comentario la promete | `src/renderer/src/hooks/radar.ts`, `src/renderer/src/components/plan/RadarRow.tsx` | `PLN-97` |
| Descartar del radar falla sin avisar (sin `onError`) | `src/renderer/src/screens/PlanToPlay.tsx` | `PLN-98` |
| Reordenar con teclado o arrastre falla sin avisar, tras anunciar el cambio | `src/renderer/src/components/plan/UpNextList.tsx` | `PLN-61` |
| Desempate distinto en la lista (título) y en el panel de la ficha (id) | `src/shared/planShelves.ts`, `src/renderer/src/components/library/detail/elevation/figures.ts` | `PLN-63` |
| Cuenta atrás con tres criterios de «hoy» (fila, ficha, Upcoming) | `src/shared/releaseDate.ts`, `src/renderer/src/components/library/detail/elevation/lot.ts`, `src/renderer/src/components/plan/upcoming/upcomingView.ts` | `PLN-86`, `PLN-87` |
| La pantalla del Plan y la ficha no tienen reloj: «hoy» se fija al montar | `PlanToPlay.tsx`, `PlanOverview.tsx`, `PlanGameDetail.tsx` | `PLN-77`, `PLN-78` |
| Pin desde el horizonte con datos viejos durante la mutación optimista | `PlanToPlay.tsx` | `PLN-156`, `PLN-47` |
| El porqué de la última plataforma solo se ve con el ratón, y `setPlatforms` no avisa si falla | `src/renderer/src/components/plan/upcoming/UpcomingFilters.tsx`, `src/renderer/src/hooks/upcoming.ts` | `PLN-108` |
| «Refresh data» oculto con el Plan vacío aunque el radar tenga cosas; dos «Refresh» con alcances distintos | `PlanToPlay.tsx`, `UpcomingTab.tsx` | `PLN-25`, `PLN-105` |
| El alta desde el radar manda plataformas y géneros vacíos | `src/renderer/src/components/plan/RadarRow.tsx` | `PLN-95` |
| La lente elegida se pierde al volver de una ficha | `PlanToPlay.tsx` | `PLN-39` |
| «Ready» y «Your queue» / «The rest» nombran lo mismo | `PlanDebtHeader.tsx`, `PlanToPlay.tsx` | `PLN-154` |
