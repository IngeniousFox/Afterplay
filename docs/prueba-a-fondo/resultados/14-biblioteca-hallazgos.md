[← El plan](../README.md) · [Capítulo 14](../14-biblioteca.md) · [Resultados de este capítulo](14-biblioteca.md)

## Hallazgos del capítulo 14 · Games y la página de un juego

Ids provisionales `BIB-Hn` (no existen `BIB-H8` ni `BIB-H21`: los números se reservaron y no se usaron). Todos: compilación 2.0.0-playtest.7, máquina `afterplay-playtest`, fecha 2026-12-01, biblioteca de 17 juegos del banco. Evidencias en `D:\AfterplayPlaytest\salida\2026-12-01\bib-00`, `bib-01` y `bib-02`. Los juegos se describen por el nombre de su ejecutable del banco; «la víctima» es el vinculado a Pinwheel. Ya conocidos y no repetidos aquí: ARM-H3 (sin foco visible), ARM-H4 (`0h 6m`), ARM-H5 (sesiones de segundos como «1m»), ARM-H13 (la paleta con «夜明け» y «!!!»).

Resumen: 0 de G1, 2 de G2 (BIB-H13, H16), 5 de G3 (BIB-H1, H3, H4, H6, H9) y 14 roces o fallos menores G4 (BIB-H2, H5, H7, H10, H11, H12, H14, H15, H17, H18, H19, H20, H22, H23). Total 21.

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
- Pasos: en la ficha de Pinwheel (se cierra solo a los ~2 s), «Play».
- Esperado: sesión cerrada en el siguiente sondeo, ≤10 s.
- Ocurre: la sesión (`startedBy='play'`) sigue abierta con el proceso ya muerto; la ficha dice «Playing now for 00:01:46» con «Stop» activo, y `lastSeenAt` no avanza; acabó cerrada pasados más de 3 min con `endedAt` igual a su inicio, duración 0. Mientras tanto la app dice que se juega.
- Evidencia: base `sessions` (17:57:16, `endedAt` igual).
- Se repite: una vez (la repetición con el vigilante cerró bien en 6 s).
- Sospecha de causa: `detail/useGameActions.ts` abre la sesión a mano y el vigilante no la reconoce como suya al no ver el proceso (sin comprobar).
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
- Pasos: Edit notes › «Add link» › `https://example.com` › «Apply» › guardar; pulsar el enlace en la nota.
- Esperado: abrir el navegador del sistema.
- Ocurre: la única ventana pasa a «Example Domain» (`file://…` → `https://example.com/`) sin barra, sin forma de volver para una persona. Se volvió con `goBack` del conductor, que recargó la app.
- Evidencia: URL de la página antes y después.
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

### Casos del plan mal especificados

- `BIB-75`: dice que «Started» es de solo lectura con «(auto)»; en la compilación lo de solo lectura es «Finished / left» de un juego sin fin; «Started» es una fecha editable cuando no la dan las sesiones (`IterationSection.tsx`, `startedBySession`). Aun con sesiones medidas el campo salió editable.
- `BIB-42`: las tarjetas no miden 110 y 300 px: es el ancho mínimo de columna y se estiran (118 y 316 px).
- `BIB-98`: se esperaba que aceptara negativos y notación científica; no se reproduce (valida y desactiva «Save changes»).
- `BIB-94`: no se reproduce.
- `BIB-121`: «exitAfter=2» solo se aplica a los lanzamientos del ayudante; el botón «Play» lanza el `.exe` sin argumentos.
- `BIB-09`: además del texto esperado, los recuentos de «Status» bajan a 0 con la búsqueda (no estaba en el caso).
