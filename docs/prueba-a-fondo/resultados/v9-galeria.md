# Galería de capturas sobre 2.0.0-playtest.9 (máquina 2)

Fecha: 2026-12-01 · Compilación: `2.0.0-playtest.9` · Máquina: `afterplay-playtest-2` · Carpeta de las capturas: `D:\AfterplayPlaytest\salida\2026-12-01\m2-v9-galeria\` (no está en el repositorio).

Tamaños: `-normal` es el de serie (contenido de 1647×1017, ventana de 1663×1025); `-minimo` es el mínimo que deja la aplicación (contenido de 1000×700, ventana de 1016×708), puesto con `window.resizeTo(1000,700)` desde el `eval` del conductor. `-detalle` es un recorte ajustado del elemento, a tamaño normal. La ventana se devolvió a su tamaño de serie al final.

Cómo se hicieron: con Playwright sobre el puerto del conductor (`cdp.mjs` de la máquina). El foco de teclado se movió con la tecla Tab del conductor (entrada de teclado de confianza; el elemento enfocado daba `:focus-visible` verdadero), no con `SendInput`. Los títulos de juegos del catálogo salen en las capturas pero no aparecen en este documento.

**Resultado: 22 de las 23 capturas completas (01 a 22) y la 23 a medias.** La 23 (`23-fechas-duraciones`) no enseña lo pedido (ver abajo). No hay `-detalle` de las capturas cuyo elemento ya ocupa casi todo el encuadre (04, 06, 07, 14, 17, 18, 19, 23).

## Ficheros

| Fichero (sin sufijo de tamaño) | Qué enseña                                                                                                                                                      | Tamaños sacados         |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| `01-foco-barra`                | Barra superior con el foco de teclado en el enlace «Library».                                                                                                   | normal, minimo, detalle |
| `02-foco-boton`                | Foco en el botón principal «Add game» de la barra (con su globo «Add game»).                                                                                    | normal, minimo, detalle |
| `03-foco-dialogo`              | Add game recién abierto: el foco está en el campo de búsqueda.                                                                                                  | normal, minimo, detalle |
| `03-foco-dialogo-boton`        | Lo mismo, tras un Tab: foco en el botón «Cancel». (Añadido: el encargo pide campo y botón; no caben los dos a la vez.)                                          | normal, minimo, detalle |
| `04-no-encontrado`             | `#/does-not-exist`: «This page doesn’t exist», con «Go to Home» (con el foco) y «Open Library».                                                                 | normal, minimo          |
| `05-alta-caratulas`            | Add game tras elegir un juego del catálogo: la tarjeta, «Cover & hero image» con los dos «Change» debajo de cada hueco.                                         | normal, minimo, detalle |
| `06-cambiar-caratula`          | El diálogo «Change cover / hero» de la ficha de un juego.                                                                                                       | normal, minimo          |
| `07-alta-errores`              | Add game con el id de SteamGridDB «12ab»: mensaje rojo «Enter the ID as a whole number above 0, like 5219.».                                                    | normal, minimo          |
| `07-alta-errores-gasto`        | Gasto «-5»: «The amount can’t be negative.» y «Add to library» apagado.                                                                                         | normal, minimo          |
| `07-alta-errores-horas`        | Horas «1e»: «Enter hours as a plain number, like 42 or 12.5.».                                                                                                  | normal, minimo          |
| `08-alta-fechas`               | «Finished / left» (30 Nov 2026) anterior a «Started» (1 Dec 2026): «“Finished / left” can’t be before “Started”.».                                              | normal, minimo, detalle |
| `09-alta-borrador`             | Add game reabierto con un borrador guardado: «Start over» a la izquierda del pie.                                                                               | normal, minimo, detalle |
| `10-editar-borrador`           | Edit game reabierto con un título a medias: «Start over» en el pie.                                                                                             | normal, minimo, detalle |
| `11-notas-borrador`            | El editor de notas reabierto con texto a medias: «Start over» en el pie.                                                                                        | normal, minimo, detalle |
| `12-aviso-sesion-undo`         | El aviso «Session ended» tras pulsar «Beaten»: «Marked as Beaten» con el botón «Undo» (con confeti).                                                            | normal, minimo, detalle |
| `13-aviso-sesion-nota`         | El mismo aviso con una nota escrita («Add note» abierto).                                                                                                       | normal, minimo, detalle |
| `14-varios-juegos`             | Tres juegos del banco en marcha: «+1 more» desplegado, con «Show less» y las dos franjas «Also playing».                                                        | normal, minimo          |
| `15-estado-sin-elegir`         | El control de estado de un juego Unplayed, abierto: «Pick the new status to save it.» y «Save status» apagado.                                                  | normal, minimo, detalle |
| `16-partida-anterior`          | Un juego con dos partidas, la #1 elegida en «Which»: el texto «Beaten» y «A status change goes to the current playthrough, #2. To correct this one, use Edit.». | normal, minimo, detalle |
| `17-titulo-largo`              | Un juego con un título de 150 caracteres: la cabecera de la ficha y la escena de la calle debajo.                                                               | normal, minimo          |
| `18-escaneo`                   | «Scan your folders»: la raíz, «Rescan», «1 game to add», «19 to match by hand» (parte de arriba).                                                               | normal, minimo          |
| `18-escaneo-lista`             | La misma pantalla desplazada al final: las carpetas sin acierto y «Already in your library · 8 linked on this PC».                                              | normal, minimo          |
| `19-escaneo-quisiste-decir`    | Una carpeta con «did you mean one of these?» abierta: «Did you mean…» con seis carátulas.                                                                       | normal, minimo          |
| `20-plan-plataformas`          | Plan › Upcoming con solo PC encendida: «At least one platform stays on» junto a los chips.                                                                      | normal, minimo, detalle |
| `21-plan-lente`                | Plan › Your queue con la lente «Shortest» elegida.                                                                                                              | normal, minimo, detalle |
| `22-home-manos`                | Home con juegos en mano: la nota, «Continue» y la pila al lado.                                                                                                 | normal, minimo, detalle |
| `23-fechas-duraciones`         | A medias: Sessions de un juego con tres tamaños de duración.                                                                                                    | normal, minimo          |

## Lo que no se pudo sacar

- **`23-fechas-duraciones`, el contenido pedido.** No hay manera de crear desde la interfaz una sesión con otra fecha ni de 11 h: una ficha solo deja escribir horas sin día («Hours played · outside the app»), y cambiar el reloj o escribir en la base están prohibidos. Todas las sesiones de la máquina son de hoy. La captura enseña lo más cercano: la pestaña Sessions de un juego con «4m», «under 1m» (en la línea «And 14 starts of under two minutes.»), «11m» y el día «Tue 1 Dec». No sale «17 Apr 2024» ni «11h 4m».
- Nada más: `12-aviso-sesion-undo` y `13-aviso-sesion-nota` **sí** se sacaron, porque el aviso aparece cuando el vigilante cierra la sesión (ver `v9-confirmaciones-m2.md`).

## Observaciones (no son hallazgos)

Cada una es lo que se ve en la captura, sin más juicio.

- **01, 02.** El anillo de foco es ámbar y se ve bien contra el fondo oscuro. En 02 el globo «Add game» sale pegado debajo del botón y el recorte de detalle lo corta. A 1000×700 «Add game» pasa a un botón con solo «+» y el buscador a «Search»; el anillo sigue viéndose.
- **03.** Dentro del diálogo el anillo del campo de búsqueda y el del botón «Cancel» (doble: aro oscuro y aro ámbar) se ven bien. Desde el campo, el primer Tab llevó directamente a «Cancel» (el orden de Tab no pasó por «Search the catalog» / «Scan your folders» ni por las dos tarjetas de arriba).
- **04.** Solo hay un título, una frase y dos botones en medio de una pantalla vacía; «Go to Home» sale con el anillo de foco puesto sin haber pulsado ninguna tecla.
- **05.** Los dos «Change» quedan debajo de cada hueco, centrados, y no se solapan con las miniaturas. La tarjeta superior también lleva un «Change» propio (tres «Change» en total en la pantalla); a 1000×700 el diálogo sigue entero.
- **06.** El hero del juego se ve recortado por arriba y por abajo (solo la mitad del logo). Sale el id de SteamGridDB ya escrito sin tener que desplegar la fila.
- **07.** La etiqueta del campo de SteamGridDB queda tapada por la cabecera pegajosa del diálogo cuando se baja hasta el campo con «start» (efecto de mi desplazamiento, no de la pantalla). Los tres mensajes rojos se leen bien y el botón principal se ve apagado en el pie.
- **08.** Los dos mensajes (fechas y horas) se leen bien; «Finished / left» aparece con la fecha anterior sin marcar el campo en rojo (solo hay texto rojo debajo).
- **09, 10, 11.** «Start over» es texto gris sin borde a la izquierda del pie, de un tono más apagado que «Cancel»; a primera vista parece una etiqueta, no un control. En 09 el botón «Add to library» está apagado porque el borrador tiene errores.
- **12.** El número grande de la duración sale como «under 1m» con «under» pequeño y «1m» grande, y el «m» queda muy bajo y pequeño. El aviso tapa la esquina de la estantería de la pila de Home (esperable). El cartel de nota de Home (a la izquierda) queda lleno de apuntes y su texto se amontona sobre el campo «Where did you leave off?» (ver 22).
- **13.** Con la nota escrita no hay barra de cuenta atrás (retenido) y el campo lleva el anillo ámbar; se lee bien.
- **14.** Con tres juegos en marcha la franja de abajo ocupa casi un tercio de la ventana a tamaño normal y la mitad a 1000×700, y la estantería de Home se encoge: se pierde el resto de las baldas («At the door», «The pile»). Los cronómetros se alinean bien y «Show less» queda a la derecha de la primera franja «Also playing». La nota de Home dice «Playing now: 00:00:13 this session» partida en dos líneas.
- **15.** La frase «Pick the new status to save it.» sale en una columna muy estrecha junto a «Cancel» y «Save status» y se parte en tres líneas («Pick the / new status / to save it.»). El menú también tapa parte del título «Not started yet.» de la ficha.
- **16.** Con la partida #1 el control se sustituye por «Beaten» con un texto gris de tres líneas que se lee bien. A 1000×700 el panel está más abajo y hay que desplazar para verlo.
- **17.** El título de 150 caracteres se corta a mitad de palabra («…and then a few mor») sin puntos suspensivos: a tamaño normal en la cuarta línea, a 1000×700 en la tercera. Las dos capturas se sacaron con los tres juegos del banco en marcha, así que la franja «Playing» tapa la parte baja. Los botones de la derecha (Unplayed, Play, Add spend, Edit, Move to Plan…) se centran en vertical respecto al título largo, no a la primera línea.
- **18.** La carátula del único juego a añadir sale como icono de imagen rota (el fichero de la caché no existe; ver `25-settings-hallazgos.md`). Las demás filas se leen bien; el nombre japonés se pinta correcto. A 1000×700 el diálogo ocupa casi toda la ventana.
- **19.** La etiqueta con el título de cada tarjeta de «Did you mean…» se pinta encima del texto de la propia carátula en la primera tarjeta de las sugerencias de la carpeta de Cinder and Oak, y el título se parte en dos líneas.
- **20.** El motivo «At least one platform stays on» sale a la derecha de los chips en gris pequeño; el chip «Xbox» (con el ratón encima en la captura) se ve igual de resaltado que «PC», el único encendido. Casi todas las carátulas de Upcoming salen rotas (icono de imagen) en todas las capturas de Plan, por el mismo motivo que en 18.
- **21.** Con «Shortest» el orden es 5 h, 15 h, 27 h; la lente elegida se ve en ámbar. Se leen bien las cuatro opciones; no se vio el globo de «how long is each one?».
- **22.** El título del juego en mano («Tidewatch») se parte a media palabra en el hero a tamaño normal («Tidewatc / h»); a 1000×700 cabe en una línea. El campo de la nota de Home («Where did you leave off?») queda cortado por la derecha («…leau»). En la pila, las tres líneas de rótulo («… not out yet», «… not out yet» y una con «2h») quedan pegadas al borde inferior de la balda.
- **23.** Con 15 sesiones la lista solo enseña la más larga y la línea «And 14 starts of under two minutes.»; en la columna «Length» de la vista de Overview, «1m» sale con la «m» diminuta y casi pegada a la cifra.
- **Todas las pantallas de juego, Plan y el visor de capturas** dejan en la consola del renderizador `Failed to load resource: net::ERR_UNEXPECTED` (de 4 a 33 por pantalla), una por imagen que no existe en la caché.
