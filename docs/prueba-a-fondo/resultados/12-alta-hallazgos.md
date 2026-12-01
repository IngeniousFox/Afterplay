[← El plan](../README.md) · [Capítulo 12](../12-alta.md) · [Resultados de este capítulo](12-alta.md)

## Hallazgos del capítulo 12 · Añadir y planear un juego

Ids provisionales `ALT-n`; la bitácora les dará su `H-nnn`. Todos: compilación 2.0.0-playtest.5, punto de partida `40-identidad-propia-v5` (biblioteca vacía al empezar, claves reales puestas), máquina `afterplay-playtest-2`, fecha 2026-12-01. Evidencias en `D:\AfterplayPlaytest\salida\2026-12-01\<carpeta>`. Los juegos del catálogo se describen por tipo.

Resumen: 1 de gravedad G1 (ALT-11), 2 de G2 (ALT-7, ALT-9), 10 de G3 (ALT-8, ALT-10, ALT-15, ALT-17 y, de la segunda tanda, ALT-20 a ALT-25) y 18 de G4: 16 roces y 2 fallos (ALT-26, ALT-27). En total 31 fichas; ALT-20 a ALT-31 son de la segunda tanda.

### ALT-11 · «Change» tras elegir desde el escaneo deja la carpeta y el exe del juego anterior, y las sesiones van al juego equivocado

- Tipo y gravedad: Fallo · G1
- Caso: ALT-42 y ALT-43
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos:
  1. «Add game», «Scan your folders», escanear `C:\Juegos` (se elige la carpeta con el selector nativo).
  2. Elegir la carpeta «Saltmarsh Tales» (sin emparejamiento) y emparejarla a mano en el catálogo con un juego A.
  3. En la ficha resumen pulsar «Change». Vuelve a la lista del escaneo.
  4. Pasar a «Search the catalog» y elegir un juego B distinto.
  5. Mirar «Launch & install» y guardar con «Add to library».
  6. Lanzar `C:\Juegos\Saltmarsh Tales\Saltmarsh.exe` desde fuera con su ruta completa y esperar 25 s.
- Esperado: el juego B se crea sin carpeta ni exe (o lo pregunta); la sesión de la carpeta A no se asigna a B.
- Ocurre: el formulario de B trae «Executable path» `C:\Juegos\Saltmarsh Tales\Saltmarsh.exe` e «Install folder» `C:\Juegos\Saltmarsh Tales`, con «9 KB on disk». Se guardan en B (`game_installs`). Al lanzar el juego falso, el vigilante abre una sesión de 28 s asignada a B.
- Evidencia: m2-alt-42 (captura tras «Change»), m2-alt-42b (formulario y consulta a la base), sesión leída de la copia de la base.
- Se repite: siempre (una vez completa, con la carpeta confirmada por la base).
- Sospecha de causa: la del plan (`AddGameModal.tsx` 773-776 solo vacía imágenes y appid); no verificada leyendo el código.
- Estado: abierto

### ALT-7 · La nota de un alta «Unplayed» se pierde en silencio

- Tipo y gravedad: Fallo · G2
- Caso: ALT-121
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos:
  1. Elegir un juego, escribir «Regalo» en «Note · saved to status history», sin tocar nada más.
  2. «Add to library».
- Esperado: la nota se guarda o el campo no se ofrece.
- Ocurre: la línea dice «Will be added with status Unplayed»; tras guardar, `state_events` no tiene ninguna fila nueva y la nota no está en ninguna tabla leída. Sin aviso.
- Evidencia: m2-alt-71-121-125 (consulta a la base: 2 eventos en total, ambos de otro juego).
- Se repite: una vez, coincide con lo que dice el código del plan.
- Sospecha de causa: la del plan (`initialPlaythrough.ts` línea 102); no verificada.
- Estado: abierto

### ALT-9 · Esc dentro de un desplegable cierra el diálogo y descarta lo escrito

- Tipo y gravedad: Fallo · G2
- Caso: ALT-129 y ALT-130
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos:
  1. Elegir un juego, marcar «I played this before», escribir una nota.
  2. Abrir el desplegable «Platform you play on» (o «Status») y pulsar Esc.
- Esperado: solo se cierra el desplegable.
- Ocurre: el desplegable estaba abierto (campo «Type to filter…» visible) y tras Esc ya no hay diálogo; todo lo escrito se pierde. Igual con «Status».
- Evidencia: m2-alt-129, m2-alt-130.
- Se repite: siempre (2 de 2).
- Sospecha de causa: la del plan (`Dropdown.tsx` 49-52 sin `stopPropagation`); no verificada.
- Estado: abierto

### ALT-10 · Esc y clic fuera descartan el formulario escrito sin pedir confirmación

- Tipo y gravedad: Fallo · G3
- Caso: ALT-131 y ALT-132
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos:
  1. Elegir un juego, marcar «I played this before» y escribir una nota.
  2. Con el foco en la nota, pulsar Esc. Repetir haciendo clic en el fondo oscuro.
- Esperado: una pregunta antes de descartar lo escrito.
- Ocurre: el diálogo se cierra al momento; al reabrir «Add game» está vacío, en la búsqueda. El clic en el fondo se probó con eventos sintéticos sobre el velo (no un clic real), con el mismo resultado.
- Evidencia: m2-alt-131, m2-alt-132.
- Se repite: siempre (2 de 2).
- Sospecha de causa: la del plan (`modal-shell.tsx`); no verificada.
- Estado: abierto

### ALT-8 · Un doble clic en «Add to library» envía un segundo guardado que falla con un error en español

- Tipo y gravedad: Fallo · G3
- Caso: ALT-125 (visto también en ALT-78)
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos:
  1. Rellenar el formulario de un juego nuevo.
  2. Doble clic rápido en «Add to library» (dos clics del mismo botón).
- Esperado: un solo guardado; el botón queda deshabilitado con «Adding…» tras el primer clic.
- Ocurre: se crea un solo juego, pero el segundo clic llega a enviar otro guardado: la consola de la ventana recoge «[add-game] fallo guardando: … GameWriteError: El juego de IGDB … ya está en Afterplay (…)», en español. No se llegó a ver el aviso en pantalla (a los 350 ms el botón dice «Adding…» y no había aviso visible).
- Evidencia: m2-alt-71-121-125 y m2-alt-78 (`consola.json`).
- Se repite: 2 de 2.
- Sospecha de causa: no verificada.
- Estado: abierto

### ALT-15 · Un fin anterior al inicio se guarda sin aviso

- Tipo y gravedad: Fallo · G3
- Caso: ALT-86
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos:
  1. «I played this before»; Started 1-6-2023 (día) y Finished / left 1-1-2020 (día), estado Beaten.
  2. «Add to library».
- Esperado: impedirlo o avisar.
- Ocurre: se guarda `completed` 2020-01-01 y `started` 2023-06-01 sin ningún aviso.
- Evidencia: m2-alt-91 (consulta a la base).
- Se repite: una vez.
- Sospecha de causa: la del plan (`DateWithPrecisionPicker.tsx`); no verificada.
- Estado: abierto

### ALT-17 · «Add to Plan» deshabilitado sin motivo visible tras un Steam App ID inválido

- Tipo y gravedad: Fallo · G3
- Caso: ALT-66
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos:
  1. Elegir un juego, escribir «abc» en «Override Steam app ID».
  2. Cambiar el destino a «I want to play it».
- Esperado: ignorar el campo en Plan o mostrar el error.
- Ocurre: el campo se oculta, «Add to Plan» queda deshabilitado y no hay mensaje.
- Evidencia: m2-alt-p2-a.
- Se repite: una vez.
- Estado: abierto

### ALT-1 · Los ejemplos del diálogo nombran juegos comerciales reales

- Tipo y gravedad: Roce · G4
- Caso: ALT-01 y ALT-49 (y visto en el formulario)
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: abrir «Add game»; elegir un juego; abrir el formulario en modo Plan y en modo biblioteca.
- Esperado: ejemplos con nombres inventados (§2.5).
- Ocurre: el placeholder de «Search a game» da como ejemplo un juego comercial real; la descripción de «Endless game» cita dos juegos comerciales reales; el placeholder de la nota en Plan cita a una persona y un juego comercial real.
- Evidencia: m2-alt-01, m2-alt-16 (árbol de accesibilidad), m2-alt-48-pre.
- Se repite: siempre.
- Sospecha de causa: leído el texto del placeholder en `add-game/SearchStep.tsx` (campo `placeholder` del `<input>` de búsqueda); el resto, no leído.
- Estado: abierto

### ALT-2 · Hueco en blanco de unos 290 ms tras la primera tecla de la búsqueda

- Tipo y gravedad: Roce · G4
- Caso: ALT-19
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: abrir «Add game», teclear un carácter y muestrear el área de resultados cada 50 ms.
- Esperado: nunca en blanco.
- Ocurre: de 0 a ~290 ms no hay ni el vacío inicial ni esqueletos; después, esqueletos hasta ~1,1 s y resultados.
- Evidencia: m2-alt-19 (`resultado.json`, valor `muestras`).
- Se repite: 4 de 4 (m2-alt-19, m2-alt-15, m2-alt-39, m2-alt-38: de 0 a ~300 ms en blanco cada vez que se escribe tras un vacío o tras otra consulta).
- Sospecha de causa: leído en `add-game/SearchStep.tsx`: el vacío inicial solo se pinta con texto vacío y los esqueletos solo con la consulta en carga; entre el primer carácter y el fin del debounce no hay rama que pinte algo (los resultados llegan sin definir). Verificado leyendo, no probado con un cambio.
- Estado: abierto

### ALT-3 · «Clear search» deja el foco fuera del campo

- Tipo y gravedad: Roce · G4
- Caso: ALT-26
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: buscar, pulsar la X «Clear search».
- Esperado: el foco sigue en el campo.
- Ocurre: el campo se vacía y vuelve el vacío inicial, pero el foco pasa al contenedor del diálogo; teclear no escribe en el campo.
- Evidencia: m2-alt-21-22-26 y m2-alt-26.
- Se repite: 2 de 2.
- Estado: abierto

### ALT-4 · En Ctrl K, la fila del catálogo dice «Add to Plan» pero Intro añade a la biblioteca

- Tipo y gravedad: Roce · G4
- Caso: ALT-07
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: Ctrl K, escribir el nombre de un juego del catálogo que no se tiene; mirar las filas y pulsar Intro.
- Esperado: una sola palabra por acción.
- Ocurre: cada fila lleva un botón «Add to Plan», la primera lleva el símbolo de Intro y el pie dice «Enter to add it · Ctrl Enter to add it to your Plan»; Intro abre el alta en la biblioteca.
- Evidencia: m2-alt-07, m2-alt-07b.
- Se repite: siempre.
- Estado: abierto

### ALT-5 · En modo Plan la nota se llama «Note · saved to status history»

- Tipo y gravedad: Roce · G4
- Caso: visto de paso durante ALT-48
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: destino Plan, elegir un juego, mirar «Notes».
- Esperado: una etiqueta que valga para el Plan (no hay historial de estados).
- Ocurre: la nota del Plan va a `plan_entries.note`, pero el campo se titula «Note · saved to status history».
- Evidencia: m2-alt-48-pre, m2-alt-48 (base).
- Se repite: siempre.
- Estado: abierto

### ALT-6 · El selector de día muestra el mes en español en una interfaz en inglés

- Tipo y gravedad: Roce · G4
- Caso: ALT-95
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: formulario, abrir el selector de fecha en precisión Day.
- Esperado: textos en el idioma de la interfaz.
- Ocurre: la cabecera del calendario dice «dic» (abreviatura española); el botón dice «December 1, 2026» y las celdas «Tuesday, December 1st, 2026». El desplegable de mes lista «ene, feb, mar…» (m2-alt-96-97-100). El Windows de la máquina está en español; la app no sigue ese idioma en el resto de la interfaz.
- Evidencia: m2-alt-95 (captura), m2-alt-96-97-100.
- Se repite: siempre.
- Estado: abierto

### ALT-13 · Unos 7 s de esqueletos antes del error del catálogo

- Tipo y gravedad: Roce · G4
- Caso: ALT-24 y ALT-25
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: bloquear la salida de red de Afterplay con el cortafuegos de la máquina; buscar un título.
- Esperado: aviso en menos de 3 s o «sigue intentándolo».
- Ocurre: 0,3 s en blanco, 7,1 s de esqueletos y entonces «Couldn't reach the catalog — check your connection and try again.».
- Evidencia: m2-alt-24.
- Se repite: una vez.
- Estado: abierto

### ALT-14 · Las tarjetas extra de «played before» sin fecha guardan la hora del alta con precisión «día»

- Tipo y gravedad: Roce · G4
- Caso: visto de paso durante ALT-91
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: played before, dos tarjetas extra con horas y estado Dropped / Beaten, sin fechas; guardar.
- Esperado: precisión coherente con lo que se escribió (la del playthrough principal sin fecha es `unknown`).
- Ocurre: los eventos `dropped` y `completed` de las tarjetas extra salen con precisión `day` y con la hora del momento del alta (no a medianoche).
- Evidencia: m2-alt-91 (consulta a la base).
- Se repite: una vez.
- Estado: abierto

### ALT-16 · «Change» y «Choose hero» solo aparecen al pasar el ratón

- Tipo y gravedad: Roce · G4
- Caso: ALT-59
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: elegir un juego y mirar «Cover & hero image» sin mover el ratón.
- Esperado: acciones siempre a la vista (§2.5).
- Ocurre: carátula y hero se ven sin ninguna etiqueta; solo se ve el «Change» de la ficha resumen.
- Evidencia: m2-alt-p2-a (`01-sin-raton.png`), m2-alt-07b.
- Se repite: siempre.
- Estado: abierto

### ALT-18 · El aviso de «sin exe» sale en el escaneo pero no en el formulario

- Tipo y gravedad: Roce · G4
- Caso: ALT-46
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: en «Scan your folders», elegir (y emparejar a mano) la carpeta sin ejecutable.
- Esperado: el formulario muestra «No executable found — set it later if you want the watcher.».
- Ocurre: ese texto está en la fila del escaneo; el formulario deja el exe vacío sin decir nada.
- Evidencia: m2-alt-46.
- Se repite: una vez.
- Estado: abierto

### ALT-12 · Ctrl K no encuentra un juego de la biblioteca por palabras sueltas del título

- Tipo y gravedad: Roce · G4
- Caso: visto de paso durante ALT-33
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: con un juego «X: Official Soundtrack» en la biblioteca, Ctrl K y escribir «x soundtrack».
- Esperado: Ctrl K lo encuentra todo (§2.5).
- Ocurre: la paleta no lista el juego (solo «Ask your library…»).
- Evidencia: m2-alt-33.
- Se repite: una vez; no se probó con otras consultas.
- Estado: abierto

### ALT-19 · Varias palabras para lo mismo en el diálogo

- Tipo y gravedad: Roce · G4
- Caso: ALT-140
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: recorrer los textos del diálogo, de la paleta y de la página del Plan.
- Esperado: una palabra por cosa (§2.5).
- Ocurre: «Add game» frente a «Add to library», «Add to Plan» y «Plan a game»; «library» y «Library»; la nota «saved to status history» en modo Plan (ALT-5).
- Evidencia: capturas de m2-alt-01, m2-alt-03-06, m2-alt-28.
- Se repite: siempre.
- Estado: abierto

### ALT-20 · SteamGridDB ID: «-3» se guarda y «2.5» falla con un error técnico en español

- Tipo y gravedad: Fallo · G3
- Caso: ALT-61
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos:
  1. Destino «I want to play it», elegir un juego, desplegar «SteamGridDB ID».
  2. Escribir «-3» y «Add to Plan». Repetir con otro juego y «2.5».
- Esperado: rechazar lo que no sea un entero positivo, con un aviso claro.
- Ocurre: el campo es un `type=number` con mínimo 0 y la propia página lo marca inválido, pero «Add to Plan» no se deshabilita. Con «-3» se crea la entrada y `games.sgdbId` = -3 con fuente `manual`. Con «2.5» el diálogo queda abierto y sale «Couldn't add the game — Error invoking remote method 'games:createPlanned': StoreError: games.sgdbId: se esperaba un entero y llegó 2.5» (texto del main, en español, con el nombre del canal interno); además la consola de la ventana recoge un error de página sin texto (rechazo sin capturar).
- Evidencia: m2-alt-61-60 (consulta a la base), m2-alt-61c (texto del error y consola).
- Se repite: 2 de 2.
- Sospecha de causa: `ImagesField.tsx` sin validación (la del plan); no verificada.
- Estado: abierto

### ALT-21 · Gasto y horas negativos se guardan sin aviso

- Tipo y gravedad: Fallo · G3
- Caso: ALT-74 y ALT-88
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos:
  1. Elegir un juego, «Money spent» = -5, marcar «I played this before» y «Hours played · outside the app» = -10.
  2. «Add to library».
- Esperado: rechazarlo.
- Ocurre: ambos campos tienen mínimo 0 y quedan inválidos para el navegador, pero el botón sigue activo. Se guarda un `purchase` de -5 y `manualHours` = -10. La ficha del juego, en estado Beaten, dice «Not started yet».
- Evidencia: m2-alt-74-88 (consulta a la base y captura de la ficha).
- Se repite: 2 de 2.
- Sospecha de causa: la del plan (`add-game/types.ts`); no verificada.
- Estado: abierto

### ALT-22 · El texto de «Add notes» se guarda aunque se desmarque

- Tipo y gravedad: Fallo · G3
- Caso: ALT-123
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos:
  1. Marcar «Add notes», escribir un texto en el editor, desmarcar «Add notes».
  2. «Add to library».
- Esperado: no se guarda lo que ya no se ve.
- Ocurre: el editor desaparece (0 editores en la pantalla) pero `games.notes` guarda el texto.
- Evidencia: m2-alt-75-123-124 (consulta a la base).
- Se repite: una vez.
- Sospecha de causa: la del plan (`handleSave.ts`); no verificada.
- Estado: abierto

### ALT-23 · Con la tienda de Steam caída, el respaldo dice «Nothing found»

- Tipo y gravedad: Fallo · G3
- Caso: ALT-38
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos:
  1. Ventana recién cargada (sin caché de consultas). Con el cortafuegos de la máquina, bloquear la dirección de `store.steampowered.com` (una regla de salida, quitada al acabar).
  2. «Add game», buscar un título que IGDB no tiene y Steam sí.
- Esperado: un aviso de que Steam no contesta.
- Ocurre: de control, sin el bloqueo, el mismo título sale «Not in IGDB yet — found on Steam». Con el bloqueo, a los 0,57 s sale «Nothing found in IGDB or on Steam — try another title.», como si el juego no existiera.
- Evidencia: m2-alt-38d (control), m2-alt-38e (con bloqueo).
- Se repite: una vez (con una sola dirección bloqueada).
- Sospecha de causa: la del plan (`steam/store.ts` convierte cualquier error en lista vacía); no verificada.
- Estado: abierto

### ALT-24 · Un acceso directo `.lnk` se acepta como ejecutable y nunca se detecta

- Tipo y gravedad: Fallo · G3
- Caso: ALT-112
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos:
  1. En «Executable path» escribir la ruta de un acceso directo (`.lnk`) que apunta a un juego de la biblioteca (el campo se rellenó directamente, sin el selector nativo). Guardar.
  2. Abrir el acceso directo desde fuera.
- Esperado: avisar o resolver el destino del acceso directo.
- Ocurre: el alta se guarda sin aviso con la ruta del `.lnk`. Al abrir el acceso directo, el juego arranca, pero la sesión (medida) la abre el otro juego, el que tiene vinculado el `.exe`; el juego del `.lnk` no tiene ninguna sesión.
- Evidencia: m2-alt-112 y la consulta a la base de la sesión.
- Se repite: una vez.
- Estado: abierto

### ALT-25 · Con el diálogo abierto al pasar la medianoche, el día nuevo sale deshabilitado

- Tipo y gravedad: Fallo · G3
- Caso: ALT-102
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos:
  1. Reloj de la máquina a las 23:57 (servicio de hora desactivado). Abrir «Add game», elegir un juego, abrir el selector de «Purchased on»: hoy (1 de diciembre) habilitado.
  2. Con el diálogo abierto, esperar a las 00:00. Cerrar el selector y volver a abrirlo.
- Esperado: el nuevo día de hoy está habilitado (la cicatriz «el día de HOY salía deshabilitado»).
- Ocurre: el calendario sigue en diciembre; la celda «Today, Wednesday, December 2nd, 2026» está deshabilitada. Cerrando el diálogo y abriéndolo de nuevo después de las 00:00, hoy sí sale habilitado.
- Evidencia: m2-alt-102 (`resultado.json` y capturas), m2-alt-102b.
- Se repite: una vez.
- Estado: abierto

### ALT-26 · El tamaño de la carpeta no se recalcula al escribir otra ruta

- Tipo y gravedad: Fallo · G4
- Caso: ALT-115
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos:
  1. «Install directory» → «Browse» → una carpeta (9245 bytes).
  2. Cambiar el texto del campo a otra carpeta (9232 bytes) y «Add to library».
- Esperado: recalcular o vaciar el tamaño.
- Ocurre: el formulario sigue diciendo «9 KB on disk» y se guarda `installSizeBytes` = 9245 con la ruta de la otra carpeta.
- Evidencia: m2-alt-113-115b (consulta a la base).
- Se repite: una vez. Las dos carpetas pesan casi lo mismo; el dato guardado es el de la primera.
- Estado: abierto

### ALT-27 · «Cancel» no se bloquea mientras el botón dice «Adding…»

- Tipo y gravedad: Fallo · G4
- Caso: ALT-134
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: elegir un juego, pulsar «Add to library» y muestrear los botones cada 20 ms.
- Esperado: «Cancel» deshabilitado mientras guarda.
- Ocurre: entre los 22 ms y los 1121 ms el botón principal dice «Adding…» y está deshabilitado, pero «Cancel» sigue activo. No se llegó a pulsar «Cancel» a mitad de un alta real (en una promoción el diálogo se cierra en menos de 200 ms).
- Evidencia: m2-alt-134-128.
- Se repite: una vez.
- Estado: abierto

### ALT-28 · Los selectores de mes y de año bajan de 1970 sin límite

- Tipo y gravedad: Roce · G4
- Caso: ALT-98
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: en «I played this before», precisión «Month» (y luego «Year») en «Started»; pulsar la flecha izquierda del selector muchas veces.
- Esperado: el mismo límite que el día (enero de 1970).
- Ocurre: en «Month» tras 60 pulsaciones se llega a 1966; en «Year» tras 25 pulsaciones, a 1716–1727. La flecha izquierda no se deshabilita. El selector de día sí empieza en 1970 (57 años en el desplegable). El año 2027 está deshabilitado en «Year» y la flecha derecha de «Month» se bloquea en el año actual.
- Evidencia: m2-alt-96-98, m2-alt-98-99, m2-alt-99b, m2-alt-99c.
- Se repite: 2 de 2.
- Estado: abierto

### ALT-29 · La misma fecha se escribe de dos maneras: «April 17, 2024» y «17 Apr 2024»

- Tipo y gravedad: Roce · G4
- Caso: ALT-141
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: guardar un juego con fin el 17 de abril de 2024 y comparar el selector con la cabecera de su ficha.
- Esperado: un solo formato (§2.5, una palabra por cosa).
- Ocurre: el selector y el botón dicen «April 17, 2024»; la ficha dice «on 17 Apr 2024» y el contador «1 Dec» / «In your library since today».
- Evidencia: m2-alt-96-98, m2-alt-09-141 (texto de la ficha).
- Se repite: siempre.
- Estado: abierto

### ALT-30 · Las candidatas de «Choose cover» y «Choose hero image» no tienen nombre accesible

- Tipo y gravedad: Roce · G4
- Caso: visto de paso durante ALT-56 y ALT-67
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: elegir un juego y abrir «Change» de la carátula; leer el árbol de accesibilidad.
- Esperado: cada candidata con un nombre (§7.7, lo que no se alcanza o no se nombra).
- Ocurre: unos 50 botones `button` sin nombre; solo «Back» y los de abajo lo tienen. La rejilla de héroes tiene 2 columnas y 19 imágenes distintas (sin repetidas), pero no se vio «Loading more from SteamGridDB…» (ya estaban cargadas a los 2 s).
- Evidencia: m2-alt-60-67 (árbol), m2-alt-56-67b, m2-alt-56-67.
- Se repite: siempre.
- Estado: abierto

### ALT-31 · «1e3» en el gasto se guarda como 1000

- Tipo y gravedad: Roce · G4
- Caso: ALT-75
- Compilación: 2.0.0-playtest.5 · Punto de control: `40-identidad-propia-v5` · Persona: P0
- Pasos: «Money spent» con teclado «1e3»; guardar.
- Esperado: rechazarlo o mostrar 1000 antes de guardar.
- Ocurre: el campo sigue mostrando «1e3» y se guarda un gasto de 1000.
- Evidencia: m2-alt-75-123-124 (consulta a la base).
- Se repite: una vez.
- Estado: abierto

## Casos que están mal planteados

- **ALT-31:** el camino descrito (Ctrl K con el juego ya añadido) no existe: la paleta no ofrece como «Not in Afterplay yet» un juego que ya está en la biblioteca. El duplicado solo se provoca con el doble clic de ALT-125; conviene reescribirlo así.
- **ALT-33:** la paleta no ofrece juegos solo de Steam, así que el camino «planear desde Ctrl K» no se puede ejecutar. Hay que probarlo desde el diálogo, con destino Plan y el respaldo de Steam.
- **ALT-36:** dice «sin año ni géneros», pero el respaldo trae año y géneros de Steam («comes with its cover, description and genres» en la pantalla). El esperado debe ser «con los datos de Steam».
- **ALT-40:** Lantern Hollow no tiene emparejamiento en el escaneo («No match found»): el caso no se puede ejecutar con ese juego. El banco debe usar una carpeta cuyo nombre sí case (por ejemplo Tidewatch).
- **ALT-42:** «Change» tras elegir desde el escaneo no abre el catálogo, vuelve a la lista del escaneo; hay que pasar a «Search the catalog» a mano. Además la carpeta A no puede ser Lantern Hollow (sin emparejamiento): se usó otra.
- **ALT-46:** el aviso del plan está en la fila del escaneo, no en el formulario (ALT-18).
- **ALT-126 y ALT-127:** con un corte de red solo para Afterplay, «Add to library» y «Add to Plan» se guardan sin error (escriben en la base local), así que no hay forma de provocar el fallo. Si se quiere probar el camino de error hay que forzarlo de otra manera (por ejemplo bloquear la base).
- **ALT-110:** la carpeta del banco no lleva exe y mide 221 caracteres (menos que los 260 que se quieren pasar); el ayudante tampoco puede lanzar un exe con una ruta tan larga (`ENOENT`), así que solo se comprueba que se guarda, no que se detecta.
- **ALT-65:** el placeholder del campo vacío es siempre «Detect automatically»; el caso dice que puede enseñar el appid detectado.
- **ALT-119:** con `scan-cache.json` corrompido la app lo ignora y encuentra igualmente la carpeta; para llegar al aviso hay que provocar el error de otra forma.
- **ALT-89:** el campo de horas es numérico y no admite «Infinity» (ni escrito ni pegado): no hay valor que guardar.
- **ALT-102 y ALT-103:** hay que distinguir si el diálogo estaba abierto antes de la medianoche (el día nuevo sale deshabilitado, ALT-25) o se abre después (sale habilitado).
- **ALT-35:** el caso supone un «juego recién anunciado»; en el banco solo se ha encontrado un producto de Steam que no es un juego (una banda sonora). Sirve para el camino, no para el texto «recién anunciado».
