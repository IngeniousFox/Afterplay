# Hallazgos de la pasada de «casos límite» (P3)

Compilación `2.0.0-playtest.18` · 2026-12-02 · Resultados en `45-p3.md` · Persona P3 (semilla `20261210`, hoy `2026-12-10`, 29 juegos, 6 en el Plan, 928 sesiones, `OTRO-PC` como segundo equipo) en `afterplay-playtest-2`. Evidencia en `D:\AfterplayPlaytest\salida\2026-12-02\m2-p3-*`.

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                                                                                                                          |
| -------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `P3-H1`  | G3       | El Journey dice 393h 3m en 2026 (Overview 392h 3m), su cabecera 2,263h 32m no es la suma de sus años y TV da 2,283h 32m y 2,021h 30m para 2026.                  |
| `P3-H2`  | G3       | Sessions suma el tiempo de la sesión abierta de otro PC (crece cada minuto) y las horas a mano: «Played 2,278h 41m» frente a 2,079h 32m; «Games 23» frente a 22. |
| `P3-H3`  | G3       | «Brightest day: 155h 13m» en Sessions (un día tiene 24 horas): las 150h a mano de un juego se suman a un día.                                                    |
| `P3-H4`  | G4       | Julio de 2025 sale con 72h 8m en Sessions y 71h 23m en Stats: el edificio cuenta la sesión de emulador sin asignar, el marcador no.                              |
| `P3-H5`  | G4       | El mismo momento sale en dos días distintos: «Started · 24 Oct» y «October 25» en la misma tarjeta; «Finished» el 31 ago en el Diary y «1 Sep» en Stats.         |
| `P3-H6`  | G4       | «Longest run» de Stats en All time dice 366 días; Sessions y Home dicen 900.                                                                                     |
| `P3-H7`  | G4       | «Title (A–Z)» pone el título con dos espacios delante el primero de la lista.                                                                                    |
| `P3-H8`  | G4       | La ficha de un juego con una sesión medida de 0 s dice que sus sesiones «were written down by hand, without a time».                                             |
| `P3-H9`  | G4       | «17 games you are playing» con 16 en Playing (un juego con dos playthroughs sale dos veces) y la ficha llama «#1» a la partida que empezó después.               |
| `P3-H10` | G4       | «Purchases vs in-game spend» dice «all 7 entries are purchases» en All time y «all 3 entries are purchases» en 2026, con una entrada de gasto dentro del juego.  |
| `P3-H11` | G4       | El día de la salida la fila del Plan dice «Out today!» y la ficha sigue con «not out yet» y «1 day to go».                                                       |
| `P3-H12` | G4       | Un final con fecha de 2030 crea el año 2030 en Stats: Compare abre con 2026 contra 2030, «7 years at a glance» llega a 2030 y Home enseña 2027 a 2029 vacíos.    |
| `P3-H13` | G4       | «Finished» pinta día y mes inventados para un final con precisión de año o desconocida («1 Jan», «14 Feb») y los cuenta en el año.                               |

Ninguna G1 ni G2. Todo lo que sale de las sesiones coincide con la base y con el oráculo en Overview (los 36 meses, los años, «Most played», estados, tramos), en las 35 fichas, en Library y en el Plan. Lo que falla es, otra vez, **cómo se reparten esas cifras entre pantallas** y las fechas que quedan a un lado o a otro de las 06:00 o del año.

Citados, sin volver a abrirlos: `P2-H5` (dólares como euros: aquí Journey «$55» frente a «€55.00»; ficha de `Pixel Garden` «€15.00»), `P2-H6` (Sessions suma horas a mano), `P2-H7` («Cost per hour» de Compare €0.29 frente a €0.31 de Overview en 2025), `P2-H14` (el «spent» del Journey no cuenta el gasto dentro del juego: €1,000,000 frente a €999,940.01) y `P2-H15` (las horas de las páginas de año de TV).

No se reproducen en la `.18`: el hallazgo candidato «Horas de 2026» (la cifra grande y la medida coinciden), «Cuota del líder en 2026» (96 % y 96 %). Sí se reproducen: terminados 2025 (3 y 4), estados (29 y 28), sesiones de G29 (2 y 1), moneda.

Casos que pasaron sin hallazgo: ver `45-p3.md`.

## Fallos

### P3-H1 · El Journey y el modo TV no cuentan las mismas horas que Overview

- Tipo y gravedad: Fallo · G3 (`STA-128`, `STA-174`; con `P2-H15` en TV)
- Caso: `STA-128`, `STA-174`
- Compilación: 2.0.0-playtest.18 · Persona: P3, reloj 2026-12-10 12:00
- Pasos: Stats › Overview, All time y 2026; Stats › Journey (cabecera y «The story of 2026»); arrancar con `--bigpicture` y abrir Journey.
- Esperado: las mismas horas por año que Overview (392h 3m en 2026) y, en la cabecera, la suma de los años.
- Ocurre: Overview 2026 «392h 3m»; Journey «2026 · 12 games, **393h 3m**» y «€1,000,000 spent» (Overview €999,940.01). Las tres cabeceras del año del Journey suman 2,277h 32m (393h 3m + 876h 9m + 1,008h 20m) y la cabecera dice **2,263h 32m**; la de TV, **2,283h 32m**. En TV, 2026 «**2,021h 30m**» (Overview 392h 3m), 2025 «**67h 2m**» (876h 9m), 2024 «**195h**» (1,008h 20m); los días y sesiones sí coinciden (174, 365, 366 días; 181, 376, 370 sesiones). En el Journey de escritorio, diciembre enseña «Elsewhere Live · 1h» (la hora de toda su vida) en un mes sin horas medidas: de ahí la hora de más en 2026.
- Evidencia: `m2-p3-stats-tabs/tab-Journey.txt` y `.png`, `m2-p3-tvj/tvj-0.txt` a `tvj-3.txt`, `m2-p3-stats-ov/ov-2026.txt`.
- Se repite: siempre
- Sospecha de causa: el mes de diciembre del Journey pinta las horas totales del juego con la sesión abierta; TV suma el «Most played» (de toda la vida) a las horas del año (sospecha).
- Estado: abierto

### P3-H2 · Sessions suma el tiempo de una sesión abierta de otro PC, y crece cada minuto

- Tipo y gravedad: Fallo · G3 (`SES-99`, `TRA-13`)
- Caso: `SES-99`, `SES-41`, `SES-42`, `TRA-13`
- Compilación: 2.0.0-playtest.18 · Persona: P3, reloj 2026-12-10 12:00 y después 12-16
- Pasos: Sessions › All time; Home; Library; ficha de `Elsewhere Live`; con el reloj al 16 de diciembre, Home.
- Esperado: «Played» = Σ `durationSec` de las sesiones cerradas (7 486 319 s = 2,079h 32m), «Games 22», y la abierta aportando 0 s (§6.4, C.3).
- Ocurre: «Played **2,278h 41m**» (2,079h 32m + 197h a mano con fecha + 2h 9m de la sesión abierta, en el marcador de ese momento), «Games **23**» (este PC 20, OTRO-PC 1: no suman). El jueves pasa de 286h 41m a 288h 51m; «Most played · Elsewhere Live 3h 10m» (la ficha dice 1h, y TV «1h played»); el año 2026 dice 394h 15m (392h 3m + la abierta); en Home, «Last two weeks: 2h 17m in 1 game», y con el reloj al 16 de diciembre «**146h 1m** in 1 game» (la sesión abierta lleva «No signal for 6 days»). La sesión abierta de otro PC, sin latido, sigue contando horas sin tope.
- Evidencia: `m2-p3-sessions/ses-top.txt`, `m2-p3-diary/diary-all.txt`, `m2-p3-sessions-dev`, `m2-p3-hom118/home.txt`.
- Se repite: siempre
- Sospecha de causa: «Played», «Most played», semana y «Last two weeks» usan «ahora» como fin de la sesión abierta; las horas a mano con fecha se suman en Sessions (`P2-H6`).
- Estado: abierto

### P3-H3 · «Brightest day: 155h 13m»

- Tipo y gravedad: Fallo · G3 (`SES-32`, `SES-109`, `STA-52`)
- Caso: `SES-109`, `SES-32`
- Compilación: 2.0.0-playtest.18 · Persona: P3
- Pasos: Sessions › All time › «What the lights say» y el Diary del viernes 1 de marzo de 2024; Stats › Overview › All time («Your biggest day»).
- Esperado: el día más cargado, 14 nov 2025 con 42h 13m (152 000 s, C.5), o al menos un día de 24 h como máximo.
- Ocurre: «Brightest day · Friday 1 March 2024 · **155h 13m**»; el Diary: «155h 13m · 2 sessions, 2 games · 150h written down by hand, with no time of day: Free Orbit» y «Free Orbit 20:00 to 23:00 · 3h». Marzo de 2024 sale con «221h 53m across 31 days» (Stats: 71h 53m). Stats dice «Your biggest day: 42h 13m on 14 Nov 2025».
- Evidencia: `m2-p3-diary/diary-all.txt`, `m2-p3-sessions/ses-top.txt`, `m2-p3-ses109`.
- Se repite: siempre
- Sospecha de causa: las horas a mano de un juego con fecha de inicio se cargan en el día de ese inicio (`P2-H6`).
- Estado: abierto

### P3-H4 · Julio de 2025: 72h 8m en Sessions y 71h 23m en Stats

- Tipo y gravedad: Fallo · G4
- Caso: `SES-141`, `SES-99`
- Compilación: 2.0.0-playtest.18 · Persona: P3
- Pasos: Sessions › All time, mes de julio de 2025; Stats › Overview › 2025, columna de julio.
- Esperado: el mismo mes. La sesión sin asignar de `EmuFalso A` (45 m, 9 jul 2025) no suma en ninguna cifra de juego (C, «Reglas»).
- Ocurre: Sessions «July 2025 · 72h 8m across 31 days»; Stats «Jul 2025, 71h 23m». La diferencia son los 45 m de la bandeja «Pending sessions». El marcador «Played» (2,278h 41m) no los cuenta: la bandeja y el edificio no se ponen de acuerdo con el marcador.
- Evidencia: `m2-p3-sessions/ses-top.txt`, `m2-p3-months`.
- Se repite: siempre
- Estado: abierto

### P3-H5 · El mismo momento sale en dos días distintos

- Tipo y gravedad: Roce · G4 (resto de `V15-2`)
- Caso: `STA-170`, `SES-141`
- Compilación: 2.0.0-playtest.18 · Persona: P3
- Pasos: Stats › Journey › septiembre y octubre de 2026; ficha de `Twin Harbor` (A); Sessions › Diary; Stats › Overview › 2024 › «Finished».
- Esperado: una fecha para un mismo evento.
- Ocurre: `Twin Harbor` empieza el 25 de octubre de 2026 a la 01:30 (la tabla B). El Journey dice «You started Twin Harbor on October 25» y, en la misma tarjeta, «Started Twin Harbor · **24 Oct**»; la ficha, «Playing since 24 Oct»; el Diary, «Saturday 24 October · 01:30 to 03:30»; el recap, «October 25». Igual con `Pixel Garden`: terminado el 1 de septiembre de 2024 a las 02:00; el Diary lo pone «Finished» el sábado 31 de agosto y Stats «Finished · 1 Sep». Las sesiones antes de las 06:00 van al día de juego anterior (regla), pero los textos y los chips no lo hacen igual.
- Evidencia: `m2-p3-stats-tabs/tab-Journey.txt`, `m2-p3-games/g-28-TwinHarbor.txt`, `m2-p3-diary/diary-all.txt`, `m2-p3-stats-ov/ov-2024.txt`.
- Se repite: siempre
- Estado: abierto

### P3-H6 · «Longest run»: 366 días en Stats, 900 en Sessions y Home

- Tipo y gravedad: Fallo · G4 (`STA-50`)
- Caso: `STA-50`
- Compilación: 2.0.0-playtest.18 · Persona: P3
- Pasos: Stats › Overview › All time › «How often you play»; Sessions › «Best run»; Home › «Last run».
- Esperado: 900 días (1 ene 2024 a 18 jun 2026), como Sessions y Home.
- Ocurre: Stats All time: «Longest run: **366 days**, from 1 Jan 2024. No countdown, no guilt.» (en 2024 son 366, en 2025, 365 y en 2026, 169). Sessions «Best run 900 d» y «900 days in a row, 1 January 2024 to 18 June 2026»; Home «Last run: 900 days in a row». La tarjeta explica que las rachas se reinician cada año, pero el rótulo de All time no lo dice.
- Evidencia: `m2-p3-stats-ov/ov-Alltime.txt`, `m2-p3-sessions/ses-top.txt`, `m2-p3-home/home-tonight.txt`.
- Se repite: siempre
- Estado: abierto

### P3-H7 · «Title (A–Z)» pone `  Spaced Out  ` el primero

- Tipo y gravedad: Fallo · G4 (`BIB-39`)
- Caso: `BIB-39`
- Compilación: 2.0.0-playtest.18 · Persona: P3
- Pasos: Library › Order › Title (A–Z).
- Esperado: orden alfabético sin contar los espacios: `Spaced Out` entre `Pixel Garden` y `The Extraordinarily…`.
- Ocurre: la lista empieza por `Spaced Out`, después `"Quote" / Back\slash`, `20482048`, `Cartridge Kid`… (el título, con sus espacios del principio, se ve recortado).
- Evidencia: `m2-p3-lib-filt2` (resultado `AZ`), `m2-p3-lib-filt2/lib-az.png`.
- Se repite: siempre
- Estado: abierto

### P3-H8 · «Written down by hand, without a time» para una sesión medida de 0 s

- Tipo y gravedad: Roce · G4 (`BIB-166`)
- Caso: `BIB-166`, `SES-19`
- Compilación: 2.0.0-playtest.18 · Persona: P3
- Pasos: ficha de `Q` (una sesión medida de 0 s el 3 mar 2025), bloque «When you played it».
- Esperado: la sesión en su día (hay inicio y fin, con fecha y hora) o un texto de «sin duración».
- Ocurre: «Its sessions were written down by hand, without a time, so they have no day on the calendar.» La fila de más arriba dice «Mon 3 Mar 2025 20:00 to 20:00 · under 1m · 0m».
- Evidencia: `m2-p3-games/g-24-Q.txt`.
- Se repite: siempre
- Estado: abierto

### P3-H9 · «17 games you are playing» con 16 en Playing; «#1» para la partida que empezó después

- Tipo y gravedad: Roce · G4 (`BIB-221`)
- Caso: `BIB-221`
- Compilación: 2.0.0-playtest.18 · Persona: P3
- Pasos: Stats › You › «Will you finish it?»; ficha de `Two Fronts`.
- Esperado: 16 juegos en curso, cada uno una vez; en la ficha, la partida vigente es la creada después (§6.4, C.4).
- Ocurre: «Showing the 6 you touched most recently, of **17 games in progress**. n = 17 games you are playing», con `Two Fronts` dos veces; Library: Playing 16. En la ficha: «A status change goes to the current playthrough, **#1**» y «Started 1 Jul 2026» (la partida creada después, que empezó el 1 de julio), pero la lista «Which» pone «#1 · 1h» (la sesión del 2 de agosto) y «#2 · 0m» y el botón dice «Merge into Playthrough 2». No se pudo saber cuál es cuál sin abrir Edit.
- Evidencia: `m2-p3-stats-tabs/tab-You.txt`, `m2-p3-games/g-30-TwoFronts.txt`.
- Se repite: siempre
- Estado: abierto

### P3-H10 · «Purchases vs in-game spend» cuenta distinto en All time y en 2026

- Tipo y gravedad: Fallo · G4
- Caso: `STA-70`, `DAT-92`
- Compilación: 2.0.0-playtest.18 · Persona: P3
- Pasos: Stats › Overview › All time y 2026, tarjeta «Purchases vs in-game spend».
- Esperado: las mismas entradas que «Total spent»: 7 compras y 1 gasto dentro del juego de −59.99 (`Whale Tower`), 3 entradas en 2026 (2 compras y 1 dentro del juego).
- Ocurre: All time, «No in-game spending logged yet: all **7** entries are purchases»; 2026, «No in-game spending logged yet: all **3** entries are purchases» (cuenta la entrada negativa, y como compra); «Total spent» (€1,000,264.99 y €999,940.01) sí incluye los −59.99. Uno de los dos textos está mal, y los dos dicen «no in-game spending».
- Evidencia: `m2-p3-stats-ov/ov-Alltime.txt`, `ov-2026.txt`.
- Se repite: siempre
- Estado: abierto

### P3-H11 · El día de la salida, la ficha sigue con «1 day to go»

- Tipo y gravedad: Roce · G4 (`PLN-86`)
- Caso: `PLN-86`, `PLN-87`
- Compilación: 2.0.0-playtest.18 · Persona: P3, reloj en 2027-03-16 y 17
- Pasos: Plan y ficha de `Unreleased Utopia` (17 mar 2027) con el reloj a las 23:31 del 16 y a las 00:03 y 00:31 del 17.
- Esperado: los tres sitios dicen lo mismo («Out tomorrow» / «Out today!»).
- Ocurre: 23:31 del 16: fila «Out tomorrow», ficha «1 day to go.» ✓. 00:03 y 00:31 del 17: fila «Out today!», ficha «On your Plan, not out yet», «Out on 17 Mar 2027» y **«1 day to go.»**.
- Evidencia: `m2-p3-planclk-d0-0003`, `m2-p3-planclk-d0-0030`, `m2-p3-setup/plan-clock.txt`.
- Se repite: siempre
- Estado: abierto

### P3-H12 · Un final con fecha de 2030 crea el año 2030

- Tipo y gravedad: Roce · G4 (`STA-121`, `STA-78`, `HOM-152`, `DAT-13`)
- Caso: `STA-121`, `STA-123`, `STA-78`, `HOM-152`, `DAT-13`
- Compilación: 2.0.0-playtest.18 · Persona: P3 (`Future Ending`, «Beaten» el 1 ene 2030)
- Pasos: Stats (pestañas de año, Compare, You); Home › In towers; Library › Last played; TV › Home.
- Esperado: una fecha futura no manda: ni pestaña de año, ni primer puesto, ni par por defecto.
- Ocurre: pestaña «2030» («Your next chapter starts here.»); Compare abre con **2026 contra 2030** («2030 has no hours to rank yet», «only share 1 comparable numbers») y, al elegir otro par, ir a Overview y volver lo pierde; «7 years at a glance» va de 2024 a 2030; Home › In towers: «Nothing went up in 2027, 2028 and 2029» y una torre de 2030; «Latest finished» de All time es `Future Ending · 1 Jan 2030`; en Library, «Last played» lo pone el primero; en TV, «Recently finished» también.
- Evidencia: `m2-p3-cmp/cmp-pair.png`, `m2-p3-stats-ov/ov-2030.txt`, `m2-p3-home/home-towers.txt`, `m2-p3-lib/lib.txt`, `m2-p3-tv2/tv-home.txt`.
- Se repite: siempre
- Estado: abierto

### P3-H13 · «Finished» inventa día y mes

- Tipo y gravedad: Roce · G4 (`STA-61`)
- Caso: `STA-61`, `STA-32`
- Compilación: 2.0.0-playtest.18 · Persona: P3
- Pasos: Stats › Overview › All time y 2025 › «Finished».
- Esperado: `Year Only` (año) solo «2025»; `Paperwork Beaten` (fecha desconocida) sin fecha.
- Ocurre: All time, «Year Only 1 Jan 2025»; 2025, «Year Only · 1 Jan» y «Paperwork Beaten · 14 Feb», y «Finished 4 in 2025» y «Beaten 4» los cuentan en 2025, mientras la cabecera «Games finished» dice 3 (la ficha de `Paperwork Beaten` dice «Beaten» sin fecha).
- Evidencia: `m2-p3-stats-ov/ov-2025.txt`, `ov-Alltime.txt`.
- Se repite: siempre
- Estado: abierto

## Ideas

Ninguna nueva.
