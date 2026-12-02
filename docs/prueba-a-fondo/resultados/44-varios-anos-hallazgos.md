# Hallazgos de la pasada de «varios años de datos» (P2)

Compilación `2.0.0-playtest.17` · 2026-12-02 · Resultados en `44-varios-anos.md` · Punto de control `94-persona-p2-v17` · Persona P2 (semilla `20261130`, hoy `2026-12-02`, 420 juegos, 60 en el Plan, 5279 sesiones, tres equipos) en `afterplay-playtest-2`. Evidencia en `D:\AfterplayPlaytest\salida\2026-12-02\m2-p2-*`.

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                                                                                                              |
| -------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- |
| `P2-H15` | G2       | Las páginas de año del Journey de TV cuentan horas distintas de Overview y su «Most played» enseña las horas de toda la vida.                        |
| `P2-H1`  | G3       | «Games finished» (35) y el titular «You finished 40 games» del mismo año se contradicen; Home cuenta 171 y Stats 159.                                |
| `P2-H2`  | G3       | Cada vez que se entra en Sessions se carga un tramo más del Diary y no se suelta: de 0,8 s a 2,8 s y de 31 000 a 115 000 nodos en 25 entradas.       |
| `P2-H3`  | G3       | El filtro de dispositivo «this PC» deja fuera las 11 sesiones pendientes de este mismo PC y esconde la bandeja «Pending sessions».                   |
| `P2-H4`  | G3       | Arranque con 420 juegos tras un cierre brusco: 12,3 s hasta la ventana (el tope del splash es 12 s).                                                 |
| `P2-H5`  | G3       | Overview suma los dólares como euros («Spent in 2021 €1,888.45» con $12.99 dentro) mientras el Journey los rotula con «$».                           |
| `P2-H6`  | G3       | Sessions dice «Games 352» y el Journey «372 games played» con las mismas 9,126h 1m; las sesiones medidas son 332 juegos y 8,114h 1m.                 |
| `P2-H14` | G3       | El «spent» del Journey y los recaps no cuenta el gasto dentro del juego; Overview y Compare sí (€1,470.63 frente a €1,595.54 en 2026).               |
| `P2-H7`  | G4       | «Cost per hour» de Compare no coincide con «Average cost per hour» de Overview para el mismo año (€0.91 frente a €1.09 en 2025).                     |
| `P2-H8`  | G4       | Un título de 300 caracteres se sale de su caja en la estantería de Home y en Library de TV, y es un muro de texto en los titulares de Stats.         |
| `P2-H9`  | G4       | La lista «+62» de Home (63 líneas) se sale de la ventana: su cabecera queda cortada.                                                                 |
| `P2-H10` | G4       | «On order · 4 on their way» con 7 lanzamientos en 90 días; las tres cifras de la cabecera del Plan suman 62 para 60 juegos.                          |
| `P2-H11` | G4       | La bandeja «Pending sessions» con 11 filas empuja el marcador y el edificio de Sessions fuera del primer pantallazo.                                 |
| `P2-H12` | G4       | «Hand-logged hours and spending are not tied to a device» sale dos veces en la misma pantalla de Stats.                                              |
| `P2-H13` | G4       | El papel de notas de Home y la fila de nota del Diary cortan la nota en mitad de palabra, sin puntos suspensivos.                                    |
| `P2-H16` | G4       | Con `--bigpicture` la ventana pinta el escritorio durante ~0,15–0,5 s antes de «Big Picture» y el modo TV.                                           |
| `P2-H17` | G4       | Sessions se desplaza a tirones (p95 53 ms; 49 de 433 fotogramas por encima de 50 ms) con 63 días cargados.                                           |
| `P2-I1`  | Idea     | Los 4 juegos endless en Playing que no se juegan desde hace años no salen en ninguna parte de Home; Home dice «66 on the go» y Library «Playing 70». |

Ninguna G1: las cifras que salen de las sesiones coinciden con la base en Overview, Stats por años, Sessions por dispositivo, Library y TV Library, y los recaps que escribió la app solos son ciertos. Lo que falla es **cómo se reparten esas cifras entre pantallas**.

Casos que pasaron sin hallazgo: `STA-20`, `22`, `121`, `124`, `126`, `SES-51`, `71`, `72`, `142`, `HOM-170`, `179`, `BIB-12`, `21`, `23`, `TVM-70`, `96`, `98`, `TLK-09`, `39`, `42`, `DAT-94`, `96`, `REN-09`, `10`, `12`, `13`, `15`.

## Fallos

### P2-H15 · Las páginas de año del Journey de TV cuentan horas distintas de las de Overview y su «Most played» es el de toda la vida

- Tipo y gravedad: Fallo · G2 (una cifra de tiempo que no cuadra entre pantallas; se arregla mirando Overview, pero la de TV es la que se enseña en el salón)
- Caso: `TVM-96` (visto de paso; es lo que mira el capítulo 26 con P2)
- Compilación: 2.0.0-playtest.17 · Punto de control: 94-persona-p2-v17 · Persona: P2
- Pasos:
  1. F11 (de verdad) para entrar en TV, pestaña «Journey».
  2. `AvPág` hasta cada año y leer la página: horas, juegos, sesiones y «Most played».
  3. Comparar con Stats › Overview del mismo año.
- Esperado: las mismas horas por año que Overview (y que el Journey de escritorio, que sí coincide: 2025 `1,416h 14m`) y el «Most played» del año (en 2025 Gale Road, 262h 15m).
- Ocurre:

  | Año  | TV Journey (played) | Overview (total) | Diferencia | «Most played» de TV                        | Overview                          |
  | ---- | ------------------- | ---------------- | ---------- | ------------------------------------------ | --------------------------------- |
  | 2025 | 1,538h 30m          | 1,416h 14m       | +122h 16m  | Gale Road 456h 45m                         | Gale Road 262h 15m                |
  | 2024 | 1,036h 44m          | 1,354h 18m       | −317h 34m  | Bramble Light: The Long Night 144h 31m     | QuillAtlas 372h 28m               |
  | 2023 | 1,525h 42m          | 1,525h 42m       | 0          | OrchardLegacy II 158h 52m                  | MarrowFall: Second Tide 191h 8m   |
  | 2022 | 2,041h 47m          | 1,568h           | +473h 47m  | LumenGambit: Second Tide 398h 50m          | Marrow Spire (6 %)                |
  | 2021 | 1,248h 1m           | 1,721h 48m       | −473h 47m  | Pinwheel Frontier: Director’s Cut 354h 41m | LumenGambit: Second Tide 381h 11m |

  Coinciden 2015, 2017, 2018 y 2019. Las sesiones por año sí cuadran con la base (2024: 863 y 2025: 769 sin las 2 pendientes). Parece que las horas a mano y el «Most played» se atribuyen al año de otra forma (las horas que sobran en 2022 son las que faltan en 2021, 473h 47m exactas), y que «Most played» usa las horas de toda la vida del juego.

- Evidencia: `m2-p2-tvj-years` (`p0.png` a `p9.png`), `m2-p2-stats-overview/ov-2025.png`.
- Se repite: siempre
- Sospecha de causa: la página de año de TV (`TvJourney.tsx`) no usa las mismas funciones de periodo que `yearTotals` (sospecha, sin leer).
- Estado: abierto

### P2-H1 · «Games finished» y los titulares del mismo año cuentan distinto: 35 y «40 games»

- Tipo y gravedad: Fallo · G3 (resto de `STA-H6`; dos números de la misma pantalla se contradicen)
- Caso: `STA-20` y `STA-121` (visto de paso)
- Compilación: 2.0.0-playtest.17 · Punto de control: 94-persona-p2-v17 · Persona: P2
- Pasos: Stats › Overview › 2023. Mirar «Games finished» y el titular de la derecha. Después All time, y la pantalla Home.
- Esperado: el mismo número, y 38 para «el mejor año» (2022 tiene 38 juegos acabados y 2023 tiene 35).
- Ocurre: 2023 dice «Games finished **35**» y debajo «You finished **40 games**, more than in 8 of your 9 other years». All time dice «Your best finishing year was 2023, with 40 games» (por juegos sería 2022, con 38). 2021 igual: tarjeta 23 y titular «You finished 24 games». Home enseña «On the shelves · all **171**» y torres de «40 boxes» para 2022 y 2023, mientras Stats dice 159 juegos acabados: Home y los titulares cuentan finales (una caja por final), la tarjeta cuenta juegos. En la base: 2023 tiene 40 eventos `completed` en 35 juegos; en total 171 eventos y 159 juegos.
- Evidencia: `m2-p2-stats-overview/ov-2023.png`, `ov-Alltime.txt`, `m2-p2-stats-casos/y2021`; consulta a `state_events`.
- Se repite: siempre (todos los años con juegos rejugados)
- Sospecha de causa: los titulares y Home cuentan eventos `completed`; la tarjeta ya cuenta juegos distintos desde STA-H6 (sospecha, sin leer el código).
- Estado: abierto

### P2-H2 · Sessions se hace más lenta cada vez que se entra: el Diary conserva y suma tramos

- Tipo y gravedad: Fallo · G3
- Caso: `REN-11` (visto de paso al medir los tiempos de pantalla de `REN-09`)
- Compilación: 2.0.0-playtest.17 · Punto de control: 94-persona-p2-v17 · Persona: P2
- Pasos:
  1. Recargar la ventana; ir a Settings y volver a Sessions, 25 veces seguidas.
  2. Medir el tiempo hasta pintarse y contar los nodos del DOM (`document.querySelectorAll('*').length`).
- Esperado: cada entrada igual que la primera (como en `REN-08`: los nodos se mantienen).
- Ocurre: la primera entrada tarda 0,8 s con 8808 nodos; las siguientes: 12 533, 16 306, 19 975… nodos; a la 25.ª, **2,8 s y 115 324 nodos**; el texto visible pasa de 24 130 a 51 840 caracteres en 4 entradas. Fuera de Sessions el DOM vuelve a 321 nodos. Con el Diary hecho de más de 117 000 nodos una captura de pantalla de la ventana no termina en 8 s. La pila no se suelta hasta recargar. Con la rueda, el Diary entero llega a 155 794 nodos y 573 000 px («That is all, 5279 sessions.»).
- Evidencia: `m2-p2-perf-sessions-reps/` (tiempos y nodos), `m2-p2-leak2`, `m2-p2-leak3`, `m2-p2-leak4`, `m2-p2-ses-diary`.
- Se repite: siempre
- Sospecha de causa: el número de tramos cargados del Diary vive fuera del componente y cada montaje pide uno más (sospecha). Un Diary sin ventana de renderizado (todas las filas en el DOM) lo agrava.
- Estado: abierto

### P2-H3 · Elegir «this PC» en el filtro de dispositivo quita las 11 pendientes y su bandeja

- Tipo y gravedad: Fallo · G3 (`SES-113`)
- Caso: `SES-113`
- Compilación: 2.0.0-playtest.17 · Punto de control: 94-persona-p2-v17 · Persona: P2
- Pasos: Sessions › «All devices» › «AP-PLAYTEST-2 (this PC)».
- Esperado: las pendientes de ese PC siguen a la vista (las 11 son de este PC: `deviceId` = su id) y las cifras suman 4816 sesiones y 7,397h 24m.
- Ocurre: `Sessions 4805`, `Played 7,389h 24m` y la bandeja «Pending sessions» desaparece (en «All devices» salen 11). Al elegir OTRO-PC o BOLSILLO tampoco sale, que sí es lo correcto.
- Evidencia: `m2-p2-ses-devices2/` (`dev-APPLAYTEST2thisPC.png`), consulta a `sessions` agrupada por equipo (11 sin `playthroughId`, todas de AP-PLAYTEST-2).
- Se repite: siempre
- Sospecha de causa: el filtro se aplica también a las sesiones de emulador sin asignar (sospecha; era la del caso).
- Estado: abierto

### P2-H4 · El primer arranque tras un cierre brusco con 420 juegos tarda 12,3 s

- Tipo y gravedad: Fallo · G3 (`ARM-02`, `REN-02`)
- Caso: `ARM-02`
- Compilación: 2.0.0-playtest.17 · Punto de control: 94-persona-p2-v17 · Persona: P2
- Pasos: matar la app (sin cerrarla) y abrirla; mirar las líneas `[startup]` de la consola (solo ese prefijo).
- Esperado: la ventana a la vista en menos de 12 s (`CONTENT_GATE_MAX_MS`) y no más del doble que con 53 juegos (4,3 s).
- Ocurre: `VENTANA A LA VISTA` a los **12 274 ms** (la base abierta a los 6 427 ms: 4 s abriéndola), después 5 237 y 1 531 ms; tras reiniciar Windows, 7 100 ms. Una persona que deja que Windows mate la app o apaga el PC con el juego abierto se encuentra con 12 s de logo.
- Evidencia: `m2-p2-setup` (consola filtrada en la entrada del informe), `m2-p2-tv-perf`.
- Se repite: 1 de 1 (el primero tras matar); los siguientes tardan 5 y 1,5 s
- Sospecha de causa: la recuperación del `-wal` tras matar y la caché de disco fría (sospecha).
- Estado: abierto

### P2-H5 · Overview suma los dólares como euros

- Tipo y gravedad: Fallo · G3 (`STA-33`, `STA-34`; la sospecha del plan se confirma)
- Caso: `STA-33`, `STA-34`
- Compilación: 2.0.0-playtest.17 · Punto de control: 94-persona-p2-v17 · Persona: P2 (3 compras en USD: 2021, 2022, 2024)
- Pasos: Stats › Overview › 2021, 2022 y 2024; mirar «Spent in YYYY» y «Average cost per hour». Journey › 2024 › junio.
- Esperado: no sumar divisas distintas (o convertirlas) y nunca rotular USD como €.
- Ocurre: «Spent in 2021 €1,888.45» = 1,875.46 EUR + 12.99 USD; 2022 «€1,885.46» = 1,820.47 + 64.99 USD; 2024 «€1,388.61» = 1,322.62 + 65.99 USD; All time «€9,982.14». El Journey enseña esa misma compra como «Bought LumenSpire · **$65.99** · 21 Jun». El €/h hereda el error.
- Evidencia: `m2-p2-stats-casos/y2021`, `m2-p2-journey-usd`, consulta a `spend_events`.
- Se repite: siempre
- Sospecha de causa: `src/shared/format.ts` y `yearTotals` suman `amount` sin mirar `currency` (como decía el plan).
- Estado: abierto

### P2-H6 · Las mismas 9,126h 1m salen con 352 juegos en Sessions y 372 en el Journey; la base tiene 332 con sesiones

- Tipo y gravedad: Fallo · G3 (`SES-99`)
- Caso: `SES-99`
- Compilación: 2.0.0-playtest.17 · Punto de control: 94-persona-p2-v17 · Persona: P2
- Pasos: Sessions › All time, leer el marcador; Stats › Journey, leer la cabecera; Stats › Overview › All time.
- Esperado: cifras que se expliquen: «Played» = suma de las sesiones medidas, «Sessions» y «Games» de las mismas filas.
- Ocurre: Sessions: `Played 9,126h 1m`, `Sessions 5279`, `Games 352`, `Days lit 1625`. Journey: `372 games played`, `9,126h 1m played`, `5279 sessions`. Overview: `8,114h 1m measured by Afterplay` y `9,715h 24m` en total. En la base: 5279 sesiones suman 8,114h 1m, en 332 juegos, y 1620 días de juego (06:00 a 06:00). Las 1,012h de diferencia son las horas a mano con fecha; los 20 y los 40 juegos de más son los de horas a mano con y sin fecha (el Journey dice dejar fuera las 589h sin fecha pero cuenta sus juegos). Tres totales distintos para la misma persona, sin una frase que los reconcilie.
- Evidencia: `m2-p2-ses-look/top.png`, `m2-p2-screens-max/stats-journey.png`, `m2-p2-stats-overview/ov-Alltime.txt`.
- Se repite: siempre
- Sospecha de causa: «Played» y «Games» de Sessions suman también las horas a mano con fecha; el Journey suma además los juegos con horas sin fecha (sospecha).
- Estado: abierto

### P2-H14 · El «spent» del Journey y de los recaps no cuenta lo gastado dentro del juego

- Tipo y gravedad: Fallo · G3
- Caso: `STA-33` (visto de paso), `TLK-09` (recaps)
- Compilación: 2.0.0-playtest.17 · Punto de control: 94-persona-p2-v17 · Persona: P2
- Pasos: Journey › «The story of 2026»; comparar con Overview › 2026. Leer el recap de septiembre en Sessions («Your September story»).
- Esperado: el mismo gasto, o un rótulo que diga «Purchases».
- Ocurre: Journey 2026 «**€1,470.63** spent», Overview «Spent in 2026 **€1,595.54**» (la base: 1,470.63 en `purchase` + 124.91 en `ingame_spend`). Lo mismo en 2025 (1,525.58 y 1,543.56), 2024, 2023 (1,280.67 y 1,361.61), 2022 y 2021; coinciden 2015, 2017 y 2019, sin gasto dentro del juego. El recap de septiembre dice «Total spend was €118.98» (las dos compras) frente a los €136.97 del mes. Los recaps de octubre y noviembre cuentan compras y lo dicen («bought three games… €84.97», «the one purchase of the month at €24.99»).
- Evidencia: `m2-p2-screens-max/stats-journey.txt`, consulta a `spend_events` por año y tipo, `generated_memories`.
- Se repite: siempre
- Estado: abierto

## Roces

### P2-H7 · «Cost per hour» de Compare no es el «Average cost per hour» de Overview

- Tipo y gravedad: Roce · G4
- Caso: `STA-124`
- Pasos: Overview › 2025 y 2026; después Compare 2025 contra 2026.
- Esperado: €1.09 y €1.46 (o una nota de que es otro cálculo).
- Ocurre: Compare «Cost per hour €0.91 → €1.23» («sessions + logged»); Overview «€1.09» y «€1.46». Además «What changed most» dice «n = 12 numbers» y «Side by side» «n = 13 numbers».
- Evidencia: `m2-p2-stats-casos/` (texto), `m2-p2-stats-overview/ov-2025.png`.
- Se repite: siempre
- Estado: abierto

### P2-H8 · Un título de 300 caracteres se sale de su caja o forma un muro de texto

- Tipo y gravedad: Roce · G4 (`TRA-02`)
- Caso: `TRA-02` (con los dos títulos de 300 caracteres de P2)
- Pasos: Home › On the shelves (balda de 2023/2024, caja de «70h 56m»); TV › Library (primera fila con el título); Stats › 2025 (titular de la sesión más larga); Library con «gale fall».
- Esperado: el texto no se trunca y la tarjeta se recoloca sin pisar lo de al lado.
- Ocurre: en la estantería el título (25 palabras en 14 líneas) se pinta encima de la balda de arriba, pisando «BrambleCartographer» y el rótulo de 2023; en la Library de TV baja trece líneas sobre la cabecera «Library»; en Stats el titular «Your longest sitting was 9h 1m of <título completo>, 8× your usual session» son seis líneas. En Library de escritorio, Ctrl K y Compare sale entero y sin pisar nada.
- Evidencia: `m2-p2-home-max2/d2-shelves-bottom.png`, `m2-p2-tvm70/after.png`, `m2-p2-stats-overview/ov-2025.png`.
- Se repite: siempre
- Estado: abierto

### P2-H9 · La lista «+62» de Home se sale de la ventana

- Tipo y gravedad: Roce · G4 (`HOM-06`)
- Pasos: Home › Tonight a 1920×1032 › «+62».
- Esperado: una lista que cabe en la ventana (o con su propio scroll) con su cabecera «Also in your hands» a la vista.
- Ocurre: 63 líneas en una columna de ~250 px que empieza por encima de la ventana: «Also in your hands» queda cortada arriba y la última línea («Marrow Garden Origins») abajo. No hay filtro por nombre.
- Evidencia: `m2-p2-home-hands/plus-open.png`.
- Se repite: siempre
- Estado: abierto

### P2-H10 · «4 on their way» con siete lanzamientos cerca; las tres cifras del Plan suman 62 para 60

- Tipo y gravedad: Roce · G4 (`HOM-54`, `PLN-16`)
- Pasos: Home (On order); Plan (cabecera).
- Ocurre: con siete juegos del Plan que salen en 90 días (+6, +20, +34, +59, +60, +61, +90) el camino dice «On order · 4 on their way, the next in 6 days» y no enseña los otros tres, ni dice que faltan. En el Plan, «Up next 8», «Ready 41» y «Not out yet 13» suman 62 con «60 games on your Plan» (dos de Up next están también en «Not out yet»).
- Evidencia: `m2-p2-arranque/home-max.png`, `m2-p2-screens-max/plan-top.png`.
- Se repite: siempre
- Estado: abierto

### P2-H11 · La bandeja «Pending sessions» empuja Sessions fuera del primer pantallazo

- Tipo y gravedad: Roce · G4
- Pasos: Sessions con 11 pendientes (una por emulador y año), a 1920×1032 y a 1000×731.
- Ocurre: 11 filas de ~49 px ocupan 600 px: el marcador (`9,126h 1m`) y el edificio empiezan por debajo; a 1000×731 la bandeja ocupa la ventana entera y hay que bajar para ver el Diary. No se puede plegar.
- Evidencia: `m2-p2-ses-look/top.png`, `m2-p2-min-screens/sessions.png`.
- Se repite: siempre
- Estado: abierto

### P2-H12 · «not tied to a device» sale dos veces

- Tipo y gravedad: Roce · G4 (`STA-71`)
- Pasos: Stats › Overview › 2021 › OTRO-PC.
- Ocurre: el aviso de que las horas a mano y el gasto no son de un dispositivo sale dos veces en la pantalla (capítulo y tarjeta de gasto).
- Evidencia: `m2-p2-stats-casos/overview-otro.png`.
- Se repite: siempre
- Estado: abierto

### P2-H13 · Las notas se cortan en mitad de palabra

- Tipo y gravedad: Roce · G4
- Pasos: Home › Tonight (papel «Last evening»); Sessions (fila del Diary con nota).
- Ocurre: «Probar la build d» (el papel), «Dejé la partida justo antes del jefe d ↗» (el Diary): el texto de la nota se corta a un número de caracteres, sin «…». Las notas de P2 son de hasta 1500 caracteres.
- Evidencia: `m2-p2-arranque/home-max.png`, `m2-p2-min-screens/sessions.png`.
- Se repite: siempre
- Estado: abierto

### P2-H16 · Con `--bigpicture` se ve el escritorio un momento antes del modo TV

- Tipo y gravedad: Roce · G4 (`TVM-15`)
- Pasos: arrancar con `--bigpicture --remote-debugging-port=9222` y muestrear el DOM cada 100 ms desde el enganche.
- Ocurre: a los 0,4–0,5 s la ventana tiene la interfaz de escritorio (`#/home` o `#/games` con la barra Home / Library / Plan / Sessions / Stats); a ~0,55 s «Afterplay · Big Picture»; a ~0,85 s el Home de TV. No salió nunca el estado vacío de TV («Your shelves are waiting»).
- Evidencia: `m2-p2-bigpicture/bp-home.json`, `bp-library.json`, `bp-journey.json`.
- Se repite: 3 de 3
- Estado: abierto

### P2-H17 · Sessions se desplaza a tirones

- Tipo y gravedad: Roce · G4 (`REN-11`)
- Pasos: Sessions con 63 días cargados (35 287 px); 60 pasos de rueda de 600 px.
- Ocurre: mediana 19 ms, p95 53 ms, 49 de 433 fotogramas por encima de 50 ms (máximo 81 ms). Library, Plan, Stats y la ficha, con p95 de 17 a 18 ms.
- Evidencia: `m2-p2-perf-scroll/`.
- Se repite: siempre
- Estado: abierto

## Ideas

### P2-I1 · Los endless en Playing que no se juegan no salen en Home

- Tipo: Idea
- Caso: `HOM-06`
- Observación: Home dice «In your hands · 66 on the go» y Library «Playing 70». Los 4 que faltan son los 4 endless en Playing (uno sin jugar desde hace 2123 días). Los cartuchos de «Plugged in» solo recogen lo jugado hace poco. Un endless que sigues considerando «en curso» no está a la vista en Home ni dice por qué.
- Evidencia: consulta a `games` y `state_events`; `m2-p2-home-hands/plus-open.png`.
