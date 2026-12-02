# Hallazgos del capítulo 32 · Recorridos

Compilación `2.0.0-playtest.14` · 2026-12-02 · Resultados en `32-recorridos.md`. Ids `REC-H*`. Citados, no vueltos a abrir: `V13-5` (día de calendario frente a día de juego), `TVM-20`, `TV-H7`, `BIB-H12`, `BIB-119`.

## Resumen por gravedad

| Id        | Gravedad | Resumen                                                                                                                                                            |
| --------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `REC-H1`  | G4       | «Started» y «Playing since» de la ficha usan el día de calendario mientras las sesiones usan el de juego (05:29 = «Tue 1 Dec»).                                    |
| `REC-H2`  | G3       | Un juego marcado «Beaten» o «Dropped» sin sesiones sigue diciendo «Not started yet… No sessions yet… Play» y un «Dropped» dice «Finished … after less than a day». |
| `REC-H3`  | G3       | Las horas apuntadas a mano en un juego sin sesiones no dejan rastro en su ficha.                                                                                   |
| `REC-H4`  | G3       | Retomar un juego acabado o dejado crea un segundo playthrough y la ficha avisa de «Probably started on two PCs at once»; «Merge» cambia la plataforma.             |
| `REC-H5`  | G3       | No hay «Undo» al cambiar de estado, borrar una sesión ni añadir desde Talk, ni forma ligera de quitar un juego del Plan.                                           |
| `REC-H6`  | G4       | El filtro de Games y Ctrl K no toleran erratas; el filtro no entiende «3» por «III».                                                                               |
| `REC-H7`  | G4       | La nota de un cambio de estado solo se lee en Sessions › History.                                                                                                  |
| `REC-H8`  | G4       | Al fijar en «Up next» la lista no se mueve y el resultado queda fuera de la pantalla.                                                                              |
| `REC-H9`  | G4       | «Browse» del ejecutable abre el selector en Descargas.                                                                                                             |
| `REC-H10` | I        | Nada dice cómo llevarse la biblioteca a otro PC; «Moving to another PC?» solo habla de las claves.                                                                 |
| `REC-H11` | G4       | La X cierra a la bandeja sin avisar, y «Start with Windows» no confirma nada.                                                                                      |
| `REC-H12` | G4       | Talk encendido por primera vez elige un motor que no está instalado; hay que encontrar «Use the API key».                                                          |
| `REC-H13` | G4       | En «Add game», Intro sin elegir un resultado no hace nada ni dice qué falta.                                                                                       |
| `REC-H14` | G4       | Un juego lanzado sin vincular no deja sesión ni mensaje; y «Stop» no avisa de que el juego sigue abierto.                                                          |
| `REC-H15` | G4       | Tras cerrar una partida, Home no dice nada de lo jugado.                                                                                                           |

## REC-H1 · «Started» y «Playing since» van por el día de calendario, las sesiones por el de juego

- Tipo y gravedad: Roce · G4
- Caso: recorrido REC-03 y REC-06 · Compilación: 2.0.0-playtest.14 · Punto de control: `80-antes-de-playtest14`
- Pasos: añadir Stardew Valley a las 05:2x, jugar 4 min, abrir su ficha.
- Esperado: el mismo día en todo (regla 06:00 a 06:00).
- Ocurre: la fila de la sesión dice «Tue 1 Dec 05:29 to 05:33» y «Last played 1 Dec», pero «Playing since 2 Dec», «Started 2 Dec 2026, less than a day ago» y el historial «2 Dec 2026».
- Evidencia: `m1-rec-03-h`, `m1-rec-04-b`, `m1-rec-15-k`
- Se repite: siempre antes de las 06:00. Variante de `V13-5`.
- Estado: abierto

## REC-H2 · Beaten o Dropped sin sesiones deja la ficha como «Not started yet»

- Tipo y gravedad: Roce · G3
- Caso: REC-06 y REC-07
- Pasos: en un juego sin sesiones (Celeste Classic, A Short Hike) elegir «Mark as Beaten» o «Drop» con una nota.
- Esperado: que el titular y el recuadro reflejen el estado («Beaten», «Dropped»), no ofrezcan «Play» como si no hubiera empezado.
- Ocurre: la ficha sigue con «Not started yet.», «No sessions yet. Its first light goes on the first evening you play it» y «Play». Un «Dropped» enseña «Finished 2 Dec 2026, after less than a day».
- Evidencia: `m1-rec-06-b`, `m1-rec-07-b`
- Se repite: siempre
- Estado: abierto

## REC-H3 · Las horas a mano no dejan rastro en la ficha

- Tipo y gravedad: Roce · G3
- Caso: REC-05
- Pasos: Hollow Knight sin sesiones › «Write down hours played before» › «Hours played · outside the app» = 2 › «Save changes» › volver a la ficha.
- Esperado: que diga que hay 2 h (y de dónde salen) y el edificio crezca.
- Ocurre: la ficha sigue en «Not started yet / No sessions yet». Stats sí las suma (12h 30m → 9h 30m «by hand» en 2026). No se puede decir que fue «ayer» (no hay fecha).
- Evidencia: `m1-rec-05-g`, `m1-rec-05-h`, `m1-rec-05-i`. Relacionado con `HOM-H2` y `SES-H12`.
- Se repite: siempre
- Estado: abierto

## REC-H4 · Retomar crea otro playthrough y la app inventa una explicación

- Tipo y gravedad: Roce · G3
- Caso: REC-07 y REC-15
- Pasos: Drop (o Beaten) › «Mark as Playing». Después borrar la entrada «Beaten» del historial.
- Esperado: seguir el mismo playthrough o preguntar si es una segunda partida.
- Ocurre: aparece «#2» (plataforma «PlayStation 4», la primera oficial) y, con dos en curso, el recuadro «Two playthroughs are in progress / Probably started on two PCs at once / Merge into Playthrough 2». En esta máquina no hay dos PCs. «Merge» conserva el nombre, la nota y la plataforma del #2 y pierde la del #1 (Steam → PlayStation 4).
- Evidencia: `m1-rec-07-e`, `m1-rec-15-g` a `m1-rec-15-q`
- Se repite: siempre
- Estado: abierto

## REC-H5 · No hay vuelta atrás para casi nada

- Tipo y gravedad: Roce · G3
- Caso: REC-15 y REC-17
- Pasos: marcar un juego como acabado; borrar una sesión; borrar un juego del Plan; añadir un juego del Plan desde una tarjeta de Talk.
- Esperado (§2.5, Talk): «Undo» al añadir; y una forma ligera de quitar un juego del Plan.
- Ocurre: ningún «Undo». Para quitar un juego del Plan solo existe «Delete game», que dice «permanently deletes … sessions, playthroughs, status history and spending» y obliga a escribir el nombre. La tarjeta que Talk dibuja tras pulsar «Add to Plan» no ofrece deshacer (la regla pide «Undo» en lo que solo añade).
- Evidencia: `m1-rec-15-d`, `m1-rec-15-f`, `m1-rec-15-n`, `m1-rec-17-j`
- Se repite: siempre
- Estado: abierto

## REC-H6 · Ni el filtro de Games ni Ctrl K toleran erratas

- Tipo y gravedad: Roce · G4
- Caso: REC-19
- Pasos: Ctrl K y el filtro «Filter by title…» con «balder gate», «hollw kn», «stardw», «gate 3», «celeste64», «tetris efect».
- Esperado: encontrar el juego de la biblioteca.
- Ocurre: Ctrl K no encuentra «balder gate», «hollw kn», «stardw» (solo «Ask your library» y «Add game»), pero sí «gate 3». El filtro de Games da 0 en todos ellos y también en «gate 3» y «celeste64». Sí encuentra «gate iii», «canyon», «celeste 64».
- Evidencia: sin captura (cifras)
- Se repite: siempre
- Estado: abierto

## REC-H7 · La nota del estado solo se lee en el historial

- Tipo y gravedad: Roce · G4
- Caso: REC-06
- Pasos: «Mark as Beaten» con nota; mirar Overview y Notes.
- Ocurre: la nota («Short and sweet…») solo aparece en Sessions › History. Overview y Notes dicen «Add notes about this game».
- Evidencia: `m1-rec-06-c`, `m1-rec-06-d`
- Estado: abierto

## REC-H8 · Fijar en «Up next» no muestra dónde ha ido

- Tipo y gravedad: Roce · G4
- Caso: REC-18
- Pasos: Plan, bajar hasta «Your queue», «Pin to Up next» en un juego.
- Ocurre: la lista se queda en su sitio; «Up next» está arriba, fuera de la pantalla, y solo cambia «The rest» debajo.
- Evidencia: `m1-rec-18-b`
- Estado: abierto

## REC-H9 · «Browse» abre el selector en Descargas

- Tipo y gravedad: Roce · G4
- Caso: REC-03 y REC-12
- Ocurre: el selector del ejecutable abre en «Descargas», sin recordar la última carpeta ni mirar las carpetas de juegos configuradas. Hay que escribir la ruta.
- Evidencia: `m1-rec-03-d`, `m1-rec-12-a`
- Estado: abierto

## REC-H10 · Nada explica cómo cambiar de PC con tus datos

- Tipo y gravedad: Idea
- Caso: REC-22
- Ocurre: «Moving to another PC?» (Integrations) solo cubre las claves. Backups explica volver a una copia en el mismo PC. Ninguna pantalla dice cómo llevarse la biblioteca, las sesiones ni las partidas guardadas.
- Evidencia: `m1-rec-22-a`, `m1-rec-22-s-integrations`
- Estado: abierto

## REC-H11 · La X no cierra y nadie lo dice

- Tipo y gravedad: Roce · G4
- Caso: REC-23
- Pasos: «Start with Windows» activado › X de la ventana.
- Ocurre: la ventana desaparece sin aviso ni icono en la barra de tareas; la app sigue en la bandeja (área oculta) con «Open Afterplay» y «Quit». «Start with Windows» no confirma que se ha activado.
- Evidencia: `m1-rec-23-b`, `m1-rec-23-c`
- Estado: abierto

## REC-H12 · Talk empieza con un motor que no está instalado

- Tipo y gravedad: Roce · G4
- Caso: REC-08
- Ocurre: tras encender Talk, la tarjeta «With the Claude Code on this PC» está elegida y dice «Chosen, not ready yet / Claude Code was not found»; para usar la clave hay que pulsar «Use the API key». El chip de sugerencia solo rellena la caja.
- Evidencia: `m1-rec-08-b`, `m1-rec-08-c`
- Estado: abierto

## REC-H13 · Intro sin elegir un resultado no hace nada en «Add game»

- Tipo y gravedad: Roce · G4
- Caso: REC-02 (teclado)
- Ocurre: con resultados en pantalla, Intro no elige ni avisa; «Add to Plan» sigue apagado sin decir por qué. Hay que bajar con `↓` y pulsar Intro. En el campo de nota, Intro no envía (8 Tab hasta llegar y 3 hasta «Add to Plan»).
- Evidencia: `m1-rec-02-k4`, `m1-rec-02-k7`
- Estado: abierto

## REC-H14 · Lanzar sin vincular y «Stop» no dicen nada

- Tipo y gravedad: Roce · G4
- Caso: REC-11 y REC-12
- Ocurre: un juego lanzado sin ejecutable vinculado no deja sesión y la app no avisa (solo el rótulo «Not installed on this PC»). «Stop» cierra la sesión pero el juego sigue vivo; la ficha vuelve a «Play» sin decirlo (BIB-119 lo documenta como diseño).
- Evidencia: `m1-rec-12-a`, `m1-rec-11-a`
- Estado: abierto

## REC-H15 · Home no dice lo que acabas de jugar

- Tipo y gravedad: Roce · G4
- Caso: REC-04
- Ocurre: al cerrar el juego, Home sigue con «Lantern» y «Last evening: Wed 2 Dec, 2h 19m» (3 sesiones de fecha futura heredadas); no hay línea con la sesión que acaba de terminar. Sessions y la ficha sí la tienen.
- Evidencia: `m1-rec-04-a`, `m1-rec-03-j`
- Estado: abierto

## Notas que no son hallazgo

- Tiempo medido: 242 s (registro 240,3), 26 s (25,06), 12 s (parada a mano), 40 s (40,1), 47 s (45,2), 49 s (50 de emulador). Todo dentro de la tolerancia.
- Arreglos de esta compilación que se vieron bien al pasar: «Last played» y TV con la regla de las 06:00 (salvo `REC-H1`), tablas de Talk sin fallo, Restore de partidas con vista previa, «Assign session».
