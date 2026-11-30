[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §11. Armazón: ventana, navegación, Ctrl K y avisos (`ARM`)

### §11.1 Análisis

El armazón es lo que rodea cualquier pantalla: la ventana y su barra de título, la barra superior de pestañas, la barra «Now playing» de abajo, los avisos (toasts), el modo ambiente y la paleta Ctrl K. Una persona lo usa sin pensar en ello, pero si falla, la app entera parece rota.

**Arranque de la ventana**

- Una sola página sirve a la ventana principal y al overlay. Si la dirección empieza por `#/overlay`, solo se monta el HUD (`src/renderer/src/main.tsx:54`, `src/renderer/src/WindowRoots.tsx:6`). VERIFICADO.
- **Puerta de migración.** Antes de la app se monta `MigrationGate` (`src/renderer/src/migration/MigrationGate.tsx:52-67`), que funciona así (VERIFICADO):
  - mientras la pregunta al proceso principal no responde, la ventana está vacía;
  - con un estado distinto de `idle` o `done`, enseña la pantalla de migración;
  - si el IPC falla, deja pasar.
  - La migración en sí se prueba en §10.
- **Splash.** El proceso principal lo quita cuando el renderer avisa de que ya hay contenido: la lista de juegos ha resuelto y están decodificadas las 12 primeras carátulas por título y las 8 últimas jugadas. Hay un tope de 1500 ms en el renderer (`src/renderer/src/hooks/useStartupContentSignal.ts:34-36`) y una red de seguridad de 12 s en el principal (`CONTENT_GATE_MAX_MS`, `src/main/windows/mainWindow.ts:108`). VERIFICADO.
- La ventana mínima es de 1000×700 (`src/main/windows/mainWindow.ts:130`). VERIFICADO.

**Router**

- Es de tipo hash (`src/renderer/src/router.tsx:71`). Rutas, VERIFICADO (`router.tsx:79-165`):

| Ruta | Destino |
|---|---|
| `#/` | redirige a `#/home` |
| `#/home`, `#/games`, `#/games/:id`, `#/plan`, `#/plan/:id`, `#/sessions`, `#/stats`, `#/talk/:id?`, `#/settings/:section` | sus pantallas |
| `#/settings` | redirige a `#/settings/general`; una sección desconocida, también |
| `#/tv/...` | Big Picture, fuera del armazón |
| `#/talk` con Talk apagado | redirige a `#/home` (`src/renderer/src/screens/Talk.tsx:912`) |

- **No hay `errorElement` ni ErrorBoundary** en todo el renderer. VERIFICADO buscándolo; el efecto exacto en pantalla es DEDUCIDO.
  - Una ruta desconocida o una excepción al pintar enseñan la página de error por defecto de React Router y se pierde la barra superior.
- Cada cambio de pantalla lanza un destello CRT de 240 ms. Volver de una ficha usa un fundido (`src/renderer/src/components/layout/RootLayout.tsx:81-85,196`). VERIFICADO.
- **«Volver» de una ficha.** El enlace de volver dice de dónde vienes (`src/renderer/src/lib/backLink.ts`; tope de 300 entradas). Si no se sabe, va a «Library» o a «Plan». VERIFICADO.

**Barra superior** (`src/renderer/src/components/shell/TopBar.tsx`)

| Elemento | Texto / comportamiento | Fichero |
|---|---|---|
| Logo | «Afterplay», enlace a `#/home` | `TopBar.tsx:86-100` |
| Pestañas | «Home», «Library», «Plan», «Sessions», «Stats» y «Talk» (solo con Talk encendido) | `:35-41,76` |
| Badge de Sessions | sesiones de emulador pendientes; tooltip «N pending session(s)» | `:115-125` |
| Buscar | aria «Search games, screens and actions»; texto completo desde 1280 px, «Search» por debajo; `kbd` «Ctrl K» | `:127-158` |
| LED de sync | solo con sync emparejado | `src/renderer/src/components/shell/SyncLed.tsx:88` |
| Add game | botón primario; por debajo de 1280 px solo el icono | `:160-168` |
| Settings | engranaje, tooltip «Settings» | `:170-179` |

Todo VERIFICADO.

**Barra de título** (`src/renderer/src/components/TitleBar.tsx`)

- Botones: «Big Picture mode» (tooltip «Big Picture» + «F11»), «Minimize», «Maximize» / «Restore» y «Close».
- «Close» **esconde la ventana en la bandeja**, no cierra la app (`src/main/windows/mainWindow.ts:313-318`).
- F11 alterna Big Picture con la ventana enfocada (`:329-334`).

Todo VERIFICADO.

**Barra «Now playing»** (`src/renderer/src/components/layout/NowPlayingCard.tsx`)

- Solo existe si hay una sesión viva o una sesión de emulador pendiente.
- **Contenido:**
  - Muestra carátula, título, «Playing on this PC» o «Playing on <PC>», «since HH:MM», el cronómetro y «Stop» (tooltip «Stop session»).
  - Una segunda sesión va en una tira aparte: «Also playing <T>» con «Open game», o «Also running <emu> · not assigned yet» con «Assign».
  - Con 3 o más sesiones, solo dice «+N more».
  - La sesión del emulador muestra «Emulator session · not assigned to a game yet · since …» y «Assign».
- **Sin señal:** más de 3 minutos sin señal pinta «No signal for X» (`src/shared/liveSession.ts:13,31`).
- **Chispas:** parar una sesión de 1 h o más lanza chispas.

Todo VERIFICADO.

**Avisos globales** (Sonner, abajo a la derecha, 424 px de ancho; `src/renderer/src/Afterplay.tsx:158-176`)

| Aviso | Duración | Fichero |
|---|---|---|
| Sesión cerrada | 15 s, id único, el nuevo sustituye al anterior | `src/renderer/src/hooks/useSessionClosedToast.tsx:9`, `src/renderer/src/components/SessionClosedToast.tsx` |
| Claves importadas | 10 s, una vez | `src/renderer/src/hooks/useKeysImportToast.ts` |
| Historia del mes o del año | 12 s, se apilan | `src/renderer/src/hooks/useMemoryArrivalToast.tsx` |
| «Add to Plan» desde Ctrl K y su «Undo» | 10 s | `src/renderer/src/components/shell/quickPlan.ts` (`UNDO_MS`) |

Todo VERIFICADO.

- Sonner pausa la cuenta atrás con el ratón encima, al pulsar y con la ventana oculta; **no** la pausa por tener el foco (DEDUCIDO de Sonner 2.0.8).
- Con la ventana oculta o minimizada, el cierre de sesión se avisa con una notificación de Windows (`src/main/windows/sessionClosedNotice.ts:47-97`). VERIFICADO.

**Modo ambiente** (`src/renderer/src/components/ambient/AmbientMode.tsx`, `src/renderer/src/hooks/useIdle.ts`)

- **Ajuste:** `ambientIdleMinutes`, por defecto 3; con 0 queda apagado (`src/main/config/store.ts:95`).
- **Qué cuenta como actividad:** solo la actividad dentro de la app. Ratón, tecla, rueda y volver a enfocar la ventana la reinician; irse a otra ventana no.
- **No entra si:**
  - hay un juego vivo en este PC;
  - ningún juego tiene carátula;
  - la ventana está minimizada o en la bandeja;
  - la página está oculta;
  - hay un `[role="dialog"]` o un `[data-slot="dialog-portal"]` (`AmbientMode.tsx:91-92`).
- **Qué enseña:**
  - una diapositiva cada 26 s y «Slide N of M»;
  - el reloj (cada 5 s) con la fecha;
  - la pista «Move the mouse to go back» y «any key», que se va a los 6 s.
- **Fundidos:** 1100 ms al entrar y 420 ms al salir.

Todo VERIFICADO.

**Paleta Ctrl K** (`src/renderer/src/components/shell/CommandPalette.tsx`, `src/renderer/src/lib/paletteCommands.ts`, `src/renderer/src/lib/paletteCatalog.ts`, `src/renderer/src/lib/search.ts`)

- **Atajo:** Ctrl K abre la paleta desde cualquier sitio, también escribiendo en un campo. Se ignora con Alt o Shift y con «Add game» abierto, y con la paleta ya abierta no hace nada (`src/renderer/src/components/layout/RootLayout.tsx:161-170`). VERIFICADO.
- **Normalización de la búsqueda** (`search.ts:18-27`):
  - quita los acentos;
  - pasa a minúsculas;
  - borra los apóstrofos;
  - convierte `: - – — /` y todo lo que no sea `[a-z0-9 ]` en espacio.
  - Juegos: subcadena del título, primero la biblioteca y luego el Plan, con un tope de 40 filas. VERIFICADO.
- **Comandos:** cada palabra escrita tiene que empezar una palabra del rótulo, del camino o de las claves. Una coincidencia fuerte (todo el texto como prefijo) pone su grupo delante de «Games» (`paletteCommands.ts:187-259`). VERIFICADO.
- **Catálogo** (IGDB):
  - Se consulta con 3 caracteres o más y claves puestas, con un retardo de 300 ms y un reintento.
  - Muestra 5 juegos como mucho, más «See all results for “…”».
  - Lo tuyo se reconoce **solo por igdbId**.
  - Enter abre «Add game» con el juego elegido; Ctrl Enter o el botón «Add to Plan» lo apuntan directamente.

  VERIFICADO.
- **«Ask your library»:** lo llama el proceso principal a Claude (`claude-haiku-5-5`, 8 s de tiempo máximo, sin reintentos). Necesita `ANTHROPIC_API_KEY` en el entorno del proceso principal (`src/main/askLibrary/interpret.ts:262-266`). La frase no puede pasar de 300 caracteres (`src/shared/askLibrary.ts:49,315`). VERIFICADO.

**Servicios**

| Función | Servicio |
|---|---|
| Catálogo | IGDB, con las claves de Twitch |
| «Ask your library» | Claude |
| LED de sync | el hub, que en esta prueba no se empareja (§2.1). Sin emparejar, el LED no aparece |

### §11.2 Riesgos

1. **Sin `errorElement`.** Una excepción en cualquier pantalla o una ruta desconocida dejan la app sin barra superior ni navegación, y no hay recarga posible.
2. **Paleta y juegos sin igdbId.** Un juego dado de alta a mano, por escaneo o por el respaldo de Steam sale como «Not in Afterplay yet», y «Add to Plan» lo duplica.
3. **Búsqueda no latina.** Una consulta sin letras latinas se normaliza a vacío y devuelve toda la biblioteca. Las letras como ß, æ y ø nunca coinciden.
4. **Toast de sesión cerrada.** Se va a los 15 s aunque estés escribiendo la nota, mientras la barra de cuenta atrás aparenta estar parada.
5. **Modo ambiente:**
   - puede tapar las confirmaciones (AlertDialog);
   - entra con un emulador pendiente;
   - en el escritorio, la tecla que despierta también pulsa el botón que tiene el foco.
6. **Ctrl K encima de cualquier modal** que no sea «Add game».
7. **«Ask your library».** Una frase de más de 300 caracteres da un error de red engañoso, «top N» puede dar el doble, y repetir una frase rechazada vuelve a gastar.
8. **Primer arranque sin claves.** La redirección a Integrations ocurre en cada montaje del armazón, también al salir de Big Picture.
9. **Notificación de Windows** pulsada con la app arrancada en frío en la bandeja: probablemente no lleva a la ficha.
10. **«Now playing» con 3 sesiones o más:** las demás quedan inalcanzables.

### §11.3 Casos

#### §11.3.1 Arranque y ventana

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
|---|---|---|---|---|---|---|
| `ARM-01` | 1 | M | 40·P1 | Abro Afterplay desde su acceso directo y cronometro desde el doble clic. | La ventana aparece con la pantalla Home ya pintada (carátulas visibles, sin cascarón vacío) en menos de 5 s. Nunca se ve la ventana en negro. Cicatriz de `src/renderer/src/hooks/useStartupContentSignal.ts:8-12`. | Pantalla (canal C, capturas cada 250 ms) |
| `ARM-02` | 1 | M | 50·P2 | Abro Afterplay desde su acceso directo con 420 juegos. | El splash se cierra en menos de 12 s (`CONTENT_GATE_MAX_MS`) y al quitarse ya se ven las carátulas de los últimos jugados. | Pantalla, cronómetro |
| `ARM-03` | 2 | M | 30·P0 | Abro Afterplay con la biblioteca vacía. | El splash se quita: no espera carátulas que no existen. La ventana aparece en menos de 5 s. | Pantalla |
| `ARM-04` | 2 | Z | 40·P1 | Redimensiono la ventana arrastrando su borde hasta lo mínimo. | No baja de 1000×700 (`src/main/windows/mainWindow.ts:130`). | Pantalla, tamaño de ventana por el conductor |
| `ARM-05` | 2 | Z | 40·P1 | Abro la app sin ningún estado de migración pendiente. | No aparece en ningún momento la pantalla «Getting ready» ni otra de migración. Va directa a Home. La migración en sí se prueba en §10. | Pantalla |
| `ARM-06` | 2 | A | 40·P1 | Arranco el ejecutable con la salida de consola redirigida. Abro y cierro la app. | La consola no muestra errores no gestionados del renderer durante el arranque. | Salida de consola de Afterplay (§5.8) |

#### §11.3.2 Router, navegación y «volver»

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
|---|---|---|---|---|---|---|
| `ARM-07` | 2 | Z | 40·P1 | Con el conductor, navego a `#/`. | Queda en `#/home` (reemplazo, no apila historial). | Dirección de la ventana, pantalla |
| `ARM-08` | 2 | Z | 40·P1 | Navego a `#/settings`. | Queda en `#/settings/general` con la sección «General» abierta. | Dirección, pantalla |
| `ARM-09` | 2 | Z | 40·P1 | Navego a `#/settings/inventada`. | Redirige a `#/settings/general` (`src/renderer/src/screens/Settings.tsx:40`). | Dirección, pantalla |
| `ARM-10` | 1 | Z | 40·P1 | Navego a `#/ruta-que-no-existe`. | **SOSPECHA:** sale la página por defecto de React Router («404 Not Found») sin barra superior ni forma de volver (`src/renderer/src/router.tsx:71-165` no tiene `errorElement`). Lo correcto: un aviso dentro del armazón con un enlace a Home. | Pantalla, consola |
| `ARM-11` | 1 | Z | 40·P1 | Tras `ARM-10`, pulso Ctrl R, Ctrl K y F11. | **SOSPECHA:** nada responde salvo los botones de la barra de título. Hay que matar la app para seguir. Lo correcto: poder volver sin reiniciar. | Pantalla |
| `ARM-12` | 1 | Z | 50·P3 | Provoco un error de pintado: abro la ficha del juego de P3 con más rarezas (título de 150 caracteres, emoji, árabe) y cada pestaña. Anoto cualquier pantalla que caiga. | Ninguna pantalla cae. Si una cae, **SOSPECHA:** se pierde toda la navegación, como en `ARM-10`. | Pantalla, consola |
| `ARM-13` | 2 | Z | 40·P1 | Navego a `#/games/abc`. | «Couldn't load this game.» y el botón «Back to library», que lleva a `#/games` (`src/renderer/src/screens/GameDetailRoute.tsx:14-22`). | Pantalla |
| `ARM-14` | 2 | Z | 40·P1 | Navego a `#/games/999999` (id que no existe). | El mismo «Couldn't load this game.», tras un «Loading…» breve. No queda una pantalla en blanco. | Pantalla |
| `ARM-15` | 2 | Z | 40·P1 | Navego a `#/plan/abc`. | «Couldn't load this game.» y «Back to Plan». | Pantalla |
| `ARM-16` | 2 | Z | 40·P1 | Con Talk apagado, navego a `#/talk` y a `#/talk/notebook`. | Las dos redirigen a `#/home`. | Dirección |
| `ARM-17` | 2 | Z | 40·P1 | Desde Sessions abro la ficha de un juego. Miro el enlace de volver y lo pulso. | El enlace dice «Sessions» (aria «Back to Sessions») y vuelve a Sessions con el mismo scroll que tenía. | Pantalla |
| `ARM-18` | 2 | Z | 40·P1 | Desde la ficha del juego A salto a la ficha del juego B por un vecino de la calle. Pulso volver. | El enlace dice el título de A y vuelve a A. | Pantalla |
| `ARM-19` | 2 | Z | 40·P1 | Pego a mano `#/games/<id>` en una ventana recién arrancada. Miro el enlace de volver. | Dice «Library» y lleva a `#/games` (`src/renderer/src/lib/backLink.ts:75-104`). | Pantalla |
| `ARM-20` | 3 | Z | 40·P1 | Cambio de pestaña en la barra superior cinco veces. Repito con «reducir movimiento» activado en Windows. | Hay un destello CRT de unos 240 ms en cada cambio. Con reducir movimiento, solo un fundido. Las secciones de Settings entre sí no destellan. | Pantalla (vídeo) |
| `ARM-21` | 2 | Z | 40·P1 | Abro y cierro 320 fichas seguidas con el conductor (ida y vuelta). Pulso volver en la última. | El enlace de volver sigue diciendo de dónde vengo. No hay errores de consola por el tope de 300 entradas. | Pantalla, consola |

#### §11.3.3 Barra superior y barra de título

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
|---|---|---|---|---|---|---|
| `ARM-22` | 2 | Z | 40·P1 | Pulso cada pestaña: «Home», «Library», «Plan», «Sessions», «Stats». | Cada una lleva a su ruta (`#/home`, `#/games`, `#/plan`, `#/sessions`, `#/stats`) y el subrayado se desliza bajo la pestaña activa. | Pantalla, dirección |
| `ARM-23` | 2 | Z | 40·P1 | Con Talk apagado miro la barra. Lo enciendo en Settings y vuelvo a mirar. | Sin Talk no hay pestaña «Talk». Con Talk aparece a la derecha de «Stats». | Pantalla |
| `ARM-24` | 3 | Z | 40·P1 | Abro Settings con el engranaje. | El engranaje queda resaltado, ninguna pestaña está activa y el subrayado se desvanece. | Pantalla |
| `ARM-25` | 2 | Z | 40·P1 | Con dos sesiones de emulador pendientes, miro la pestaña «Sessions» y paso el ratón por su badge. | Badge ámbar con «2» y tooltip «2 pending sessions». Con una sola, «1 pending session». | Pantalla |
| `ARM-26` | 3 | Z | 40·P1 | Pongo la ventana a 1279 px y luego a 1280 px de ancho. Miro el botón de buscar y «Add game». | A 1279 px: «Search» corto y «Add game» solo con icono. A 1280 px: el texto completo. A los dos anchos el nombre accesible es el mismo y no se corta ningún texto. | Pantalla, árbol de accesibilidad |
| `ARM-27` | 2 | Z | 40·P1 | Pulso el logo «Afterplay» desde Stats. | Va a `#/home`. | Dirección |
| `ARM-28` | 3 | Z | 40·P1 | Recorro la barra con Tab y pulso Enter en el engranaje. | Todos los controles son alcanzables y tienen foco visible. Enter en el engranaje abre Settings. | Pantalla |
| `ARM-29` | 3 | Z | 40·P1 | Comparo el nombre de la pestaña («Library») con la ruta, la cifra de la cabecera de la pantalla y la paleta (comando «Library», claves «games»). | ROCE si la misma cosa se llama «Library» en un sitio y «games» en otro a la vista de la persona (la cifra dice «N games»). Regla «una palabra por cosa» (§2.5). | Pantalla |
| `ARM-30` | 1 | M | 40·P1 | Pulso «Close» (X) en la barra de título. | La ventana se esconde, la app sigue en la bandeja (`src/main/windows/mainWindow.ts:313-318`) y el proceso sigue vivo. | Pantalla (canal C), procesos |
| `ARM-31` | 2 | M | 40·P1 | Tras `ARM-30`, lanzo Lantern Hollow (vinculado) y lo cierro a los 30 s. | La sesión se registra aunque la ventana esté oculta. Sale una notificación de Windows con el título y la duración. | Registro del juego falso, notificación (canal C) |
| `ARM-32` | 2 | M | 40·P1 | Pulso «Maximize», luego «Restore». | La ventana se maximiza y el botón pasa a «Restore» (icono y aria). Al restaurar vuelve el tamaño anterior. | Pantalla, árbol de accesibilidad |
| `ARM-33` | 3 | M | 40·P1 | Hago doble clic en la zona vacía de la barra de título. | Se maximiza (comportamiento nativo). Otro doble clic la restaura. | Pantalla |
| `ARM-34` | 3 | M | 40·P1 | Intento arrastrar la ventana desde encima de los botones «Minimize» y «Close». | Los botones no arrastran la ventana. | Pantalla |
| `ARM-35` | 2 | M | 40·P1 | Pulso «Minimize». | La ventana se minimiza a la barra de tareas, no a la bandeja. | Pantalla |
| `ARM-36` | 2 | M | 40·P1 | Con la ventana enfocada pulso F11. Vuelvo a pulsar F11. | Entra en Big Picture (`#/tv`) sin barra de título y sin hueco arriba (cicatriz de `src/renderer/src/components/TitleBar.tsx:24-27`). El segundo F11 vuelve a la última ruta de escritorio. | Pantalla |
| `ARM-37` | 3 | Z | 40·P1 | Paso el ratón por «Big Picture mode» de la barra de título. | Tooltip «Big Picture» con «F11». | Pantalla |
| `ARM-38` | 2 | M | 30·P0 + sin claves | Sin claves de IGDB, entro en Big Picture con F11 y salgo. | **SOSPECHA:** al salir, la app me lleva a Settings › Integrations en vez de a la pantalla donde estaba, porque la redirección se repite en cada montaje (`src/renderer/src/components/layout/RootLayout.tsx:146-156`). Lo correcto: una vez por arranque. | Pantalla, dirección |
| `ARM-39` | 2 | M | 30·P0 + sin claves | Abro la app por primera vez sin claves de IGDB. | Va sola a `#/settings/integrations`, con el grupo IGDB desplegado y el aviso de bienvenida. | Pantalla |

#### §11.3.4 Barra «Now playing»

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
|---|---|---|---|---|---|---|
| `ARM-40` | 1 | Z | 40·P1 | Lanzo Lantern Hollow (vinculado) desde fuera de la app. | En 10 s aparece la barra abajo: carátula, título, «Playing on this PC», «since HH:MM» con la hora de arranque del registro del juego falso (±5 s) y el cronómetro avanzando cada segundo. | Pantalla, registro del juego falso |
| `ARM-41` | 1 | Z | 40·P1 | Con la barra de `ARM-40` pulso «Stop». | La barra desaparece y la sesión queda cerrada con la hora del clic. El proceso del juego falso sigue vivo (Stop no lo mata). | Pantalla, copia de la base (`sessions.endedAt`), procesos |
| `ARM-42` | 2 | Z | 40·P1 | Pulso la carátula y luego el título de la barra. | Los dos llevan a `#/games/<id>` del juego. Tooltip de la carátula: «Open game». | Pantalla |
| `ARM-43` | 2 | Z | 40·P1 | Con una sesión de más de 1 h (reloj o juego largo), pulso «Stop». | Salen chispas desde el botón. Con reducir movimiento, solo un destello ámbar de 400 ms. | Pantalla |
| `ARM-44` | 2 | Z | 40·P1 | Cambio el formato de hora a 12 h en Settings y miro «since». | «since» pasa a formato de 12 h (por ejemplo «9:05 PM»). | Pantalla |
| `ARM-45` | 2 | Z | 40·P1 | Lanzo el emulador falso sin juego. | Barra con tinte ámbar, el nombre del emulador y «Emulator session · not assigned to a game yet · since …», con el botón «Assign». | Pantalla |
| `ARM-46` | 2 | Z | 40·P1 | En `ARM-45` pulso «Assign» y, con el diálogo abierto, cierro el emulador falso. | El diálogo de asignar sigue abierto y se puede completar (cicatriz de `src/renderer/src/components/layout/NowPlayingCard.tsx:115-118`). | Pantalla |
| `ARM-47` | 2 | Z | 40·P1 | Lanzo Lantern Hollow y Tidewatch a la vez. | La barra principal muestra el más reciente. Una tira de 40 px dice «Also playing <otro>» con «Open game». | Pantalla |
| `ARM-48` | 2 | Z | 40·P1 | Lanzo Lantern Hollow, Tidewatch y Saltmarsh Tales a la vez. | **SOSPECHA:** la tira dice «+1 more» y no hay forma de ver ni parar la tercera desde la barra (`NowPlayingCard.tsx:384`). Lo correcto: poder alcanzarla. | Pantalla |
| `ARM-49` | 2 | Z | 40·P1 | Con la barra visible, abro un toast (por ejemplo, cerrando otro juego). | El toast queda encima de la barra, sin taparla (24 px + el alto de la barra). | Pantalla |
| `ARM-50` | 3 | Z | 40·P1 | Con la barra visible, minimizo la ventana 20 s y la restauro. | Al volver, el cronómetro marca la hora correcta al instante, sin ir contando hasta alcanzarla. | Pantalla |
| `ARM-51` | 2 | Z | 40·P1 | BLOQ por entorno: hace falta un hub de pruebas y un segundo PC con una sesión viva. Abro la barra con la sesión remota. | «Playing on <PC>» con anillo cian. Sin «Stop» salvo si lo empezó el cronómetro: «Only <PC> can stop this session». Pasados más de 3 min sin señal, «No signal for X» en gris. | Pantalla |

#### §11.3.5 Avisos globales

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
|---|---|---|---|---|---|---|
| `ARM-52` | 1 | Z | 40·P1 | Con la ventana visible, lanzo Lantern Hollow y lo cierro a los 60 s. | En 10 s sale el toast: carátula, título, «Session ended», «1m» (contando en ~1,1 s) y «· N h total». Desaparece a los 15 s sin tocarlo. | Pantalla, cronómetro |
| `ARM-53` | 1 | Z | 40·P1 | En el toast pulso «Add note», escribo «Capítulo 3, junto al faro» y pulso Enter. | «Saved — you'll see it when you come back.» y el toast se cierra a los ~900 ms. La nota queda en esa sesión. | Pantalla, copia de la base (`sessions.note`) |
| `ARM-54` | 1 | Z | 40·P1 | Pulso «Add note», escribo despacio con el ratón fuera del toast durante 20 s y luego Enter. | **SOSPECHA:** el toast se va a los 15 s mientras escribo y la nota se pierde. La barra de cuenta atrás parece parada (`src/renderer/src/components/SessionClosedToast.tsx:371-372,474`). Lo correcto: no cerrarse con el foco en el campo. | Pantalla, copia de la base |
| `ARM-55` | 2 | Z | 40·P1 | En el toast pulso «Add note», escribo un texto y pulso Esc. | El toast se descarta y la nota no se guarda. | Pantalla, copia de la base |
| `ARM-56` | 2 | Z | 40·P1 | En el toast pulso «Add note» y pulso Enter con el campo vacío. | No guarda nada ni da error: el campo sigue abierto. | Pantalla, copia de la base |
| `ARM-57` | 1 | Z | 40·P1 | BLOQ por entorno: hace falta forzar un fallo de escritura de la base sin cerrar la app (por ejemplo, el bloqueo exclusivo del fichero desde el ayudante, §29). Con el fallo forzado, en el toast pulso «Add note», escribo «Prueba» y pulso Enter. | «Could not save the note.» y el campo sigue con el texto (cicatriz de `SessionClosedToast.tsx:135-140`). | Pantalla |
| `ARM-58` | 1 | Z | 40·P1 | En el toast de un juego normal pulso el chip «Beaten». | «Marked as Beaten», confeti, y el juego pasa a Beaten. | Pantalla, ficha del juego, copia de la base (`state_events`) |
| `ARM-59` | 2 | Z | 40·P1 | En el toast pulso «Dropped» por error y busco cómo deshacerlo desde el toast. | **SOSPECHA:** no hay «Undo». Para corregirlo hay que ir a la ficha. Lo correcto según §2.5 («Undo» en lo directo): un deshacer. | Pantalla |
| `ARM-60` | 2 | Z | 40·P1 | Cierro una sesión de un juego endless y miro los chips. | Solo «Resting», sin «Beaten» ni «Dropped». | Pantalla |
| `ARM-61` | 2 | Z | 40·P1 | Cierro un juego, y antes de 15 s cierro otro. | Solo queda un toast, el del segundo juego (id «session-closed»). | Pantalla |
| `ARM-62` | 2 | Z | 40·P1 | En el toast pulso «Open game». | Abre `#/games/<id>` en la pestaña Sessions, con la sesión recién cerrada destellando en dorado dos veces. | Pantalla |
| `ARM-63` | 2 | Z | 40·P1 | Tras una sesión que es la más larga de ese juego, miro el toast. | Banda «Your longest session with this game» y chispas a los ~620 ms. | Pantalla |
| `ARM-64` | 2 | Z | 40·P1 | Paso el ratón por encima del toast durante 30 s. | No desaparece mientras el ratón está encima. Al salir, sigue contando. | Pantalla |
| `ARM-65` | 2 | M | 40·P1 | Con la ventana en la bandeja (app arrancada en frío, sin abrir nunca la ventana), lanzo y cierro Lantern Hollow. Pulso la notificación de Windows. | **SOSPECHA:** la ventana se abre pero no va a la ficha ni resalta la sesión, porque el evento llega antes de que el armazón escuche (`src/main/windows/sessionClosedNotice.ts:89-92`). Lo correcto: abrir `#/games/<id>` con la sesión resaltada. | Pantalla (canal C) |
| `ARM-66` | 2 | M | 40·P1 | Igual que `ARM-65`, pero la ventana se abrió antes y luego se escondió con «Close». | Al pulsar la notificación, la ventana se abre en la ficha del juego con la sesión resaltada. | Pantalla (canal C) |
| `ARM-67` | 2 | A | 30·P0 | Con la app cerrada, dejo `afterplay-keys.json` con dos claves inventadas en la carpeta de datos de Afterplay. Abro la app. | Toast «Imported 2 API keys» / «Read from the keys file you left in the app folder.» durante 10 s. El fichero pasa a `.imported.bak`. Se vuelve al punto de control después (son claves falsas). | Pantalla, disco |
| `ARM-68` | 2 | A | 30·P0 | Igual que `ARM-67`, con un `afterplay-keys.json` que no es JSON válido. | Toast de error «Couldn't import the keys file» con el motivo. La app sigue arrancando. | Pantalla, disco |
| `ARM-69` | 3 | A | 30·P0 | Tras `ARM-67`, cierro y reabro la app. | El toast no vuelve a salir. | Pantalla |
| `ARM-70` | 2 | M | 40·P1 + reloj al día 1 del mes siguiente | Con la app abierta, muevo el reloj al día 1 del mes siguiente y espero a la generación automática del resumen del mes (**(gasta)**, lo dispara la app sola; §2.2). | Toast «Your <Month> story is ready» / «Read it in your Journey» durante 12 s. Al pulsarlo, `#/stats?view=journey&month=YYYY-MM`. | Pantalla, bitácora del gasto |

#### §11.3.6 Modo ambiente

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
|---|---|---|---|---|---|---|
| `ARM-71` | 2 | M | 40·P1 | Dejo la app enfocada y sin tocar 3 minutos. | Entra el modo ambiente: carátula a pantalla completa, «Slide 1 of N», reloj y fecha, y la pista «Move the mouse to go back», que se va a los ~6 s. Fundido de ~1,1 s. | Pantalla (canal C) |
| `ARM-72` | 2 | M | 40·P1 | En el modo ambiente espero 60 s. | Cambia de diapositiva cada ~26 s. Ninguna frase dice «0 h». | Pantalla |
| `ARM-73` | 2 | M | 40·P1 | En el modo ambiente muevo el ratón y hago clic. | Sale en ~420 ms. El clic que despierta no pulsa nada de la pantalla de debajo. | Pantalla |
| `ARM-74` | 1 | M | 40·P1 | Llevo el foco con Tab al botón «Add game» de la barra superior, sin pulsarlo. Dejo entrar el modo ambiente y pulso Enter para despertar. | **SOSPECHA:** en el escritorio la tecla que despierta no se consume (`src/renderer/src/lib/ambientWake.ts:13-25` solo cubre TV), así que además pulsa el botón enfocado. Lo correcto: solo despertar. | Pantalla |
| `ARM-75` | 1 | M | 40·P1 | Abro la confirmación «Delete game» (AlertDialog) de una ficha y no toco nada 3 minutos. | **SOSPECHA:** entra el modo ambiente encima de la confirmación, porque `isDialogOpen` no reconoce `alertdialog` (`src/renderer/src/components/ambient/AmbientMode.tsx:91-92`). Lo correcto: no entrar con un diálogo abierto. | Pantalla |
| `ARM-76` | 2 | M | 40·P1 | Abro «Add game» (diálogo) y no toco nada 3 minutos. | No entra el modo ambiente. | Pantalla |
| `ARM-77` | 2 | M | 40·P1 | Con Lantern Hollow en marcha, dejo la app sin tocar 4 minutos. | No entra el modo ambiente. | Pantalla |
| `ARM-78` | 2 | M | 40·P1 | Con el emulador falso en marcha (sesión sin asignar), dejo la app sin tocar 4 minutos. | **SOSPECHA:** entra el modo ambiente, porque solo mira `games.isLive` (`AmbientMode.tsx:108`). Lo correcto: no entrar con una sesión viva de emulador. | Pantalla |
| `ARM-79` | 2 | M | 40·P1 | Pongo «ambient» a 0 minutos en Settings y espero 5 minutos. | No entra nunca. | Pantalla |
| `ARM-80` | 2 | M | 40·P1 | Me voy a otra ventana de Windows 3 minutos y vuelvo a la app. | Al enfocar no entra el ambiente ni se ve entrar un segundo (cicatriz de `src/renderer/src/hooks/useIdle.ts:44-53`). | Pantalla (vídeo) |
| `ARM-81` | 2 | M | 40·P1 | Minimizo la app 5 minutos y la restauro. | No aparece el modo ambiente al restaurar, y no se queda montado (cicatriz de `AmbientMode.tsx:165-173`). | Pantalla |
| `ARM-82` | 2 | M | 30·P0 | Con la biblioteca vacía o sin ninguna carátula, espero 4 minutos. | No entra el modo ambiente. | Pantalla |
| `ARM-83` | 2 | M | 40·P1 + sin red | Corto la red y dejo entrar el modo ambiente. | Funciona igual, con carátulas en caché. Sin errores de red en consola. | Pantalla, consola |
| `ARM-84` | 3 | M | 40·P1 | Activo reducir movimiento en Windows y dejo entrar el ambiente. | Sin zoom lento sobre la carátula y sin parpadeo de los dos puntos del reloj. Solo fundidos. | Pantalla (vídeo) |
| `ARM-85` | 3 | M | 40·P1 | Con el ajuste de 12 h, dejo entrar el ambiente. | El reloj va en 12 h. | Pantalla |

#### §11.3.7 Ctrl K: apertura, teclado y comandos

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
|---|---|---|---|---|---|---|
| `ARM-86` | 1 | Z | 40·P1 | Desde Home pulso Ctrl K. | Se abre la paleta con el cursor en el campo. Grupos «Recently played» (6 juegos como mucho), «Actions» («Add game», «Plan a game») y «Go to» («Upcoming», «Journey», «Settings», «Big Picture»). | Pantalla |
| `ARM-87` | 2 | Z | 40·P1 | Escribo en el campo de búsqueda de Library y pulso Ctrl K. | Se abre la paleta igualmente. | Pantalla |
| `ARM-88` | 3 | Z | 40·P1 | Pulso Ctrl Shift K y Ctrl Alt K. | No abre la paleta. | Pantalla |
| `ARM-89` | 2 | Z | 40·P1 | Con la paleta abierta pulso Ctrl K otra vez. | No pasa nada: sigue abierta. | Pantalla |
| `ARM-90` | 2 | Z | 40·P1 | Con «Add game» abierto pulso Ctrl K. | No se abre la paleta. | Pantalla |
| `ARM-91` | 2 | Z | 40·P1 | Con la confirmación «Delete game» abierta en una ficha, pulso Ctrl K. | **SOSPECHA:** la paleta se abre encima del diálogo (`src/renderer/src/components/layout/RootLayout.tsx:160` solo bloquea «Add game»). Lo correcto: no apilarse sobre otro diálogo, como dice su propio comentario. | Pantalla |
| `ARM-92` | 2 | Z | 40·P1 | Recién arrancada la app, pulso Ctrl K y escribo «lant» enseguida, sin esperar. | La paleta abre con «lant» escrito y el cursor al final, sin perder letras (`RootLayout.tsx:111-130`). | Pantalla |
| `ARM-93` | 3 | Z | 40·P1 | Recién arrancada, pulso Ctrl K, escribo «lanx», Backspace y «t». | La paleta abre con «lant». | Pantalla |
| `ARM-94` | 2 | Z | 40·P1 | Abro la paleta y pulso Esc. Vuelvo a abrirla y pulso fuera de ella. | Las dos veces se cierra. | Pantalla |
| `ARM-95` | 2 | Z | 40·P1 | Escribo «a» y pulso ↓ hasta pasar la última fila, y luego ↑ desde la primera. | Da la vuelta en los dos sentidos y la fila activa siempre queda a la vista. | Pantalla |
| `ARM-96` | 2 | Z | 40·P1 | Abro la paleta, pulso el botón de buscar de la barra superior en vez de Ctrl K. | Abre la misma paleta. | Pantalla |
| `ARM-97` | 2 | Z | 40·P1 | Escribo «plan». | Delante de «Games»: «Plan a game», «Plan» y «Upcoming» («Plan › Upcoming»). | Pantalla |
| `ARM-98` | 2 | Z | 40·P1 | Escribo por turnos «want», «wishlist», «backlog», «someday». | Cada uno muestra «Plan a game» («To your Plan»). | Pantalla |
| `ARM-99` | 2 | Z | 40·P1 | Escribo «keys», luego «igdb», luego «twitch». | Las tres llevan a «Integrations» («Settings › Integrations»). Enter abre `#/settings/integrations`. | Pantalla, dirección |
| `ARM-100` | 2 | Z | 40·P1 | Escribo «f11» y pulso Enter. | Entra en Big Picture. | Pantalla |
| `ARM-101` | 2 | Z | 40·P1 | Escribo por turnos: «tonight», «collection», «queue», «calendar», «diary», «charts», «player dna», «versus», «timeline». | Primer comando de cada uno, en orden: «Home», «Library», «Plan», «Upcoming», «Sessions», «Overview», «You», «Compare», «Journey». | Pantalla |
| `ARM-102` | 2 | Z | 40·P1 | Escribo por turnos «tray», «scan», «retro», «save files», «export», «version», «hub». | Llevan, en orden, a «General», «Library», «Emulators», «Saves», «Backups», «About» y «Sync», todas con «Settings › …». | Pantalla |
| `ARM-103` | 3 | Z | 40·P1 | Escribo «set int». | Aparece «Integrations», pero detrás de los juegos (coincidencia débil). | Pantalla |
| `ARM-104` | 2 | Z | 40·P1 | Con Talk apagado escribo «chat». Lo enciendo y repito. | Apagado: no hay «New talk» ni «Talk», pero sí «Settings › Talk». Encendido: «New talk» y «Talk» aparecen. | Pantalla |
| `ARM-105` | 2 | Z | 40·P1 | Escribo «add game» y pulso Enter. | Abre «Add game» con el destino «I have it». | Pantalla |
| `ARM-106` | 2 | Z | 40·P1 | Desde `#/plan`, abro la paleta y elijo «Add game». Repito eligiendo «Plan a game» desde `#/home`. | «Add game» abre con «I have it» aunque la pantalla sea Plan, y «Plan a game» abre con «I want to play it» desde Home: el comando manda sobre la pantalla (`src/renderer/src/lib/paletteCommands.ts:48-161`, `src/renderer/src/lib/addGame.ts:19-22`). | Pantalla |
| `ARM-107` | 2 | Z | 40·P1 | Escribo «zzzzqx» (nada coincide) con claves de IGDB puestas. | Tras la consulta al catálogo: «Nothing matches “zzzzqx”.» / «No game, screen or action by that name. Check the spelling, or add the game.» y el botón «Add game». Este abre el alta con «zzzzqx» ya escrito. | Pantalla |
| `ARM-108` | 3 | Z | 30·P0 | Con la biblioteca y el Plan vacíos, escribo «zzzzqx». | «Your library is empty. Add a game, or try a screen such as Plan or Settings.». | Pantalla |
| `ARM-109` | 3 | Z | 40·P1 | Con la paleta abierta, paso por cada fila del pie de ayuda: un juego, un comando de ir, uno de hacer y uno del catálogo. | El pie cambia: «Enter to open», «to go there», «to do it», «to add it». Con una fila del catálogo, también «Ctrl Enter to add it to your Plan». | Pantalla |

#### §11.3.8 Ctrl K: búsqueda de tus juegos

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
|---|---|---|---|---|---|---|
| `ARM-110` | 1 | Z | 40·P1 | Escribo «lant» y pulso Enter. | Abre `#/games/<id>` de Lantern Hollow. | Pantalla |
| `ARM-111` | 1 | Z | 40·P1 | Con Cañón Ñandú en la biblioteca, escribo «canon nandu». | Aparece Cañón Ñandú (sin acentos ni eñe en la consulta, `src/renderer/src/lib/search.ts:18-27`). | Pantalla |
| `ARM-112` | 2 | Z | 40·P1 | Con un juego inventado llamado «Ruby's Watch-Tower: Part II» en la biblioteca, escribo «rubys watch tower part ii». | Aparece ese juego. | Pantalla |
| `ARM-113` | 1 | Z | 40·P1 | Con 夜明けの塔 en la biblioteca, escribo «夜明け». | **SOSPECHA:** la consulta se normaliza a vacío y salen todos los juegos (o los recientes), no solo 夜明けの塔 (`search.ts:25-33`). Lo correcto: encontrar ese juego por su nombre. | Pantalla |
| `ARM-114` | 2 | Z | 40·P1 | Escribo «!!!». | **SOSPECHA:** se trata como vacío y muestra la lista entera. Lo correcto: «Nothing matches “!!!”.». | Pantalla |
| `ARM-115` | 3 | Z | 40·P1 | Con un juego inventado «Straße der Æsir» escribo «strasse». | **SOSPECHA:** no lo encuentra, porque «ß» y «æ» no se pliegan. Lo correcto: encontrarlo. | Pantalla |
| `ARM-116` | 2 | Z | 40·P1 | Con un juego del Plan, escribo parte de su título. | Sale con el subtítulo «On your Plan» (o «Up next» si está fijado) y «· N h to beat». Enter abre `#/plan/<id>`. | Pantalla |
| `ARM-117` | 2 | Z | 50·P2 | Escribo una letra que aparezca en más de 40 títulos de la biblioteca y también en un título del Plan. | **SOSPECHA:** no sale ningún juego del Plan, porque el tope de 40 se aplica tras poner primero toda la biblioteca (`src/renderer/src/components/shell/CommandPalette.tsx:338-349`). Lo correcto: que el Plan aparezca. | Pantalla |
| `ARM-118` | 2 | Z | 40·P1 | Estando en Stats, abro la paleta. | Placeholder «Filter Stats by game, or jump to a screen…». Primera fila «All games» («Clear the game filter in Stats»). | Pantalla |
| `ARM-119` | 2 | Z | 40·P1 | En Stats escribo «lant» y pulso Enter. | Queda en `#/stats?game=<id>`, no en la ficha. | Dirección |
| `ARM-120` | 2 | Z | 40·P1 | En Stats escribo «lant» y pulso Ctrl Enter. | Abre la ficha `#/games/<id>`. | Dirección |
| `ARM-121` | 2 | Z | 40·P1 | En Sessions escribo el nombre de un juego del Plan. | No sale (el Plan no se ofrece en Stats ni en Sessions). | Pantalla |
| `ARM-122` | 3 | Z | 40·P1 | Miro la fila de un juego Playing con 12 h. | LED ámbar, «Playing · 12 h». | Pantalla |

#### §11.3.9 Ctrl K: juegos que no tienes (catálogo) y «Add to Plan»

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
|---|---|---|---|---|---|---|
| `ARM-123` | 1 | Z | 40·P1 | Escribo el nombre de un juego conocido del catálogo que no tengo. | En menos de 2 s aparece «Not in Afterplay yet» con 5 filas como mucho (carátula, «año · género · género», botón «Add to Plan»). El grupo «Games» no cambia al llegar. | Pantalla |
| `ARM-124` | 1 | Z | 40·P1 | En `ARM-123` pulso Enter sobre la fila del catálogo. | Abre «Add game» con ese juego ya elegido y el destino «I have it» (fuera de Plan). | Pantalla |
| `ARM-125` | 1 | Z | 40·P1 | En `ARM-123` pulso Ctrl Enter sobre la fila. | Toast «<T> is on your Plan» con «Undo» durante 10 s. El juego aparece en `#/plan`. | Pantalla, copia de la base (`plan_entries`) |
| `ARM-126` | 1 | Z | 40·P1 | Tras `ARM-125`, pulso «Undo» antes de 10 s. | «<T> is off your Plan again.» y el juego desaparece del Plan. | Pantalla, copia de la base |
| `ARM-127` | 2 | Z | 40·P1 | Tras `ARM-125`, espero 11 s y busco «Undo». | El toast ya no está. El juego sigue en el Plan. | Pantalla |
| `ARM-128` | 2 | Z | 40·P1 | Añado un juego del catálogo con Ctrl Enter. Con el ratón encima del toast (para pausarlo), abro su ficha del Plan desde Ctrl K, le pongo una nota con «Edit» y la guardo. Pulso «Undo» en el toast. | «<T> stays on your Plan.» con el motivo «It has notes since.». El juego sigue en el Plan. | Pantalla |
| `ARM-129` | 2 | Z | 40·P1 | Añado un juego con el botón «Add to Plan» de su fila (ratón). | Igual que Ctrl Enter. El botón no entra en el orden de tabulación. | Pantalla |
| `ARM-130` | 2 | Z | 40·P1 | Con Ctrl Enter añado un juego que ya está en mi Plan (lo planeé antes desde «Add game»). | Toast «<T> is already on your Plan.» con «Open», 10 s. No se duplica. | Pantalla, copia de la base |
| `ARM-131` | 1 | Z | 40·P1 | Añado un juego por el respaldo de Steam o a mano, sin igdbId. Lo busco en Ctrl K por un título que también tenga el catálogo. | **SOSPECHA:** sale a la vez en «Games» y en «Not in Afterplay yet», y Ctrl Enter crea un segundo juego (`CommandPalette.tsx:284-298`, `src/renderer/src/components/shell/quickPlan.ts:40-49`). Lo correcto: reconocerlo como tuyo. | Pantalla, copia de la base (`games`) |
| `ARM-132` | 2 | Z | 40·P1 | Busco un juego del catálogo que tengo en la biblioteca, pero con otro texto que no coincida con mi título (por ejemplo, el subtítulo de IGDB). | Sale en «Already in Afterplay», no en «Not in Afterplay yet». | Pantalla |
| `ARM-133` | 2 | Z | 40·P1 | Escribo un texto con más de 5 resultados del catálogo. | Fila extra «See all results for “<texto>”». Enter abre «Add game» con ese texto buscado. | Pantalla |
| `ARM-134` | 2 | Z | 40·P1 | Escribo 2 letras. | No se consulta el catálogo (hacen falta 3). No aparece «Looking in the catalog…». | Pantalla |
| `ARM-135` | 2 | Z | 40·P1 | Escribo «lan», muevo la selección con ↓ a la segunda fila antes de que conteste el catálogo y espero. | Cuando llega el catálogo, la fila elegida sigue siendo la misma (`src/renderer/src/lib/paletteCatalog.ts:119-124`). | Pantalla |
| `ARM-136` | 2 | Z | 30·P0 + sin claves | Sin claves de IGDB, escribo el nombre de un juego que no tengo. | No se consulta. «Game search needs your IGDB keys. Add them in» y el enlace «Settings → Integrations», que cierra la paleta y abre Integrations. | Pantalla |
| `ARM-137` | 2 | Z | 40·P1 + IGDB caído | Corto solo IGDB y escribo un juego que no tengo. | «Couldn’t reach the catalog.» discreto. Mis juegos y los comandos siguen funcionando. | Pantalla |
| `ARM-138` | 2 | Z | 40·P1 + IGDB caído a mitad | Pulso Ctrl Enter sobre un juego del catálogo y corto IGDB justo después. | Error «Couldn’t add <T> to your Plan.» / «Its details couldn’t be fetched from the catalog. Try again in a moment.», 10 s. Nada a medias en la base. | Pantalla, copia de la base |
| `ARM-139` | 3 | Z | 40·P1 + red lenta simulada | Pulso Ctrl Enter con IGDB tardando (BLOQ por entorno si no se puede retrasar, §4.10). | A los 400 ms aparece «Adding <T> to your Plan…», que luego se sustituye por el de éxito. | Pantalla |

#### §11.3.10 «Ask your library»

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
|---|---|---|---|---|---|---|
| `ARM-140` | 2 | Z | 40·P1 + sin clave de Claude | Sin `ANTHROPIC_API_KEY`, escribo «short games I haven't started». | No aparece la fila de preguntar. En el vacío: «Ask in plain words with an Anthropic key — Settings → Integrations». | Pantalla |
| `ARM-141` | 2 | Z | 40·P1 | Con la clave, escribo «short games I haven't started» y no pulso nada. | Aparece la fila «Ask your library: “short games I haven't started”» detrás de los grupos normales. No se gasta nada sin pulsar. | Pantalla, bitácora del gasto (cero) |
| `ARM-142` | 2 | Z | 40·P1 | **(gasta)** En `ARM-141` pulso Tab. | «Reading your request…» y luego «Filters from “…”» con chips (por ejemplo «Not started», «Under 8h to beat»), el recuento «N games · X in Library · Y in Plan» y los grupos «Library · N» y «Plan · N». Cada juego cumple los chips. | Pantalla, copia de la base para comprobar |
| `ARM-143` | 2 | Z | 40·P1 | **(gasta)** Pregunto «beaten games from the 2000s». | Chips «Beaten» y «2000s». Solo juegos Beaten con año de 2000 a 2009. Los juegos sin año no salen. | Pantalla |
| `ARM-144` | 2 | Z | 50·P2 | **(gasta)** Pregunto «top 5 most played». | Chips «Most played» y «Top 5». **SOSPECHA:** con biblioteca y Plan salen hasta 10 juegos (5 por grupo, `src/renderer/src/lib/askLibrary.ts:177`). Lo correcto: 5. | Pantalla |
| `ARM-145` | 2 | Z | 40·P1 | **(gasta)** Pregunto «unreleased games on my plan». | Chips «Plan only» y «Unreleased». Solo juegos del Plan sin salir. | Pantalla |
| `ARM-146` | 2 | Z | 40·P1 | **(gasta)** Pregunto «games on PlayStation under 10 euros». | «Not filtered: …» que menciona plataforma y precio. | Pantalla |
| `ARM-147` | 2 | Z | 40·P1 | Tras `ARM-142`, quito un chip con su X. | La lista se recalcula sin el chip y sin una nueva llamada. Quitando todos: «No filters left: showing everything.». | Pantalla, bitácora del gasto |
| `ARM-148` | 2 | Z | 40·P1 | **(gasta)** Pregunto «games I dropped halfway» y pulso «Open in Library». | Si aparece el botón, Library abre con el mismo filtro y el mismo número de juegos que en la paleta. Si no aparece, es porque Library no puede mostrar ese filtro (`askLibrary.ts:390-426`). | Pantalla |
| `ARM-149` | 2 | Z | 40·P1 | **(gasta)** Pregunto «sort my plan by oldest». | Aparece «Open in Plan», que lleva a `#/plan` con el orden de los más antiguos. | Pantalla |
| `ARM-150` | 2 | Z | 40·P1 | **(gasta)** Pregunto algo que no dé resultados («endless games released in 1985»). | «No games match these filters.» / «Remove a filter above, or ask in other words.». | Pantalla |
| `ARM-151` | 2 | Z | 40·P1 | **(gasta)** Pregunto «short games I haven't started» y, mientras lee, escribo otra letra. | Vuelve a la búsqueda por título y la respuesta que llega tarde no se pinta. | Pantalla |
| `ARM-152` | 3 | Z | 40·P1 | **(gasta)** Pregunto la misma frase dos veces seguidas. | La segunda vez responde al instante (caché de 64 frases). Una sola llamada en la bitácora. | Pantalla, bitácora del gasto |
| `ARM-153` | 2 | Z | 40·P1 + clave inventada | Pongo una clave de Claude inventada (formato válido, falsa) y pregunto. | «Anthropic rejected the API key.» con «Open Integrations». Enter no reintenta. | Pantalla |
| `ARM-154` | 2 | Z | 40·P1 + sin red | Corto la red y pregunto. | «Couldn’t reach Anthropic.». La búsqueda por título sigue funcionando. Enter reintenta. | Pantalla |
| `ARM-155` | 3 | Z | 40·P1 + Claude caído a mitad | Corto solo el servicio de Claude cuando ya ha empezado a leer. BLOQ por entorno si no se puede retrasar la respuesta más de 8 s. | «That took too long.» tras unos 8 s. | Pantalla |
| `ARM-156` | 3 | Z | 40·P1 | BLOQ por entorno: hace falta forzar un 429 o un 529 del servicio. Pregunto. | «Anthropic is busy right now.». | Pantalla |
| `ARM-157` | 2 | Z | 40·P1 | **(gasta)** Pregunto «what is the capital of France». | O bien filtro vacío con explicación, o «That request couldn’t be turned into a filter.». | Pantalla |
| `ARM-158` | 3 | Z | 40·P1 | **(gasta)** Tras el error «refused» de `ARM-157`, pulso Enter. | **SOSPECHA:** vuelve a llamar con la misma frase y gasta otra vez (`CommandPalette.tsx:540`). Lo correcto: no reintentar un rechazo. | Pantalla, bitácora del gasto |
| `ARM-159` | 3 | Z | 40·P1 | BLOQ por entorno: hace falta una respuesta mal formada del modelo. | «The answer didn’t make sense as a filter.». | Pantalla |
| `ARM-160` | 2 | Z | 40·P1 | Pego una frase de 400 caracteres y pulso Tab. | **SOSPECHA:** sale «Couldn’t reach Anthropic.» porque el IPC rechaza más de 300 caracteres (`src/shared/askLibrary.ts:49,315`). Lo correcto: un aviso de que es demasiado larga, o limitar el campo. | Pantalla |
| `ARM-161` | 3 | Z | 40·P1 | Escribo una sola palabra de 3 letras que no es ningún título («rpg»). | Aparece la fila de preguntar. Con una palabra que sí es parte de un título, no aparece. | Pantalla |
| `ARM-162` | 3 | Z | 40·P1 | Con la fila de preguntar visible y la primera fila de juego activa, pulso Enter. | Abre el juego, no pregunta. | Pantalla, bitácora del gasto |

#### §11.3.11 LED de sync y primitivas

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
|---|---|---|---|---|---|---|
| `ARM-163` | 2 | Z | 40·P1 | Sin emparejar ningún hub, miro la barra superior. | No hay LED de sync (`src/renderer/src/components/shell/SyncLed.tsx:88`). | Pantalla |
| `ARM-164` | 2 | Z | 40·P1 | BLOQ por entorno: hace falta el hub de pruebas (PA-03). Emparejo, corto la red y abro el popover. | LED gris «Offline» (no rojo), Glitch una sola vez, «Last synced: N min ago», «Hub» con el host. | Pantalla |
| `ARM-165` | 2 | Z | 40·P1 | BLOQ por entorno: hub de pruebas. Pulso «Sync now» con el hub caído. | **SOSPECHA:** no aparece ningún mensaje si falla (`src/renderer/src/hooks/sync.ts:47`). Lo correcto: un aviso de error. | Pantalla |
| `ARM-166` | 3 | Z | 40·P1 | BLOQ por entorno: hub de pruebas. Pulso «Open sync settings». | Cierra el popover y abre `#/settings/sync`. | Pantalla |
| `ARM-167` | 3 | Z | 40·P1 | Paso el ratón por el engranaje y cuento el tiempo hasta el tooltip. Salgo y paso enseguida por «Add game». | El primero aparece a los ~400 ms. El segundo, al instante (menos de 300 ms desde el anterior). | Pantalla (vídeo) |
| `ARM-168` | 3 | Z | 40·P1 | Busco en todo el armazón atributos `title` nativos. | Ninguno (regla §2.5: sin tooltips nativos). | Árbol DOM con el conductor |
| `ARM-169` | 2 | Z | 40·P1 | En «Add game», en el campo «Money spent (€)», escribo 68, dejo el foco y giro la rueda del ratón encima. | El valor sigue en 68: la rueda quita el foco y no cambia el número (cicatriz de `src/renderer/src/components/ui/number-input.tsx:8-15`). | Pantalla |
| `ARM-170` | 3 | Z | 40·P1 | Con reducir movimiento activado, abro la paleta, un diálogo y paso por un botón con tilt. | Sin desplazamientos ni escalas: solo fundidos. La carátula no se inclina. | Pantalla (vídeo) |
| `ARM-171` | 3 | Z | 40·P1 | Pongo una carátula de juego con un fichero de imagen corrupto en la caché (BLOQ por entorno si no se puede corromper la caché a mano). | **SOSPECHA:** se ve el icono de imagen rota del navegador, porque `src/renderer/src/components/GameCover.tsx` no tiene `onError`. Lo correcto: el icono de mando de relleno. | Pantalla |

### §11.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
|---|---|---|
| Sin `errorElement`: una ruta desconocida o una excepción dejan la app sin navegación y sin recarga. | `src/renderer/src/router.tsx` | `ARM-10`, `ARM-11`, `ARM-12` |
| La redirección a Integrations sin claves se repite en cada montaje del armazón (al salir de Big Picture). | `src/renderer/src/components/layout/RootLayout.tsx:146-156` | `ARM-38` |
| Con 3 sesiones vivas o más, las demás solo dicen «+N more» y no se alcanzan. | `src/renderer/src/components/layout/NowPlayingCard.tsx:384` | `ARM-48` |
| El toast de sesión cerrada se va a los 15 s mientras escribes la nota; la barra aparenta estar parada. | `src/renderer/src/components/SessionClosedToast.tsx:371-372,474` | `ARM-54` |
| Marcar un estado desde el toast no tiene «Undo». | `src/renderer/src/components/SessionClosedToast.tsx:149-173` | `ARM-59` |
| La notificación de Windows pulsada con la app arrancada en frío no lleva a la ficha. | `src/main/windows/sessionClosedNotice.ts:89-92` | `ARM-65` |
| La tecla que despierta el modo ambiente no se consume en el escritorio. | `src/renderer/src/lib/ambientWake.ts:13-25` | `ARM-74` |
| El modo ambiente no reconoce los AlertDialog y los tapa. | `src/renderer/src/components/ambient/AmbientMode.tsx:91-92` | `ARM-75` |
| El modo ambiente entra con una sesión de emulador pendiente. | `src/renderer/src/components/ambient/AmbientMode.tsx:108` | `ARM-78` |
| Ctrl K se apila sobre cualquier diálogo salvo «Add game». | `src/renderer/src/components/layout/RootLayout.tsx:160` | `ARM-91` |
| Una consulta sin letras latinas o solo de signos devuelve todos los juegos; ß, æ y ø no coinciden. | `src/renderer/src/lib/search.ts:25-33` | `ARM-113`, `ARM-114`, `ARM-115` |
| El tope de 40 filas deja fuera todo el Plan si la biblioteca llena las 40. | `src/renderer/src/components/shell/CommandPalette.tsx:338-349` | `ARM-117` |
| Los juegos sin igdbId salen como «Not in Afterplay yet» y «Add to Plan» los duplica. | `src/renderer/src/components/shell/CommandPalette.tsx:284-298`, `src/renderer/src/components/shell/quickPlan.ts:40-49` | `ARM-131` |
| El fallo de «Add to Plan» siempre culpa al catálogo. | `src/renderer/src/components/shell/quickPlan.ts:112-116` | `ARM-138` |
| «Top N» puede dar hasta 2N juegos. | `src/renderer/src/lib/askLibrary.ts:177` | `ARM-144` |
| El error «refused» se reintenta con Enter y vuelve a gastar. | `src/renderer/src/components/shell/CommandPalette.tsx:540` | `ARM-158` |
| Una pregunta de más de 300 caracteres se pinta como error de red. | `src/shared/askLibrary.ts:49,315`, `src/renderer/src/components/shell/CommandPalette.tsx:432-435` | `ARM-160` |
| «Sync now» falla en silencio. | `src/renderer/src/hooks/sync.ts:47` | `ARM-165` |
| Una carátula corrupta enseña el icono roto del navegador. | `src/renderer/src/components/GameCover.tsx:30-36` | `ARM-171` |
| La misma cosa se llama «Library» y «games» a la vista. | `src/renderer/src/components/shell/TopBar.tsx:35-41`, `src/renderer/src/screens/Library.tsx:131-137` | `ARM-29` |
