[← El plan](../README.md) · [Capítulo 11](../11-armazon.md) · [Resultados de este capítulo](11-armazon.md)

## Hallazgos del capítulo 11 · Armazón: ventana, navegación, Ctrl K y avisos

Ids provisionales `ARM-Hn`; la bitácora les dará su `H-nnn`. Todos: compilación 2.0.0-playtest.5, máquina `afterplay-playtest`, fecha 2026-12-01, punto de partida el de [los resultados](11-armazon.md). Evidencias en `D:\AfterplayPlaytest\salida\2026-12-01\<carpeta>`. Los juegos del catálogo se describen por tipo.

Resumen: 1 de gravedad G1 (ARM-H1), 0 de G2, 10 de G3 (ARM-H2, H3, H6, H7, H8, H9, H10, H11, H13, H17) y 8 roces o fallos menores G4 (ARM-H4, H5, H12, H14, H15, H16, H18, H19). Total 19.

### ARM-H1 · La clave de Steam sale en la consola del proceso principal cuando falla la red

- Tipo y gravedad: Fallo · G1
- Caso: visto de paso durante ARM-06
- Compilación: 2.0.0-playtest.5 · Punto de control: máquina de pruebas con las claves reales puestas
- Pasos:
  1. Arrancar `Afterplay.exe` con su salida a un fichero (como hace `Start-PlaytestApp`).
  2. Dejar que la sincronización de logros de Steam intente llegar a `api.steampowered.com` cuando no resuelve el nombre (en el arranque observado, el DNS falló unos segundos).
  3. Mirar el fichero de salida.
- Esperado: el error se registra sin la URL con la clave, o con la clave tapada.
- Ocurre: el volcado del error de Axios que apunta `[steam] fallo sincronizando logros de «…»` incluye el objeto de la petición con la ruta `…/GetSchemaForGame/v2/?key=<clave>&appid=…` (5 apariciones de `?key=` y 4 de la cabecera de autorización en una salida de 18 kB). No se copió la salida; se contó con una expresión regular dentro de la máquina.
- Evidencia: salida de consola `arm01-…log` en `C:\Playtest\salida\consola\` de la máquina (contiene una clave real; no sale de ahí).
- Se repite: una vez (en el arranque con DNS caído); previsible cada vez que falle la red con la clave de Steam puesta.
- Sospecha de causa: `src/main/steam/queue.ts:113` (`console.error(…, error)`) y `src/main/steam/api.ts:207` (`console.warn(…, error)`) pasan el error entero a la consola; el error de Axios lleva su `config` y su `request`. Leído sin ejecutar. La app no escribe ficheros de registro, así que solo llega a quien arranque la app con la salida redirigida (el banco, o `npm run dev`).
- Estado: abierto

### ARM-H2 · Una ruta desconocida o una excepción de pintado deja la app sin navegación y sin salida

- Tipo y gravedad: Fallo · G3
- Caso: ARM-10 y ARM-11
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. Con la app abierta, navegar a `#/ruta-que-no-existe`.
  2. Pulsar Ctrl K, Ctrl R y F11.
- Esperado: un aviso dentro del armazón con un enlace a Home (o la barra superior intacta).
- Ocurre: la página por defecto de React Router («Unexpected Application Error! 404 Not Found», con un texto para desarrolladores sobre `ErrorBoundary` y `errorElement`), sin barra superior. Ctrl K no abre nada; Ctrl R recarga y vuelve al mismo error porque la ruta persiste; F11 pone la ventana a pantalla completa y la quita, pero no navega. Solo queda cerrar el proceso. La consola registra «Error handled by React Router default ErrorBoundary». Solo se alcanzó con una ruta escrita a mano; no se encontró ninguna pantalla que lance una excepción de pintado (ARM-12: 85 vistas sin caída), así que la gravedad sube a G2 si se encuentra una.
- Evidencia: `arm-10-ruta-inventada`, `arm-11-ctrlk.png`, `arm-11-f11.png`.
- Se repite: siempre.
- Sospecha de causa: no hay ningún `errorElement` ni `ErrorBoundary` en `src/renderer/src/` (buscado: 0 coincidencias). Leído.
- Estado: abierto

### ARM-H3 · Ningún control tiene foco visible con el teclado

- Tipo y gravedad: Fallo · G3
- Caso: ARM-28
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. En cualquier pantalla, llevar el foco con Tab por la barra superior (logo, cinco pestañas, buscar, «Add game», engranaje).
  2. En cada parada, mirar el control y leer su estilo calculado.
- Esperado: un aro o cambio visible en el control enfocado.
- Ocurre: los diez controles tienen `outline-style: none` (con color ámbar y 2 px que no se pintan), sin `box-shadow`, sin fondo distinto, y en las capturas no hay nada. Pasa con los enlaces de la barra y con los botones basados en `button.tsx`; en las 16 paradas con Tab de Stats todos daban lo mismo.
- Evidencia: `arm-28-tab` (diez recortes y la hoja `hoja.png`, `f-Library.png`).
- Se repite: siempre.
- Sospecha de causa: los enlaces de la barra llevan `outline-hidden focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-phosphor` (leído en el DOM) y `button.tsx:13` lleva `outline-hidden focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-phosphor`. Sospecha, sin comprobar en el CSS generado: en Tailwind v4 `outline-hidden` deja el estilo del contorno en `none` y `outline-2` solo pone el ancho; falta `outline-solid`.
- Estado: abierto

### ARM-H4 · Las duraciones menores de una hora salen como «0h 6m», contra la regla `45m`

- Tipo y gravedad: Roce · G4
- Caso: visto de paso durante ARM-49, ARM-86, ARM-109 y ARM-122
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. Mirar el toast «Session ended» de un juego con pocos minutos jugados, las tarjetas de Library, la paleta Ctrl K y Big Picture.
- Esperado: `6m` (la regla de §2.5: `2h 30m`, `45m`, `12h`).
- Ocurre: «· 0h 2m total» en el toast; «0h 6m», «0h 15m» y «0h» en las tarjetas de Library, en la paleta y en las filas de Big Picture. También «11h 06m» y «15m» partidos en dos líneas en la nota de Home.
- Evidencia: `arm-49-toast.png`, `arm-86-paleta.png`, `arm-36-bp.png`, `arm-library`.
- Se repite: siempre.
- Sospecha de causa: `src/shared/format.ts:20` (`formatHours`) devuelve `"${horas}h ${minutos}m"` aunque las horas sean 0 y `"0h"` si no hay nada. Leído.
- Estado: abierto

### ARM-H5 · Una sesión de menos de un minuto se anuncia como «1m» en la notificación de Windows y en el toast

- Tipo y gravedad: Roce · G4
- Caso: ARM-31, ARM-52, ARM-53 y ARM-65
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. Con la ventana oculta, lanzar Lantern Hollow con `--exitAfter=20` y esperar la notificación.
  2. Repetir con 10 s, y con la ventana visible con 9 s para el toast.
- Esperado: «under a minute» o los segundos (la pantalla Sessions dice «under a minute»).
- Ocurre: la notificación dice «<juego> · 1m played» para sesiones de 20 s y de 10 s; el toast dice «1m» para 9 s. La base guarda 20 s y 9 s.
- Evidencia: `arm-66-notificacion/recorte.png`, `arm-65-pre-clic-recorte.png`.
- Se repite: siempre.
- Sospecha de causa: `src/main/windows/sessionClosedNotice.ts:12` (`Math.max(1, Math.round(seconds / 60))`). El toast usa `formatSessionDuration` (`src/shared/sessionDuration`), no leído.
- Estado: abierto

### ARM-H6 · Con tres juegos vivos o más, el tercero no se puede ver ni parar desde la barra «Now playing»

- Tipo y gravedad: Roce · G3
- Caso: ARM-48
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. Lanzar con su ruta completa Lantern Hollow, Tidewatch y Saltmarsh Tales con 9 s de diferencia.
  2. Mirar la barra de abajo en Home.
- Esperado: poder alcanzar y parar cada sesión.
- Ocurre: barra principal con el último, tira «Also playing …» con «Open game» para el segundo y un texto «+1 more» sin enlace ni «Stop» para el tercero.
- Evidencia: `arm-48-tres`.
- Se repite: siempre.
- Sospecha de causa: `src/renderer/src/components/layout/NowPlayingCard.tsx:384` pinta `+{more} more` como texto plano. Leído.
- Estado: abierto

### ARM-H7 · El toast de sesión cerrada se va a los 15 s aunque estés escribiendo la nota, y la nota se pierde

- Tipo y gravedad: Fallo · G3
- Caso: ARM-54
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. Cerrar una sesión (Saltmarsh Tales con `--exitAfter=8`) y esperar el toast.
  2. Pulsar «Add note», sacar el ratón del toast y escribir una letra por segundo.
- Esperado: el toast no se cierra mientras el campo tiene el foco.
- Ocurre: el toast desaparece a los 15,6 s con 15 caracteres escritos; `sessions.note` de esa sesión queda nula. La animación de la barra de cuenta atrás está en estado `paused` desde antes.
- Evidencia: lectura de la base y de las animaciones del toast (sin captura).
- Se repite: 2 de 2 (la primera con un toast previo aún vivo; la segunda limpia).
- Sospecha de causa: la del plan (`src/renderer/src/components/SessionClosedToast.tsx:371-372,474`; la duración la fija `useSessionClosedToast.tsx:92`). No verificada leyendo el componente.
- Estado: abierto

### ARM-H8 · Marcar «Dropped» o «Beaten» desde el toast no tiene «Undo»

- Tipo y gravedad: Fallo · G3
- Caso: ARM-59
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. Cerrar una sesión de un juego Playing y pulsar el chip «Dropped» del toast.
  2. Buscar cómo deshacerlo desde el toast.
- Esperado: un «Undo» (regla de §2.5: lo que cambia el historial se puede deshacer).
- Ocurre: «Marked as Dropped» y un evento `dropped` en la base; los botones del toast son «Add note», «Open game» y «Dismiss». Para corregirlo hay que ir a la ficha, «Change status», «Mark as Playing» y «Save status» (lo que se hizo para devolver el juego a su estado).
- Evidencia: `arm-59-dropped.png`.
- Se repite: siempre.
- Sospecha de causa: la del plan (`SessionClosedToast.tsx:149-173`). No verificada.
- Estado: abierto

### ARM-H9 · La tecla que despierta el modo ambiente también pulsa el botón enfocado

- Tipo y gravedad: Fallo · G3
- Caso: ARM-74
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. En Home, llevar el foco por teclado al botón «Add game» de la barra, sin pulsarlo.
  2. Dejar 3 minutos sin tocar nada hasta que entre el ambiente.
  3. Pulsar Intro (real, con `SendInput`).
- Esperado: solo despertar.
- Ocurre: el ambiente sale y además se abre el diálogo «Add game». Con un botón destructivo enfocado habría hecho la acción.
- Evidencia: `arm-74-despues.png`.
- Se repite: una vez.
- Sospecha de causa: la del plan (`src/renderer/src/lib/ambientWake.ts:13-25` solo cubre TV). No verificada.
- Estado: abierto

### ARM-H10 · El modo ambiente entra encima de una confirmación («Delete game»)

- Tipo y gravedad: Fallo · G3
- Caso: ARM-75
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. En la ficha de un juego, pulsar «Delete game» (aparece el alertdialog que pide teclear el nombre) y no tocar nada.
  2. Esperar los 3 minutos del ajuste.
- Esperado: no entra con un diálogo abierto (Settings lo promete: «Never while a game is running or a dialog is open»).
- Ocurre: entra a los ~170 s con el alertdialog aún en el DOM; al mover el ratón sale y la confirmación sigue abierta (no se confirmó nada).
- Evidencia: `arm-75-ambiente-sobre-alerta.png`, `arm-75-abrir`.
- Se repite: una vez.
- Sospecha de causa: `src/renderer/src/components/ambient/AmbientMode.tsx:91-92`: `isDialogOpen` mira `[role="dialog"]` y `[data-slot="dialog-portal"]`, no `[role="alertdialog"]`. Leído en parte.
- Estado: abierto

### ARM-H11 · El modo ambiente entra con una sesión de emulador viva

- Tipo y gravedad: Fallo · G3
- Caso: ARM-78
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. Dar de alta EmuFalso en Settings › Emulators y lanzarlo sin juego (barra «Emulator session · not assigned…»).
  2. No tocar nada durante el ajuste (3 minutos).
- Esperado: no entra mientras haya una sesión viva (Settings lo promete).
- Ocurre: entra a los ~147 s con la barra de emulador visible.
- Evidencia: `arm-78-*` (lo que se ve en la ventana, no hay captura guardada del ambiente).
- Se repite: una vez.
- Sospecha de causa: `AmbientMode.tsx:108`: `anyLive` solo mira `games.isLive`. Leído.
- Estado: abierto

### ARM-H12 · Ctrl K abre la paleta encima de la confirmación «Delete game»

- Tipo y gravedad: Roce · G4
- Caso: ARM-91
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. Abrir «Delete game» en una ficha.
  2. Pulsar Ctrl K.
- Esperado: la paleta no se apila sobre otro diálogo (como con «Add game»).
- Ocurre: la paleta se abre con el alertdialog debajo; Esc cierra solo la paleta.
- Evidencia: `arm-91-paleta-sobre-alerta.png`.
- Se repite: una vez.
- Sospecha de causa: la del plan (`src/renderer/src/components/layout/RootLayout.tsx:160` solo bloquea «Add game»). No verificada.
- Estado: abierto

### ARM-H13 · Una consulta sin letras latinas o solo de signos lista toda la biblioteca en Ctrl K

- Tipo y gravedad: Fallo · G3
- Caso: ARM-113 y ARM-114
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. Ctrl K y escribir «夜明け».
  2. Borrar y escribir «!!!».
- Esperado: encontrar un juego por su nombre en otro alfabeto, o «Nothing matches “…”».
- Ocurre: en los dos casos sale el grupo «Games» con la biblioteca entera (empezando por la primera por orden), como si no se hubiera escrito nada. No hay en la biblioteca ningún juego con ese título para saber si lo habría encontrado.
- Evidencia: lectura de las filas de la paleta (sin captura).
- Se repite: siempre.
- Sospecha de causa: la del plan (`src/renderer/src/lib/search.ts:25-33`: la normalización deja `[a-z0-9 ]` y queda vacía). No verificada.
- Estado: abierto

### ARM-H14 · Una pregunta a «Ask your library» de más de 300 caracteres da «Couldn't reach Anthropic»

- Tipo y gravedad: Roce · G4
- Caso: ARM-160
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. Ctrl K, pegar una frase de 400 caracteres y pulsar Tab.
- Esperado: un aviso de que es demasiado larga, o el campo limitado.
- Ocurre: el campo la acepta entera; tras «Reading your request…» sale «Couldn't reach Anthropic. Check your connection and press Enter to try again.». La red estaba bien (los mismos 9 s después, otras preguntas cortas se leyeron).
- Evidencia: `arm-160-larga.png`.
- Se repite: 2 de 2.
- Sospecha de causa: la del plan (`src/shared/askLibrary.ts:49,315`, `CommandPalette.tsx:432-435`). No verificada.
- Estado: abierto

### ARM-H15 · Con clave de Claude, un texto que no coincide con nada solo ofrece «Ask your library», sin «Nothing matches» ni «Add game»

- Tipo y gravedad: Roce · G4
- Caso: ARM-107
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. Con las claves de IGDB y de Claude puestas, Ctrl K y escribir «zzzzqx».
  2. Esperar 3 s.
- Esperado: «Nothing matches “zzzzqx”.» con el botón «Add game» que abre el alta con ese texto.
- Ocurre: la única fila es «Ask your library: “zzzzqx”» (una pregunta que no lo es); no hay mensaje ni botón. Para dar de alta hay que cerrar y usar «Add game».
- Evidencia: `arm-107-sin-resultados.png`.
- Se repite: siempre.
- Sospecha de causa: `src/renderer/src/components/shell/CommandPalette.tsx:592-627`: el vacío con «Nothing matches» y «Add game» está en la rama sin secciones, y la fila de preguntar cuenta como sección. Leído en parte.
- Estado: abierto

### ARM-H16 · Volver a Sessions desde una ficha pierde el scroll

- Tipo y gravedad: Fallo · G4
- Caso: ARM-17
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. En Sessions, bajar el diario (scroll de 553 y 300 px en sus dos zonas).
  2. Abrir la ficha de un juego desde una fila y pulsar «Back to Sessions».
- Esperado: Sessions con el mismo scroll.
- Ocurre: vuelve a `#/sessions` con las dos zonas a 0 (comprobado a los 0,3, 1 y 3 s).
- Evidencia: lectura de `scrollTop` (sin captura).
- Se repite: 2 de 2.
- Sospecha de causa: ninguna mirada.
- Estado: abierto

### ARM-H17 · La nota «Where did you leave it?» de Home tapa el botón «Continue» de la estantería

- Tipo y gravedad: Roce · G3
- Caso: visto de paso durante ARM-02/ARM-26 (Home)
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. Con un juego reciente en las manos, abrir Home a 1000, 1280 y 1631 px.
  2. Mirar el botón «Continue» bajo el título del juego de la estantería.
- Esperado: el botón a la vista y pulsable.
- Ocurre: la nota («Last evening: Tue 1 Dec, 11h 04m», con el campo «Where did you leave it?» y «Save») se pinta encima de «Continue» y de «Turn the box over»; `elementFromPoint` en el centro de cada botón da la nota y su campo, a los tres anchos. La duración de la nota salta de línea («11h» / «04m»).
- Evidencia: `arm-02b-home-continue/s.png`, `arm-26-1016/s.png`.
- Se repite: siempre (3 de 3 anchos).
- Sospecha de causa: ninguna mirada. Pertenece al capítulo 15.
- Estado: abierto

### ARM-H18 · «Open game» del toast de una sesión corta no deja ver ni destellar la sesión

- Tipo y gravedad: Roce · G4
- Caso: ARM-62
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. Cerrar una sesión de menos de 2 minutos y pulsar «Open game» en el toast.
  2. Mirar la pestaña Sessions de la ficha.
- Esperado: la sesión recién cerrada destella en dorado dos veces.
- Ocurre: se abre la pestaña, pero la fila está plegada dentro de «And ten starts of under two minutes» y en 10 capturas no hay destello. Con una sesión de 2 minutos sí corre `afterplay-flash-gold` (1100 ms × 2).
- Evidencia: `arm-62-destello/hoja.png`, `arm-63-62-larga`.
- Se repite: 2 de 2.
- Sospecha de causa: ninguna mirada (`SessionHistoryList.tsx:235` lleva el destello).
- Estado: abierto

### ARM-H19 · El reloj de 12 h pone cero a la izquierda: «05:54 PM»

- Tipo y gravedad: Roce · G4
- Caso: ARM-44 y ARM-85
- Compilación: 2.0.0-playtest.5 · Punto de control: ninguno especial
- Pasos:
  1. Settings › General › Time format › 12 h.
  2. Mirar «since …» en la barra «Now playing» y el reloj del ambiente.
- Esperado: «5:54 PM» (la prueba pone «9:05 PM»).
- Ocurre: «since 05:54 PM» y «05:54 PM».
- Evidencia: `arm-85-reloj12.png`.
- Se repite: siempre.
- Sospecha de causa: ninguna mirada.
- Estado: abierto

### Casos del plan mal planteados

- `ARM-07`: el conductor asigna `location.hash`, que ya apila una entrada; el caso no puede distinguir «reemplazo» de «push». Hace falta mirar el historial desde un enlace real.
- `ARM-40`: la barra dice «Playing on <nombre del equipo>» cuando la máquina tiene identidad de dispositivo y «Playing on this PC» solo sin ella (`NowPlayingCard.tsx:278`); el caso debería esperar el nombre.
- `ARM-65`: la sospecha no se reproduce; la ventana abre la ficha. El caso debería pasar a «OK esperado» con el esperado del ARM-66.
- `ARM-73`: «muevo el ratón y hago clic» no distingue el clic que despierta (que se absorbe) del clic posterior a un movimiento (que pasa). Hay que separar los dos casos.
- `ARM-80` y `ARM-50`: con el conductor enganchado, el foco de la página está emulado y la página no se estrangula al minimizar; el caso solo vale sin conductor (capturas por Hyper-V).
- `ARM-107` y `ARM-108`: el vacío con «Nothing matches» y «Add game» solo es alcanzable sin clave de Claude (o con ask no disponible); con clave, la consulta sin resultados da la fila de preguntar (ARM-H15). El esperado depende de si hay clave.
- `ARM-111`, `112`, `115`, `116`, `117`, `121`, `132`: piden títulos «inventados» (acentos, signos, ß, æ) o juegos del Plan, pero los títulos vienen del catálogo y añadir un juego es lo que cuesta dinero o toca datos. Necesitan una biblioteca de pruebas preparada con esos títulos (carga de datos de §6.5), no un alta desde la interfaz.
- `ARM-103`: necesita un juego cuyo título contenga «set int» para ver el orden; sin él no se puede comprobar.
- `ARM-122`: dice «12 h» y la app escribe `13h 35m` (formato correcto según §2.5).
- `ARM-86` y `ARM-100`: el rótulo «Big Picture» es el de la fila; el nombre accesible es «Go to Full screen, for the TV» (el camino de la fila), que no coincide con el rótulo visible. No es fallo del caso, pero conviene decirlo en el esperado.
- `ARM-02`, `ARM-82`: «con 420 juegos» y «biblioteca vacía» dependen de puntos de control que esta máquina no tiene (17 juegos).
