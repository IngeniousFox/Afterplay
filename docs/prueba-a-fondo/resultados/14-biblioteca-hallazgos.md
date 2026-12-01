[← El plan](../README.md) · [Capítulo 14](../14-biblioteca.md) · [Resultados de este capítulo](14-biblioteca.md)

## Hallazgos del capítulo 14 · Games y la página de un juego

Ids provisionales `BIB-Hn` (no existen `BIB-H8` ni `BIB-H21`: los números se reservaron y no se usaron). Todos: compilación 2.0.0-playtest.7, máquina `afterplay-playtest`, fecha 2026-12-01, biblioteca de 17 juegos del banco. Evidencias en `D:\AfterplayPlaytest\salida\2026-12-01\bib-00`, `bib-01` y `bib-02`. Los juegos se describen por el nombre de su ejecutable del banco; «la víctima» es el vinculado a Pinwheel. Ya conocidos y no repetidos aquí: ARM-H3 (sin foco visible), ARM-H4 (`0h 6m`), ARM-H5 (sesiones de segundos como «1m»), ARM-H13 (la paleta con «夜明け» y «!!!»).

Resumen: 0 de G1, 2 de G2 (BIB-H13, H16), 9 de G3 (BIB-H1, H3, H4, H6, H9, H24, H29, H31, H33) y 21 roces o fallos menores G4 (BIB-H2, H5, H7, H10, H11, H12, H14, H15, H17, H18, H19, H20, H22, H23, H25, H26, H27, H28, H30, H32, H34). Total 32. La segunda pasada (BIB-H24 a H34, y las mediciones nuevas de H13 y H16) se hizo el mismo día en la misma compilación y máquina; sus capturas están en `bib2-00` a `bib2-06` y `bib2-h16`.

### BIB-H1 · El buscador de Library enseña toda la biblioteca con consultas no latinas o solo de signos

- Tipo y gravedad: Fallo · G3
- Caso: BIB-03, BIB-04, BIB-05 (mismo origen que ARM-H13 en la paleta)
- Compilación: 2.0.0-playtest.7 · Persona: la de partida
- Pasos:
  1. Renombrar un juego a «夜明けの塔» (Edit game › Title).
  2. En «Library», escribir «夜明け»; después el título entero; después «!!!».
- Esperado: solo el juego japonés; para «!!!», «No games match “!!!”.».
- Ocurre: las tres consultas dejan las 17 tarjetas. Un título no latino no se puede encontrar escribiéndolo.
- Evidencia: sin captura (cifra «17 games»).
- Se repite: siempre.
- Sospecha de causa: `src/renderer/src/lib/search.ts` normaliza a `[a-z0-9 ]` y la consulta queda vacía (leído en el plan, no releído).
- Estado: abierto

### BIB-H2 · «Edit game» con el título vacío guarda y se cierra sin avisar

- Tipo y gravedad: Roce · G4
- Caso: BIB-63
- Pasos: Edit › vaciar «Title» › «Save changes».
- Esperado: un aviso o el botón desactivado.
- Ocurre: el botón está activo, el modal se cierra sin mensaje y el título anterior se queda.
- Evidencia: base (`games.title` sin cambio).
- Se repite: siempre.
- Estado: abierto

### BIB-H3 · «Finished / left» anterior a «Started» se acepta y el estado elegido no se aplica

- Tipo y gravedad: Fallo · G3
- Caso: BIB-70
- Pasos: en un juego en Playing desde el 1 dic, Edit › Status «Beaten» › «Finished / left» en precisión «Month» = noviembre 2026 › guardar.
- Esperado: guardar con aviso, o rechazar una fecha anterior al inicio.
- Ocurre: se crea el `completed` con 1 nov 2026 y `datePrecision='month'`, pero la ficha sigue diciendo «Playing, since 1 Dec» (el último evento por fecha es el `started`): la persona eligió Beaten y no pasó nada visible.
- Evidencia: base `state_events`; texto de History.
- Se repite: siempre.
- Estado: abierto

### BIB-H4 · «Edit game» y «Edit notes» descartan lo escrito sin avisar (clic fuera, Esc)

- Tipo y gravedad: Fallo · G3
- Caso: BIB-95, BIB-201, BIB-202
- Pasos:
  1. Edit game, cambiar «Title» y hacer clic fuera del modal.
  2. Edit notes, escribir un borrador y pulsar Esc; repetir con Esc dentro de «Link URL».
- Esperado: confirmar el descarte; Esc en el campo de enlace cierra solo el campo.
- Ocurre: los dos modales se cierran al instante y el borrador se pierde (la base no cambia). Esc en «Link URL» cierra el modal entero. (La sospecha BIB-94 sobre Esc en el desplegable no se reproduce.)
- Se repite: siempre.
- Sospecha de causa: `src/renderer/src/components/ui/modal-shell.tsx` y `detail/RichNotesEditor.tsx` (del plan, no releídos).
- Estado: abierto

### BIB-H5 · Tooltip de «Save status» con gramática rota

- Tipo y gravedad: Roce · G4
- Caso: BIB-142
- Ocurre: «Save status» queda deshabilitado con el estado actual sin nota (visto), pero el tooltip no se pudo leer en pantalla; el código dice «Already mark as playing — add a note to log it again».
- Sospecha de causa: `detail/StatusCard.tsx`, líneas 195 y 294: `'Already ' + STATUS_ITEM_LABEL[pending].toLowerCase()` (leído).
- Estado: abierto

### BIB-H6 · El control «Status» del panel cambia otro playthrough que el elegido en «Which»

- Tipo y gravedad: Fallo · G3
- Caso: BIB-150
- Pasos: juego con dos playthroughs (#1 Beaten y #2 Playing); en «This playthrough › Which» elegir #1; «Status» › «Put on Hold» › «Save status».
- Esperado: que afecte al #1 o que quede claro a cuál.
- Ocurre: con el #1 elegido el panel enseña fechas del #1 (con «Finished») pero «Status: Playing»; el evento `on_hold` se escribe en el #2.
- Evidencia: base `state_events.playthroughId`.
- Se repite: siempre.
- Estado: abierto

### BIB-H7 · Con 2 playthroughs y el actual vacío, el Overview oculta la tabla y la línea «Your first time»

- Tipo y gravedad: Roce · G4
- Caso: BIB-171
- Ocurre: el actual no tiene sesiones: no hay «Its last sessions» ni «Your first time: …»; «Sessions» dice 3 junto a «No hours in it yet.».
- Estado: abierto

### BIB-H9 · La X de «Finished / left» en Edit game no borra la fecha

- Tipo y gravedad: Fallo · G3
- Caso: BIB-76
- Ocurre: la X deja «Not set»; tras «Save changes» y reabrir vuelve «1 Dec 2026».
- Sospecha de causa: `edit-game/handleSave.ts` ignora el vaciado (del plan).
- Estado: abierto

### BIB-H10 · La etiqueta de un playthrough no se puede vaciar

- Tipo y gravedad: Roce · G4
- Caso: BIB-77
- Ocurre: de «NG+» a vacío y guardar: sigue «NG+» (`customLabel`).
- Estado: abierto

### BIB-H11 · La leyenda del edificio redondea las horas a mano y no cuadra con la placa

- Tipo y gravedad: Roce · G4
- Caso: BIB-166
- Ocurre: 7 h + 9,5 h a mano: la leyenda dice «hatched base is 17h» y la placa «16h 30m».
- Evidencia: `bib-02/overview4.png`.
- Estado: abierto

### BIB-H12 · «Play» con el juego vivo lanza una segunda instancia

- Tipo y gravedad: Roce · G4
- Caso: BIB-120
- Ocurre: tras «Stop» (el juego sigue vivo), «Play» arranca otro proceso (2) y abre sesión nueva. Es lo que el plan pedía anotar.
- Estado: abierto (decisión de diseño)

### BIB-H13 · Un juego que muere al instante deja su sesión abierta minutos

- Tipo y gravedad: Fallo · G2
- Caso: BIB-121
- Pasos: en la ficha de Pinwheel (se cierra solo a los ~2 s por su `Pinwheel.ini`, `exitAfter=2`), «Play»; esperar sin tocar nada (se movía el ratón cada 5 s para que no saltara el modo «Big Picture») y leer la página cada 5 s.
- Esperado: sesión cerrada en el siguiente sondeo, ≤10 s.
- Ocurre: la sesión (`startedBy='play'`) sigue abierta con el proceso ya muerto; la ficha dice «Playing now for …» con «Stop» activo y `lastSeenAt` no avanza; se cierra sola pasados unos 2 minutos con `endedAt` igual a su inicio, duración 0 y `closedBy='owner'`. Mientras tanto la app dice que se juega.
- Repetido 3 veces en la segunda pasada (hora UTC del log del juego; «pasada» = momento de la lectura de la página desde el clic):

  | Prueba | start / stop del juego (log) | «Playing now» en la ficha                             | Sesión en la base                                                                             |
  | ------ | ---------------------------- | ----------------------------------------------------- | --------------------------------------------------------------------------------------------- |
  | 1      | 18:16:01,83 / 18:16:03,92    | visible en la pasada de 120 s; ausente en la de 125 s | `startedAt` 18:16:01,80; `endedAt` igual; duración 0; `closedBy=owner`; `lastSeenAt` = inicio |
  | 2      | 18:18:21,58 / 18:18:23,63    | visible a 120 s; ausente a 125 s                      | igual (`startedAt` 18:18:21,55)                                                               |
  | 3      | 18:20:38,73 / 18:20:40,88    | visible a 120 s; ausente a 125 s                      | igual (`startedAt` 18:20:38,68; la base la muestra cerrada a ~18:22:42)                       |

  La primera pasada la vio abierta más de 3 minutos (17:57:16, «Playing now for 00:01:46» en una lectura). La app dice «Playing now» durante unos 2 minutos con el juego muerto desde el segundo 2; la duración final es 0 en vez de ~2 s.

- Acotado con tres pruebas más (cambiando el `.ini` del banco y devolviéndolo): salida limpia a los 4 s (Pinwheel): igual, cerrada a los ~126 s; salida limpia a los 4 s en otro juego (el vinculado a Cinder and Oak con `exitAfter=4`): igual, ~125 s, duración 0; salida limpia a los 25 s (Pinwheel): se cierra al segundo siguiente, `durationSec` 26, correcto; caída (`crashAfter=3`, el juego vinculado a Cinder and Oak): se cierra en 6 s, duración 6. Es decir: el problema es de un juego lanzado con «Play» que se cierra por su cuenta pronto y sin haber sido visto por el vigilante; una caída sí se recoge.
- Evidencia: base `sessions`, `Pinwheel.log` y `CinderOak.log` del banco y las lecturas de la página cada 5 s (sin capturas de pantalla; la captura `bib2-00/estado.png` es del modo «Big Picture» que tapó la ficha antes de la primera prueba).
- Se repite: siempre en esas condiciones (5 de 5 con salida limpia a ≤4 s).
- Sospecha de causa: `detail/useGameActions.ts` abre la sesión a mano y el vigilante no la reconoce como suya mientras no vea el proceso; un cierre limpio a los pocos segundos no se anota hasta que vence un plazo de ~2 minutos (sin comprobar en el código).
- Estado: abierto

### BIB-H14 · El edificio de la ficha no crece con una sesión en vivo

- Tipo y gravedad: Roce · G4
- Caso: BIB-174
- Ocurre: a los 3m09s el cronómetro y «Sitting down now, 3m into it.» avanzan; la placa sigue en «13h 37m», el titular en «13h 36m in.» y «Reached» no cambia.
- Sospecha de causa: `now` congelado al montar (`elevation/GameOverview.tsx`, del plan).
- Estado: abierto

### BIB-H15 · Al aterrizar en una sesión corta plegada no se despliega ni destella

- Tipo y gravedad: Roce · G4
- Caso: BIB-190
- Ocurre: toast → «Open game» abre Sessions con la sesión de 6 s plegada y 0 animaciones de destello (con una de 4 min sí destella: BIB-191). Aparte, tras abrir Lantern Hollow desde un toast, la ficha volvió a abrir en Sessions 4 veces seguidas hasta pulsar «Overview» (visto una vez, no repetido con Pinwheel).
- Estado: abierto

### BIB-H16 · Un enlace de las notas navega la ventana principal fuera de la app

- Tipo y gravedad: Fallo · G2
- Caso: BIB-200
- Pasos: Edit notes › «Add link» › `https://example.com/guide` › «Apply» › «Save notes»; después, con un clic normal con el botón izquierdo del ratón, pulsar ese enlace.
- Esperado: abrir el navegador del sistema y dejar la app donde estaba.
- Ocurre (medido en la segunda pasada): el enlace es un enlace de texto normal de la propia nota (`<a href="https://example.com/guide">`, 169×17 px, texto igual a la URL, porque se insertó sin seleccionar texto) y se pulsó en el centro. La única ventana de la app pasa de `file:///…/app.asar/out/renderer/index.html#/games/<id>` a `https://example.com/guide` (título «Example Domain», cuerpo de la página web); no se abre otra ventana, no hay barra de direcciones ni botón de volver, y la consola da un 404. Pasa igual desde dos sitios: la pestaña «Notes» de la ficha (con «Notes» seleccionada) y el recuadro «Your notes» del Overview. Se volvió con `goBack` del conductor, que recargó la app (aviso de React Router «No `HydrateFallback` element provided…»). El enlace de la nota en el modal «Edit notes» no se probó. Un clic con la rueda o con Ctrl no se probó.
- Evidencia: `D:\AfterplayPlaytest\salida\2026-12-01\bib2-h16\despues-del-clic.png`, URL de la página antes y después.
- Se repite: siempre.
- Sospecha de causa: sin `will-navigate` ni enlaces externos en `NotesMarkdown.tsx` / `mainWindow.ts` (del plan).
- Estado: abierto

### BIB-H17 · «Add spend» sin importe no dice nada

- Tipo y gravedad: Roce · G4
- Caso: BIB-230
- Ocurre: con el importe vacío «Add spend» está activo, no pasa nada y no hay mensaje; el popover sigue abierto.
- Estado: abierto

### BIB-H18 · Se aceptan importes de gasto por debajo del céntimo

- Tipo y gravedad: Roce · G4
- Caso: BIB-232
- Ocurre: «0.001» se guarda (`amount=0.001`) y entra en el total.
- Estado: abierto

### BIB-H19 · Con un título muy largo, el volver y la etiqueta del vecino se pisan con su banda

- Tipo y gravedad: Roce · G4
- Caso: BIB-108
- Ocurre: el título de 150 caracteres baja de línea en el enlace de volver (175 px) pero ocupa 5 líneas y desborda su banda de 36 px; en el edificio la etiqueta del juego vecino queda cortada por abajo.
- Evidencia: `bib-02/back-long.png`.
- Estado: abierto

### BIB-H20 · La tarjeta dice «0h» para un juego que «Under 5h» cuenta como jugado

- Tipo y gravedad: Roce · G4
- Caso: BIB-19
- Ocurre: un juego con 10 a 17 s medidos: tarjeta «0h»; el filtro «Untouched» (0 s) no lo cuenta y «Under 5h» sí.
- Sospecha de causa: `src/shared/format.ts` en esta compilación (el árbol ya trae `formatDuration` con «under 1m»).
- Estado: abierto (probable que lo cubra el arreglo de ARM-H4/H5)

### BIB-H22 · Cinco formatos de fecha en una misma ficha

- Tipo y gravedad: Roce · G4
- Caso: BIB-257
- Ocurre: «Tue 1 Dec», «Tuesday 1 December», «1 Dec 2026», «December 1, 2026», «Dec 1, 2026 · 19:03» y «June 26, 2026» en distintas zonas del mismo juego.
- Estado: abierto

### BIB-H23 · «Sitting» y «session» para lo mismo

- Tipo y gravedad: Roce · G4
- Caso: BIB-258
- Ocurre: «Average sitting», «Sitting down now», «Its last sessions» y «Sessions» en el mismo Overview.
- Estado: abierto

### BIB-H24 · Un juego sin jugar abre el control de estado con «Mark as Beaten» elegido

- Tipo y gravedad: Fallo · G3
- Caso: BIB-138, BIB-139
- Compilación: 2.0.0-playtest.7 · Persona: la de partida, juego recién añadido a la biblioteca (Unplayed, sin sesiones)
- Pasos:
  1. Añadir un juego a la biblioteca sin marcar «I played this before».
  2. En su ficha, pulsar el control de estado («Unplayed. Change status»).
  3. Sin tocar nada, pulsar «Save status».
- Esperado: nada elegido o «Mark as Playing»; no cambiar sin una elección explícita.
- Ocurre: el popover abre con «Mark as Beaten» marcado (`aria-checked=true`) y «Save status» activo; guardar deja el juego «Beaten, on 1 Dec» con un `completed` nuevo (sin `started`) sin haber jugado ni una sesión. En un endless sin jugar el control abre bien, con «Mark as Playing» elegido.
- Evidencia: `bib2-02/unplayed-status.png`.
- Se repite: siempre (2 de 2).
- Sospecha de causa: `detail/StatusCard.tsx` (del plan, no releído).
- Estado: abierto

### BIB-H25 · «Play» deshabilitado sin forma de vincular la instalación desde la ficha

- Tipo y gravedad: Roce · G4
- Caso: BIB-127
- Pasos: abrir un juego recién añadido sin ejecutable; mirar «Play» y pasar el ratón.
- Esperado: tooltip «Not installed on this PC» y una forma de vincularlo.
- Ocurre: «Play» está deshabilitado con ese tooltip, pero no hay «Link installation» ni ningún otro botón; hay que ir a «Edit» y a su selector de ejecutable.
- Evidencia: `bib2-02/play-tip.png`.
- Estado: abierto

### BIB-H26 · El solar de un juego sin jugar de 1 h no lleva rótulo «Its plot»

- Tipo y gravedad: Roce · G4
- Caso: BIB-157
- Ocurre: en un juego Unplayed de 1 h el solar a trazos se ve pero sin «Its plot» ni «Nothing built yet»; con un juego Unplayed de 8 h (el de BIB-165, antes de escribir horas) el rótulo sí sale. El texto del plan los da por fijos.
- Evidencia: `bib2-02/unplayed-overview.png` frente a la ficha del Plan del mismo juego.
- Estado: abierto

### BIB-H27 · La pestaña de logros de un juego sin App ID dice textos distintos en el Plan y en la biblioteca

- Tipo y gravedad: Roce · G4
- Caso: BIB-256
- Ocurre: en el Plan, «Achievements» sin contador y «No achievements found for this game.»; en la biblioteca, «No achievements yet. Afterplay finds them through the game’s Steam App ID (see What it is, in Overview).» (BIB-236).
- Estado: abierto

### BIB-H28 · Dos juegos de nombres para las duraciones: la ficha y Stats no coinciden

- Tipo y gravedad: Roce · G4
- Caso: BIB-259
- Ocurre: la ficha usa los tres primeros nombres; `#/stats?game=<id>` usa «Main Story», «+ Extra», «100%» y «Completionist». Rompe «una palabra por cosa».
- Estado: abierto

### BIB-H29 · Sin red, el refresco dice que actualizó

- Tipo y gravedad: Fallo · G3
- Caso: BIB-114 (y BIB-181)
- Pasos: cortar la red de Afterplay (regla de cortafuegos del banco para su ejecutable); abrir la ficha de un juego; «Refresh everything for this game»; después «Refresh ratings».
- Esperado: un aviso de que no hay conexión.
- Ocurre: «Refresh everything»: toast «<título> refreshed Updated ratings, summary and release date.» (sin «how long to beat»); «Refresh ratings»: «Ratings updated.» al instante. En cambio «Refresh times» sí dice «Could not reach HowLongToBeat.». Además, «Add game» sin red deja la lista de resultados vacía sin ningún mensaje.
- Se repite: siempre (2 de 2).
- Sospecha de causa: `src/renderer/src/hooks/useRefreshGame.ts` (del plan).
- Estado: abierto

### BIB-H30 · Tras borrar un playthrough la numeración difiere entre la ficha y Sessions

- Tipo y gravedad: Roce · G4
- Caso: BIB-80
- Ocurre: con 5 playthroughs (uno con etiqueta «NG+»), se borra el #1. El Overview los renumera («#1 1m», «#2 7h», «#3 9h 30m») y el selector de «Sessions» conserva los viejos («NG+», «Playthrough 3», «Playthrough 4», «Playthrough 5»); el que era «#5» es «#1» en un sitio y «Playthrough 5» en el otro.
- Estado: abierto

### BIB-H31 · Un juego del Plan se abre como si fuera de la biblioteca y al revés, sin redirigir

- Tipo y gravedad: Fallo · G3
- Caso: BIB-101, BIB-102
- Ocurre: `#/games/<id de un juego del Plan>` pinta la ficha de la biblioteca (estado Unplayed, Play, Edit…) sin cambiar de ruta; `#/plan/<id de un juego de la biblioteca con 96 sesiones>` pinta la ficha del Plan con «On your Plan, since 1 Dec» y el botón «Add to library» (no se pulsó, por si duplicara el juego).
- Se repite: siempre (2 de 2).
- Estado: abierto

### BIB-H32 · El diálogo de Steam App ID acepta pulsar «Save App ID» con datos que no guarda

- Tipo y gravedad: Roce · G4
- Caso: BIB-226, BIB-228
- Ocurre: con «012» sale «Enter a valid numeric App ID.» pero el botón sigue activo y no hace nada; con un ID puesto (480) y el campo vacío, el botón sigue activo, no pasa nada y no se puede volver a «Not set».
- Evidencia: `bib2-06/appid.png`.
- Estado: abierto

### BIB-H33 · En el visor de capturas ni Esc ni las flechas funcionan

- Tipo y gravedad: Fallo · G3
- Caso: BIB-247
- Pasos: en un juego con capturas, pulsar una; esperar 1,5 s; ← o →; Esc.
- Esperado: Esc cierra y las flechas cambian de captura.
- Ocurre: el visor abre en «2 / 4» (el tráiler cuenta como la primera) y el foco se queda en la miniatura de detrás; ni Esc cierra ni las flechas cambian la imagen. Los botones «Previous», «Next» y «Close» sí funcionan (el clic de Playwright en «Close» se quedó esperando; con un clic por script cierra). Con «Next» llega a «4 / 4» y ahí se deshabilita; el clic en la imagen no cierra y el del fondo sí.
- Evidencia: `bib2-06/lightbox.png`.
- Se repite: siempre (3 de 3).
- Sospecha de causa: `detail/ScreenshotLightbox.tsx` (del plan).
- Estado: abierto

### BIB-H34 · El título de la 4.ª carátula de la saga sale cortado con «…»

- Tipo y gravedad: Roce · G4
- Caso: BIB-245
- Ocurre: «el juego añadido D, de título largo» se ve «el principio del título y «…»» bajo su carátula en «The saga». Es texto informativo cortado (regla del proyecto: reflujo, no truncar).
- Evidencia: captura del carrusel en 2/4 hecha en `bib2-02/saga-add.png` y sobrescrita después por la del diálogo «Add game»; el texto se leyó en pantalla.
- Estado: abierto

### Casos del plan mal especificados

- `BIB-75`: dice que «Started» es de solo lectura con «(auto)»; en la compilación lo de solo lectura es «Finished / left» de un juego sin fin; «Started» es una fecha editable cuando no la dan las sesiones (`IterationSection.tsx`, `startedBySession`). Aun con sesiones medidas el campo salió editable.
- `BIB-42`: las tarjetas no miden 110 y 300 px: es el ancho mínimo de columna y se estiran (118 y 316 px).
- `BIB-98`: se esperaba que aceptara negativos y notación científica; no se reproduce (valida y desactiva «Save changes»).
- `BIB-94`: no se reproduce.
- `BIB-121`: «exitAfter=2» solo se aplica a los lanzamientos del ayudante; el botón «Play» lanza el `.exe` sin argumentos.
- `BIB-146`: parte de «un emulado sin playthroughs», pero un juego añadido ya trae un playthrough (Steam); el caso no se puede montar así.
- `BIB-88`: espera 0 eventos de estado tras convertir a endless, pero al ser Dropped queda un `dropped` para que el estado siga siendo alcanzable (BIB-90 lo exige).
- `BIB-212`: un título con espacios en los bordes no se puede crear, porque «Edit game» los recorta al guardar.
- `BIB-157`: el rótulo «Its plot / Nothing built yet» no sale siempre (ver BIB-H26).
- `BIB-09`: además del texto esperado, los recuentos de «Status» bajan a 0 con la búsqueda (no estaba en el caso).
