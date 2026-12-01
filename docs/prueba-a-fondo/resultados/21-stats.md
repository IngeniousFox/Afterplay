[← El plan](../README.md) · [Capítulo 21](../21-stats.md) · [Hallazgos de este capítulo](21-stats-hallazgos.md)

# Resultados del capítulo 21 · Stats (`STA`)

Fecha: 2026-12-01 · Compilación: `2.0.0-playtest.10` · Máquina: `afterplay-playtest` · Evidencia: `D:\AfterplayPlaytest\salida\2026-12-01\sta-*` (en la tabla, solo el sufijo)

Juegos, sin títulos reales: «juego A» es el vinculado a `Lantern Hollow` (el de más horas), «juego B» el vinculado a `Saltmarsh Tales`, «juego E» el vinculado a `Brassline`, «juego F» el vinculado a `Hearthline`, «juego C» el infinito (3 h a mano y la compra de 9,99 EUR), «juego D» uno con 0,5 h a mano y «juego del Plan» el que está en el Plan sin sesiones.

Estado: **parcial, hasta el final del capítulo**. Los 175 casos tienen fila. La máquina tiene datos orgánicos (no el conjunto P3 del plan): un solo año (2026), un solo dispositivo, 194 sesiones vivas, una compra, cero logros, Plan de 2. Por eso muchos casos de variantes (umbrales, dos años, dos PC, divisas) quedan como «no ejecutado» con su motivo. Los valores esperados se calcularon con `consulta.mjs` sobre la copia de la base.

## Cuentas exactas

| Resultado     | Casos |
| ------------- | ----: |
| Casos totales |   175 |
| Ejecutados    |    97 |
| OK            |    81 |
| FALLA         |     6 |
| ROCE          |     3 |
| BLOQ          |     7 |
| N/A           |     1 |
| No ejecutado  |    77 |

«Ejecutados» = OK + FALLA + ROCE + BLOQ. Un OK con la nota «parcial» significa que lo observado cumple el esperado pero no se pudo probar la variante o el detalle que el caso nombra.

## Datos de partida (calculados de la base, no del plan)

- Sesiones vivas: 194, todas `measured`, 55 554 s = 15 h 25 m 54 s (15,432 h). 3 de 0 s, 192 de menos de 30 m, 1 de 2 a 4 h (7 314 s), 1 de más de 4 h (35 982 s = 9 h 59 m 42 s, del 1 dic 14:01 al 2 dic 10:01).
- Horas a mano: 10,5 h (7 h en un juego con 5 partidas, 3 h en un juego infinito sin fecha, 0,5 h). Total = 15 h 26 m + 10 h 30 m = 25 h 56 m.
- Por día (hora local): 1 dic 181 sesiones y 12,609 h; 30 nov 0,104 h; 29 nov 0,061 h; 2 dic (futuro respecto al reloj de la máquina, 22:30 del 1 dic) 3 sesiones y 2,324 h; el resto, 7 días sueltos de 1 a 3 sesiones.
- Estados: 21 `started`, 4 `completed`, 2 `dropped`, 1 `on_hold` (sin borrados). Gasto: una compra de 9,99 EUR. Logros desbloqueados: 0. Dispositivos: 1.
- Estas cifras cambian si se vuelve a ejecutar el banco: las pruebas de Home y Sessions añadieron sesiones el mismo día.

## Casos

### §21.3.1 Contenedor, pestañas y URL

| Caso     | P   | Resultado | Lo observado                                                                                                                                                                                                                        | Evidencia                          |
| -------- | --- | --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `STA-01` | 1   | OK        | Desde Home el enlace «Stats» abre `#/stats` con la cabecera «Stats» y los botones «Overview», «You», «Compare», «Journey»; «Overview» con `aria-pressed=true`. 0 errores de consola.                                                | `b01`                              |
| `STA-02` | 2   | OK        | Los clics dejan `#/stats?tab=you`, `?tab=compare`, `?tab=journey`; «Overview» vuelve a `#/stats` sin `tab`.                                                                                                                         | `b01`                              |
| `STA-03` | 2   | OK        | Library → Stats → You → Compare → Journey y atrás (`history.back()`; Alt+← del conductor no llega al navegador): vuelve a `#/library`, no a la pestaña anterior.                                                                    | `b02`                              |
| `STA-04` | 2   | OK        | `#/stats?tab=compare` abre Compare.                                                                                                                                                                                                 | `b01`                              |
| `STA-05` | 3   | OK        | Desde Home, `#/stats?tab=xyz` abre Overview; 0 errores de consola. Si ya se está en Compare y se cambia el hash a `?tab=xyz` se queda en Compare.                                                                                   | `b01`, `b02`                       |
| `STA-06` | 2   | ROCE      | Con 2026 elegido y «Open <juego A>» abierto, atrás deja «All time»: el año se pierde, como dice el plan. Roce a enseñar.                                                                                                            | `b04`                              |
| `STA-07` | 2   | OK        | Ctrl K + «Stats» ofrece «Stats › Overview / You / Compare / Journey». Elegir «You» no concluyó (la paleta conservaba texto de un caso anterior).                                                                                    | `b04`, `b17`                       |
| `STA-08` | 2   | OK        | Placeholder «Filter Stats by game, or jump to a screen…»; con el título del juego E y Enter abre `#/stats?game=<id>` (GameStats de ese juego).                                                                                      | `b04`                              |
| `STA-09` | 2   | ROCE      | Con GameStats abierta, Ctrl K no ofrece «All games»: solo juegos (con el texto «All», ninguna acción). La vuelta a Overview es el botón «All games» de la propia página. Caso mal planteado.                                        | `b17`, `b18`                       |
| `STA-10` | 3   | ROCE      | La ventana no baja de 1 016 px y el umbral cuenta el ancho útil (ventana de 1 280 = 1 264 px). A 1 263 y 1 264 px útiles las pestañas no llevan iconos (captura). No se capturó 1 279/1 280 de ancho útil (ventana de 1 295/1 296). | `w1279`, `w1280`, `w1295`, `w1296` |
| `STA-11` | 2   | OK        | Diez clics en pestañas en 1,5 s: termina en Journey, con contenido y 0 errores.                                                                                                                                                     | `b02`                              |
| `STA-12` | 2   | OK        | Con el ratón sobre «Stats» en Home 1 s y clic, Overview (con «Total playtime») pinta en 35 ms.                                                                                                                                      | `b02`                              |

### §21.3.2 Overview: selector de año, dispositivo y hero

| Caso     | P   | Resultado    | Lo observado                                                                                                                                                                                                                                                             | Evidencia      |
| -------- | --- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- |
| `STA-13` | 1   | no ejecutado | Hace falta una biblioteca vacía; la máquina tiene 20 juegos y no se borran.                                                                                                                                                                                              | —              |
| `STA-14` | 1   | OK           | «Total playtime 25h 56m»; esperado de la base: 55 554 s + 10,5 h = 25,93 h = 25 h 56 m.                                                                                                                                                                                  | `ov`           |
| `STA-15` | 1   | OK           | «15h 26m measured by Afterplay» (base 15 h 25 m 54 s) y «10h 30m logged by hand or imported» (base 10,5 h).                                                                                                                                                              | `ov`           |
| `STA-16` | 2   | OK           | «3h of the hand-logged time have no date, so they count here and in no single year. Give a playthrough a start or end date to place its hours.»; base: 3 h a mano del juego infinito sin fecha.                                                                          | `ov`           |
| `STA-17` | 3   | no ejecutado | Variante de 59 min sin fecha: no hay datos para montarla sin tocar juegos.                                                                                                                                                                                               | —              |
| `STA-18` | 2   | OK           | Con 2026: «2026, still being written». La etiqueta del año anterior no se vio: no hay otro año.                                                                                                                                                                          | `b03`          |
| `STA-19` | 1   | OK           | 2026: «Games played 17» (16 juegos con sesiones + 1 con horas a mano fechadas), «Games finished 4» (4 `completed`), «Spent in 2026 €9.99» (base: 9,99 EUR); «Average cost per hour €0.44» = 9,99 / 22,93 h.                                                              | `b03`, `y2026` |
| `STA-20` | 2   | no ejecutado | Hace falta actividad en dos años; solo hay 2026.                                                                                                                                                                                                                         | —              |
| `STA-21` | 2   | OK           | Con 2026 (el año más antiguo y único) no hay comparación bajo las cifras.                                                                                                                                                                                                | `b03`          |
| `STA-22` | 2   | no ejecutado | «More years» no existe con un año.                                                                                                                                                                                                                                       | —              |
| `STA-23` | 2   | no ejecutado | Habría que dar de alta un «Beaten» de 2019 en un juego añadido; no se añadieron juegos.                                                                                                                                                                                  | —              |
| `STA-24` | 2   | OK           | Con un solo dispositivo no hay selector de dispositivo.                                                                                                                                                                                                                  | `ov`           |
| `STA-25` | 2   | no ejecutado | Hace falta un segundo PC con sesiones.                                                                                                                                                                                                                                   | —              |
| `STA-26` | 2   | no ejecutado | Hace falta un segundo PC con sesiones.                                                                                                                                                                                                                                   | —              |
| `STA-27` | 2   | OK           | «<juego A> leads your archive.»; base: 14,371 h, el que más (55 %).                                                                                                                                                                                                      | `ov`           |
| `STA-28` | 2   | OK           | En 2026 el líder tiene el 63 % de las horas del año y el titular es «A deep dive into <juego A>.» (≥ 45 %). Las variantes de 44/45 % no se montaron.                                                                                                                     | `y2026`        |
| `STA-29` | 2   | OK           | «Open <juego A>» en «Most played» abre `#/games/<id del juego A>`.                                                                                                                                                                                                       | `b04`          |
| `STA-30` | 2   | OK           | «Period headlines» muestra 3 líneas (sesión más larga, mes más ocupado, «<juego A> took 63% of your hours.»). El popover «How these are picked» no se leyó.                                                                                                              | `y2026`        |
| `STA-31` | 2   | no ejecutado | Variante de solo dos años con datos: no se puede montar.                                                                                                                                                                                                                 | —              |
| `STA-32` | 1   | OK           | Hero «Games finished 4», «Status changes › Beaten 4» y «Finished 4 in 2026» coinciden. La sospecha de `unknown` no se reproduce: ningún `completed` tiene precisión `unknown`. Pero «Games finished 4» cuenta finales, no juegos: el juego B sale tres veces (`STA-H6`). | `ov`, `y2026`  |
| `STA-33` | 1   | no ejecutado | Solo hay compras en EUR; para USD habría que dar de alta un juego con gasto.                                                                                                                                                                                             | —              |
| `STA-34` | 1   | no ejecutado | Idem: solo hay una compra en EUR.                                                                                                                                                                                                                                        | —              |
| `STA-35` | 2   | OK           | Juego sin gasto y 0,24 h: «€0.00»; el de 3 h y 9,99 EUR: «€3.33» (9,99 / 3). No hay un juego caro con 0 h (ver `STA-152` para 0 h).                                                                                                                                      | `b13`, `b04`   |

### §21.3.3 Overview › «When you played»

| Caso     | P   | Resultado    | Lo observado                                                                                                                                                                                                         | Evidencia     |
| -------- | --- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `STA-36` | 1   | BLOQ         | El conductor desplaza la página al pasar el ratón y la ficha no se capturó. La celda lleva `aria-label` «Tuesday, 1 Dec 2026: 12h 37m, <juego A>, <juego E> and 14 more. Open in Sessions»; horas = base (12,609 h). | `b05`, `b07`  |
| `STA-37` | 1   | OK           | La sesión de 10 h (1 dic 14:01 → 2 dic 10:01) se cuenta entera en el día de inicio en el mapa (1 dic = 12 h 37 m); la tarjeta A1 trae el pie «Sessions that cross midnight paint both days.».                        | `ov`, `b05`   |
| `STA-38` | 2   | no ejecutado | Hace falta un maratón a caballo de dos años y reloj.                                                                                                                                                                 | —             |
| `STA-39` | 2   | FALLA        | «Activity» en «All time» pinta 12 meses (Dec–Nov) y el pie dice «since Jan 2026», no que son las últimas 52 semanas. `STA-H9`.                                                                                       | `ov`          |
| `STA-40` | 3   | no ejecutado | No se puede llevar la ventana a 900 px (mínimo 1 016).                                                                                                                                                               | `w1279`       |
| `STA-41` | 2   | OK           | Columnas con `aria-label` «Dec 2026, 14h 56m, 97% of this view» y `tabindex=0`; total «15h 26m 2026 total» = 15,432 h; base: diciembre 14,932 h = 14 h 56 m.                                                         | `b05`, `b06`  |
| `STA-42` | 2   | OK           | «Tue your busiest day», 12 h 37 m (82 %); base: martes 12,609 h de 15,432 h.                                                                                                                                         | `ov`, `b05`   |
| `STA-43` | 2   | OK           | Tramos <30m 192, 30m–1h 0, 1–2h 0, 2–4h 1, 4h+ 1; base: idénticos. Mediana «under 1m», «Longest 10h». Las 3 sesiones de 0 s caen en «<30m».                                                                          | `ov`, `b05`   |
| `STA-44` | 2   | no ejecutado | Variante de 19 sesiones: no se puede montar.                                                                                                                                                                         | —             |
| `STA-45` | 2   | no ejecutado | Variante de 20 sesiones: no se puede montar.                                                                                                                                                                         | —             |
| `STA-46` | 2   | no ejecutado | Hace falta un jugador de 22:00 a 02:00.                                                                                                                                                                              | —             |
| `STA-47` | 2   | OK           | Con 0 logros, A8 es una línea («No achievements with a reliable date yet.») y la principal es A1.                                                                                                                    | `ov`          |
| `STA-48` | 2   | no ejecutado | Variante de 50 logros: no hay ninguno.                                                                                                                                                                               | —             |
| `STA-49` | 2   | OK           | A3 «Needs 2 more weeks with measured play»; base: 6 semanas con juego medido (8 de mínimo). En 2026 «Needs 3 more» (la semana del 29 dic de 2025 queda fuera). Las variantes de 7/8 no se montaron.                  | `ov`, `y2026` |
| `STA-50` | 2   | OK           | A5 «Needs 8 more days with measured play»: cuenta 2 días activos (1 y 30 dic); el 29 nov, con 4 min, no cuenta.                                                                                                      | `ov`          |
| `STA-51` | 2   | OK           | «100% of your measured time was on keyboard and mouse.», «n = 185 sessions with the measure». Variantes de 2/3 no montadas.                                                                                          | `ov`          |
| `STA-52` | 2   | OK           | La tarjeta del martes en «Days to remember» abre `#/sessions?day=2026-12-01`.                                                                                                                                        | `b23`         |
| `STA-53` | 2   | OK           | «More detail in Sessions» abre `#/sessions`. Sin selector de dispositivo no hay `?device=`.                                                                                                                          | `b23`         |

### §21.3.4 Overview › «What you played»

| Caso     | P   | Resultado    | Lo observado                                                                                                                                                                                                                | Evidencia     |
| -------- | --- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `STA-54` | 1   | OK           | «Top 6 of 18, by hours»: juego A 14 h 22 m (55 %), juego B 7 h 10 m, juego C 3 h, juego D 30 m, juego E 15 m, juego F 12 m; base: mismo orden (14,371 / 7,17 / 3 / 0,5 / 0,24 / 0,2 h).                                     | `ov`          |
| `STA-55` | 2   | OK           | All time: Unplayed 0, Playing 17, Beaten 1, On Hold 0, Dropped 0 (18 juegos). Año: Started 21, Beaten 4, Dropped 2, Put on Hold 1; base: 21/4/2/1.                                                                          | `ov`, `y2026` |
| `STA-56` | 3   | OK           | La explicación de Status es un botón «About this card», no solo hover: la sospecha no se reproduce.                                                                                                                         | `b06`         |
| `STA-57` | 2   | OK           | Reparto: New releases 0 / 1–5 años 9 juegos / 5–10 años 4 / 10+ 4; «1 game without a release year stays outside the ring.».                                                                                                 | `ov`          |
| `STA-58` | 3   | no ejecutado | Hace falta un juego que sale justo a los 5 años de jugarlo.                                                                                                                                                                 | —             |
| `STA-59` | 3   | no ejecutado | Hace falta un juego jugado antes de su salida.                                                                                                                                                                              | —             |
| `STA-60` | 3   | FALLA        | Pulsar «1–5 years» cambia `aria-pressed` y no cambia las cifras ni la altura de la página («Dated playtime 25h 54m across 17 games»). `STA-H10`.                                                                            | `b06`         |
| `STA-61` | 1   | no ejecutado | Ningún terminado de la máquina tiene precisión de año o desconocida.                                                                                                                                                        | —             |
| `STA-62` | 2   | no ejecutado | Hacen falta muchos terminados (hay 4).                                                                                                                                                                                      | —             |
| `STA-63` | 3   | no ejecutado | Con Tab no se pudo comprobar; las portadas de Finished no llevan `aria-label` y hay 8 elementos `group-hover` en la página.                                                                                                 | `b22`         |
| `STA-64` | 2   | no ejecutado | No se borran juegos en esta pasada.                                                                                                                                                                                         | —             |
| `STA-65` | 2   | OK           | B1 pintada con «n = 17 played games with tags», bloques «What you play» y «What you buy and don't play»; las etiquetas son clicables («See the Indie games»). Variantes de 9/10 no montadas.                                | `ov`          |
| `STA-66` | 1   | OK           | «Backlog movement» 2026: entran 14 juegos (205 h), salen 13 (204 h), neto «+1 hours», «Your backlog grew». La resta cuadra; las sumas de HLTB no se recalcularon por su cuenta. Plural roto: `STA-H7`.                      | `y2026`       |
| `STA-67` | 2   | no ejecutado | Neto 0: no hay forma de montarlo.                                                                                                                                                                                           | —             |
| `STA-68` | 2   | no ejecutado | Variante de solo juegos sin HLTB: no se puede montar.                                                                                                                                                                       | —             |
| `STA-69` | 2   | no ejecutado | Hace falta un juego añadido con «completado en 2015».                                                                                                                                                                       | —             |
| `STA-70` | 2   | OK           | «Spent per year» una barra «'26 €9.99 (100 % of this view)»; «Spent per month in 2026» solo diciembre, 9,99 EUR; base: una compra del 1 dic.                                                                                | `ov`, `y2026` |
| `STA-71` | 3   | no ejecutado | Hace falta un segundo PC.                                                                                                                                                                                                   | —             |
| `STA-72` | 2   | OK           | All time: «Started per year, by platform» y «Every playthrough» (Steam 20 · 26 h, PC 2 · 0 h); año: «Platform» (Steam 18, PC 2), «How you got them». No se pulsó la fila de emuladores. `n` y filas no coinciden: `STA-H8`. | `ov`, `y2026` |
| `STA-73` | 2   | no ejecutado | Hace falta un segundo PC (con un solo PC, G1 dice «100% of your measured play is on AP-PLAYTEST … n = 188 measured sessions on a 2.0 PC»).                                                                                  | `ov`          |

### §21.3.5 Pestaña You

| Caso      | P   | Resultado    | Lo observado                                                                                                                                                                                                                     | Evidencia    |
| --------- | --- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| `STA-74`  | 2   | OK           | «Traits from your whole history. This page does not change with the year.».                                                                                                                                                      | `you`        |
| `STA-75`  | 2   | no ejecutado | Hace falta una máquina sin datos.                                                                                                                                                                                                | —            |
| `STA-76`  | 2   | OK           | A6 con 5 meses con juego fechado: línea «Needs 1 more month with dated play to show this.». La variante de 6 no se montó.                                                                                                        | `you`        |
| `STA-77`  | 2   | OK           | F1 «Your shelf by state» pintada (Finished 19 % 4, Playing 76 % 16, Resting 0, Dropped 5 % 1, «n = 21 dated playthroughs»). Los casos de 4 y 5 partidas por mes no se montaron.                                                  | `you`        |
| `STA-78`  | 2   | OK           | A9: «Needs 10 more months with activity to show this.». Variantes de 11/12 no montadas.                                                                                                                                          | `you`        |
| `STA-79`  | 2   | OK           | F5: «Needs 2 more endless games to show this.» (hay 1).                                                                                                                                                                          | `you`        |
| `STA-80`  | 2   | OK           | A2: «Needs 2 years of history to show this.» (hay 1).                                                                                                                                                                            | `you`        |
| `STA-81`  | 2   | OK           | H2: «Your longest session: 10h of <juego A> on Dec 1, 2026. You have raised that bar 6 times.»; base: 7 subidas estrictas del récord = 6 tras la primera.                                                                        | `you`        |
| `STA-82`  | 2   | OK           | B4: «Needs 2 more series with 2 games in your library to show this.». Variantes no montadas.                                                                                                                                     | `you`        |
| `STA-83`  | 2   | OK           | B2: «Needs 19 more finished or dropped games with a score to show this.». Variantes no montadas.                                                                                                                                 | `you`        |
| `STA-84`  | 3   | no ejecutado | B2 no se pinta.                                                                                                                                                                                                                  | —            |
| `STA-85`  | 2   | OK           | Con 2 juegos en el Plan, B6 no aparece ni como línea.                                                                                                                                                                            | `you`        |
| `STA-86`  | 2   | OK           | C1: «Needs 19 more finished or dropped games to show this.». Variantes no montadas.                                                                                                                                              | `you`        |
| `STA-87`  | 2   | OK           | Las diez tarjetas están por debajo de su mínimo y salen como línea («Needs 4 more games with five measured sessions…», «Needs 12 more breaks between sessions…», «Needs 7 more pauses…», etc.). No se leyó `data-insight-state`. | `you`        |
| `STA-88`  | 2   | no ejecutado | Hace falta llegar a cada umbral.                                                                                                                                                                                                 | —            |
| `STA-89`  | 1   | no ejecutado | Hay un gasto > 0, así que «What it costs» sí aparece.                                                                                                                                                                            | —            |
| `STA-90`  | 2   | OK           | D1: «Needs 4 more games with spending and hours to show this.». Variante no montada.                                                                                                                                             | `you`        |
| `STA-91`  | 2   | OK           | D4: «Needs 11 more dated purchases to show this.» (hay 1).                                                                                                                                                                       | `you`        |
| `STA-92`  | 2   | no ejecutado | Sin logros no hay vitrina.                                                                                                                                                                                                       | —            |
| `STA-93`  | 2   | no ejecutado | Sin logros no hay «Almost there».                                                                                                                                                                                                | —            |
| `STA-94`  | 3   | no ejecutado | Sin logros no hay «Almost there».                                                                                                                                                                                                | —            |
| `STA-95`  | 2   | no ejecutado | Sin logros no hay «Perfect games».                                                                                                                                                                                               | —            |
| `STA-96`  | 2   | OK           | 0 logros desbloqueados: la vitrina no aparece y no hay errores.                                                                                                                                                                  | `you`        |
| `STA-97`  | 1   | OK           | «Your recent pace: 1h 12m a week», deslizador en 1 h; base: 15,334 h en 90 días (`PACE_WINDOW_DAYS`) / 12,86 semanas = 1,19 h.                                                                                                   | `you`, `b17` |
| `STA-98`  | 2   | OK           | Con el deslizador en 12 h las fechas se adelantan («~Dec 2, 2026», …), sale «Back to your pace» y al pulsarlo vuelve a 1.                                                                                                        | `b17`        |
| `STA-99`  | 2   | OK           | El interruptor tacha un juego («Skipped»: el de 73 h). El caso «todos tachados» no se montó.                                                                                                                                     | `b17`        |
| `STA-100` | 2   | no ejecutado | Hace falta fijar fechas de último juego a 90 y 89 días (reloj).                                                                                                                                                                  | —            |
| `STA-101` | 2   | no ejecutado | Hay 16 juegos empezados.                                                                                                                                                                                                         | —            |
| `STA-102` | 2   | OK           | «No new games announced in your series right now.».                                                                                                                                                                              | `you`        |
| `STA-103` | 2   | no ejecutado | Ningún juego tiene «For you» con frases (todos «Nothing to say about it yet.»).                                                                                                                                                  | —            |
| `STA-104` | 2   | no ejecutado | Idem.                                                                                                                                                                                                                            | —            |

### §21.3.6 Player DNA

| Caso      | P   | Resultado    | Lo observado                                                                                                                                                                                                                                                                                                     | Evidencia     |
| --------- | --- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| `STA-105` | 1   | no ejecutado | La máquina tiene las claves reales y no se quitan.                                                                                                                                                                                                                                                               | —             |
| `STA-106` | 2   | N/A          | Hay más de 3 juegos con horas.                                                                                                                                                                                                                                                                                   | —             |
| `STA-107` | 1   | OK           | Con clave y datos sale «Read my player DNA» y «Uses your Anthropic key, a few cents.», sin estado de generación. No se esperaron 2 min sin pulsar y la red de Anthropic no se ve desde el renderer: no se pudo comprobar «ninguna llamada».                                                                      | `you`, `dna1` |
| `STA-108` | 1   | OK           | **(gasta, 1 llamada)** A 1 s «Reading your player DNA», «This takes a few seconds.» y los pasos cada 2 s («Sorting your genres», «Timing your sessions», «Racing HowLongToBeat», «Counting the late nights», «Writing your character sheet»); a 11 s «Player 1 · Your class». Coste no visible en la aplicación. | `dna1`        |
| `STA-109` | 2   | OK           | La pulsación hace desaparecer el botón en 40 ms (no hay segundo clic posible): una generación. El cobro no se pudo ver en la cuenta.                                                                                                                                                                             | `dna1`        |
| `STA-110` | 2   | OK           | «Signature games» juego A 14 h, juego B 7,2 h, juego C 3 h = los 3 de la base; «LV 14 · 26h played · 0.4h to LV 15»; «Next quest, from your Plan» es el juego del Plan. Formatos decimales: `STA-H4`.                                                                                                            | `dna1`        |
| `STA-111` | 2   | no ejecutado | Habría que regenerar (segunda llamada).                                                                                                                                                                                                                                                                          | —             |
| `STA-112` | 2   | no ejecutado | Habría que regenerar después de 9/10 sesiones nuevas.                                                                                                                                                                                                                                                            | —             |
| `STA-113` | 2   | no ejecutado | «Regenerate» es una segunda llamada a la IA; fuera del límite de una por caso.                                                                                                                                                                                                                                   | —             |
| `STA-114` | 3   | no ejecutado | Necesita regenerar con nivel menor.                                                                                                                                                                                                                                                                              | —             |
| `STA-115` | 2   | no ejecutado | Intenta gastar y exige quitar la red.                                                                                                                                                                                                                                                                            | —             |
| `STA-116` | 2   | no ejecutado | Exige cambiar la clave.                                                                                                                                                                                                                                                                                          | —             |
| `STA-117` | 2   | no ejecutado | Exige quitar la clave.                                                                                                                                                                                                                                                                                           | —             |
| `STA-118` | 2   | no ejecutado | Habría que generar otra vez.                                                                                                                                                                                                                                                                                     | —             |
| `STA-119` | 3   | no ejecutado | Habría que generar otra vez.                                                                                                                                                                                                                                                                                     | —             |

### §21.3.7 Pestaña Compare

| Caso      | P   | Resultado    | Lo observado                                                                     | Evidencia |
| --------- | --- | ------------ | -------------------------------------------------------------------------------- | --------- |
| `STA-120` | 2   | OK           | «Compare two years — Comparing needs activity in at least two different years.». | `cmp-jr`  |
| `STA-121` | 1   | no ejecutado | Hacen falta dos años con actividad.                                              | —         |
| `STA-122` | 2   | no ejecutado | Idem.                                                                            | —         |
| `STA-123` | 2   | no ejecutado | Idem.                                                                            | —         |
| `STA-124` | 2   | no ejecutado | Idem.                                                                            | —         |
| `STA-125` | 2   | no ejecutado | Idem.                                                                            | —         |
| `STA-126` | 2   | no ejecutado | Idem.                                                                            | —         |

### §21.3.8 Journey

| Caso      | P   | Resultado    | Lo observado                                                                                                                                                                                                | Evidencia       |
| --------- | --- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `STA-127` | 2   | no ejecutado | Hace falta una máquina sin datos.                                                                                                                                                                           | —               |
| `STA-128` | 1   | OK           | «18 games played», «22h 56m played», «194 sessions»; base: 18 juegos con tiempo, 194 sesiones, 15 h 26 m + 7 h 30 m de horas a mano con fecha. Overview dice 25 h 56 m (las 3 h sin fecha): `STA-H13`.      | `cmp-jr`        |
| `STA-129` | 2   | OK           | «December», «So far, live» y «The written story arrives when Dec closes.».                                                                                                                                  | `cmp-jr`, `b12` |
| `STA-130` | 2   | OK           | El botón «Oct 2026» del índice baja a octubre (a 172 px del borde superior). No se midió el tope de 5 s ni la rueda.                                                                                        | `b22`           |
| `STA-131` | 2   | OK           | `#/stats?view=journey&month=2026-10` baja a octubre y la URL queda en `#/stats`.                                                                                                                            | `b10`           |
| `STA-132` | 2   | FALLA        | Con el mes en curso (`month=2026-12`) la pantalla acaba en el bloque «2026» / noviembre, pasado diciembre, y la URL se limpia. `STA-H2`.                                                                    | `b10`, `b11`    |
| `STA-133` | 2   | OK           | `follow=<id>` muestra el chip «Following …» y «Stop following <juego A>» y «5 months with this game» (base: 5 meses). No se miró el atenuado de los demás.                                                  | `b10`           |
| `STA-134` | 2   | OK           | «Stop following» quita `follow` y el chip.                                                                                                                                                                  | `b10`           |
| `STA-135` | 2   | FALLA        | El mosaico de diciembre (17 juegos) pinta 6 portadas y no dice cuántos faltan. Las portadas estrechas parten palabras («Fragme/nts», «Warfar/e»). `STA-H1`.                                                 | `b12`           |
| `STA-136` | 2   | BLOQ         | Las portadas son botones «Open <juego>» alcanzables; el panel de fechas y rastro no se capturó (el ratón del conductor desplaza la página).                                                                 | `b10`           |
| `STA-137` | 2   | OK           | El chip «Finished <juego B> · Dec 1» abre la ficha de ese juego.                                                                                                                                            | `b10`           |
| `STA-138` | 1   | no ejecutado | Hay clave de Anthropic; el botón «Write it» sale.                                                                                                                                                           | —               |
| `STA-139` | 1   | OK           | **(gasta, 1 llamada)** «Write it» en marzo (3 min): el botón desaparece al pulsar y a los 5 s está el relato (título propio del relato, mood «Quiet»). Estadísticas en horas decimales («0.1 h»): `STA-H4`. | `write1`        |
| `STA-140` | 2   | no ejecutado | Exige quitar la red.                                                                                                                                                                                        | —               |
| `STA-141` | 2   | no ejecutado | No hay un relato v5.                                                                                                                                                                                        | —               |
| `STA-142` | 2   | no ejecutado | Habría que gastar otra llamada.                                                                                                                                                                             | —               |
| `STA-143` | 1   | no ejecutado | Exige reiniciar con clave y dejar 5 min; no se hizo.                                                                                                                                                        | —               |
| `STA-144` | 2   | BLOQ         | Diálogo nativo «Save image»: el conductor no lo maneja.                                                                                                                                                     | —               |
| `STA-145` | 2   | BLOQ         | Idem.                                                                                                                                                                                                       | —               |
| `STA-146` | 3   | BLOQ         | Idem.                                                                                                                                                                                                       | —               |
| `STA-147` | 3   | BLOQ         | Idem.                                                                                                                                                                                                       | —               |
| `STA-148` | 2   | OK           | La tarjeta «Your November story is ready» en Sessions abre el Journey en noviembre (a 102 px del borde superior) y la URL queda en `#/stats`.                                                               | `b19`, `b20`    |
| `STA-149` | 3   | no ejecutado | No se activó «reducir movimiento».                                                                                                                                                                          | —               |
| `STA-150` | 2   | no ejecutado | Exige estropear una copia de la base con la aplicación cerrada.                                                                                                                                             | —               |

### §21.3.9 GameStats e insights fuera de Stats

| Caso      | P   | Resultado    | Lo observado                                                                                                                                                                                                                                                  | Evidencia |
| --------- | --- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `STA-151` | 1   | OK           | Con el juego de más horas (no existe el de 2 000 h): «110 sessions», «#1 of 18», «55.4% of all your hours», 14 h 22 m, media 00:07:50, más larga 09:59:42; base: 110 sesiones, 51 734 s (14,371 h), media 470 s, máxima 35 982 s. Formato hh:mm:ss: `STA-H4`. | `b14`     |
| `STA-152` | 2   | FALLA        | Un juego con 0 sesiones dice «Sessions, no measured time», pero «Cost per hour» sale «€0.00» (0 h y sin gasto), no «—». `STA-H11`.                                                                                                                            | `b13`     |
| `STA-153` | 2   | OK           | «Choose game» con «qqzzxx»: «No games match.». No se contó el máximo de 40.                                                                                                                                                                                   | `b13`     |
| `STA-154` | 2   | no ejecutado | Hace falta un juego de otro año.                                                                                                                                                                                                                              | —         |
| `STA-155` | 2   | OK           | `#/stats?game=<id inexistente>`: «Couldn't load stats for this game.» y «Back to all games».                                                                                                                                                                  | `b13`     |
| `STA-156` | 2   | no ejecutado | Hace falta fabricar proporciones de horas nocturnas.                                                                                                                                                                                                          | —         |
| `STA-157` | 2   | no ejecutado | Hace falta una sesión más larga que todas.                                                                                                                                                                                                                    | —         |
| `STA-158` | 2   | no ejecutado | Ningún juego tiene frases de «For you».                                                                                                                                                                                                                       | —         |

### §21.3.10 Hover, desgloses y volumen

| Caso      | P   | Resultado    | Lo observado                                                                                                                                                                                       | Evidencia    |
| --------- | --- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| `STA-159` | 2   | OK           | Con el ratón sobre una celda del mapa y sobre una columna de «Hours per month», la altura del documento no cambia (1 032 → 1 032). Sin comparación píxel a píxel; la ficha del mapa no se capturó. | `b07`        |
| `STA-160` | 2   | OK           | En el desglose de A1, «Sessions» de una fila abre `#/sessions?game=<id>` y el panel se cierra. La fila no traía día, así que no hay `&day=`.                                                       | `b09`        |
| `STA-161` | 2   | OK           | El desglose se cierra con Esc, con «Close» y con un clic en el velo.                                                                                                                               | `b08`        |
| `STA-162` | 3   | no ejecutado | A6 y F1 no tienen filas sin juego en esta máquina.                                                                                                                                                 | —            |
| `STA-163` | 2   | OK           | «How it's calculated» de tres tarjetas se abre y cierra (clic y Esc programáticos); muestra la fórmula y «Sample: n = 11 days with measured play».                                                 | `b09`        |
| `STA-164` | 2   | OK           | Overview 35 ms, You 46 ms, Journey 16 ms (precargadas). Sin la veterana.                                                                                                                           | `b02`, `b22` |
| `STA-165` | 3   | FALLA        | En el mosaico del Journey las palabras se parten en las portadas estrechas. En Overview no se revisaron todas las tarjetas a 1 280 y 1 920. `STA-H1`.                                              | `b12`        |

### §21.3.11 Reloj, zona horaria y la app abierta

| Caso      | P   | Resultado    | Lo observado                                            | Evidencia |
| --------- | --- | ------------ | ------------------------------------------------------- | --------- |
| `STA-166` | 2   | no ejecutado | Reloj.                                                  | —         |
| `STA-167` | 2   | no ejecutado | Reloj.                                                  | —         |
| `STA-168` | 2   | no ejecutado | Reloj.                                                  | —         |
| `STA-169` | 2   | no ejecutado | Reloj.                                                  | —         |
| `STA-170` | 1   | no ejecutado | Reloj.                                                  | —         |
| `STA-171` | 1   | no ejecutado | Reloj.                                                  | —         |
| `STA-172` | 2   | no ejecutado | Zona horaria del sistema: no se cambia.                 | —         |
| `STA-173` | 2   | no ejecutado | La ficha del mapa no se pudo capturar con el conductor. | —         |

### §21.3.12 Variante TV

| Caso      | P   | Resultado    | Lo observado                                                                                      | Evidencia |
| --------- | --- | ------------ | ------------------------------------------------------------------------------------------------- | --------- |
| `STA-174` | 2   | BLOQ         | `#/tv/journey` redirige al Journey de escritorio; no se entró en el modo TV («Big Picture mode»). | `b22`     |
| `STA-175` | 3   | no ejecutado | Hace falta un año con un solo día jugado.                                                         | —         |

## Casos no ejecutados, por motivo

- Datos que la máquina no tiene (un año, un dispositivo, una divisa, un solo gasto, cero logros, 4 terminados, biblioteca no vacía): `STA-13`, `17`, `20`, `22`, `23`, `25`, `26`, `31`, `33`, `34`, `38`, `44` a `46`, `48`, `58`, `59`, `61`, `62`, `67` a `69`, `71`, `73`, `75`, `84`, `88`, `89`, `92` a `95`, `101`, `103`, `104`, `106`, `121` a `127`, `154`, `156` a `158`, `162`, `175`. Habría hecho falta dar de alta juegos con fechas o gastos a propósito.
- Reloj o zona horaria (no se cambian): `STA-100`, `166` a `172`.
- Claves y red de Anthropic (no se quitan ni se cortan) o llamadas de más (una por caso): `STA-105`, `111` a `119`, `138`, `140`, `141`, `142`, `143`.
- Otros: `STA-40` (ventana mínima 1 016 px), `STA-63` (foco con Tab no concluyente), `STA-64` (no se borran juegos), `STA-149` (reducir movimiento), `STA-150` (base estropeada), `STA-173` (formato 12 h).
- BLOQ: `STA-36` y `STA-136` (el ratón del conductor desplaza la página y la ficha no se captura), `STA-144` a `147` (diálogo nativo), `STA-174` (modo TV).

## Llamadas a la IA (2)

1. `STA-108`/`109`: una lectura del Player DNA (Anthropic), a las 22:50 de la máquina.
2. `STA-139`: «Write it» del relato de marzo (Anthropic).

Nada se regeneró. Los relatos de periodos cerrados que la aplicación encola sola (`STA-143`) no se midieron.

## Lo que se creó o quedó cambiado

- Juegos añadidos: 0. Sesiones borradas: 0.
- Un relato nuevo (marzo) y un perfil Player DNA guardado.
- Sesiones nuevas por las pruebas de Home (`v10-confirmaciones-m1.md`), que mueven las cifras del juego A y del vinculado a `Cinder and Oak`.
- La ventana de Afterplay se movió y se devolvió a 1 920 × 1 040.

## Errores de consola del renderer

0 en todas las series (`consola.json` de cada carpeta `sta-*`).

## Estado en que queda la máquina

- Afterplay arrancada (puerto 9222), en `#/stats?tab=journey`; ventana en 1 920 × 1 040.
- Ningún juego falso vivo ni sesión abierta. `CinderOak.ini` con `crashAfter=3`, `Launcher.ini` de `Hearthline lento` con `spawnDelay=150`, `Tidewatch.exe` original.
- Claves de servicio sin tocar; reloj y zona horaria sin tocar; sin reglas de cortafuegos nuevas.
- El aviso «Session ended» de las pruebas de Home sigue en pantalla (no se descartó).
