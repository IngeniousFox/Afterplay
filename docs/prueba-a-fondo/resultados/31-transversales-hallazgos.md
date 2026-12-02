# Hallazgos del capítulo 31 · Transversales

Compilación `2.0.0-playtest.10` · 2026-12-02 · Resultados en `31-transversales.md` (pasada con la biblioteca real, sin P1 ni P3).

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                                                                                                                    |
| -------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TRA-H1` | G4       | La descripción de los juegos del Plan se corta con «…».                                                                                                    |
| `TRA-H2` | G4       | Al cerrar la paleta y «Add game» con Esc, el foco no vuelve al botón.                                                                                      |
| `TRA-H3` | G4       | Library y Stats pierden la posición al volver atrás.                                                                                                       |
| `TRA-H4` | G4       | Esc cierra «Edit» sin preguntar y el borrador reaparece al reabrir.                                                                                        |
| `TRA-H5` | G4       | Pequeñas incoherencias de texto: dinero sin separador de miles, `1h27m` para lectores, dos mensajes distintos para el mismo error, un contraste de 4,41:1. |
| `TRA-H6` | G3       | Con el escalado de Windows al 125, 150 y 200 % la ventana no cabe en la pantalla.                                                                          |
| `TRA-H7` | I        | En Home, «Add game» queda a más de 30 tabulaciones y no hay salto al contenido.                                                                            |

`OVL-H6` (reducir movimiento no se recoge de Windows) **queda confirmado** en `TRA-16`: no se vuelve a abrir. Se confirma con dos medidas: `prefers-reduced-motion` sigue en falso con «Animation effects» apagado y la app reiniciada, y las animaciones activas son las mismas.

## TRA-H1 · La descripción de los juegos del Plan se corta con «…»

- Tipo y gravedad: Roce · G4
- Caso: `TRA-01` (también en `TRA-07`: a todos los tamaños)
- Compilación: 2.0.0-playtest.10 · Persona: biblioteca real
- Pasos: abrir Plan.
- Esperado: el texto informativo no se trunca (§2.5): la tarjeta se recoloca o el texto baja de línea.
- Ocurre: en la tarjeta grande de «Up next» la descripción se corta a 3 líneas (296 caracteres, 54 px visibles de 72) y en cada fila de la cola a 2 (`line-clamp`), terminando en «…» o a media frase.
- Evidencia: `m2-tra-01b\plan.png`
- Se repite: siempre
- Estado: abierto

## TRA-H2 · El foco no vuelve al botón tras cerrar la paleta ni «Add game»

- Tipo y gravedad: Roce · G4
- Caso: `TRA-05`
- Pasos: enfocar «Search games, screens and actions» (o «Add game»), abrir con Intro o Ctrl K, cerrar con Esc.
- Esperado: el foco vuelve al control que abrió.
- Ocurre: queda en el `body`, así que el siguiente Tab empieza desde arriba. En «Edit» y «Add spend» de la ficha sí vuelve.
- Evidencia: texto de la pasada (`m2-tra-05`)
- Se repite: 2 de 2
- Estado: abierto

## TRA-H3 · Library y Stats pierden la posición al volver atrás

- Tipo y gravedad: Roce · G4
- Caso: `TRA-18`
- Pasos: Library, filtro «Beaten», bajar 300 px, abrir un juego, volver.
- Esperado: misma posición y mismos filtros.
- Ocurre: el filtro se conserva pero la lista vuelve arriba. En Stats (bajada de 600 px) también. Plan y Sessions mantienen la posición.
- Evidencia: texto de la pasada (`m2-tra-18`)
- Se repite: 2 de 2
- Estado: abierto

## TRA-H4 · «Edit» se cierra con Esc sin preguntar y el borrador reaparece

- Tipo y gravedad: Roce · G4
- Caso: `TRA-24`
- Pasos: Edit de un juego, escribir en el título, Esc, abrir Edit otra vez.
- Esperado: o avisa antes de tirar lo escrito, o lo tira siempre.
- Ocurre: se cierra sin aviso y el título no cambia, pero el borrador reaparece al reabrir; al cambiar de pantalla desaparece. Dos comportamientos para la misma acción.
- Evidencia: texto de la pasada (`m2-tra-24`)
- Se repite: 1 de 1
- Estado: abierto

## TRA-H5 · Pequeñas incoherencias de texto

- Tipo y gravedad: Roce · G4
- Caso: `TRA-01`, `TRA-14`, `TRA-19`
- Ocurre:
  1. «Total spent» en Stats sale `€1001072.48` y «Average cost per hour» `€15776.28`: sin separador de miles (ya visto en `DAT-54`).
  2. En Sessions, el texto para lectores de pantalla dice `1h27m` y lo que se ve es `1h 27m` (la regla de §2.5 es `2h 30m`).
  3. Sin red, Ctrl K dice «Couldn’t reach the catalog.» (comilla curva, sin consejo) y «Add game» dice «Couldn't reach the catalog — check your connection and try again.» (comilla recta, con consejo).
  4. Home: «room for the 29 days left in 2026» (13,5 px) tiene un contraste de 4,41:1, por debajo de 4,5:1.
- Esperado: una forma de escribir cada cosa y los mínimos de contraste.
- Evidencia: `m2-tra-01`, `m2-tra-19`
- Se repite: siempre
- Estado: abierto

## TRA-H6 · La ventana no cabe con el escalado de Windows al 125, 150 y 200 %

- Tipo y gravedad: Fallo · G3
- Caso: `TRA-10`
- Pasos: escalado de Windows por usuario (125, 150, 200 %), cerrar sesión, volver a entrar, abrir Afterplay con la posición y el tamaño guardados (1300 × 820).
- Esperado: la ventana cabe en la pantalla útil y los botones de la barra se ven.
- Ocurre: a 125 % sobresale por abajo (y = 113, alto 1030 en una pantalla de 1080); a 150 % (pantalla útil de 1280 × 720) sobresale por la derecha: se pierden minimizar, maximizar, cerrar y «Add game» (solo se ve una «A»); a 200 % (960 × 540) la ventana mínima de 1000 × 700 px de CSS es mayor que la pantalla y solo se ve su esquina superior izquierda. Una ventana fuera de la pantalla sí se recoloca (`TRA-12`), pero una demasiado grande no se recorta.
- Evidencia: `m2-tra-10-150\escritorio.png`, `m2-tra-10-200\escritorio.png`
- Se repite: siempre (3 de 3 escalas)
- Sospecha de causa: el tamaño guardado no se acota al área de trabajo (`src/main/lib/windowState.ts`), y el mínimo está en píxeles de CSS.
- Estado: abierto

## TRA-H7 · En Home, «Add game» queda a más de 30 tabulaciones

- Tipo y gravedad: Idea
- Caso: `TRA-03`, `TRA-04`
- Ocurre: tras cargar Home, el primer Tab entra en el contenido («Portal 2, in your hands», «Continue»…) y el botón «Add game» de la barra queda a más de 30 pulsaciones; no hay un «saltar al contenido» ni un atajo para el alta salvo Ctrl K. Con Ctrl K › «Add game» el alta se hace entera con el teclado.
- Estado: abierto

## Casos mal especificados

- `TRA-12`: pide cambiar la resolución de la máquina; la tarjeta de vídeo de Hyper-V está en resolución única (1920 × 1080). El caso debería decir «ventana guardada fuera de la pantalla», que sí se puede.
- `TRA-09`: «Win + flecha» no se puede enviar con el ayudante; basta el tamaño de media pantalla (960), que además queda por debajo del mínimo de la app (1000 px).
- `TRA-20`: necesita una biblioteca vacía; en la máquina con la biblioteca real no se puede sin destruirla.
- `TRA-21`: no hay enlaces `<a href>` en ninguna pantalla; los externos son botones. El barrido «enlaces» debería buscar botones que abren el navegador.
