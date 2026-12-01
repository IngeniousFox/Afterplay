[← El plan](../README.md) · [Capítulo 21](../21-stats.md) · [Resultados de este capítulo](21-stats.md)

# Hallazgos del capítulo 21 · Stats (`STA`)

Compilación `2.0.0-playtest.10`, máquina `afterplay-playtest`. Los juegos se nombran como en `21-stats.md`: «juego A» es el vinculado a `Lantern Hollow`, «juego B» el vinculado a `Saltmarsh Tales`. Ninguno de los 13 hallazgos tiene una cifra de Overview que contradiga la base: las sumas, los tramos, los récords y el ritmo salen igual que con SQL. Lo que falla es presentación, formato, textos y dos comportamientos del Journey.

## Resumen por gravedad

- **G3 (2):** `STA-H1` (el mosaico del mes del Journey recorta a 6 juegos sin decir cuántos faltan y parte palabras), `STA-H2` (el enlace al mes en curso no llega a ese mes).
- **G4 (11):** `STA-H3` (el año del Journey solo suma meses cerrados), `STA-H4` (formatos de duración distintos), `STA-H5` (sesiones futuras contadas de forma distinta por tarjeta), `STA-H6` («Games finished» cuenta finales), `STA-H7` (plurales), `STA-H8` (F2 con `n` distinto de sus filas), `STA-H9` (el mapa de «All time» no dice que son 52 semanas), `STA-H10` (la leyenda de edad no hace nada), `STA-H11` («€0.00» por hora con 0 h), `STA-H12` (el DNA dice cosas que la pantalla desmiente), `STA-H13` (el Journey y Overview suman horas distintas sin nota en el Journey).
- Ninguna G1 ni G2.
- No se reprodujeron, por falta de datos, las sospechas de `STA-33`, `34`, `61`, `67`, `68`, `84`, `93`, `94`, `114`, `117`, `140`, `146`, `147`, `150`, `166` a `169`, `175`. En esta máquina sí se descartaron `STA-32` (las tres cifras coinciden) y `STA-56` (el aviso de Status es un botón alcanzable).

## Fallos

### STA-H1 · El mosaico del mes del Journey recorta a 6 juegos sin decir cuántos faltan y parte las palabras

- Tipo y gravedad: Fallo · G3
- Caso: `STA-135`, `STA-165`
- Compilación: 2.0.0-playtest.10 · Punto de control: 17 juegos jugados en diciembre
- Pasos:
  1. Abrir Stats › Journey.
  2. Mirar el bloque de diciembre («So far, live»).
- Esperado: o todas las portadas, o «+11» (los que no caben); ningún título partido a mitad de palabra.
- Ocurre: se pintan 6 portadas (juego A 13 h 52 m, juego B 2 h 10 m, otras cuatro) y nada indica que hay 11 más; el texto de la página no tiene ningún «+N». Las portadas estrechas parten los títulos («Fragme/nts of the Mounta/in», «Warfar/e», «Zombie/s:», «Hearths/tone»).
- Cifra correcta: `select count(distinct p.gameId) from sessions s join playthroughs p on p.id = s.playthroughId where s.syncDeleted is null and strftime('%Y-%m', s.startedAt/1000, 'unixepoch', 'localtime') = '2026-12'` da 17 (con las 3 sesiones del 2 dic, futuras); el bloque habla de 181 sesiones y la cabecera de 18 juegos en total.
- Evidencia: `sta-b12/dic0.png`.
- Se repite: siempre.
- Sospecha de causa: `MonthMosaic.tsx` corta a 6 (sospecha de lectura del plan) y las portadas pequeñas no reflowan el título. Sin leer el código.
- Estado: abierto

### STA-H2 · El enlace al mes en curso no llega a ese mes

- Tipo y gravedad: Fallo · G3
- Caso: `STA-132`
- Compilación: 2.0.0-playtest.10 · Punto de control: ninguno especial
- Pasos:
  1. Navegar a `#/stats?view=journey&month=2026-12` (el mes en curso).
  2. Mirar dónde queda la pantalla y la URL.
- Esperado: el bloque «December · So far, live» a la vista.
- Ocurre: la pantalla baja pasado diciembre (el contenedor `afterplay-stats-screen` queda en `scrollTop` 519): se ve el bloque del año («2026») y noviembre, y la URL se limpia a `#/stats`. Con meses cerrados (`month=2026-10`, `2026-01`) sí llega.
- Cifra correcta: no hay cifra; el destino es el bloque del mes en curso.
- Evidencia: `sta-b10`, `sta-b11/dic.png`.
- Se repite: 1 de 1.
- Sospecha de causa: el mes en curso no tiene la ancla de los meses cerrados y el salto cae en el bloque siguiente. Sin leer el código.
- Estado: abierto

### STA-H3 · El bloque «The story of 2026» del Journey solo suma los meses cerrados

- Tipo y gravedad: Roce · G4
- Caso: `STA-128`
- Compilación: 2.0.0-playtest.10 · Punto de control: un año con el mes en curso muy cargado
- Pasos:
  1. Abrir Journey y mirar el bloque del año, debajo de «December».
  2. Compararlo con Overview › 2026.
- Esperado: las cifras del año (o una etiqueta «so far» y «sin el mes en curso»).
- Ocurre: «The story of 2026: 5h 30m played, 1 finish, 2 games played», mientras Overview dice 22 h 56 m, 4 finales y 17 juegos. Los 5 h 30 m son enero, marzo, octubre y noviembre.
- Cifra correcta: horas de 2026 sin diciembre = 0,041 + 0,055 + 0,055 + 0,347 h de sesiones + 5 h a mano de un juego = 5,5 h; con diciembre, 22 h 56 m.
- Evidencia: `sta-b11/dic.png`.
- Se repite: siempre.
- Estado: abierto

### STA-H4 · Cuatro formatos de duración distintos

- Tipo y gravedad: Roce · G4
- Caso: `STA-110`, `STA-139`, `STA-151`
- Compilación: 2.0.0-playtest.10 · Punto de control: ninguno especial
- Pasos:
  1. Stats con `?game=<id del juego A>`: mirar «Average length», «Longest session».
  2. Stats › You › Player DNA tras leerlo.
  3. Journey: el relato escrito de un mes.
- Esperado: `2h 30m` / `45m` / `12h` / `under 1m` en todas partes (§2.5).
- Ocurre: GameStats pinta «00:07:50» y «09:59:42» (y «00:03:37», «00:12:39»); el DNA, «7.2h», «0.4h», «26h played»; el relato, «0.1 h» y «0.1 hours» para una sesión de 3 minutos.
- Cifra correcta: 470 s = 7m 50s → «8m»; 35 982 s → «10h»; 7,17 h → «7h 10m» (la misma cifra que Overview).
- Evidencia: `sta-b14/lh.txt`, `sta-dna1/dna.txt`, `sta-write1/w.txt`.
- Se repite: siempre.
- Estado: abierto

### STA-H5 · Las sesiones futuras se cuentan en unas tarjetas y en otras no

- Tipo y gravedad: Roce · G4
- Caso: `STA-43`, `STA-50`, `STA-128`
- Compilación: 2.0.0-playtest.10 · Punto de control: 3 sesiones del 2 dic, creadas por pruebas de reloj, con el reloj de la máquina en el 1 dic a las 22:30
- Pasos:
  1. Overview › All time.
  2. Comparar «n =» de las tarjetas con el número de sesiones.
- Esperado: una sola regla (o se cuentan todas o ninguna futura) y la misma `n`.
- Ocurre: «Hours per month» pinta diciembre con 14 h 56 m y «Session length» 194 sesiones (cuentan las futuras); «Hour by weekday» dice `n = 188`, «Days to remember» `n = 11 days` (12 días con sesión), el bloque de diciembre del Journey 181 sesiones y la cabecera 194; GameStats cuenta «Days played 12» y una racha de 8 días con el 2 dic.
- Cifra correcta: `select count(*) from sessions where syncDeleted is null` da 194; con `and startedAt > <ahora>` salen 3.
- Evidencia: `sta-ov/ov.txt`, `sta-cmp-jr/jr.txt`, `sta-b14/lh.txt`.
- Se repite: siempre, con ese dato.
- Estado: abierto. Es un dato anómalo (fecha futura); lo que no es anómalo es que las tarjetas lo traten distinto.

### STA-H6 · «Games finished» cuenta finales, no juegos

- Tipo y gravedad: Roce · G4
- Caso: `STA-32`
- Compilación: 2.0.0-playtest.10 · Punto de control: un juego con tres partidas terminadas
- Pasos: Overview › 2026; mirar «Games finished» y la galería «Finished».
- Esperado: 2 juegos terminados, o el rótulo «Finishes».
- Ocurre: «Games finished 4»; la galería enseña el juego B tres veces y otro una. «Status breakdown» dice «Beaten 1» (estado actual).
- Cifra correcta: `select count(*) from state_events where type='completed' and syncDeleted is null` = 4; `select count(distinct p.gameId) from state_events e join playthroughs p on p.id = e.playthroughId where e.type='completed' and e.syncDeleted is null` = 2.
- Evidencia: `sta-ov/ov.txt`, `sta-b03/y2026.txt`.
- Se repite: siempre.
- Estado: abierto

### STA-H7 · Plurales rotos

- Tipo y gravedad: Roce · G4
- Caso: `STA-66`
- Compilación: 2.0.0-playtest.10 · Punto de control: ninguno especial
- Pasos: Overview › 2026 › «Backlog movement»; y Overview › «Purchases vs in-game spend».
- Esperado: «+1 hour»; «the 1 entry is a purchase».
- Ocurre: «+1 hours»; «No in-game spending logged yet: all 1 entry are purchases.»
- Evidencia: `sta-b03/y2026.txt`, `sta-ov/ov.txt`.
- Se repite: siempre.
- Estado: abierto

### STA-H8 · F2 «Where you play»: `n` distinto de sus filas

- Tipo y gravedad: Roce · G4
- Caso: `STA-72`
- Compilación: 2.0.0-playtest.10 · Punto de control: 2 partidas sin fecha de inicio
- Pasos: Overview › All time › «Where you play».
- Esperado: una sola base: o 22 partidas o 20.
- Ocurre: «Steam carries 91% of your playthroughs» y las filas «Steam 20 · 26h», «PC 2 · 0h» (22 en total), mientras el pie dice «n = 20 playthroughs with a start date». En 2026 sí cuadra: 18 + 2 = 20.
- Cifra correcta: `select p.playedPlatform, count(*) from playthroughs p where p.syncDeleted is null group by 1` da 21 y 2 (23 con la partida que no se empezó).
- Evidencia: `sta-ov/ov.txt`, `sta-b03/y2026.txt`.
- Se repite: siempre.
- Estado: abierto

### STA-H9 · El mapa «Activity» de «All time» no dice que son las últimas 52 semanas

- Tipo y gravedad: Roce · G4
- Caso: `STA-39`
- Compilación: 2.0.0-playtest.10 · Punto de control: ninguno especial
- Pasos: Overview › All time; mirar el pie del mapa.
- Esperado: que la tarjeta diga el periodo (§21.1 `STA-39`).
- Ocurre: el pie dice «Measured sessions only, since Jan 2026» y el mapa pinta 12 meses (Dec…Nov), sin la palabra «52 semanas»; «Hours per month» sí dice «last 12 months».
- Evidencia: `sta-ov/ov.txt`.
- Se repite: siempre.
- Estado: abierto

### STA-H10 · Las filas de la leyenda de edad no hacen nada

- Tipo y gravedad: Roce · G4
- Caso: `STA-60`
- Compilación: 2.0.0-playtest.10 · Punto de control: ninguno especial
- Pasos: Overview › «Playtime by game age»; pulsar «1–5 years».
- Esperado: un filtro, o que no sea un botón.
- Ocurre: cambia `aria-pressed` (de «5–10 years» a «1–5 years») y no cambia ninguna cifra ni la altura de la página («Dated playtime 25h 54m across 17 games»). No se miró si el anillo se resalta.
- Evidencia: `sta-b06`.
- Se repite: 1 de 1.
- Estado: abierto

### STA-H11 · «Cost per hour» enseña «€0.00» con 0 horas

- Tipo y gravedad: Roce · G4
- Caso: `STA-152`
- Compilación: 2.0.0-playtest.10 · Punto de control: el juego del Plan, 0 sesiones, sin gasto
- Pasos: abrir `#/stats?game=<id del juego del Plan>`.
- Esperado: «—» cuando no hay horas.
- Ocurre: «Sessions, no measured time», pero «Cost per hour €0.00» y «Spent, nothing logged».
- Evidencia: `sta-b13/cc.txt`.
- Se repite: 1 de 1.
- Estado: abierto

### STA-H12 · El Player DNA dice cosas que la pantalla desmiente

- Tipo y gravedad: Roce · G4
- Caso: `STA-110`
- Compilación: 2.0.0-playtest.10 · Punto de control: dos cambios `dropped` que luego se volvieron a empezar; tres partidas terminadas del juego B
- Pasos: leer el DNA (una llamada) y compararlo con Overview › 2026 y con el Journey.
- Esperado: cifras compatibles.
- Ocurre: «0 games dropped · Not a single game has been dropped» mientras «Status changes» enseña «Dropped 2» y el Journey «Dropped … · Dec 1» dos veces; «0% of your Indie games are finished, and none of those games have been finished» con 4 finales; «6% of the games you played are finished» cuenta el estado actual de los juegos (1 de 17), no los finales.
- Evidencia: `sta-dna1/dna.txt`, `sta-ov/ov.txt`.
- Se repite: 1 de 1 (una lectura, no se regeneró).
- Estado: abierto

### STA-H13 · El Journey y Overview suman horas distintas sin nota en el Journey

- Tipo y gravedad: Roce · G4
- Caso: `STA-128`
- Compilación: 2.0.0-playtest.10 · Punto de control: 3 h a mano sin fecha
- Pasos: comparar la cabecera del Journey («22h 56m played») con Overview › All time («25h 56m»).
- Esperado: la misma cifra, o la nota que Overview sí lleva («3h of the hand-logged time have no date…»).
- Ocurre: el Journey deja fuera las 3 h sin fecha y no lo dice.
- Cifra correcta: 15,432 h medidas + 7,5 h a mano con fecha = 22,93 h; + 3 h sin fecha = 25,93 h.
- Evidencia: `sta-cmp-jr/jr.txt`, `sta-ov/ov.txt`.
- Se repite: siempre.
- Estado: abierto

## Casos del plan mal planteados

- `STA-03`: Alt+← no llega al navegador desde el conductor; se comprobó con `history.back()`.
- `STA-09`: Ctrl K no tiene «All games»; la vuelta a Overview es el botón de la página de GameStats.
- `STA-10` y `STA-40`: el umbral de 1 280 px cuenta el ancho útil (la ventana de 1 280 tiene 1 264 px de página) y la ventana no baja de 1 016 px, así que ni 1 279 ni 900 se pueden montar tal cual.
- `STA-36`: la ficha de un día que pide el plan («3 sessions, the first 2:» …) no está en el `aria-label` de la celda, que dice «Tuesday, 1 Dec 2026: 12h 37m, <juego>, <juego> and 14 more. Open in Sessions»; la ficha de pasar el ratón no se pudo capturar.
- `STA-109`: el botón «Read my player DNA» desaparece al primer clic, así que la doble pulsación no se puede montar.
- `STA-160`: las filas de A1 no llevan día, así que la URL no lleva `&day=`.
- `STA-174`: `#/tv/journey` solo es TV con el modo Big Picture; fuera de él redirige al Journey de escritorio.
- `STA-13`, `STA-75`, `STA-127`: piden una máquina sin datos, que el banco no puede dar sin borrar.
