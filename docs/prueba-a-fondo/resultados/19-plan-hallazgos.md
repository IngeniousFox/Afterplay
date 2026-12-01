[← El plan](../README.md) · [Capítulo 19](../19-plan.md) · [Resultados de este capítulo](19-plan.md)

## Hallazgos del capítulo 19 · Plan

Ids provisionales `PLN-Hn`; la bitácora les dará su `H-nnn`. Todos: compilación 2.0.0-playtest.7, máquina `afterplay-playtest-2`, persona P0 con una biblioteca de unos 36 juegos, fecha 2026-12-01. Evidencias en `D:\AfterplayPlaytest\salida\2026-12-01\<carpeta>`. Los juegos del catálogo se describen por tipo.

Resumen: 13 hallazgos, ninguno de G1 ni de G2; 1 de G3 (`PLN-H7`) y 12 de G4 (roces). Ya conocidos y no repetidos aquí: falta de foco visible con el teclado (`ARM-H3`) y duraciones «0h 6m» (`ARM-H4`).

### PLN-H7 · Con la red cortada, «Refresh data» enseña un error en bruto con direcciones IP

- Tipo y gravedad: Fallo · G3
- Caso: `PLN-24`
- Compilación: 2.0.0-playtest.7 · Punto de control: ninguno (máquina `afterplay-playtest-2`) · Persona: P0
- Pasos:
  1. Con la salida de red de `Afterplay.exe` bloqueada por el cortafuegos de la máquina, abrir el Plan.
  2. Pulsar «Refresh data».
- Esperado: un aviso que diga qué pasó y qué hacer («No connection…»), sin texto técnico.
- Ocurre: el botón vuelve a «Refresh data» al instante y sale el aviso «Couldn't refresh — data kept as it was.» seguido de «connect EACCES 18.67.250.6:443; connect EACCES 18.67.250.117:443; connect EACCES 18.67.250.23:443; connect EACCES 18.67.250.69:443». Las filas conservan sus datos.
- Evidencia: m2-pln-24 (el texto del aviso está en el resultado del conductor).
- Se repite: una vez.
- Sospecha de causa: el mensaje del error del proceso principal se pasa tal cual al aviso; no verificada.
- Estado: abierto

### PLN-H1 · «I've got tonight» y «playable tonight» en el Plan

- Tipo y gravedad: Roce · G4 (regla de §2.5)
- Caso: `PLN-41` y de paso `PLN-13`
- Compilación: 2.0.0-playtest.7 · Punto de control: ninguno · Persona: P0
- Pasos:
  1. Abrir el Plan con juegos y pasar el ratón por «Shortest».
  2. Abrir el Plan con todos los juegos sin salir y ninguno fijado.
- Esperado: nada que recomiende o filtre por el tiempo que se tiene esa noche (§2.5).
- Ocurre: el tooltip de «Shortest» dice «I've got tonight». En el estado de «todo por salir» el texto dice «Nothing here is playable tonight — open Not out yet above…» (aquí «tonight» habla de la salida, no del tiempo, pero repite la palabra).
- Evidencia: m2-pln-39-42 (texto del tooltip), m2-pln-13.
- Se repite: siempre.
- Sospecha de causa: `src/renderer/src/lib/plan.ts` (la sospecha del plan, confirmada en pantalla).
- Estado: abierto

### PLN-H2 · La lente elegida se pierde al volver de una ficha

- Tipo y gravedad: Roce · G4
- Caso: `PLN-39`
- Compilación: 2.0.0-playtest.7 · Punto de control: ninguno · Persona: P0
- Pasos:
  1. En el Plan, elegir «Best rated».
  2. Abrir la ficha de un juego y pulsar «Back to Plan».
- Esperado: sigue marcada «Best rated».
- Ocurre: vuelve a «Longest waiting».
- Evidencia: m2-pln-39-42.
- Se repite: una vez.
- Estado: abierto

### PLN-H3 · «Ready» en la deuda y «Your queue» / «The rest» en la sección nombran lo mismo

- Tipo y gravedad: Roce · G4 (una palabra por cosa, §2.5)
- Caso: `PLN-154`
- Compilación: 2.0.0-playtest.7 · Punto de control: ninguno · Persona: P0
- Pasos: leer la cabecera de deuda y el título de la sección de la cola, con y sin juegos fijados.
- Esperado: una sola palabra.
- Ocurre: la cifra dice «Ready» y la sección «Your queue» (sin fijados) o «The rest» (con fijados), de modo que el mismo conjunto tiene dos nombres y la sección cambia de nombre al fijar uno.
- Evidencia: m2-pln-15-b, m2-pln-43.
- Se repite: siempre.
- Estado: abierto

### PLN-H4 · «Move to Plan» se ofrece a un juego con un gasto apuntado

- Tipo y gravedad: Roce · G4
- Caso: `PLN-150`
- Compilación: 2.0.0-playtest.7 · Punto de control: ninguno · Persona: P0
- Pasos:
  1. Planear un juego, apuntarle un gasto de 4.50 y promoverlo con «Add to library» (sin sesiones ni horas a mano).
  2. Abrir su ficha en Games.
- Esperado (plan): sin «Move to Plan» (la regla dice «sin gastos»).
- Ocurre: «Move to Plan» está. Al pulsarlo, el juego vuelve al Plan y el gasto se conserva (4.50 en su ficha), así que no se pierde nada. O la regla del plan está desfasada o el gasto del alta de promoción (sin playthrough) no cuenta.
- Evidencia: m2-pln-150.
- Se repite: una vez.
- Sospecha de causa: `canMoveToPlan.ts` quizá solo mira gastos de un playthrough; no verificada.
- Estado: abierto

### PLN-H5 · El porqué de la última plataforma no se ve de ninguna forma

- Tipo y gravedad: Roce · G4
- Caso: `PLN-108`
- Compilación: 2.0.0-playtest.7 · Punto de control: ninguno · Persona: P0
- Pasos: en Upcoming apagar todas las plataformas menos «PC» e intentar apagar «PC» (clic, ratón encima, foco).
- Esperado: «At least one platform stays on» visible sin pasar el ratón, o al menos con el foco.
- Ocurre: la chip queda `aria-disabled=true` y no se apaga, pero la frase no aparece ni con el ratón encima, ni con el foco ni al pulsar.
- Evidencia: m2-pln-108.
- Se repite: siempre.
- Estado: abierto

### PLN-H6 · Escape no cierra el visor del tráiler

- Tipo y gravedad: Roce · G4
- Caso: `PLN-120`
- Compilación: 2.0.0-playtest.7 · Punto de control: ninguno · Persona: P0
- Pasos: en Upcoming elegir un lanzamiento con tráiler, «Watch trailer» y pulsar Escape (también tras un clic fuera del vídeo).
- Esperado: Escape cierra el visor.
- Ocurre: el visor sigue abierto; la X «Close» lo cierra. El foco está dentro del vídeo (el elemento activo de la página es `<body>`).
- Evidencia: m2-pln-120 (captura del visor).
- Se repite: 2 de 2.
- Estado: abierto

### PLN-H8 · Con «reducir movimiento» el Plan sigue animando su entrada

- Tipo y gravedad: Roce · G4
- Caso: `PLN-14`
- Compilación: 2.0.0-playtest.7 · Punto de control: ninguno · Persona: P0
- Pasos: con `prefers-reduced-motion: reduce` emulado (no se tocó el ajuste de Windows), abrir el Plan.
- Esperado: sin animación de desplazamiento.
- Ocurre: en el primer 150 ms siguen activas las animaciones `screen-in` (cabecera y un bloque), `enter` con desplazamiento (una sección) y animaciones de las filas.
- Evidencia: m2-pln-14.
- Se repite: 2 de 2 (comparado con la ejecución sin emular: la misma cantidad de animaciones).
- Sospecha de causa: `animate-screen-in` y `animate-in slide-in-from-top-2` sin variante `motion-reduce` en el Plan. No verificado con el ajuste real de Windows.
- Estado: abierto

### PLN-H9 · Tres formatos de fecha en el Plan y su ficha

- Tipo y gravedad: Roce · G4
- Caso: visto de paso durante `PLN-127`
- Compilación: 2.0.0-playtest.7 · Punto de control: ninguno · Persona: P0
- Pasos: mirar la fecha de salida de un juego en la fila del Plan, en su ficha y en la historia de su ficha.
- Esperado: un solo formato (§2.5).
- Ocurre: la fila dice «December 3, 2026»; la ficha, «Out on 8 December 2026» y «Out since 26 February 2016»; la historia y los selectores, «1 Dec 2026». El tooltip de la fila dice «Tuesday, December 1, 2026».
- Evidencia: m2-pln-64, m2-pln-125-130, m2-pln-28.
- Se repite: siempre.
- Estado: abierto

### PLN-H10 · Los miles se escriben de tres maneras

- Tipo y gravedad: Roce · G4
- Caso: `PLN-28`
- Compilación: 2.0.0-playtest.7 · Punto de control: ninguno · Persona: P0
- Pasos: comparar los tooltips de los chips de una fila con la ficha del mismo juego.
- Esperado: un solo formato (`1,234`).
- Ocurre: «Positive, out of 1.055.210 reviews» (separador español, y 1.055.210 frente a 1,055,189 en la ficha, que es de otro momento), «From 1849 ratings» (sin separador) y, en la ficha, «1,849 ratings» y «1,055,189».
- Evidencia: m2-pln-28, m2-v7c.
- Se repite: siempre.
- Estado: abierto

### PLN-H11 · La ficha dice «About 7303 and a half weeks» para un juego de 53 h

- Tipo y gravedad: Roce · G4
- Caso: visto de paso al abrir una ficha del Plan (`PLN-126`/`PLN-127`)
- Compilación: 2.0.0-playtest.7 · Punto de control: ninguno · Persona: P0
- Pasos: abrir la ficha de un juego salido de 53 h en una máquina con casi nada de juego.
- Esperado: una frase que se pueda creer.
- Ocurre: «About 7303 and a half weeks, at the 1h a week you give the game you are on.» (53 h a «1h a week» serían 53 semanas). La cifra viene de un ritmo casi nulo que la frase redondea a «1h».
- Evidencia: m2-v7c (captura y texto).
- Se repite: siempre (misma frase en dos fichas).
- Sospecha de causa: ritmo semanal casi cero redondeado para el texto, calculado con el valor sin redondear; no verificada.
- Estado: abierto

### PLN-H12 · «Refresh data» cuenta 11 de 12 juegos

- Tipo y gravedad: Roce · G4
- Caso: `PLN-21`
- Compilación: 2.0.0-playtest.7 · Punto de control: ninguno · Persona: P0
- Pasos: con 12 juegos en el Plan (ninguno fijado), pulsar «Refresh data» y leer el contador.
- Esperado: `0/12` (o una razón visible).
- Ocurre: `0/11` … `10/11`. Un juego del Plan no tiene Steam App ID; no se confirmó que esa sea la causa.
- Evidencia: m2-pln-20-23, m2-pln-21b.
- Se repite: 2 de 2.
- Estado: abierto

### PLN-H13 · Un SteamGridDB ID inválido guardado antes bloquea «Save changes» de «Change cover / hero»

- Tipo y gravedad: Roce · G4
- Caso: `PLN-136`
- Compilación: 2.0.0-playtest.7 · Punto de control: ninguno · Persona: P0
- Pasos: abrir «Change cover / hero» de un juego del Plan que tiene guardado un SteamGridDB ID de `-3` (lo dejó la compilación 5, ALT-20) y elegir otra portada.
- Esperado: poder guardar la portada o un aviso que lleve al campo.
- Ocurre: «Save changes» queda deshabilitado, con el aviso «Enter the ID as a whole number above 0, like 5219.»; el campo está plegado (`SteamGridDB ID -3`) y hay que desplegarlo y vaciarlo para guardar. Con el campo vacío, la portada se guardó.
- Evidencia: m2-pln-136.
- Se repite: una vez (dato antiguo).
- Estado: abierto

### Casos que están mal planteados

- **`PLN-06`:** `Alt+←` con el foco en el grupo «Plan view» mueve la selección del grupo (no es «atrás»); se comprueba con `history.back()`.
- **`PLN-18`:** los ~900 ms del ticker valen para cifras grandes; con una cifra de un dígito dura ~140 ms.
- **`PLN-71` y `PLN-83`:** «Out tomorrow» solo sale a 1 día; con 2 días la cabecera dice «Out in 2 days».
- **`PLN-113`:** no se puede ver +34 si no hay lanzamientos con interés más allá de +30.
- **`PLN-128`:** el texto de apoyo del cartel es «No confident match yet, so the building has no lines.».
- **`PLN-16`:** el alta del Plan no ofrece «Endless game»; no hay forma sencilla de tener un endless en el Plan.
- **`PLN-150`:** si la regla sigue siendo «sin gastos», ver `PLN-H4`; si ya no lo es, el esperado debe cambiar.
