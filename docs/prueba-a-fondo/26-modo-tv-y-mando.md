[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §26. Modo TV y mando (`TVM`)

### §26.1 Análisis

El modo TV («Big Picture») es la app desde el sofá: pantalla completa, letra grande y manejo con mando o teclado. Es un árbol de pantallas aparte (`/tv`, `/tv/library`, `/tv/game/:id`, `/tv/journey`) colgado de su propio armazón, sin la barra superior ni la tarjeta «Now playing» de escritorio (VERIFICADO: `src/renderer/src/router.tsx`, `src/renderer/src/tv/BigPictureLayout.tsx`). El árbol se carga aparte la primera vez que se entra; mientras carga se ve un spinner sobre negro (VERIFICADO: `router.tsx`).

En la máquina virtual **no hay mando**. Todo se prueba con el teclado, que la app trata como un espejo del mando. Los casos que necesitan un mando de verdad (glifos por marca, stick, varios mandos) se escriben igual y van marcados `BLOQ por entorno`: harían falta un controlador de mando virtual y una decisión sobre instalarlo (PA-07). Además, la app solo lee el mando **mientras el modo TV está activo**, y solo los de mapping «standard» (VERIFICADO: `src/renderer/src/tv/gamepad.ts`).

**Entrar y salir** (VERIFICADO: `src/main/windows/bigPicture.ts`, `src/main/windows/mainWindow.ts`, `src/renderer/src/tv/ModeBridge.tsx`, `src/renderer/src/tv/TvModeTransition.tsx`):

| Vía | Qué hace |
| --- | --- |
| Botón de TV de la barra de título (aria «Big Picture mode», tooltip «Big Picture» + `F11`) | Entra |
| `F11` con la ventana enfocada | Entra o sale. No es un atajo global |
| Ctrl K → «Big Picture» (keywords `tv`, `controller`, `gamepad`, `couch`, `fullscreen`, `f11`) | Entra |
| `Afterplay.exe --bigpicture` en frío | La ventana nace a pantalla completa en TV, aunque el arranque fuese a la bandeja |
| `Afterplay.exe --bigpicture` con la app ya abierta | La segunda instancia pasa la orden a la primera |
| Menú Start → «Exit Big Picture» | Sale |
| Menú Start → «Quit Afterplay» | Cierra la app entera, sin confirmar |

- Al entrar se guardan el tamaño y el maximizado de la ventana; al salir se restauran.
- Al salir se vuelve a la última ruta de escritorio con sus parámetros (por defecto `/games`).
- Hay una cortina de transición: 1650 ms al entrar y 720 ms al salir, con un respaldo de 4000 ms. Con reduced motion queda en fundidos.
- Al salir se borra la memoria de pantallas de TV.

**Teclado** (VERIFICADO: `BigPictureLayout.tsx`, mapa `onKeyDown`):

| Tecla | Botón del mando | Efecto general |
| --- | --- | --- |
| Flechas | D-pad / stick izquierdo | Mover el foco. Repiten al mantenerlas |
| `Enter`, `Espacio` | A | Seleccionar. No repiten al mantenerlas |
| `Esc` | B | Atrás (regla más abajo) |
| `Q` / `E` | LB / RB | Contextual (filtros, pestañas, página) |
| `RePág` / `AvPág` | LT / RT | Contextual (año en el Journey) |
| `F` | Y | Contextual (búsqueda en Library) |
| `X` | X | Contextual (Set status en la ficha) |
| `M` | Start | Abre o cierra el menú |
| `Inicio` | View | Ir a Home de TV |

- Las letras se leen por código físico (funcionan igual en otras distribuciones de teclado).
- **Regla de `Esc`/B**:
  1. cierra el menú si está abierto;
  2. si no, la consume el panel abierto;
  3. en una ficha, vuelve atrás;
  4. en otra pantalla, va a `/tv`;
  5. en Home, abre el menú.
- **Empujar a la izquierda** con el foco ya contra el borde, sin panel abierto, abre el menú.
- **Ratón**: pasar por encima mueve el foco solo si el puntero se movió en los últimos 200 ms; clic = A; la rueda hace scroll vertical, y Mayús + rueda, horizontal.

**Motor de foco** (VERIFICADO: `src/renderer/src/tv/focus.tsx`, `focusContext.ts`):
- Elige el destino por geometría, de borde a borde.
- Dentro de un panel solo se navega por el panel; al cerrarlo, el foco vuelve a donde estaba.
- Con nada enfocado, A aterriza en el elemento por defecto sin ejecutar nada.
- Las filas de solo lectura son enfocables, pero A no hace nada.

**Pantallas:**

| Pantalla | Ruta | Fichero | Qué tiene |
| --- | --- | --- | --- |
| Home | `/tv` | `tv/TvHome.tsx` | Hero (juego vivo o último jugado) con «Play» y «Details»/«Open game»; estanterías «Playing», «Recently played», «Recently finished», «Your library» (10 + «See all»); puerta al Journey |
| Library | `/tv/library` | `tv/TvLibrary.tsx` | Filtros «All», «Playing», «Unplayed», «Beaten», «Endless»; búsqueda con teclado físico o en pantalla; parrilla de 6 columnas |
| Teclado en pantalla | panel | `tv/TvKeyboard.tsx` | «Search your library», teclas, «clear», «space», «delete», «done», hasta 5 sugerencias |
| Ficha | `/tv/game/:id` | `tv/TvGameDetail.tsx`, `tv/detail/*` | «Play», «Set status»; pestañas «Overview», «Achievements» (si hay catálogo), «Sessions», «History», «Notes», «Saves» |
| Journey | `/tv/journey` | `tv/TvJourney.tsx` | Libro: portada, año, meses; `Q`/`E` página, `RePág`/`AvPág` año |
| Menú Start | panel | `tv/TvStartMenu.tsx` | «Home», «Library», «Journey», «Exit Big Picture», «Quit Afterplay» |
| Fin de sesión | panel | `tv/TvSessionPanel.tsx` | «Session ended», duración, estado rápido, «Continue» |

Todas las rutas de fichero de la tabla cuelgan de `src/renderer/src/`.

**Lanzar desde TV** (VERIFICADO: `tv/TvHome.tsx` `launchHero`, `tv/TvGameDetail.tsx` `launch`, `src/main/ipc/games.ts` `games:launchExecutable`):
- «Play» de TV **solo abre el ejecutable**. No abre la sesión.
- El escritorio, en cambio, lanza y además abre la sesión en el acto con `startGameSession` (VERIFICADO: `components/home/shelf/usePlay.ts`, `components/library/detail/useGameActions.ts`).
- En TV la sesión la abre el seguimiento cuando ve el proceso, en el siguiente sondeo de 5 s. Con un lanzador lento, la sesión empieza cuando nace el juego de verdad, no al pulsar.
- «Launching…» dura 2,5 s si arrancó y se quita al instante si falla, con un toast:
  - «That executable is gone — set it again from your desk.»
  - «Not installed on this PC.»
  - «Could not launch the game.»

**Tiempos** (VERIFICADO salvo indicación):

| Qué | Valor | Fichero |
| --- | --- | --- |
| Cortina al entrar / salir / respaldo | 1650 / 720 / +4000 ms | `TvModeTransition.tsx` |
| Reloj de la cabecera | Se refresca cada 30 s; los dos puntos laten cada 1 s | `BigPictureLayout.tsx`, `TvChrome.tsx` |
| Repetición de dirección (mando) | 400 ms la primera, 130 ms las siguientes | `gamepad.ts` |
| Stick | Entra a 0,35, suelta a 0,25 | `gamepad.ts` |
| Hover válido del ratón | 200 ms desde el último movimiento | `inputDevice.ts` |
| Anti-eco de abrir/cerrar paneles | 120 ms | `focus.tsx` |
| «Launching…» | 2,5 s | `TvHome.tsx` |
| Curiosidad de la ficha | Rota cada 12 s, fundido de 360 ms | `TvGameDetail.tsx` |
| FLIP de la parrilla al filtrar | 300 ms mover, 240/200 ms aparecer | `TvLibrary.tsx` |
| Salida del teclado en pantalla | 200 ms; teclas ignoradas mientras | `TvKeyboard.tsx` |
| Menú Start | 140 ms + 55 ms por entrada; panel 300 ms | `TvStartMenu.tsx` |
| Pasar página en el Journey | ~400 ms | `TvJourney.tsx` |
| Música ambiente | Empieza a los 1600 ms, entra en 2,5 s, sale en 1,2 s, nivel 0,06 | `sound.ts` |
| Silencio con un juego vivo en este PC | Fundido de 2 s | `sound.ts` |
| Modo ambiente | 3 min de inactividad (ajuste `ambientIdleMinutes`, 0 = nunca) | `src/main/config/store.ts` |
| Fondo de la pantalla | Crossfade de 900 ms; motas a 30 fps | `FireflyCanvas.tsx` |

**Servicios:**
- Ninguno para navegar: todo sale de la base local.
- Los logros necesitan Steam o RetroAchievements; sin ellos no hay pestaña «Achievements».
- Las partidas en la nube necesitan claves de R2 o S3.
- Los textos del Journey los escribe Claude; sin ellos se ven las frases de respaldo.
- El estado de sync de la cabecera solo existe si hay sync emparejado.

**Sonido**: sintetizado (`tv/sound.ts`). **No hay ningún ajuste para quitarlo** (VERIFICADO: no existe en Settings).

### §26.2 Riesgos

1. **Lanzar desde TV**: no abre la sesión como el escritorio, así que el overlay y el inicio de la sesión dependen del sondeo. Con un lanzador lento cambia la hora de inicio.
2. **Paneles apilados** (fin de sesión, menú, teclado en pantalla, selector de estado): estado «Marked as…» arrastrado entre sesiones y un menú que se abre tapado.
3. **Teclado físico en Library**: las letras escriben en vez de actuar, pero la leyenda sigue anunciando `M`. El teclado en pantalla puede perder letras al teclear rápido.
4. **Arranque en frío con `--bigpicture`**: estados vacíos falsos mientras carga y, al salir, una ventana que no recupera su tamaño.
5. **Bordes de día con la app abierta en TV**: el reloj de la cabecera, «Played today/Yesterday», «{Mes} so far» y el mes en curso del Journey.
6. **Salidas peligrosas**: «Quit Afterplay» sin confirmación y con un juego en marcha; el gesto de borde izquierdo abre el menú sin querer.
7. **Foco**: un elemento que desaparece deja el foco suelto, el ratón le roba el foco al teclado, y hay texto largo al que no se llega.
8. **Accesibilidad de lectura**: logros ocultos que no se revelan con ratón y textos de tecla fijos.

### §26.3 Casos

#### §26.3.1 Entrar y salir

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TVM-01` | 1 | M | `40·P1` | Con la ventana de escritorio en Games, pulso `F11`. | En ≤ 2 s se ve la cortina con «Big Picture» y luego Home de TV a pantalla completa. Desaparecen la barra superior y la barra de título. | Pantalla (canal C) |
| `TVM-02` | 1 | M | `40·P1` | En Home de TV pulso `F11`. | Sale de TV con la cortina de apagado (~720 ms) y vuelve a Games, la pantalla de antes. | Pantalla |
| `TVM-03` | 2 | Z | `40·P1` | En escritorio abro la página de un juego con una pestaña distinta de la primera, pulso `F11` y vuelvo a pulsar `F11`. | Vuelve a ESA página de juego con la misma URL y los mismos parámetros (`ModeBridge.tsx`). | Pantalla; URL del conductor |
| `TVM-04` | 2 | Z | `40·P1` | Pulso el botón de TV de la barra de título (aria «Big Picture mode»). Antes paso el ratón y miro el tooltip. | Tooltip «Big Picture» con `F11`. El clic entra en TV. | Pantalla |
| `TVM-05` | 2 | Z | `40·P1` | Ctrl K, escribo «couch» y pulso Enter en «Big Picture». | Entra en TV. | Pantalla |
| `TVM-06` | 2 | Z | `40·P1` | Ventana sin maximizar, de 1200×800 y desplazada. Entro y salgo de TV. | Recupera exactamente su tamaño y posición, sin maximizar (`bigPicture.ts`). | Pantalla; geometría de la ventana por el conductor |
| `TVM-07` | 2 | Z | `40·P1` | Ventana maximizada. Entro y salgo de TV. | Vuelve maximizada. | Pantalla |
| `TVM-08` | 1 | M | `40·P1` | Con la app cerrada, la lanzo desde el ayudante como `Afterplay.exe --bigpicture`. | Nace a pantalla completa directamente en Home de TV, con la cortina. No se ve el escritorio antes. | Pantalla; procesos |
| `TVM-09` | 2 | M | `40·P1` | Tras TVM-08, pulso `F11`. | **SOSPECHA:** al salir tras un arranque en frío no hay foto previa de la ventana (`bigPicture.ts`), así que podría quedarse sin marco o con un tamaño arbitrario. Correcto: una ventana de escritorio normal, maximizada o con el tamaño por defecto. | Pantalla; geometría |
| `TVM-10` | 1 | M | `40·P1` | Con la app abierta en escritorio, lanzo otra vez `Afterplay.exe --bigpicture`. | No se abre una segunda ventana. La existente pasa a TV con interfaz de TV y responde al teclado (`singleInstance.ts`). | Procesos (un solo proceso principal); pantalla |
| `TVM-11` | 1 | M | `40·P1` | Con la app cerrada a la bandeja (ventana oculta), lanzo `Afterplay.exe --bigpicture`. | La ventana sale de la bandeja directamente en TV. Cicatriz (`mainWindow.ts`): antes quedaba a pantalla completa con la interfaz de ESCRITORIO dentro y solo se arreglaba con `F11` dos veces. | Pantalla |
| `TVM-12` | 2 | M | `40·P1` | Lanzo `Afterplay.exe --bigpicture` dos veces seguidas, a menos de 1 s, con la app cerrada. | Una sola ventana, en TV. No hay ventana de escritorio mezclada. | Procesos; pantalla |
| `TVM-13` | 2 | M | `40·P1` | Entro en TV con el ajuste de arrancar oculto en la bandeja activo y reinicio la app con `--bigpicture`. | Gana `--bigpicture`: la ventana se muestra en TV (`startup.ts`). | Pantalla |
| `TVM-14` | 2 | Z | `50·P2` | Primera entrada a TV de la sesión de la app. Grabo capturas cada 100 ms. | Mientras carga el árbol se ve el spinner sobre negro, nunca una pantalla blanca. Home de TV aparece en ≤ 3 s. | Capturas |
| `TVM-15` | 1 | Z | `50·P2` | Arranco en frío con `--bigpicture` y P2 (420 juegos). Capturas cada 100 ms los primeros 5 s. | **SOSPECHA:** mientras cargan los juegos, Home puede enseñar «Your shelves are waiting» / «Add games from the desktop app — press F11 to switch back.» (`TvHome.tsx`). Correcto: un estado de carga, nunca el vacío con datos existentes. | Capturas |
| `TVM-16` | 2 | Z | `50·P2` | Igual que TVM-15, pero pulso `Inicio` y voy a Library en cuanto aparece. | **SOSPECHA:** «Nothing here» antes de que lleguen los juegos (`TvLibrary.tsx`). Correcto: carga, no vacío. | Capturas |
| `TVM-17` | 2 | Z | `50·P2` | Igual con el Journey, entrando por el menú. | **SOSPECHA:** «Your journey starts here» antes de cargar (`TvJourney.tsx`). Correcto: carga. | Capturas |
| `TVM-18` | 3 | Z | `40·P1` | Con reduced motion de Windows activado, entro y salgo de TV. | Solo fundidos: sin línea, sin destello y sin scanlines. Cada paso dura ≤ 1 s. | Capturas |
| `TVM-19` | 2 | Z | `40·P1` | Tras salir de TV desde una pantalla que no sea Games, cierro y reabro la app y vuelvo a salir de TV sin haber navegado en escritorio. | **SOSPECHA:** la ruta de vuelta por defecto es `/games` (`ModeBridge.tsx`), no `/home`, que es la raíz. Correcto: volver a donde se estaba o a Home. Apuntar a qué pantalla vuelve. | Pantalla; URL |

#### §26.3.2 Teclado, foco, leyenda y ratón

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TVM-20` | 1 | Z | `40·P1` | En Home de TV recorro todo con las flechas. | Siempre hay exactamente un elemento resaltado. Bajar desde «Play» lleva a la primera estantería, no a «Details». Cicatriz `focus.tsx`: medir por centros hacía saltar a «Details». | Pantalla; atributo de foco por el conductor |
| `TVM-21` | 1 | Z | `40·P1` | Mantengo pulsada `Enter` 2 s sobre una carátula de Home. | Abre la ficha UNA vez y no lanza el juego. Cicatriz `BigPictureLayout.tsx`: mantener Enter abría la ficha y lanzaba el juego. | Pantalla; procesos (ningún juego falso nuevo) |
| `TVM-22` | 2 | Z | `40·P1` | Hago clic con el ratón en una carátula, muevo el foco con las flechas a otra y pulso `Espacio`. | Se abre la carátula ENFOCADA por las flechas, no la clicada antes. Cicatriz: `Espacio` hacía un clic nativo sobre el último botón clicado. | Pantalla |
| `TVM-23` | 2 | Z | `40·P1` | Mantengo `↓` en una pantalla larga (Library de P1). | El foco avanza repetidamente mientras la mantengo y el contenedor hace scroll suave hasta tenerlo a la vista. | Pantalla |
| `TVM-24` | 2 | Z | `40·P1` | Contra el borde derecho de una estantería, pulso `→` tres veces. | El foco no se mueve y no suena nada (la pared no suena). | Pantalla; audio de la máquina si se puede capturar |
| `TVM-25` | 2 | Z | `40·P1` | Miro la leyenda del pie en Home, Library, ficha y Journey usando solo el teclado. | Pistas en lenguaje de teclado (Enter, Esc, Q·E, PgUp·PgDn, M…), no glifos de mando. A la derecha hay un botón «Start menu». La base dice «Select» y «Back». | Pantalla |
| `TVM-26` | 2 | Z | `40·P1` | Pulso el botón «Start menu» del pie con el ratón. | Se abre el menú Start. | Pantalla |
| `TVM-27` | 2 | Z | `40·P1` | Tras navegar con flechas, dejo el ratón quieto encima de otra carátula y sigo con flechas. | El ratón quieto NO roba el foco (más de 200 ms sin moverse, `inputDevice.ts`). | Pantalla |
| `TVM-28` | 3 | Z | `40·P1` | Muevo el ratón despacio, a temblores pequeños, sobre la parrilla de Library mientras navego con flechas. | **SOSPECHA:** cada temblor le roba el foco al teclado (`inputDevice.ts`). Correcto: el foco del teclado no salta por un roce mínimo. Apuntar cuántas veces salta en 20 s. | Pantalla |
| `TVM-29` | 2 | Z | `40·P1` | En Home, rueda del ratón hacia abajo; luego Mayús + rueda sobre una estantería. | La rueda baja la página entera. Mayús + rueda desplaza la estantería en horizontal. Cicatriz `TvHome.tsx`: antes la rueda era horizontal y Home no bajaba. | Pantalla |
| `TVM-30` | 2 | Z | `40·P1` | Con la primera columna enfocada en Library, pulso `←`. | **SOSPECHA:** abre el menú Start (gesto de borde, `BigPictureLayout.tsx`), y alguien que «insiste» a la izquierda lo abre sin querer. Apuntar si pasa en Library, en la ficha (botón atrás) y en el Journey. Correcto según el diseño: abre el menú; es un roce si confunde. | Pantalla |
| `TVM-31` | 2 | Z | `40·P1` | En Home, pulso `Esc`. | Se abre el menú Start. | Pantalla |
| `TVM-32` | 2 | Z | `40·P1` | En Library, `Esc`. En una ficha abierta desde Library, `Esc`. | Library → Home. Ficha → vuelve a Library (atrás en el historial). | Pantalla |
| `TVM-33` | 2 | Z | `40·P1` | Desde cualquier pantalla pulso `Inicio`. | Va a Home de TV, salvo que haya un panel abierto, que se lo queda. | Pantalla |
| `TVM-34` | 2 | Z | `40·P1` | En una distribución de teclado distinta (cambio la de Windows a francés AZERTY), pulso la tecla física de `Q` y la de `E` en Library. | Cambian el filtro igual que en QWERTY: se lee el código físico. | Pantalla |
| `TVM-35` | 2 | M | `40·P1` | Enfoco «Play» del hero de Home. Desde el ayudante lanzo ese mismo juego por fuera. Al detectarlo, «Play» desaparece. Pulso `↓`. | El foco cae en el elemento por defecto o en el más cercano: nunca queda una pantalla sin nada resaltado (`focus.tsx`). | Pantalla |
| `TVM-36` | 2 | Z | `40·P1` | Abro el menú Start, elijo «Library» y miro el foco al llegar. | Library tiene un elemento resaltado al llegar. Cicatriz `focus.tsx`: navegar desde el menú dejaba la pantalla sin foco. | Pantalla |

#### §26.3.3 Home de TV

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TVM-37` | 1 | Z | `40·P1` | Entro en TV sin ningún juego en marcha. | El hero es el último juego jugado: título, «Xh played · N sessions», su última nota de sesión y LED con su estado. El foco inicial está en «Play» si tiene ejecutable en este PC; si no, en «Details». | Pantalla; copia de la base (`sessions`: la más reciente) |
| `TVM-38` | 2 | Z | `40·P1` | Miro el bloque de cifras del mes del hero. | «{Mes} so far» con «played», «sessions» y «games» del mes en curso, que coinciden con la suma de sesiones medidas del mes. Si este mes no hay sesiones medidas, el bloque no sale. | Pantalla; copia de la base |
| `TVM-39` | 1 | Z | `40·P1` | Miro las cuatro estanterías. | «Playing» (estado started), «Recently played», «Recently finished» y «Your library» (por horas). Las tres primeras con un máximo de 12. «Your library» con 10 y la placa «See all» / «N games». | Pantalla; copia de la base |
| `TVM-40` | 2 | Z | `50·P2` | Con P2, cuento las carátulas de cada estantería. | 12, 12, 12 y 10 + placa. La placa lleva a `/tv/library`. | Pantalla |
| `TVM-41` | 2 | Z | `40·P1` | Muevo el foco por varias carátulas. | El fondo cambia al arte de la carátula enfocada con un fundido de ~900 ms. | Capturas |
| `TVM-42` | 2 | Z | `30·P0` | Entro en TV sin ningún juego. | «Your shelves are waiting» y «Add games from the desktop app — press F11 to switch back.». No hay nada enfocable; `Esc` abre el menú. | Pantalla |
| `TVM-43` | 2 | Z | `40·P1` | Con juegos pero sin ninguna sesión (P1 al principio, solo altas). | No hay hero. El foco cae en la primera carátula de la primera estantería no vacía. Cicatriz `TvHome.tsx`. | Pantalla |
| `TVM-44` | 2 | Z | `40·P1` | Con el recap del mes pasado ya escrito, miro la puerta del Journey en Home. | «Journey · {Mes Año}» con titular y «Open journey», que lleva a `/tv/journey`. Sin recap (o mes «quiet») no sale. | Pantalla |
| `TVM-45` | 2 | Z | `40·P1` | Abro una carátula de la tercera estantería tras bajar con scroll, pulso `Esc`. | Vuelve a Home con el mismo scroll y el foco en la misma carátula (`screenMemory.ts`). | Pantalla |
| `TVM-46` | 2 | Z | `40·P1` | Pulso «Details» del hero, luego `Esc`. | Vuelve con el foco en «Play» o «Details» del hero, no en una carátula repetida más abajo. Cicatriz `TvHome.tsx`: volvía a una carátula repetida y pisaba el scroll. | Pantalla |
| `TVM-47` | 2 | Z | `40·P1` | Entro en TV, navego, salgo con `F11` y vuelvo a entrar. | Home arranca limpia (arriba, foco por defecto): la memoria se borra al salir. | Pantalla |

#### §26.3.4 Lanzar un juego desde TV

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TVM-48` | 1 | M | `40·P1` | El hero es Lantern Hollow (`exitAfter=90`), con su `.exe` vinculado. Pulso `Enter` en «Play». | El botón pasa a «Launching…» unos 2,5 s. El juego falso arranca. En ≤ 10 s el hero enseña «Playing now» con el cronómetro vivo. Existe UNA sesión abierta. | Pantalla; registro del juego falso; copia de la base (`sessions`, `ended_at` nulo) |
| `TVM-49` | 1 | A | `40·P1` | Tras TVM-48, dejo que el juego se cierre solo. | Una sola sesión, de entre 85 y 100 s; inicio a ≤ 5 s del registro del juego falso. | Registro del juego falso; copia de la base |
| `TVM-50` | 1 | M | `40·P1` | Mismo juego, pero lanzado con «Play» de la ficha de escritorio, y comparo con TVM-48. | Escritorio: la sesión empieza al pulsar (abre la sesión en el acto). TV: empieza al primer sondeo (≤ 5 s después). **SOSPECHA:** dos comportamientos para el mismo botón (`usePlay.ts` frente a `TvHome.tsx`). Apuntar la diferencia de inicio en segundos. Correcto: misma regla en los dos sitios. | Copia de la base; registro del juego falso |
| `TVM-51` | 1 | M | `40·P1` | Lanzo Hearthline (lanzador con `spawnDelay=40`) con «Play» de TV. | La sesión debe cubrir el tiempo del juego. Apuntar si empieza al nacer el juego de verdad (40 s después) o al pulsar. **SOSPECHA:** en TV no hay sesión durante esos 40 s, en escritorio sí. Correcto: el mismo inicio que en escritorio. | Copia de la base; registro del lanzador y del juego |
| `TVM-52` | 1 | M | `40·P1` | Lanzo Pinwheel (`exitAfter=2`) con «Play» de TV. | Apuntar si queda alguna sesión. En escritorio se abre sesión al pulsar; en TV, con el proceso muerto antes del sondeo, probablemente ninguna. **SOSPECHA:** distinta contabilidad según el botón. | Copia de la base |
| `TVM-53` | 2 | Z | `40·P1` | Con el `.exe` vinculado de un juego renombrado en disco, pulso «Play» en la ficha de TV. | Toast «That executable is gone — set it again from your desk.». «Launching…» desaparece EN EL ACTO, no a los 2,5 s. | Pantalla (toast escalado, abajo a la derecha) |
| `TVM-54` | 2 | Z | `40·P1` | Ficha de TV de un juego sin instalación en este PC y no emulado. | No hay «Play»: en su lugar se ve «Not installed on this PC». | Pantalla |
| `TVM-55` | 2 | Z | `40·P1` | Pulso `Enter` dos veces seguidas en «Play». | Solo un juego falso arranca; la segunda pulsación se ignora mientras dice «Launching…». | Procesos |
| `TVM-56` | 2 | Z | `40·P1` | Con el juego en marcha en este PC, abro su ficha de TV. | No hay «Play»: se ve «Playing» con cronómetro y sin botón Stop. | Pantalla |
| `TVM-57` | 2 | Z | `40·P1` | Con el juego en marcha, vuelvo a Home. | El hero es ese juego, con «Playing now», «Open game» y sin «Play». | Pantalla |
| `TVM-58` | 2 | M | `40·P1` | Lanzo Glasswork (en `G:`) desde TV con la unidad desconectada. | Toast «That executable is gone — set it again from your desk.» o «Could not launch the game.». La app sigue viva. Apuntar cuál sale. | Pantalla |

#### §26.3.5 Library de TV

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TVM-59` | 1 | Z | `40·P1` | Abro Library. | Contador grande «N games · Xh». Píldoras «All», «Playing», «Unplayed», «Beaten», «Endless», cada una con su recuento. Los recuentos cuadran con Games de escritorio. | Pantalla; Games de escritorio |
| `TVM-60` | 2 | Z | `40·P1` | Pulso `E` cinco veces y luego `Q` una vez. | El filtro avanza de uno en uno y al llegar al final vuelve al primero; `Q` retrocede. Las carátulas se pliegan con animación. Sin mando, las chapas `LB`/`RB` no se ven. | Pantalla |
| `TVM-61` | 1 | Z | `40·P1` | Sin abrir nada, escribo «lan» con el teclado físico. | La parrilla se filtra al escribir; el chip enseña la búsqueda, el recuento y una X. | Pantalla |
| `TVM-62` | 1 | Z | `40·P1` | Escribo «queme» con el teclado físico (contiene `q`, `e`, `m`). | Las letras se ESCRIBEN: no cambian el filtro ni abren el menú. Cicatriz `TvLibrary.tsx`: escribir «quest» disparaba atajos. | Pantalla |
| `TVM-63` | 2 | Z | `40·P1` | Sin búsqueda, pulso `Espacio` sobre una carátula. Luego escribo «a» y pulso `Espacio`. | Sin texto, `Espacio` = A (abre la carátula). Con texto, `Espacio` añade un espacio a la búsqueda. | Pantalla |
| `TVM-64` | 2 | Z | `40·P1` | Con la búsqueda «lan», pulso `Esc` una vez y luego otra. | El primer `Esc` LIMPIA la búsqueda y se queda en Library; el segundo va a Home. | Pantalla |
| `TVM-65` | 2 | Z | `40·P1` | Busco «cañon» sin tilde y «CAÑÓN» en mayúsculas con P1 (que tiene Cañón Ñandú). | Las dos encuentran Cañón Ñandú: se ignoran acentos y mayúsculas (`TvLibrary.tsx`). | Pantalla |
| `TVM-66` | 2 | Z | `40·P1` | Busco «zzzz». | «Nothing here» con «No titles match that search.». | Pantalla |
| `TVM-67` | 2 | Z | `40·P1` | Elijo un filtro sin juegos (por ejemplo, «Endless» sin endless). | «Nothing here» con «No games under this filter.». | Pantalla |
| `TVM-68` | 2 | Z | `40·P1` | Con la búsqueda escrita, pulso el chip de búsqueda con el ratón y luego con `Enter`. | Las dos vías LIMPIAN la búsqueda. Cicatriz `TvLibrary.tsx`: ratón y mando hacían cosas distintas. | Pantalla |
| `TVM-69` | 2 | Z | `40·P1` | Con la búsqueda escrita, pulso `M`. | **SOSPECHA:** la leyenda anuncia `M` para el menú, pero en Library la `M` se escribe (`TvLibrary.tsx`). Correcto: que la leyenda no prometa una tecla que no funciona ahí. Apuntar qué pasa. | Pantalla |
| `TVM-70` | 1 | Z | `50·P2` | Con P2 (420 juegos) mantengo `↓` 10 s desde arriba. | No se pierde ninguna pulsación (el foco avanza una fila por repetición). La primera respuesta tarda ≤ 200 ms. Cicatriz `TvLibrary.tsx`: 619 ms la primera pulsación y 23 de cada 40 flechas perdidas. | Tiempos del conductor; pantalla |
| `TVM-71` | 2 | Z | `40·P1` | Filtro «Beaten», bajo, abro una carátula y vuelvo con `Esc`. | Mismo filtro, misma búsqueda, mismo scroll y foco en esa carátula. | Pantalla |

#### §26.3.6 Teclado en pantalla

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TVM-72` | 2 | Z | `40·P1` | En Library pulso `F`. | Se abre el teclado en pantalla con «Search your library», el foco en la «q» y la fila «clear», «space», «delete», «done». La distribución es la del sistema o, si no se puede leer, QWERTY español con «ñ». | Pantalla |
| `TVM-73` | 2 | Z | `40·P1` | Con el teclado en pantalla, escribo «lan» moviéndome con flechas y `Enter`. | La pista dice «N match(es)» y salen hasta 5 sugerencias con carátula. Elegir una abre su ficha. | Pantalla |
| `TVM-74` | 2 | Z | `40·P1` | Con el teclado en pantalla abierto y texto escrito, pulso `Esc`. | Se cierra y CONSERVA el texto. Cicatriz `TvKeyboard.tsx`: antes `Esc` borraba letra a letra. | Pantalla |
| `TVM-75` | 2 | Z | `40·P1` | Con el teclado en pantalla abierto y el campo vacío, pulso `Retroceso`. | Lo cierra. Con texto, `Retroceso` borra una letra. | Pantalla |
| `TVM-76` | 2 | Z | `40·P1` | Con el teclado en pantalla abierto, escribo deprisa «abcdef» con el teclado físico (el conductor, 6 teclas en 60 ms). | **SOSPECHA:** se pierden letras (`TvKeyboard.tsx`, `typeChar` con el valor del cierre). Correcto: aparecen las 6 letras en orden. | Pantalla |
| `TVM-77` | 2 | Z | `40·P1` | Con el teclado en pantalla abierto, miro la leyenda y pulso `M`. | La B de la leyenda dice «Close». **SOSPECHA:** `M` se escribe aunque la leyenda base la anuncie. Cicatriz `BigPictureLayout.tsx`: no deben verse pistas de Library encima. | Pantalla |
| `TVM-78` | 3 | Z | `40·P1` | Pulso «done» y, durante los 200 ms de salida, pulso una letra. | La letra se ignora. | Pantalla |

#### §26.3.7 Ficha de TV

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TVM-79` | 1 | Z | `40·P1` | Abro la ficha de un juego con sesiones y gasto. | Pestaña «Overview» con «Hours», «Sessions», «Last played», «Spent» / «Spent · X/h» y «In your library since». Las cifras cuadran con la ficha de escritorio. Cicatriz `TvGameDetail.tsx`: al abrir no debe salir «no longer in your library»; mientras carga, «Loading…». | Pantalla; ficha de escritorio |
| `TVM-80` | 2 | Z | `40·P1` | Abro `/tv/game/<id>` de un juego recién borrado (lo borro en escritorio, entro en TV y navego con el historial, o pongo la URL desde el conductor). | «This game is no longer in your library» con el botón de volver enfocado. | Pantalla |
| `TVM-81` | 1 | Z | `40·P1` | Con `Q`/`E` recorro las pestañas. | Ciclan con vuelta: «Overview», «Achievements» (solo si hay catálogo), «Sessions», «History», «Notes», «Saves». La leyenda dice «Section». | Pantalla |
| `TVM-82` | 1 | Z | `40·P1` | Pulso `X` y elijo «Beaten» en «Set status» para un juego en «Playing». | Confeti, el estado cambia y se registra un evento. La opción actual salía marcada «Current». | Pantalla; copia de la base (eventos de estado) |
| `TVM-83` | 2 | Z | `40·P1` | Abro «Set status» y elijo la opción marcada «Current». | Solo se cierra: no se escribe ningún evento. | Copia de la base (sin evento nuevo) |
| `TVM-84` | 1 | Z | `40·P1` | Juego endless en «Resting». `X` → «Playing». | Vuelve a jugar sin abrir un «Playthrough 2». Cicatriz `TvGameDetail.tsx`. | Copia de la base (playthroughs) |
| `TVM-85` | 2 | Z | `40·P1` | Juego normal: miro las opciones de «Set status». Endless: las miro. | Normal: «Beaten», «Dropped», «Playing», «On Hold». Endless: «Playing», «Resting», «Dropped». | Pantalla |
| `TVM-86` | 3 | Z | `40·P1` | `BLOQ por entorno`: no hay forma prevista de hacer fallar el guardado de un estado desde fuera (haría falta inyectar el fallo en el IPC). Si se consigue, cambio de estado con `X` y el guardado falla. | Toast «Could not save the status.». El selector se cierra y el estado mostrado sigue siendo el anterior. | Pantalla |
| `TVM-87` | 2 | Z | `40·P1` | Pestaña «Sessions» de un juego con varias sesiones. | «Played», «Longest», «Average», «Sessions»; filas con fecha, «→ fin» y «Manual»/«Tracked»; llama en el récord. Sin sesiones: «No sessions yet.». | Pantalla; copia de la base |
| `TVM-88` | 2 | Z | `40·P1` | Pestaña «History». | Estados, gastos («Purchase» / «In-game spend»), «Added to Afterplay» y los hitos del Plan, con separadores de año. Vacío: «No history yet.». | Pantalla |
| `TVM-89` | 2 | Z | `40·P1` | Pestaña «Notes» de un juego con notas largas (más que la pantalla) y otro sin notas. | Con notas: Markdown y «Session notes» con su recuento. Sin notas: «No game notes yet — write them from your desk.». **SOSPECHA:** el texto largo no tiene nada enfocable y no se puede bajar con el teclado (`TvDetailNotes.tsx`). Correcto: poder leerla entera sin ratón. | Pantalla |
| `TVM-90` | 2 | Z | `40·P1` | Pestaña «Achievements» con un logro oculto: lo enfoco y pulso `Enter`; luego lo pruebo con un clic de ratón. | Con `Enter` alterna «Hidden: press A to reveal» / «Hidden achievement». **SOSPECHA:** el texto dice «A» aunque se use el teclado, y con el ratón no se puede revelar (`TvDetailAchievements.tsx`). Correcto: texto según el dispositivo y clic que revele. | Pantalla |
| `TVM-91` | 2 | Z | `40·P1` | Pestaña «Saves» sin claves de R2/S3. | «Add your Cloudflare R2 keys in Settings → Integrations to back up saves. Nothing is uploaded until then.». Mientras comprueba: «Checking…». | Pantalla |
| `TVM-92` | 2 | Z | `40·P1` | Pestaña «Saves» de Saltmarsh Tales con claves y una copia hecha. | Estado local («Up to date» / «Changes to back up»…), «Cloud backup» ON/OFF, «Where it saves» con «Detected» y «Versions» con «LATEST». | Pantalla |
| `TVM-93` | 3 | Z | `40·P1` | Me quedo 30 s en «Overview» de un juego con curiosidades. | La curiosidad cambia cada 12 s con un fundido corto. | Capturas |
| `TVM-94` | 3 | Z | `40·P1` | `BLOQ por entorno` salvo con sync: hace falta que el catálogo de logros de un juego desaparezca mientras su ficha de TV está abierta en «Achievements» (por ejemplo, otro PC le quita la vinculación de Steam). | La ficha vuelve a «Overview» sin quedarse en blanco (`TvGameDetail.tsx`). | Pantalla |

#### §26.3.8 Journey de TV

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TVM-95` | 2 | Z | `40·P1` | Abro el Journey. | Portada «Your journey», «The Book of Your Games», cifras «played / games / years» y «Turn the page to begin →». En la portada no hay flecha de «Previous page». | Pantalla |
| `TVM-96` | 2 | Z | `50·P2` | `E` varias veces; luego `AvPág` y `RePág`. | `E` pasa página (año → sus meses); `AvPág`/`RePág` saltan de año. Pie «Page N of M». Contra la tapa del libro no suena. | Pantalla |
| `TVM-97` | 2 | Z | `50·P2` | Página de un año. | «Most played · {título} {horas}», el recap o «A year of play — its story has not been written yet.» y el mapa «Activity · N days played · best day · X». Los días coinciden con la copia de la base. | Pantalla; copia de la base |
| `TVM-98` | 3 | Z | `50·P3` | Página de un año con un solo día jugado. | **SOSPECHA:** dice «1 days played» (`TvActivityHeatmap.tsx`). Correcto: «1 day played». | Pantalla |
| `TVM-99` | 2 | Z | `50·P2` | Página de un año con un recap muy largo. | **SOSPECHA:** la página del año no tiene scroll y el texto se recorta (`TvJourney.tsx`). Correcto: se lee entero. | Pantalla |
| `TVM-100` | 2 | Z | `50·P2` | En una página de mes, abro una carátula y vuelvo con `Esc`. | Vuelve a la misma página. | Pantalla |
| `TVM-101` | 2 | Z | `30·P0` | Journey sin ningún juego jugado. | «Your journey starts here» / «Played and logged games will become part of it.». | Pantalla |

#### §26.3.9 Menú Start

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TVM-102` | 2 | Z | `40·P1` | Pulso `M` en Home. | Menú «Big Picture» con «Home» (enfocado), «Library», «Journey», un separador, «Exit Big Picture» y «Quit Afterplay» en rojo. Las entradas entran escalonadas. | Pantalla |
| `TVM-103` | 2 | Z | `40·P1` | Con el menú abierto, pruebo `M`, `Esc` y un clic en el velo. | Las tres lo cierran. Mientras está abierto, `Q`/`E`/`X`/`F` no hacen nada detrás. | Pantalla |
| `TVM-104` | 2 | Z | `40·P1` | Elijo «Exit Big Picture». | Sale a escritorio igual que `F11`. | Pantalla |
| `TVM-105` | 1 | M | `40·P1` | Con Lantern Hollow en marcha, elijo «Quit Afterplay» y pulso `Enter`. | **SOSPECHA:** cierra la app entera sin confirmación (`TvStartMenu.tsx`). Correcto: confirmar antes, sobre todo con un juego en marcha. Comprobar además que la sesión queda cerrada a la hora de salir y que no queda ningún proceso de Afterplay. | Procesos; copia de la base (`ended_at`) |

#### §26.3.10 Fin de sesión en TV

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TVM-106` | 1 | M | `40·P1` | En TV, lanzo Lantern Hollow (`exitAfter=120`) desde fuera y dejo que se cierre. | En ≤ 10 s aparece el panel «Session ended» con el título, la duración (entre 115 y 130 s), «· Xh total» y el foco en «Continue». El toast de escritorio NO sale. | Pantalla; registro del juego falso |
| `TVM-107` | 1 | Z | `40·P1` | En el panel, pulso «Beaten». | Confeti y «Marked as Beaten»; «Continue» sigue a la vista y enfocable. Cicatriz `TvSessionPanel.tsx`: con ratón quedabas encerrado. Evento de estado en la base. | Pantalla; copia de la base |
| `TVM-108` | 2 | M | `40·P1` | Sesión de un juego endless; miro las opciones. | Solo «Resting» y «Continue». | Pantalla |
| `TVM-109` | 2 | M | `40·P1` | Sesión que bate el récord de ese juego. | «Your longest session with this game» y chispas ~700 ms después. | Pantalla |
| `TVM-110` | 2 | M | `40·P1` | Dejo el panel abierto 2 min sin tocar. | No se cierra solo. Pie «You can write the session note from your desk.». | Pantalla |
| `TVM-111` | 1 | M | `40·P1` | Con el panel de la sesión A abierto y marcado «Beaten», cierro el juego B (lanzado antes). | **SOSPECHA:** el panel pasa a la sesión de B, pero conserva «Marked as Beaten» de A (`BigPictureLayout.tsx`, sin `key` por evento). Correcto: el panel de B arranca sin marcar. Comprobar en la base que B no cambió de estado. | Pantalla; copia de la base |
| `TVM-112` | 1 | M | `40·P1` | Con el panel de fin de sesión abierto, pulso `M`. Luego pulso el botón «Start menu» del pie. | **SOSPECHA:** el menú se abre DETRÁS del panel y se lleva el foco (`BigPictureLayout.tsx`, mismo z-30). Correcto: el menú encima y visible, o que no se abra. Apuntar dónde queda el foco. | Pantalla |

#### §26.3.11 Sonido, ambiente y movimiento

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TVM-113` | 3 | M | `40·P1` | Entro en TV con audio y escucho 5 s. | La música ambiente empieza ~1,6 s después de entrar y sube despacio. Hay un sonido al mover, al seleccionar, al ir atrás, al abrir y cerrar paneles y al pasar página. | Audio de la máquina (grabación desde el anfitrión) |
| `TVM-114` | 2 | M | `40·P1` | Lanzo un juego en este PC con TV abierto. | La música se funde a silencio en ~2 s mientras el juego corre y vuelve al cerrarlo. | Audio |
| `TVM-115` | 3 | Z | `40·P1` | Busco en Settings y en el menú Start un control para silenciar o bajar el sonido de TV. | **SOSPECHA:** no existe; solo el volumen del sistema. Correcto (idea): un ajuste de sonido. | Settings; pantalla |
| `TVM-116` | 2 | M | `40·P1` | En TV, sin tocar nada durante 3 min. | Aparece el modo ambiente (salvapantallas). | Pantalla |
| `TVM-117` | 1 | M | `40·P1` | Con el modo ambiente encima de una carátula enfocada, pulso `Enter`. | Solo despierta: NO abre la carátula. Cicatriz `ambientWake.ts`. | Pantalla |
| `TVM-118` | 2 | M | `40·P1` | Con un juego en marcha en este PC, TV quieto 4 min. | No aparece el modo ambiente. | Pantalla |
| `TVM-119` | 2 | M | `40·P1` | Ajuste de ambiente a «0» (nunca), TV quieto 5 min. | No aparece. | Pantalla |
| `TVM-120` | 3 | Z | `40·P1` | Con reduced motion activado, recorro Home, Library (filtrar) y Journey (pasar página). | Sin scanlines ni efecto de canal; las motas del fondo quietas; fundidos cortos. El reloj de la cabecera no late. | Capturas |

#### §26.3.12 Reloj, cabecera y bordes de día

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TVM-121` | 2 | Z | `40·P1` + reloj a 21:59:20 | Miro el reloj de la cabecera de TV durante 70 s. | Pasa de 21:59 a 22:00 en ≤ 30 s tras el cambio real. Formato 24 h por defecto. | Capturas cada 5 s |
| `TVM-122` | 2 | Z | `40·P1` | En escritorio cambio «Time format» a 12 h y entro en TV. | El reloj de la cabecera sale en 12 h. | Pantalla |
| `TVM-123` | 1 | Z | `40·P1` + reloj a 23:58 | Abro la ficha de un juego jugado hoy («Last played»: «Played today»). Espero en la ficha hasta las 00:02. | Tras medianoche dice «Yesterday». Apuntar si se actualiza sin salir de la ficha. Correcto: actualizado sin recargar. | Pantalla |
| `TVM-124` | 1 | Z | `40·P1` + reloj al último día del mes a 23:58 | Miro el bloque «{Mes} so far» del hero de Home y espero hasta las 00:02 del día 1. | Tras medianoche el bloque dice el mes NUEVO (y desaparece si no hay sesiones en él). Apuntar si se actualiza sin salir de Home. | Pantalla |
| `TVM-125` | 2 | Z | `40·P1` + reloj al último día del mes a 23:58 | Abro el Journey en la página del mes en curso y espero hasta las 00:02. | El mes que acaba de cerrarse deja de ser el «en curso» y aparece el nuevo. Apuntar lo que se ve sin recargar. | Pantalla |
| `TVM-126` | 2 | Z | `40·P1` + reloj al 31 de diciembre a 23:58 | Igual que TVM-125 cruzando el fin de año. | Aparece la página del año nuevo y el anterior queda cerrado («A year of play…» o su recap). | Pantalla |
| `TVM-127` | 1 | M | `40·P1` + reloj a 23:55 | Lanzo desde TV Lantern Hollow (`exitAfter=600`) y lo dejo cruzar la medianoche. | Una sola sesión de ~600 s. El panel de fin de sesión da esa duración. | Copia de la base; registro del juego falso |
| `TVM-128` | 2 | M | `40·P1` + reloj a 05:55 | Lanzo un juego desde TV y lo dejo cruzar las 06:00. | Una sola sesión. «Played today» en la ficha de TV a las 06:05 (por calendario). | Copia de la base; pantalla |
| `TVM-129` | 2 | M | `40·P1` + sin red | Con TV abierto, cambio la zona horaria de Windows de Madrid a Nueva York. | El reloj de la cabecera cambia de hora en ≤ 30 s. «Last played» y «{Mes} so far» siguen siendo coherentes. | Pantalla |
| `TVM-130` | 2 | M | `40·P1` + sin red + reloj al 25-10-2026 a 02:58 (horario de verano) | Con TV abierto, dejo pasar el cambio de hora de las 03:00 a las 02:00. | El reloj de la cabecera retrocede una hora sin quedarse congelado. | Capturas |
| `TVM-131` | 2 | Z | `40·P1` + sync emparejado con el hub de pruebas | Miro el estado de sync de la cabecera de TV y corto la red. | Pasa de «Synced» a «Offline». Sin sync emparejado no se ve nada. Si el hub de pruebas no está aprobado (PA-03): `BLOQ por entorno`. | Pantalla |

#### §26.3.13 Con mando

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TVM-132` | 2 | M | `40·P1` | `BLOQ por entorno` (PA-07: hace falta un mando virtual). Conecto un mando estilo Xbox, pulso A una vez con la ventana enfocada y navego. | El mando responde solo dentro de TV; en escritorio no hace nada. La leyenda cambia a glifos de Xbox. | Pantalla |
| `TVM-133` | 2 | M | `40·P1` | `BLOQ por entorno`. Mando estilo PlayStation y uno estilo Nintendo. | Glifos ✕/○ y, en Nintendo, A/B cruzados («B» para seleccionar). | Pantalla |
| `TVM-134` | 2 | M | `40·P1` | `BLOQ por entorno`. Muevo el stick en diagonal, cerca de 45°. | El foco no hace zigzag (histéresis, `gamepad.ts`). | Pantalla |
| `TVM-135` | 2 | M | `40·P1` | `BLOQ por entorno`. Mantengo la cruceta abajo. | Primer eco a ~400 ms y luego cada ~130 ms. | Capturas con marca de tiempo |
| `TVM-136` | 2 | M | `40·P1` | `BLOQ por entorno`. Desconecto el mando con la cruceta pulsada. | La repetición se para; el foco no sigue bajando solo. | Pantalla |
| `TVM-137` | 2 | M | `40·P1` | `BLOQ por entorno`. Mando sin mapping «standard». | No responde. La app no avisa en pantalla (solo deja un aviso en consola). Roce: decir que el mando no es compatible. | Pantalla; consola |
| `TVM-138` | 2 | M | `40·P1` | `BLOQ por entorno`. Con el modo ambiente encima, pulso A. | Solo despierta, no selecciona. | Pantalla |

### §26.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| «Play» de TV solo abre el ejecutable; el de escritorio además abre la sesión. Inicio distinto y lanzadores lentos sin sesión durante la espera. | `src/renderer/src/tv/TvHome.tsx`, `src/renderer/src/tv/TvGameDetail.tsx`, `src/renderer/src/components/home/shelf/usePlay.ts` | `TVM-50`, `TVM-51`, `TVM-52` |
| El panel de fin de sesión no se reinicia con un segundo evento: «Marked as…» pasa al juego siguiente. | `src/renderer/src/tv/BigPictureLayout.tsx` | `TVM-111` |
| El menú Start se abre tapado por el panel de fin de sesión y se lleva el foco. | `src/renderer/src/tv/BigPictureLayout.tsx` | `TVM-112` |
| Falso vacío mientras cargan los juegos en Home, Library y Journey. | `src/renderer/src/tv/TvHome.tsx`, `src/renderer/src/tv/TvLibrary.tsx`, `src/renderer/src/tv/TvJourney.tsx` | `TVM-15`, `TVM-16`, `TVM-17` |
| La leyenda anuncia `M` para el menú, pero en Library y en el teclado en pantalla la `M` se escribe. | `src/renderer/src/tv/BigPictureLayout.tsx`, `src/renderer/src/tv/TvLibrary.tsx`, `src/renderer/src/tv/TvKeyboard.tsx` | `TVM-69`, `TVM-77` |
| El teclado en pantalla pierde letras al teclear rápido. | `src/renderer/src/tv/TvKeyboard.tsx` | `TVM-76` |
| El texto del logro oculto dice «A» aunque se use el teclado, y no se revela con el ratón. | `src/renderer/src/tv/detail/TvDetailAchievements.tsx` | `TVM-90` |
| Texto largo sin nada enfocable: notas, recap del año. | `src/renderer/src/tv/detail/TvDetailNotes.tsx`, `src/renderer/src/tv/TvJourney.tsx` | `TVM-89`, `TVM-99` |
| «Quit Afterplay» cierra sin confirmar, incluso con un juego en marcha. | `src/renderer/src/tv/TvStartMenu.tsx` | `TVM-105` |
| La ruta de vuelta por defecto es `/games`, no `/home`. | `src/renderer/src/tv/ModeBridge.tsx` | `TVM-19` |
| Tras un arranque en frío con `--bigpicture`, al salir no se restaura el tamaño de la ventana. | `src/main/windows/bigPicture.ts` | `TVM-09` |
| «1 days played». | `src/renderer/src/tv/TvActivityHeatmap.tsx` | `TVM-98` |
| Un ratón que tiembla le roba el foco al teclado. | `src/renderer/src/tv/inputDevice.ts` | `TVM-28` |
| El gesto de borde izquierdo abre el menú sin querer en cualquier pantalla raíz. | `src/renderer/src/tv/BigPictureLayout.tsx` | `TVM-30` |
| No hay ajuste para quitar o bajar el sonido. | `src/renderer/src/tv/sound.ts` | `TVM-115` |
