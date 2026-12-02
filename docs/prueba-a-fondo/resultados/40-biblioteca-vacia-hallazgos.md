# Hallazgos de la segunda pasada · biblioteca vacía

Compilación `2.0.0-playtest.14` · 2026-12-02 · Resultados en `40-biblioteca-vacia.md` · Punto de control `45-biblioteca-vacia-v14`

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                                                                                   |
| -------- | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `VAC-H1` | G3       | En Library vacía el «+» de la casilla «Add game» queda tapado por el texto de bienvenida y casi no se puede pulsar.       |
| `VAC-H2` | G4       | Con la biblioteca vacía, Ctrl K ofrece «Ask your library» como acción por defecto y el aviso de biblioteca vacía no sale. |
| `VAC-H3` | G4       | Las casillas fantasma de Library vacía pulsan sin fin y un haz las recorre cada 8 s, sin forma de pararlo.                |
| `VAC-H4` | G4       | Integrations dice «Welcome! … needs your own API keys» con todas las claves ya en «Configured».                           |
| `VAC-H5` | I        | «You» de Stats sin datos es una lista de ~25 filas «Needs N … to show this.»; no ofrece ningún primer paso.               |
| `VAC-H6` | G4       | Con solo un juego en el Plan, Home sigue enseñando el onboarding.                                                         |
| `VAC-H7` | G4       | Tras añadir el primer juego, Home enseña un mar vacío sin rastro de él.                                                   |
| `VAC-H8` | G4       | TV › Library vacía dice «No games under this filter.» sin filtro ni camino.                                               |

## VAC-H6 · Con solo un juego en el Plan, Home sigue enseñando el onboarding

- Tipo y gravedad: Roce · G4
- Caso: `HOM-02`
- Compilación: 2.0.0-playtest.14 · Persona: biblioteca vacía con un juego del Plan
- Pasos: Ctrl K, un juego del catálogo, Ctrl Intro; en su ficha «Pin to Up next»; ir a Home.
- Esperado: la escena con ese juego en la pila.
- Ocurre: Home dice «Your library starts here» y «Add your first game», como si no hubiera nada, aunque Plan tiene la entrada fijada. La escena solo aparece al haber un juego en la biblioteca.
- Evidencia: `m2-vac-hom02\pinned.png`, `home-plan1.txt`
- Se repite: siempre
- Estado: abierto

## VAC-H7 · Tras añadir el primer juego, Home enseña un mar vacío sin rastro de él

- Tipo y gravedad: Roce · G4
- Caso: visto de paso tras `HOM-02` (primer juego)
- Compilación: 2.0.0-playtest.14
- Pasos: con un juego «Unplayed» añadido a la biblioteca, abrir Home.
- Esperado: quien acaba de añadir su primer juego ve dónde está o qué hacer con él.
- Ocurre: la mitad de arriba de la pantalla es un cielo y un mar vacíos con «In your hands · nothing on the go»; el juego no sale en ningún sitio de Home (solo en Library y en la ficha). Las otras baldas dicen «Nothing finished yet…», «Nothing on its way.», «Nothing at the door.». Ni un «Add game» ni «Play». La persona acaba de pasar de un onboarding guiado a una escena que no le dice qué viene.
- Evidencia: `m2-vac-add1c\home-1game.png`
- Se repite: siempre
- Estado: abierto

## VAC-H8 · TV › Library vacía dice «No games under this filter.» sin filtro ni camino

- Tipo y gravedad: Roce · G4
- Caso: visto de paso durante `TVM-101`
- Compilación: 2.0.0-playtest.14
- Ocurre: TV › Library con 0 juegos: «Nothing here · No games under this filter.», sin filtro puesto y sin la frase de Home de TV («Add games from the desktop app — press F11…»). Un matiz: en TV › Home con un juego sin jugar, el rótulo es «Your library · most played 1».
- Evidencia: `m2-vac-tvm101\tv-library.txt`
- Estado: abierto

## VAC-H1 · En Library vacía el «+» de la casilla «Add game» queda tapado por el texto de bienvenida

- Tipo y gravedad: Fallo · G3
- Caso: `ALT-02`
- Compilación: 2.0.0-playtest.14 · Punto de control: 45-biblioteca-vacia-v14 · Persona: biblioteca vacía
- Pasos:
  1. Abrir Library con 0 juegos.
  2. Pulsar el «+» de la primera casilla («Add game»).
- Esperado: abre «Add game» (como el paso 3 y el botón de la barra).
- Ocurre: el bloque «Your library starts here» (`DIV relative -mt-40`) se superpone a la casilla; en el centro y en la parte baja de la casilla `elementFromPoint` devuelve ese bloque, no el botón. Solo responde la franja de arriba y las esquinas superiores. El clic de Playwright en el botón agota 8 s («intercepts pointer events»). Con un clic hecho por programa sí abre el diálogo. La etiqueta «Add game» de la casilla se ve muy tenue bajo el degradado.
- Evidencia: `m2-vac-alt02b`, `m2-vac-hom01\lib-max.png`
- Se repite: siempre
- Sospecha de causa: el `-mt-40` del bloque de bienvenida sin `pointer-events-none` (`Library.tsx`, onboarding).
- Estado: abierto

## VAC-H2 · Con la biblioteca vacía, Ctrl K ofrece «Ask your library» como acción por defecto

- Tipo y gravedad: Roce · G4
- Caso: `ARM-108`
- Compilación: 2.0.0-playtest.14 · Persona: biblioteca y Plan vacíos
- Pasos: Ctrl K y escribir «zzzzqx».
- Esperado: «Your library is empty. Add a game, or try a screen such as Plan or Settings.»
- Ocurre: la primera fila, ya seleccionada, es «Ask your library: “zzzzqx”» (Intro llamaría a Claude sobre una biblioteca sin nada) y la segunda «Add game · nothing of yours matches». El texto de biblioteca vacía (`CommandPalette.tsx`, rama «Nothing matches») no se alcanza nunca porque siempre hay esas dos filas. La puerta que más sirve a quien empieza («Add game») queda en segunda posición.
- Evidencia: `m2-vac-alt02\ctrlk-zzzzqx.png`
- Se repite: siempre
- Estado: abierto

## VAC-H3 · Las casillas fantasma de Library vacía pulsan sin fin y un haz las recorre, sin pausa

- Tipo y gravedad: Roce · G4
- Caso: `BIB-53`
- Compilación: 2.0.0-playtest.14
- Pasos: abrir Library con 0 juegos y mirar `getComputedStyle().animationName`.
- Esperado: «Add game» parpadea 4 veces y se queda quieta (WCAG 2.2.2).
- Ocurre: el parpadeo de la etiqueta sí es de 4 vueltas, pero 7 casillas llevan `attract` (2,4 s, infinito) y hay un `scan-beam` (8 s, infinito). Es movimiento continuo de más de 5 s sin control de pausa; solo se detiene con «reducir movimiento» (clase `motion-reduce`), que en Windows no se recoge (`OVL-H6`).
- Evidencia: `m2-vac-bib-onb\resultado.json` (valor `anim`)
- Se repite: siempre
- Estado: abierto

## VAC-H4 · Integrations da la bienvenida a pedir claves con todas las claves ya configuradas

- Tipo y gravedad: Roce · G4
- Caso: visto de paso durante `BIB-54`
- Compilación: 2.0.0-playtest.14
- Pasos: con la biblioteca vacía y las seis tarjetas en «Configured», «Review keys» → Settings › Integrations.
- Esperado: sin aviso de «necesitas claves», o uno que diga que ya están.
- Ocurre: arriba sigue «Welcome! To search games and fetch artwork, Afterplay needs your own API keys. Add them below…» (parece depender de la biblioteca vacía, no de las claves), y a la vez todas las tarjetas dicen «Configured». El paso 1 de Library, en cambio, dice «Your IGDB keys are in place.».
- Evidencia: `m2-vac-bib-onb\keys-text.txt` (solo texto, sin valores)
- Se repite: siempre
- Estado: abierto

## VAC-H5 · «You» de Stats sin datos es una lista de umbrales sin primer paso

- Tipo y gravedad: Idea · I
- Caso: `STA-75`
- Compilación: 2.0.0-playtest.14
- Ocurre: con 0 juegos «You» pinta unas 25 filas «Needs 20 finished or dropped games to show this.», «Needs 6 months with dated play…», etc., más el Player DNA bloqueado. No está roto ni hay gráficos vacíos, pero es una pared de requisitos sin un botón ni una frase que diga «empieza por añadir un juego». Overview, Journey, Sessions y Compare tampoco ofrecen «Add game» en su cuerpo (solo el de la barra).
- Evidencia: `m2-vac-stats-tabs\you.png`
- Estado: abierto

## Casos mal especificados

- `ARM-108`: el texto esperado solo sale si no hay ninguna fila; ver `VAC-H2`.
- `STA-75`: el caso espera que los capítulos sin tarjetas «no se pintan»; ahora se pintan como filas «Needs …».
- `STA-13`: espera «Average cost per hour —»; ahora es «No purchases logged yet.».
- `BIB-54`: el botón ya no se llama «Open Integrations» sino «Review keys».
- `BIB-56`: el texto del paso 1 ya solo habla de IGDB, así que la sospecha original (pedir SteamGridDB) ya no aplica.
