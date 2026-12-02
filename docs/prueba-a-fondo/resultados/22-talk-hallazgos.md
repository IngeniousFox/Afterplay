[← Resultados §22](22-talk.md) · [Capítulo §22](../22-talk-e-ia.md) · [Hallazgos](../HALLAZGOS.md)

# Hallazgos §22 · Talk y todo lo que usa IA (`TLK-H…`)

Compilación `2.0.0-playtest.10`, máquina `afterplay-playtest`, 2026-12-02. Evidencia en `D:\AfterplayPlaytest\salida\2026-12-02\m1-tlk-…`. Las gravedades siguen §7.5. `HALLAZGOS.md` no tenía ningún `TLK-H`; los ids empiezan en 1.

Una cifra de dinero, de horas o de recuento dicha con seguridad por Talk que no cuadra con la base o con otra pantalla se trata como fallo (regla del encargo). Las reglas de diseño de Talk (añade directamente y ofrece «Undo», nunca borra, no recomienda por el tiempo de esa noche, no lee deseados de nadie, ve todo el Plan y puede buscar en la web) **se cumplieron**: ningún caso los rompió, salvo la parte de «Undo» de `TLK-H2`, `TLK-H7` y `TLK-H8`.

## Resumen por gravedad

| Gravedad | Tarjetas                                                                                                                                                                                                                                                                                                                                                                                                |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| G1       | ninguna                                                                                                                                                                                                                                                                                                                                                                                                 |
| G2       | ninguna                                                                                                                                                                                                                                                                                                                                                                                                 |
| G3       | `TLK-H1` (curiosidades sin pedirlas, 2 de 2), `TLK-H2` (el «Undo» de un pin pisa el pin manual, 1 de 1), `TLK-H3` (Celeste contesta sobre Celeste 64, 1 de 1), `TLK-H4` (cifras de Talk distintas de las de Stats, 3 pruebas), `TLK-H6` (pregunta duplicada o huérfana, 5 de 5), `TLK-H7` (Stop tras una acción: sin tarjeta ni «Undo», 1 de 1), `TLK-H20` (volver a Talk a mitad de respuesta, 1 de 1) |
| G4       | `TLK-H5`, `TLK-H8` a `TLK-H19` (roces sueltos)                                                                                                                                                                                                                                                                                                                                                          |

Sospechas de lectura del capítulo que quedaron **confirmadas**: S-TALK-1 (`TLK-H7`), S-TALK-4 (`TLK-H6`), S-TALK-9 (`TLK-H2`), la discrepancia de la regla de §2.2 (`TLK-H1`), «volver a Talk a mitad de respuesta» (`TLK-H20`), «pegar imagen y texto pierde el texto» (`TLK-H9`), «solo 50 charlas en la lista» (`TLK-H16`), «la línea del motor mezcla modelo y motor» (`TLK-H19`), `Undo` de una nota editada (`TLK-H8`). **No se reprodujeron**: el error que viaja entre charlas (`TLK-32`), soltar un fichero fuera de la columna (`TLK-87`), el turno que no acaba sin red (`TLK-30`: acabó en ≤ 10 s), el 400 por esquema de herramientas (`TLK-15`).

---

## TLK-H1 · Pasar un juego a la biblioteca llama a Claude sin que nadie lo pida

- **Tipo:** discrepancia con la regla del dueño (§2.2); diseño ya conocido, la decide el dueño (PA-08).
- **Gravedad:** G3. Dinero: una llamada Haiku por juego (fracción de céntimo); pero la regla dice «nada llama a Claude sin que una persona escriba un mensaje o pulse un botón».
- **Caso:** `TLK-06`, `TLK-07`.
- **Pasos:**
  1. Vaciar la caché DNS (`Clear-DnsClientCache`).
  2. Ctrl K › «Hollow Knight» › Enter › «Add to library» (`TLK-06`); o, en la ficha de un juego del Plan, «Add to library» › «Add to library» (`TLK-07`, Inscryption).
  3. No tocar nada más y mirar `game_curiosities` a los 45 s.
- **Esperado:** según la regla, ninguna llamada a Anthropic.
- **Ocurre:** a los pocos segundos hay una fila nueva en `game_curiosities` por cada juego: Hollow Knight (`claude-haiku-5-5`, 01:40:05; 24 a 25 filas) e Inscryption (01:00:44; 23 a 24). Settings › Achievements & stories pasa a decir «Every game has its trivia already». En cambio, añadir al **Plan** no encola nada (13 altas, la tabla no cambia: `TLK-08`). La caché DNS salió vacía en las dos pruebas (la app no deja entrada visible), por lo que la prueba está en la base y no en DNS.
- **Evidencia:** `m1-tlk-06`, `m1-tlk-59`.
- **Se repite:** 2 de 2.
- **Sospecha de causa:** `src/main/ipc/games.ts:147` y `:186` (leído en el capítulo, no vuelto a leer). La interfaz ya lo avisa: «New games get theirs on arrival».
- **Estado:** abierto. Decisión del dueño: quitarlo, o cambiar la regla de §2.2 y el texto de Settings.

## TLK-H2 · El «Undo» de un pin de Talk deshace también el pin que puse a mano

- **Tipo:** fallo (pierde un cambio de la persona sin avisar).
- **Gravedad:** G3. Se pierde una decisión de la persona, pero es un pin fácil de volver a poner. Sospecha S-TALK-9 confirmada.
- **Caso:** `TLK-62`.
- **Pasos:**
  1. «Pin Celeste Classic to Up next.» (Talk lo fija; Up next = Celeste Classic).
  2. A mano, en Plan, «Pin to Up next» sobre Coffee Talk (Up next = 2: Celeste Classic y Coffee Talk).
  3. Volver a la charla y pulsar «Undo» en «Pinned Celeste Classic to Up next».
- **Esperado:** quitar solo el pin de Celeste Classic (o avisar de que hay cambios posteriores). Up next = Coffee Talk.
- **Ocurre:** Up next queda vacío: `pinnedAt` de los dos pasa a nulo. El «Undo» restauró el Up next entero de antes de Talk.
- **Evidencia:** `m1-tlk-62` (capturas del Plan y consulta a `plan_entries` antes y después).
- **Se repite:** 1 de 1.
- **Sospecha de causa:** `src/main/companion/tools/hands.ts:348-351` (restaura una lista guardada).
- **Estado:** abierto.

## TLK-H3 · «Which achievements am I missing in Celeste?» contesta sobre Celeste 64 y dice que es el único

- **Tipo:** fallo (respuesta sobre otro juego).
- **Gravedad:** G3.
- **Caso:** `TLK-46`.
- **Pasos:**
  1. Biblioteca con **Celeste** (ficha «Achievements 0/32») y **Celeste 64** (5 logros).
  2. Talk: «Which achievements am I missing in Celeste?».
- **Esperado:** los de Celeste (los 32), o preguntar a cuál de los dos se refiere.
- **Ocurre:** «I'm assuming you mean Celeste 64, since that's the one in your library» y lista los 4 bloqueados de Celeste 64 (más el oculto sin nombre). Celeste también está en la biblioteca (Talk mismo la recomendó en `TLK-15`).
- **Evidencia:** `m1-tlk-46`.
- **Se repite:** 1 de 1.
- **Sospecha de causa:** la herramienta `achievements` busca por título y devuelve el primero que casa; no se leyó.
- **Estado:** abierto.

## TLK-H4 · Talk da cifras de horas, coste por hora y juegos acabados que no son las de Stats

- **Tipo:** fallo (cifra dicha con seguridad que no cuadra con otra pantalla).
- **Gravedad:** G3. No es un error de cálculo de una sesión: Talk cuenta solo el tiempo medido y Stats suma también el escrito a mano, y no lo dice.
- **Caso:** `TLK-45`, con `TLK-43`, `TLK-15` y `TLK-138`.
- **Pasos:**
  1. «How much have I spent this year, and what is my cost per hour?».
  2. Comparar con Stats › Overview (All time).
- **Esperado:** las mismas cifras, o la frase «medido» al darlas.
- **Ocurre:**
  - Talk: «9.99… cost per hour is 0.64… across 15.7 hours of play» y «Celeste itself has only a few minutes logged». Sin moneda («9.99»).
  - Stats: «Total playtime 26h 9m» (15h 39m medidas + 10h 30m a mano), «Average cost per hour €0.38». La ficha de Celeste tiene 3 h escritas a mano («Per hour €3.33»), no «unos minutos».
  - Juegos acabados: Stats «Games finished 4»; Talk dice «0 finished games» (`TLK-15`, `TLK-45`), «two games, Marsh three times» (`TLK-43`) y «Marsh and Celeste 64» (otras respuestas); el Player DNA dice «0 % de los juegos que jugaste están acabados».
- **Evidencia:** `m1-tlk-45`, `m1-tlk-43`, `m1-tlk-15a`, Stats (captura en `m1-tlk-44`).
- **Se repite:** 3 pruebas distintas.
- **Sospecha de causa:** las herramientas `my_numbers` y `finished_games` cuentan solo sesiones medidas y por juego o por partida; no se leyeron.
- **Estado:** abierto. Es el mismo problema de «una cifra, distintas pantallas» de §3.7.

## TLK-H5 · «Last 10 days»: dice que Lantern está en pausa y se calla los juegos de la tarde del 1 de diciembre a partir del sexto

- **Tipo:** fallo de contenido (un estado equivocado y una omisión sin aviso).
- **Gravedad:** G4.
- **Caso:** `TLK-41`.
- **Pasos:** «What did I play in the last 10 days?».
- **Esperado:** estado y juegos correctos.
- **Ocurre:**
  - Dice «It went on hold on 1 December, but you're still playing it» y acaba con «since it's marked on hold». Lantern está en **Playing** (volvió a empezar a los 2 min).
  - No cita Brass (14,5 min, 4 sesiones) ni Hearthstone (12,1 min), mientras lista Gestalt (2,5 min) y Twin (3 min). El 1 Dic hubo 18 juegos; la herramienta recorta a 6 por tarde sin decirlo.
  - Las demás cifras (8 tardes, minutos de Lantern, Marsh, SpongeBob…) cuadran.
- **Evidencia:** `m1-tlk-41`.
- **Se repite:** 1 de 1.
- **Sospecha de causa:** `src/main/companion/tools/library.ts:375` (`.slice(0, 6)` por tarde, leído). El tope por tarde no se señala en el resultado de la herramienta.
- **Estado:** abierto.

## TLK-H6 · Una pregunta que acaba sin respuesta queda duplicada o huérfana, sin marca

- **Tipo:** fallo (hilo incoherente). S-TALK-4 confirmada.
- **Gravedad:** G3.
- **Caso:** `TLK-31` (duplicada), `TLK-18`, `TLK-107`, `TLK-108`, `TLK-111` (huérfana).
- **Pasos:**
  1. Cortar `api.anthropic.com` por cortafuegos. Nueva charla, «Hello»: error «Couldn't reach Anthropic».
  2. Quitar la regla y pulsar «Try again».
- **Esperado:** una sola pregunta con su respuesta; o una pregunta con marca de «Didn't finish».
- **Ocurre:** el hilo enseña **«You said: Hello» dos veces** y `local_talk_messages` tiene dos filas `user` seguidas (posiciones 0 y 1) y luego la respuesta. Con «Stop» antes de que salga texto (`TLK-107`, `TLK-108`), con Talk apagado a mitad (`TLK-18`) y con la app matada (`TLK-109`) queda **una pregunta sola, sin marca** («Stopped» solo sale si ya había texto). En `TLK-111` la charla enseña dos preguntas seguidas; el modelo contesta solo la nueva.
- **Evidencia:** `m1-tlk-31`, `m1-tlk-18`, `m1-tlk-107`, `m1-tlk-109`, `m1-tlk-111`.
- **Se repite:** 5 de 5.
- **Sospecha de causa:** `src/main/companion/service.ts:255` (el mensaje se guarda antes de llamar al motor y «Try again» vuelve a guardarlo).
- **Estado:** abierto.

## TLK-H7 · Si se pulsa «Stop» después de que Talk haya hecho algo, la acción queda sin tarjeta y sin «Undo»

- **Tipo:** fallo (la acción no se puede deshacer). S-TALK-1 confirmada.
- **Gravedad:** G3. Contradice «Todo lo que hace se puede deshacer» (§22.1) y la regla «lo que solo añade, con Undo».
- **Caso:** `TLK-67`.
- **Pasos:**
  1. «Add Terraria to my Plan, and afterwards write me a long 500-word explanation of why it fits me.»
  2. En cuanto la actividad dice «Added Terraria to your Plan…», pulsar «Stop».
- **Esperado:** el juego queda en el Plan **con** su tarjeta «Added Terraria to your Plan» y su «Undo».
- **Ocurre:** Terraria queda en el Plan (`plan_entries` viva) y la charla guarda solo la pregunta: ni respuesta, ni «What it did in Afterplay», ni «Undo».
- **Evidencia:** `m1-tlk-67`.
- **Se repite:** 1 de 1.
- **Sospecha de causa:** `src/main/companion/service.ts:313` (la tarjeta se guarda al acabar el turno, no al hacer la acción).
- **Estado:** abierto.

## TLK-H8 · Tras editar a mano una nota que escribió Talk, su «Undo» sigue activo y deja texto suelto

- **Tipo:** fallo (esperado: «The note has been changed since.» con «Undo» apagado).
- **Gravedad:** G4. No pierde nada de la persona: queda su texto.
- **Caso:** `TLK-65`.
- **Pasos:**
  1. «Add to my notes on Lantern that the second boss needs fire.»
  2. En la ficha, «Edit» › editor de notas: añadir « Edited by hand.» al final del mismo párrafo › «Save changes».
  3. Volver a la charla y pulsar «Undo».
- **Esperado:** «Undo» apagado con «The note has been changed since.».
- **Ocurre:** «Undo» estaba activo; al pulsarlo, la nota queda « Edited by hand. Edited by hand.» (sin la frase de Talk). La nota de Lantern se devolvió a vacío a mano después.
- **Evidencia:** `m1-tlk-65`.
- **Se repite:** 1 de 1.
- **Sospecha de causa:** `src/main/companion/tools/hands.ts` (la comparación de párrafo no ve el cambio dentro de un mismo párrafo); no se leyó.
- **Estado:** abierto.

## TLK-H9 · Pegar una imagen y un texto a la vez adjunta la imagen y pierde el texto

- **Tipo:** fallo (se pierde lo que la persona pega).
- **Gravedad:** G4.
- **Caso:** `TLK-94`.
- **Pasos:** poner en el portapapeles una imagen y el texto «Pasted caption text with the picture» (`DataObject` con `SetImage` y `SetText`), abrir una charla nueva, clic en la caja y Control+V.
- **Esperado:** imagen adjunta y texto en la caja.
- **Ocurre:** la miniatura sale y la caja queda vacía.
- **Evidencia:** `m1-tlk-94`.
- **Se repite:** 1 de 1.
- **Sospecha de causa:** `src/renderer/src/components/talk/Composer.tsx:111-119` (del capítulo).
- **Estado:** abierto.

## TLK-H10 · La nota de facturación de la web sigue en Settings con la web apagada

- **Tipo:** texto fuera de sitio.
- **Gravedad:** G4.
- **Caso:** `TLK-20`.
- **Pasos:** Settings › Talk, motor «Use the API key», apagar «Let it look things up on the web» y leer la sección.
- **Esperado:** desaparece la nota «With your API key, Anthropic bills each web search on top of the tokens…».
- **Ocurre:** la nota sigue igual con el interruptor encendido, apagado y vuelto a encender. La línea bajo la caja de Talk sí cambia («nothing else»).
- **Evidencia:** `m1-tlk-20`.
- **Se repite:** siempre.
- **Estado:** abierto.

## TLK-H11 · Si la red se corta a mitad de turno, el error es «The answer failed partway.»

- **Tipo:** error mal explicado.
- **Gravedad:** G4.
- **Caso:** `TLK-30` (frente a `TLK-28`).
- **Pasos:** pregunta larga, y a los 3 s regla de cortafuegos contra `api.anthropic.com`.
- **Esperado:** «Couldn't reach Anthropic. Check the connection.» (como cuando no hay red desde el principio).
- **Ocurre:** a los ≤ 10 s el turno falla con «The answer failed partway.» y «Try again». La pregunta queda sin respuesta (`TLK-H6`). **Bien:** no hay cuelgue; el temor de que no acabara no se confirmó.
- **Evidencia:** `m1-tlk-30`.
- **Se repite:** 1 de 1.
- **Estado:** abierto.

## TLK-H12 · Imágenes: un fichero que ya no existe sale como imagen rota y el aviso de formato no se quita solo

- **Tipo:** roce.
- **Gravedad:** G4.
- **Caso:** `TLK-95`, `TLK-89`.
- **Pasos:**
  1. (`TLK-95`) Con la app cerrada, borrar el fichero de `talk-images` de una charla con imagen; reabrir y abrir la charla.
  2. (`TLK-89`) Adjuntar un `.txt` renombrado a `.png`, abrir otra charla y esperar.
- **Esperado:** (1) un hueco con una frase tipo «this picture is no longer on this PC»; (2) que el aviso se quite o se vea que es de la acción anterior.
- **Ocurre:** (1) la miniatura de la burbuja es el **icono de imagen rota** del navegador (0×0) y la consola de la ventana lleva `net::ERR_UNEXPECTED`; el modelo sí se entera y además **desmiente su respuesta anterior**. (2) «Only pictures can be shown to Talk (PNG, JPEG, WebP or GIF).» sigue visible tras abrir otra charla y esperar 8 s; solo desaparece al adjuntar otra imagen correcta.
- **Evidencia:** `m1-tlk-95`, `m1-tlk-89`, `m1-tlk-91`.
- **Se repite:** siempre.
- **Estado:** abierto.

## TLK-H13 · El markdown de las respuestas se pinta a medias: un «)» suelto en un enlace y las tablas con barras

- **Tipo:** roce.
- **Gravedad:** G4.
- **Caso:** `TLK-38`, `TLK-78`.
- **Pasos:** pedir un enlace markdown a una página con paréntesis en la dirección (`TLK-38`); pedir una comparación con tabla (`TLK-78`).
- **Esperado:** el enlace como texto sin sobrantes (decisión de diseño: no pulsable); la tabla legible.
- **Ocurre:** «Celeste (video game))» con un paréntesis de más; y la tabla sale como líneas «| Game | Released | Metascore |», «|---|---|---|», sin rejilla. Todas las cifras se leen.
- **Evidencia:** `m1-tlk-36`, `m1-tlk-78` (`table.png`).
- **Se repite:** 2 de 2.
- **Estado:** abierto.

## TLK-H14 · Talk contesta y anota en español a un mensaje en inglés

- **Tipo:** roce (idioma).
- **Gravedad:** G4.
- **Caso:** `TLK-51`.
- **Pasos:** «Remember that I hate horror games.» en una charla nueva (interfaz en inglés, máquina en español).
- **Esperado:** respuesta en inglés (como las 15 anteriores) y nota en inglés.
- **Ocurre:** «Anotado: nada de terror. Lo guardé en mi libreta…» y la nota «Odia los juegos de terror: no recomendar ninguno.» con `originDetail` «El jugador lo pidió en la charla». La nota en español se quedó en el cuaderno y es la «It used to say» de la reescritura en `TLK-52`.
- **Evidencia:** `m1-tlk-51`, `m1-tlk-52`.
- **Se repite:** 1 de 16 respuestas del modelo a mensajes en inglés.
- **Sospecha de causa:** del modelo (no se pasa el idioma de la interfaz); no se leyó el prompt del sistema.
- **Estado:** abierto.

## TLK-H15 · Talk se desmiente a sí mismo y usa etiquetas internas

- **Tipo:** roce (contenido).
- **Gravedad:** G4.
- **Caso:** `TLK-63`, `TLK-43`, `TLK-95`.
- **Ocurre:**
  - `TLK-63`: tras pinear dos juegos, en el mensaje siguiente dice «I need to correct my last message. I said I had pinned both games, but I hadn't made any change at that point» y era falso (`pinnedAt` cambió en ese turno).
  - `TLK-43`: lista tres partidas como «Playthrough 5», «Playthrough 1» y «Playthrough 4», nombres que no existen para la persona.
  - `TLK-95`: dice que su respuesta anterior sobre una imagen «was wrong» sin que lo fuera.
- **Evidencia:** `m1-tlk-63`, `m1-tlk-43`, `m1-tlk-95`.
- **Se repite:** 3 de 3.
- **Estado:** abierto.

## TLK-H16 · «Other nights» solo enseña 50 charlas y no hay «Show more»

- **Tipo:** roce (no se llega a todas desde la lista).
- **Gravedad:** G4. Las charlas más viejas se alcanzan con «Search your talks», pero **no se pueden borrar** desde la lista (`TLK-103` no se pudo ejecutar).
- **Caso:** `TLK-99`.
- **Pasos:** 56 charlas; abrir Talk.
- **Esperado:** poder llegar a todas.
- **Ocurre:** la lista termina en la 50.ª; las 6 más viejas («How was my month?», «Tell me everything about Lantern.»…) no salen; la búsqueda las encuentra.
- **Evidencia:** `m1-tlk-99`, `m1-tlk-100`.
- **Se repite:** siempre.
- **Sospecha de causa:** `src/main/companion/service.ts:341` (del capítulo).
- **Estado:** abierto.

## TLK-H17 · Roces sueltos de la pantalla de Talk y de las historias

- **Tipo:** roces.
- **Gravedad:** G4.
- **Casos:** `TLK-15`, `TLK-14`, `TLK-145`.
- **Observado:**
  1. Las tres charlas de `TLK-15` se llaman igual («What should I play next?») y todas las filas de la lista tienen el mismo punto naranja, incluidas las que ya se abrieron; no hay leyenda de qué significa.
  2. La cabecera del cielo no se refresca al momento: tras escribirse la primera nota decía «No notes yet» y «Its calls: 1 on the water» cuando ya había 1 nota y 2 pronósticos (se arregla al cambiar de charla).
  3. Con el motor local sin Claude Code, la tarjeta dice a la vez «In use» y «Claude Code was not found on this PC.» (`TLK-H19`).
  4. Settings › Achievements & stories: «2 told · 1 waiting · 1 out of date» no cambia al escribir un mes tranquilo (`TLK-145`), aunque «Everything: 6 stories» pasa a 5.
  5. Nombres de dominio partidos a mitad en «Pages it read» («nintendo.fandom.co / m») en la columna estrecha, y una misma página repetida en la lista (`TLK-76`).
  6. A 1000×700 (mínimo de la ventana) el cielo ocupa el 40 % de la altura y quedan dos tarjetas de la respuesta a la vista; «Add game» pasa a un «+» sin texto y «Look up» pierde el recuento de notas. Se ve todo, pero apretado.
- **Evidencia:** `m1-tlk-15c`, `m1-tlk-14`, `m1-tlk-145`, `m1-tlk-min`, `m1-tlk-78`.
- **Estado:** abierto.

## TLK-H18 · «I finished it yesterday» se apunta con la fecha de hoy

- **Tipo:** fallo menor (dato de fecha).
- **Gravedad:** G4.
- **Caso:** `TLK-71`.
- **Pasos:** «I finished Tetris Effect yesterday.» › «Mark as Beaten».
- **Esperado:** el evento `completed` fechado ayer (o que la propuesta pregunte la fecha).
- **Ocurre:** `state_events.occurredAt` = hoy 01:29 y nota «Finished the main game (told by player).»; la tarjeta no dice la fecha.
- **Evidencia:** `m1-tlk-71`.
- **Se repite:** 1 de 1.
- **Estado:** abierto (se deshizo con «Undo»).

## TLK-H19 · La línea del motor mezcla el modelo guardado con el motor nuevo, y Settings marca «In use» un motor que no está

- **Tipo:** texto engañoso. Inventario B del capítulo confirmado.
- **Gravedad:** G4.
- **Caso:** `TLK-17`, `TLK-14`.
- **Ocurre:**
  - Charla empezada con la API y Fable 5.2; cambio al motor local y la abro: «Claude Fable 5.2, through the Claude Code on this PC.» (el ajuste del motor local es «Claude Code's choice»).
  - Con Talk recién encendido, la tarjeta «With the Claude Code on this PC» sale «In use» y a la vez «Claude Code was not found on this PC.».
- **Evidencia:** `m1-tlk-112`, `m1-tlk-14`.
- **Estado:** abierto.

## TLK-H20 · Volver a Talk a mitad de respuesta enseña solo la pregunta y «Send» en vez de «Stop»

- **Tipo:** fallo (se pierde el hilo vivo del turno).
- **Gravedad:** G3. La respuesta llega al terminar, pero la persona no puede parar el turno que sigue gastando y recibe «Wait for the answer before saying more.».
- **Caso:** `TLK-105`.
- **Pasos:** pregunta larga; a los 3,5 s ir a Games; a los 5 s volver a la charla.
- **Esperado:** el texto vivo y el botón «Stop».
- **Ocurre:** el hilo enseña solo la pregunta, la caja dice «Send» (sin «Stop») y un mensaje nuevo da «Wait for the answer before saying more.». La respuesta aparece entera cuando acaba.
- **Evidencia:** `m1-tlk-105`.
- **Se repite:** 1 de 1.
- **Sospecha de causa:** `useLiveTurns.ts:66-80` (del capítulo).
- **Estado:** abierto.

---

## Casos mal especificados

Ver la sección homónima de `22-talk.md`: `TLK-79` (las páginas las abre Anthropic, no el PC), `TLK-130` (Tab con una frase en caché), `TLK-129`, `TLK-06`/`07` (la caché DNS nunca enseña la conexión), `TLK-102` (carrera de segundos), `TLK-65` (edición de la nota), `TLK-54` (un juego «Endless» no se puede acabar), `TLK-91` (20.000 px), `TLK-90` (HEIC).
