[← El plan](../README.md) · [Capítulo 15](../15-home.md) · [Resultados de este capítulo](15-home.md)

## Hallazgos del capítulo 15 · Home (`HOM`)

Ids provisionales `HOM-Hn`; la bitácora les dará su `H-nnn`. Todos: compilación 2.0.0-playtest.8, máquina `afterplay-playtest-2`, fecha 2026-12-01, punto de partida el de [los resultados](15-home.md). Evidencias en `D:\AfterplayPlaytest\salida\2026-12-01\<carpeta>`. Los juegos se describen por su nombre del banco o por su tipo; los del catálogo, por tipo.

### Resumen por gravedad

- **G3 (5):** `HOM-H1` (cifras absurdas de «semanas hasta los créditos»), `HOM-H3` (`DUE-1`: «Set it down» deja un juego normal en «Resting»), `HOM-H5` («Continue»/«Play» fallido desde una caja no dice nada), `HOM-H6` (un ejecutable que no se puede lanzar deja «Launching…» para siempre), `HOM-H10` (arrastrar a la balda un juego en marcha lo termina sin confirmar y le cierra la sesión).
- **G4 (10):** `HOM-H2`, `HOM-H4`, `HOM-H7`, `HOM-H8`, `HOM-H9`, `HOM-H11`, `HOM-H12`, `HOM-H13`, `HOM-H14`, `HOM-H15`.
- Ninguna G1 ni G2.

### HOM-H1 · Home da «semanas hasta los créditos» absurdas, con muestras de minutos o con «0 hours a week»

- Tipo y gravedad: Fallo · G3
- Caso: `HOM-14`, `HOM-18`, `HOM-57`, `HOM-125` (visto en todas las cajas)
- Compilación: 2.0.0-playtest.8 · Punto de control: máquina de pruebas, biblioteca de 36 juegos con sesiones de unos minutos, todas de hoy
- Pasos:
  1. Abrir en Home la caja de un juego en tus manos con unos minutos medidos (por ejemplo el juego del banco Saltmarsh Tales con 4 min de 16 h), o la caja de una losa de la pila.
- Esperado: o nada (con tan poca muestra no hay ritmo) o un tiempo creíble.
- Ocurre: la caja y el papel dicen «You are 0% of the way through the usual 16 hours, about 692 and a half weeks from the credits» y, en el papel, «About 1004 weeks to the credits» (casi 20 años); en la pila, «About 10 hours at the usual length: 334 and a half weeks, at the 0 hours a week you give the game you are on. Started tonight, the credits would come around 29 April.»; un juego sin jugar nunca: «About 324 and a half weeks to the credits». La cifra cambia entre lecturas (692, 706, 1004 semanas para el mismo juego) según las sesiones de unos minutos que se acaban de medir. Además «<título> would land before that» nombra un título de «On order», no las losas de encima.
- Evidencia: `m2-hom-14/caja.png`, `m2-hom-41`, `m2-hom-00-inicio/home.png`, `m2-hom-26`.
- Se repite: siempre.
- Sospecha de causa: el ritmo semanal sale de «horas de las últimas 8 semanas ÷ 8» (`src/shared/domain/home/shelf.ts`) y no tiene suelo ni muestra mínima. Sin leer el código.
- Estado: abierto

### HOM-H2 · Un juego con horas a mano y sin sesiones medidas no dice «none of it timed by Afterplay»

- Tipo y gravedad: Roce · G4
- Caso: `HOM-17`
- Compilación: 2.0.0-playtest.8 · Punto de control: ninguno especial
- Pasos:
  1. A un juego en Playing sin sesiones, ponerle 5,5 horas en «Hours played outside the app».
  2. Abrir su caja en Home.
- Esperado: «5h 30m in it, none of it timed by Afterplay.» (el caso).
- Ocurre: «Nothing measured here. 0 days in your hands. You are 69% of the way through the usual 8 hours, about 108 and a half weeks from the credits.». La tabla sí dice «Played 5h 30m».
- Evidencia: `m2-hom-17b`.
- Se repite: 1 de 1 (también con 20 h: «The usual credits come at 8 hours and you are 12h past them», frase que sí sale).
- Sospecha de causa: la frase de las horas a mano no se usa cuando el juego empezó hoy. Sin leer el código.
- Estado: abierto

### HOM-H3 · «Set it down» deja un juego normal en «Resting» en lugar de «On Hold» (`DUE-1`)

- Tipo y gravedad: Fallo · G3
- Caso: `HOM-25`, `HOM-84`, `HOM-169`, `HOM-174`
- Compilación: 2.0.0-playtest.8 · Punto de control: ninguno especial
- Pasos:
  1. En Home, abrir la caja de un juego normal (no endless) en tus manos (se usó un juego sin sesiones) y pulsar «Set it down».
  2. Mirar Library y la ficha del juego.
- Esperado: estado «On Hold» (la ficha de un juego normal ofrece «Put on Hold»; «Rest» es lo que se ofrece a un endless).
- Ocurre: el juego sale de Home («<título> is set down. It leaves the shelf and stays in your library.»), Library lo cuenta en «Resting» (de 1 a 2; «On Hold» sigue en 0), la ficha dice «Resting, since 1 Dec» y la base guarda `state_events.type = 'resting'`.
- Endless: en Home un endless nunca está «in your hands» (sale como cartucho «plugged in»), y su caja solo ofrece «Play»: no hay «Set it down», así que la segunda mitad (qué estado deja a un endless) no se puede reproducir desde Home. Desde su ficha, un endless ofrece «Rest» y queda en «Resting».
- Evidencia: `m2-hom-25`, `m2-hom-84a` (menú de la ficha: «Mark as Beaten / Drop / Mark as Playing / Put on Hold»), `m2-hom-due1` (menú de un endless: «Rest / Drop»).
- Se repite: 1 de 1.
- Se devolvió el juego a Playing desde su ficha (el historial queda `started > resting > started`).
- Sospecha de causa: `src/renderer/src/components/home/shelf/shelfMoves.ts` registra siempre `resting`. Sin leer el código.
- Estado: abierto

### HOM-H4 · «0h» en el tooltip y en la placa del cartucho enchufado

- Tipo y gravedad: Roce · G4
- Caso: `HOM-39`, `HOM-176`
- Compilación: 2.0.0-playtest.8 · Punto de control: un endless con una sesión de unos segundos
- Pasos:
  1. Pasar el ratón por el cartucho «<título>, plugged in» (el endless del banco).
- Esperado: el formato único de duración (`under 1m`, `45m`, `2h 30m`).
- Ocurre: el tooltip dice «0h, last on 1 December» y la placa del cartucho muestra «0h».
- Evidencia: `m2-hom-38`, `m2-hom-40b/pila.png`.
- Se repite: siempre.
- Estado: abierto

### HOM-H5 · «Continue»/«Play» fallido desde una caja no dice nada

- Tipo y gravedad: Fallo · G3
- Caso: `HOM-31`, `HOM-32`
- Compilación: 2.0.0-playtest.8 · Punto de control: ninguno especial
- Pasos:
  1. Mover el `.exe` de un juego en Playing que no es el de delante (y, aparte, el de un endless enchufado).
  2. Abrir su caja y pulsar «Continue» (o «Play»).
- Esperado: que se vea «Couldn’t find the executable. It may have been moved or uninstalled. Check the path in Edit.» (como con el juego de delante, `HOM-30`).
- Ocurre: la caja se cierra y no sale ningún toast ni texto; no hay sesión. Con el juego de delante y su botón junto a la caja, el mensaje sí sale.
- Evidencia: `m2-hom-30b` (sí sale), `m2-hom-31`, `m2-hom-32c` (no sale).
- Se repite: 2 de 2.
- Estado: abierto

### HOM-H6 · Un `.exe` que Windows no puede ejecutar deja «Launching…» para siempre

- Tipo y gravedad: Fallo · G3
- Caso: `HOM-34`
- Compilación: 2.0.0-playtest.8 · Punto de control: ninguno especial
- Pasos:
  1. Cambiar el `.exe` de un juego en Playing por un fichero de 0 bytes del mismo nombre.
  2. En Home, pulsar «Continue» junto a su caja.
- Esperado: «Couldn't launch the game: <mensaje>» y el botón de vuelta.
- Ocurre: Windows abre su cuadro «No se puede ejecutar esta aplicación en el equipo» (queda abierto y bloquea el ratón de la ventana de debajo hasta cerrarlo) y el botón de Home se queda en «Launching…» más de 65 s, sin error ni sesión; solo vuelve a «Continue» al salir de Home y volver.
- Evidencia: `m2-hom-34`, `34b`, `34c`, `34d`, `34e`, `m2-hom-59f/vm.png` (el cuadro de Windows).
- Se repite: 1 de 1.
- Estado: abierto

### HOM-H7 · Los textos de «vacío» parpadean mientras se cargan los datos

- Tipo y gravedad: Roce · G4
- Caso: `HOM-03`
- Compilación: 2.0.0-playtest.8 · Punto de control: ninguno especial
- Pasos:
  1. Con Home abierta, recargar la ventana y leer el texto de la pantalla cada ~30 ms.
- Esperado: ningún texto de vacío antes de tener datos.
- Ocurre: en la primera pintura con contenido (a los ~410 ms) salen a la vez «Nothing finished yet this year…», «The pile is empty», «Nothing at the door…» y «nothing on the go» con 0 lomos; ~55 ms después llegan los datos y desaparecen (menos «Nothing at the door», que sí es verdad).
- Evidencia: `m2-hom-03c`.
- Se repite: 1 de 3 lecturas (las otras no llegaron a la ventana).
- Estado: abierto

### HOM-H8 · Empezar desde Home pone siempre la plataforma «Steam»

- Tipo y gravedad: Roce · G4
- Caso: `HOM-48`
- Compilación: 2.0.0-playtest.8 · Punto de control: ninguno especial
- Pasos:
  1. «Start it» en una losa de la pila de un juego que no tenía playthrough.
  2. Leer `playthroughs.playedPlatform`.
- Esperado: la misma regla que al cambiar a Playing desde la ficha (primera plataforma oficial o «PC»).
- Ocurre: «Steam» (un juego de varias plataformas oficiales). No se comparó con la otra puerta.
- Evidencia: `m2-hom-47`.
- Se repite: 1 de 1.
- Estado: abierto

### HOM-H9 · Tras soltar una losa en su mismo hueco, la pista del arrastre se queda unos 12 s

- Tipo y gravedad: Roce · G4
- Caso: `HOM-65`
- Compilación: 2.0.0-playtest.8 · Punto de control: ninguno especial
- Pasos:
  1. Arrastrar una losa 44 px hacia un lado y soltarla en su mismo sitio.
  2. Leer la línea de estado.
- Esperado: «No pasa nada: ni mensaje ni toast».
- Ocurre: no hay toast ni cambio de orden, pero la línea sigue diciendo «Let go where it should sit in the pile.» unos 12 s.
- Evidencia: `m2-hom-65d`, `65f`, `65h`.
- Se repite: 1 de 1.
- Estado: abierto

### HOM-H10 · Arrastrar a la balda un juego en marcha lo termina sin confirmar y le cierra la sesión

- Tipo y gravedad: Fallo · G3
- Caso: `HOM-72`
- Compilación: 2.0.0-playtest.8 · Punto de control: Lantern Hollow en marcha (60 s de vida)
- Pasos:
  1. Con Lantern Hollow vivo y delante, arrastrar su caja a la balda del año.
  2. Pulsar «Undo» en el toast.
- Esperado: confirmación al menos con sesión viva, y que la sesión se resuelva sin perderse.
- Ocurre: sin confirmación, «<título> is on the shelf, and its building has its roof: 7 finished this year.»; la sesión de 13 s queda cerrada aunque el proceso seguía (le quedaban ~55 s). «Undo» devuelve el estado («back where it was») pero no reabre la sesión: el juego queda en marcha y sin barra «Now playing».
- Evidencia: `m2-hom-72a`, `m2-hom-72b`.
- Se repite: 1 de 1.
- Estado: abierto

### HOM-H11 · «On a 1-day run»: habla de racha con un solo día

- Tipo y gravedad: Roce · G4
- Caso: `HOM-93`
- Compilación: 2.0.0-playtest.8 · Punto de control: todas las sesiones son de hoy
- Pasos:
  1. Mirar la línea de estado de Home.
- Esperado: no hablar de racha con un solo día.
- Ocurre: «On a 1-day run».
- Evidencia: `m2-hom-90`.
- Se repite: siempre.
- Estado: abierto

### HOM-H12 · Las losas finas tienen dos paradas de Tab cada una

- Tipo y gravedad: Roce · G4
- Caso: `HOM-142`, `HOM-178`
- Compilación: 2.0.0-playtest.8 · Punto de control: pila de cuatro losas finas
- Pasos:
  1. Recorrer Home con Tab.
- Esperado: una parada por losa.
- Ocurre: tras las tres losas viene una parada por cada nombre aparte («<título> not out yet», «<título> not…», «<título> 2h»): seis paradas por tres losas. El nombre sí tiene nombre accesible propio.
- Evidencia: `m2-hom-142b`.
- Se repite: siempre.
- Estado: abierto

### HOM-H13 · El título de la caja de delante se parte a mitad de palabra

- Tipo y gravedad: Roce · G4
- Caso: visto de paso en `HOM-40`
- Compilación: 2.0.0-playtest.8 · Punto de control: ventana de serie (1647 px)
- Pasos:
  1. Poner delante un juego de título de una sola palabra de 9 letras (Tidewatch).
- Esperado: el título en una línea o partido en un espacio.
- Ocurre: «Tidewatc» / «h» en dos líneas.
- Evidencia: `m2-hom-40b/pila.png`.
- Se repite: 1 de 1.
- Estado: abierto

### HOM-H14 · En el mueble, tras cerrar una caja el siguiente Escape no vuelve a la estantería

- Tipo y gravedad: Roce · G4
- Caso: `HOM-149`, `HOM-150`
- Compilación: 2.0.0-playtest.8 · Punto de control: ninguno especial
- Pasos:
  1. Entrar en el mueble («Step back»), pulsar un lomo (se abre su caja).
  2. Escape (se cierra la caja) y, 0,9 s o 2,5 s después, Escape otra vez.
- Esperado: el segundo Escape vuelve a la estantería (el caso).
- Ocurre: se sigue en el mueble (con el foco en el lomo) en 3 de 4 intentos; un Escape más sí vuelve. También tras Ctrl K + Escape (cierra la paleta) el Escape siguiente no volvió a la primera.
- Evidencia: `m2-hom-149`, `149b`, `149c`, `149d`.
- Se repite: 3 de 4.
- Sospecha de causa: el Escape del mueble depende de un selector del DOM (sospecha de lectura `§15.4`). Sin leer el código.
- Estado: abierto

### HOM-H15 · Dos nombres para lo mismo entre Home, Plan, la ficha y Sessions

- Tipo y gravedad: Roce · G4
- Caso: `HOM-173`, `HOM-174`, `HOM-175`
- Compilación: 2.0.0-playtest.8 · Punto de control: ninguno especial
- Pasos:
  1. Comparar los textos de Home con los de Plan, la ficha de un juego y Sessions.
- Esperado: una palabra por cosa (§2.5).
- Ocurre: Home dice «the pile», «Pinned», «Take it off the pile» y Plan «Up next», «Pin to Up next», «Remove from Up next»; Home dice «Set it down» y la ficha «Resting» («Rest» en el formulario, «Put on Hold» para un juego normal); Home habla de «evenings» («One evening in»), Sessions de «sessions» y la ficha de «sitting» («Average sitting»).
- Evidencia: `m2-hom-40a`, `m2-hom-41`, `m2-hom-25`, `m2-hom-due1`, `m2-hom-14`.
- Se repite: siempre.
- Estado: abierto

### Casos del plan mal planteados

- `HOM-02`, `HOM-01`: necesitan biblioteca vacía; en una máquina con el banco montado no se alcanza.
- `HOM-17`: el esperado supone que «none of it timed by Afterplay» sale con horas a mano; no sale cuando el juego empezó hoy (ver `HOM-H2`).
- `HOM-25`: el esperado («en Library figura como Resting») es lo que hace la app y justo lo que el dueño señala como fallo (`DUE-1`, `HOM-H3`). Hay que cambiarlo por «On Hold» para un juego normal.
- `HOM-61`: «cierro con un clic fuera» no vale: «Start <título>?» es un `alertdialog` y no se cierra con un clic fuera (sí con «Not now» y Escape).
- `HOM-74`: «el lomo y el cartucho abren su caja al soltar» es falso si se suelta lejos; solo se abre con un clic (pulsar y soltar en el mismo sitio).
- `HOM-65`: con 4 px de movimiento (menos que el umbral) cuenta como clic y abre la caja; el caso debe pedir más de 7 px.
- `HOM-37`, `HOM-53`, `HOM-54`, `HOM-121`, `HOM-122`, `HOM-124`: piden volúmenes que solo se montan dando de alta muchos juegos.
- `HOM-113`, `HOM-117`, `HOM-118`: piden juegos del Plan con una fecha de salida exacta a 59, 90 y 91 días; el catálogo no permite elegirla.
- `HOM-143`: «abro Home y dejo 3 minutos» no mide el primer evento del cielo (20–55 s) si Home ya estaba abierta; hay que recargar la ventana justo antes de empezar a medir.
