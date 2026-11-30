[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §21. Stats (`STA`)

### §21.1 Análisis

Stats es la pantalla que convierte el historial en respuestas: cuánto juegas, cuándo, qué te atrae, cómo acabas, cuánto cuesta y qué espera. Casi todo se calcula en local (SQLite por IPC). Solo dos piezas llaman a Claude: el Player DNA y los relatos del Journey.

**Rutas y entradas** (VERIFICADO: `src/renderer/src/components/stats/tabs/statsTabs.ts`, `src/renderer/src/screens/Stats.tsx`, `src/renderer/src/components/stats/Journey.tsx`):

| URL | Abre |
| --- | --- |
| `/stats` | Overview |
| `?tab=you` / `?tab=compare` / `?tab=journey` | Esa pestaña |
| `?view=journey` | Journey (enlace antiguo; lo usan Sessions y el aviso «Your <month> story is ready») |
| `?view=journey&month=YYYY-MM` o `&year=YYYY` | Journey bajando a ese mes o año; después borra los parámetros |
| `?view=journey&follow=<id>` | Journey siguiendo un juego |
| `?game=<id>` | GameStats, las estadísticas de un juego |

- **Pestañas**: «Overview», «You», «Compare» y «Journey». Al pulsar una se escribe `?tab=` con `replace`, así que no crea historial.
- **Lo que vive solo en memoria**: año, dispositivo y par de Compare. Se pierden al salir de la pantalla.
- **Precarga**: la ruta se precarga al pasar sobre «Stats» en la barra y al arrancar, en reposo (`src/renderer/src/lib/statsRoute.ts`).

**Cabecera de Overview:**
- Selector de dispositivo: solo con más de un dispositivo con sesiones.
- `YearTabs`: «All time», los años recientes como pestañas y «More years» con el resto.
- Son 6 pestañas de año en ancho, 4 si hay dispositivo; en estrecho (< 1280 px), 3 o 2.
- Un año aparece si tiene cualquier actividad: sesiones, gastos, cambios de estado u horas manuales.

**Kit común** (VERIFICADO: `src/renderer/src/components/stats/kit/`):
- `InsightCard` lleva:
  - el pie «n = N games»;
  - el popover «How it's calculated»;
  - el botón de desglose, por defecto «See the games».
- Con muestra insuficiente, la tarjeta se reduce a una línea: «Needs N more <unidad> to show this.» o «Needs N <unidad> to show this.» (`kit/sample.ts`).
- **Desglose**: hoja lateral con «N entries», y en cada fila «Open game» y «Sessions».
- **Hover**: ficha flotante de tamaño fijo (232×76) que nunca empuja la gráfica (`kit/chartHoverMath.ts`). Es una cicatriz.

**Mínimos de muestra** (VERIFICADO: constantes en `src/shared/domain/insights/**`, según el inventario B):

| Tarjeta | Mínimo |
| --- | --- |
| A1 «Hour by weekday» | 20 sesiones medidas |
| A8 «Your clock, by achievements» | 50 logros con fecha fiable |
| A3 «One game at a time?» | 8 semanas |
| A5 «How often you play» | 10 días activos (≥ 5 min/día) |
| H5 «Days to remember» | 3 días |
| «Controller or keyboard» | 3 sesiones con dato |
| A9 años de un vistazo | 12 meses activos |
| A6 «Your eras» | 6 meses |
| A2 «Your typical year» | 2 años |
| H2 récords | 10 sesiones |
| F1 «Your shelf by state» | 10 partidas, gráfica desde un mes con ≥ 5 |
| F5 «Your endless games» | 3 juegos infinitos |
| B1 «Your tag fingerprint» | 10 juegos (5 por año), etiqueta en ≥ 3 |
| B2 «You versus the critics» | 20 cerrados, ≥ 5 por grupo, corte 85 |
| B3 | 20 |
| B4 «Your series» | 3 sagas de ≥ 2 |
| B5 | 3 estudios |
| B6 | 10 en el Plan |
| B7 | 20 compras |
| B8 | 2 años con ≥ 5 juegos |
| C1, C4, C7, C10 | 20 cerrados |
| C2 | 10 |
| C3 | 10 (género ≥ 3) |
| C5 | 8 pausas |
| C6 | 2 |
| C8 | 1 jugando |
| C9 | 10 pares |
| A4 | 20 parones |
| A7 | 5 juegos con ≥ 5 sesiones |
| D1, D2 | 5 |
| D3 | 3 |
| D4 | 12 compras |
| E1 | 20 |
| E2 | 5 |
| E3 | 2 años |
| F2, F4 | 5 |
| G1 | 10 sesiones por PC |
| H1 | 3 métricas compartidas |
| Titulares del periodo | ≥ 3 años más con dato |

**Lo que llama a Claude** (todo con la clave de Anthropic):
- «Read my player DNA», «Regenerate» y «Try again» del Player DNA.
- «Write it» y «Rewrite this story» del Journey.
- «Write a line for this month».
- «Write YYYY» y «Write everything», en Settings › Achievements.

Ojo con §2.2: los relatos de periodos recién cerrados se encolan solos (VERIFICADO: `src/main/memories/detect.ts`). Cada caso que gasta va marcado **(gasta)** y su coste se apunta en la bitácora.

**Tiempos** (VERIFICADO):

| Qué | Valor |
| --- | --- |
| Ticker del hero | 1100 ms |
| Resto de cifras | 900 ms |
| Titulares escalonados | 60 ms |
| Sondeo del DNA | 1500 ms (`hooks/playerDna.ts`) |
| Pasos del DNA | cada 2200 ms |
| Deep-link a capítulo | espera ≤ 4000 ms, realinea a 450 ms |
| Navegación del Journey | tope de 5000 ms |
| Share | espera de imágenes ≤ 1500 ms |

Con «reducir movimiento», las animaciones quedan fijas y el scroll es instantáneo.

**Ajustes que afectan:**
- Formato de hora (24h de serie): tooltips del heatmap, Finished y vitrina.
- Moneda: no hay ajuste; `formatMoney` pinta siempre «€» (VERIFICADO: `src/shared/format.ts`).
- Voz del narrador: Friend de serie.

**Servicios:**
- HLTB: C1, C3, C7, A4, Backlog, H3, D2.
- IGDB: géneros, sagas, radar, fechas.
- Steam: etiquetas, reseñas, logros.
- RetroAchievements: logros.
- Sin ellos, las tarjetas se reducen a línea; no hay errores de red visibles.

### §21.2 Riesgos

1. **Dinero.** «€» fijo para cualquier divisa, y las sumas mezclan divisas, mientras el Journey enseña la moneda real. G1 si se suman divisas.
2. **Recuentos de terminados.** El hero excluye las fechas `unknown`; Status changes y Finished no. Además, Finished pinta día y mes con precisión de año.
3. **Cifras que no cuadran con las sesiones.** Mezcla de medido y manual, sesiones que cruzan la medianoche (A1 las reparte; heatmap y H5 las asignan al día de inicio) y la franja pico, que no cruza la medianoche.
4. **«Hoy» congelado al montar** en el heatmap, el Journey (mes en curso), H3, Backlog y Compare: con la app abierta pasada la medianoche o el fin de mes, todo queda en el día anterior.
5. **Sin estados de error.** Un fallo de consulta deja el Journey en blanco para siempre y el DNA en `loading`.
6. **Player DNA y relatos con clave real.** Gastan, tienen estados nunca probados de extremo a extremo y el orden de comprobaciones esconde un perfil existente si falta la clave.
7. **Umbrales de muestra.** Errores de uno arriba o abajo en 40 tarjetas.
8. **Volumen (P2).** Tiempo de cálculo, hover que mueve cosas y legibilidad con 6 años.
9. **Journey.** Deep-links fechados, mes en curso, `follow`, cancelación del scroll y captura PNG con diálogo nativo y zoom.
10. **Información solo al pasar el ratón**, contra §2.5.

### §21.3 Casos

Notación de «Parte de»: `50·P3 (var: …)` es una variante de P3 generada con la diferencia que se indica, para poner una tarjeta justo debajo o justo en su umbral. Las cifras exactas se comparan con la tabla de §6.4. Donde aún no existe, el caso da la fórmula y el número queda como «(valor de §6.4)».

#### §21.3.1 Contenedor, pestañas y URL

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `STA-01` | 1 | Z | `40·P1` | Pulso «Stats» en la barra superior. | Abre Overview con la cabecera «Stats» y los botones «Overview», «You», «Compare», «Journey»; «Overview» con `aria-pressed=true`. Sin errores de consola. | Pantalla, consola |
| `STA-02` | 2 | Z | `40·P1` | Pulso «You», luego «Compare», luego «Journey». Miro la URL tras cada clic. | La URL pasa a `?tab=you`, `?tab=compare` y `?tab=journey`. Con «Overview» no queda `tab`. | Barra de URL (hash), conductor |
| `STA-03` | 2 | Z | `40·P1` | Tras STA-02 pulso «Atrás» del ratón o Alt+←. | Vuelve a la pantalla anterior a Stats, no a la pestaña anterior: las pestañas usan `replace` (`screens/Stats.tsx`). | Pantalla |
| `STA-04` | 2 | Z | `40·P1` | Navego directamente a `#/stats?tab=compare`. | Abre Compare. | Pantalla |
| `STA-05` | 3 | Z | `40·P1` | Navego a `#/stats?tab=xyz`. | Abre Overview, sin errores de consola. | Pantalla, consola |
| `STA-06` | 2 | Z | `40·P1` | En Overview elijo el año anterior. Abro un juego desde «Most played». Vuelvo con «Back». | Se vuelve a Stats. Se apunta qué año queda elegido: el código lo pierde (vuelve a «All time»). Es un roce a enseñar si el usuario esperaba conservarlo. | Pantalla |
| `STA-07` | 2 | Z | `40·P1` | Ctrl K y escribo «Stats», luego elijo «Stats › You». | Abre la pestaña You. | Pantalla |
| `STA-08` | 2 | Z | `40·P1` | En `/stats`, Ctrl K. Escribo tres letras de un juego mío y pulso Enter. | El placeholder decía «Filter Stats by game, or jump to a screen…». Abre GameStats de ese juego (`?game=<id>`). | Pantalla, URL |
| `STA-09` | 2 | Z | `40·P1` | Con GameStats abierta, Ctrl K y elijo «All games». | Vuelve a Overview sin `game` en la URL. | Pantalla, URL |
| `STA-10` | 3 | Z | `40·P1` | Ventana a 1279 px de ancho y luego a 1280 px. | Por debajo de 1280 px las pestañas pierden los iconos y quedan 3 pestañas de año; a 1280 px salen los iconos y 6 pestañas. Ningún texto cortado. | Capturas |
| `STA-11` | 2 | Z | `40·P1` | Cambio de pestaña varias veces seguidas deprisa (10 clics en 2 s). | Termina en la última pulsada, sin pantalla en blanco ni errores de consola. | Pantalla, consola |
| `STA-12` | 2 | Z | `40·P1` | Paso el ratón por «Stats» en la barra superior estando en Home, espero 1 s y pulso. | Stats pinta contenido en ≤ 300 ms (la ruta estaba precargada). | Tiempos del conductor |

#### §21.3.2 Overview: selector de año, dispositivo y hero

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `STA-13` | 1 | Z | `30·P0` | Abro Stats sin ningún juego. | No se rompe. El hero dice «Your next chapter starts here.» y «No leader yet»; las cifras van a 0 o «—»; «Average cost per hour» muestra «—». La sección Activity se reduce a «Activity — No measured sessions yet.». | Pantalla, consola |
| `STA-14` | 1 | Z | `50·P3` | Overview en «All time». Comparo la cifra total de horas con §6.4. | Total = suma de sesiones medidas + horas manuales (valor de §6.4). | Pantalla, copia de la base (`sessions.duration_seconds` y horas manuales) |
| `STA-15` | 1 | Z | `50·P3` | Leo la barra medido/registrado. | «<h> measured by Afterplay» = suma de sesiones medidas; «<h> logged by hand or imported» = horas manuales (valores de §6.4). Formato `2h 30m` (§2.5). | Pantalla, copia de la base |
| `STA-16` | 2 | Z | `50·P3` | En All time, con horas manuales sin fecha que suman ≥ 1 h, leo la nota. | Sale «<h> of the hand-logged time have no date, so they count here and in no single year. Give a playthrough a start or end date to place its hours.». | Pantalla |
| `STA-17` | 3 | Z | `50·P3 (var: horas manuales sin fecha = 59 min)` | Lo mismo con 59 min sin fecha. | La nota de STA-16 no aparece (umbral ≥ 1 h). | Pantalla |
| `STA-18` | 2 | Z | `40·P1` | Elijo el año en curso. | La etiqueta dice «2026, still being written». Con el año anterior: «2025, the whole year». | Pantalla |
| `STA-19` | 1 | Z | `50·P3` | Elijo un año concreto. Comparo «Games played», «Games finished» y «Spent in YYYY» con §6.4. | Coinciden con los valores de §6.4 para ese año. | Pantalla, copia de la base |
| `STA-20` | 2 | Z | `50·P3` | Con un año concreto, sin dispositivo y con actividad el año anterior, leo la comparación bajo cada cifra. | Textos del tipo «N more than Y», «<h> more than Y», «€x more than Y» o «Same as Y», con signo correcto según §6.4. Más gasto y más €/h, en rojo. | Pantalla |
| `STA-21` | 2 | Z | `50·P3` | Elijo el año más antiguo con datos. | No hay comparación, o «No comparison for Y» (el año anterior no tiene actividad). | Pantalla |
| `STA-22` | 2 | Z | `50·P2` | Paso por «More years» y elijo un año de dentro. | El popover lista los años que no caben; el botón pasa a mostrar ese año y Overview se recalcula. | Pantalla |
| `STA-23` | 2 | Z | `50·P3 (var: un «Beaten» de 2019 apuntado a mano, sin sesiones en 2019)` | Miro las pestañas de año. | 2019 aparece (cualquier actividad cuenta, `screens/Stats.tsx`). Al elegirlo, «Games played» vale 0 y «Games finished» vale 1. | Pantalla |
| `STA-24` | 2 | Z | `40·P1` | Con un solo dispositivo, miro la cabecera. | No hay selector de dispositivo. | Pantalla |
| `STA-25` | 2 | Z | `50·P2 (dos PC con sesiones)` | Elijo un PC en el selector. | Las horas son solo las de ese PC; el gasto no se muestra; sale «Hand-logged hours and spending are not tied to a device, so they stay out of this view.»; la etiqueta añade «· <PC>». | Pantalla, copia de la base (`sessions.device_id`) |
| `STA-26` | 2 | Z | `50·P2 (dos PC)` | Cambio de año y de dispositivo varias veces. | Las cifras ruedan desde el valor anterior y no se remonta el árbol (no hay parpadeo blanco). Con reducir movimiento, salto directo. | Capturas seguidas |
| `STA-27` | 2 | Z | `50·P3` | Leo el titular del hero en All time. | «<Juego> leads your archive.» con el juego de más horas (valor de §6.4). | Pantalla |
| `STA-28` | 2 | Z | `50·P3 (var: líder con 45 % de las horas del año)` | Elijo ese año. | «A deep dive into <Juego>.». Con 44 % (otra variante): «<Juego> set the pace.». | Pantalla |
| `STA-29` | 2 | Z | `50·P3` | Pulso la tarjeta «Most played» del líder. | Abre la ficha de ese juego. | Pantalla, URL |
| `STA-30` | 2 | Z | `50·P2` | Miro «Period headlines» en un año concreto. | Hasta 3 líneas. El popover «How these are picked» explica que «A metric needs three other years with data to be compared». | Pantalla |
| `STA-31` | 2 | Z | `50·P3 (var: solo 2 años con datos)` | Miro los titulares. | «Headlines show up here once this period stands out from the rest of your history.». | Pantalla |
| `STA-32` | 1 | Z | `50·P3` | «Games finished» del hero frente a «Status changes › Beaten» del mismo año, y frente a «Finished» («N in YYYY»). P3 tiene un terminado con precisión `unknown`. | **SOSPECHA:** el hero excluye las fechas `unknown` y los otros dos no (`OverviewTab.tsx`, `StatusBreakdown.tsx`, `CompletedGallery.tsx`). Lo correcto: las tres cifras coinciden, o la diferencia se explica en pantalla. | Pantalla, copia de la base (eventos de estado y su precisión) |
| `STA-33` | 1 | Z | `50·P3` | Compras en EUR y en USD en el mismo año. Miro «Spent in YYYY» y «Average cost per hour». | **SOSPECHA:** todo sale con «€» y se suman divisas (`src/shared/format.ts`). Lo correcto: no sumar divisas distintas o convertirlas, y nunca rotular USD como €. | Pantalla, copia de la base (moneda de cada gasto) |
| `STA-34` | 1 | Z | `50·P3` | La misma compra en USD: la busco en el Journey (chip «Bought … · $x») y en Overview. | **SOSPECHA:** el Journey dice «$», Overview dice «€» (`journey/format.ts`). Lo correcto: el mismo símbolo en las dos. | Pantalla |
| `STA-35` | 2 | Z | `50·P3` | Juego gratis con muchas horas y juego caro con 0 h. Miro €/h en Overview y en GameStats. | Gratis: «€0.00/h» o equivalente. Caro con 0 h: «—», nunca «Infinity», «NaN» ni división por cero. | Pantalla |

#### §21.3.3 Overview › «When you played»

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `STA-36` | 1 | Z | `50·P3` | Heatmap «Activity» en un año concreto: paso el ratón por un día con 3 sesiones. | Ficha con «Wed, Mar 4», las horas del día, «3 sessions, the first 2:» y dos sesiones con hora (formato del ajuste) y juego. Horas = suma de ese día (valor de §6.4). | Pantalla, copia de la base |
| `STA-37` | 1 | Z | `50·P3` | Sesión de 23:30 a 02:00. Miro su día en el heatmap y en A1. | El heatmap la cuenta entera en el día de inicio; A1 pinta 3 celdas, dos del día siguiente (pie «Sessions that cross midnight paint both days.»). Se apunta si la diferencia confunde. | Pantalla |
| `STA-38` | 2 | Z | `50·P3` | Maratón del 31 de diciembre a las 22:00 hasta el 1 de enero a las 04:00. Abro el año nuevo. | El año nuevo conserva su nivel máximo: el día del año anterior no «envenena» la escala (cicatriz, `ActivityHeatmap.tsx`). | Pantalla |
| `STA-39` | 2 | Z | `40·P1` | Heatmap en «All time». | Pinta las últimas 52 semanas hasta hoy. **SOSPECHA:** la tarjeta no dice «last 52 weeks» y «All time» significa cosas distintas en Activity, en Hours per month (12 meses) y en When do you play (todo). Lo correcto: decirlo en la tarjeta. | Pantalla |
| `STA-40` | 3 | Z | `40·P1` | Ventana estrecha (900 px) y luego ancha. | El heatmap sigue cuadrado y dentro de su tarjeta (cicatriz). La última semana no se solapa con su rótulo. | Capturas |
| `STA-41` | 2 | Z | `50·P3` | «Hours per month in YYYY»: paso el ratón y luego Tab por las columnas. | Ficha «March 2026», valor y «N% of this view»; columnas enfocables con Tab. El total «<h> 2026 total» = suma (valor de §6.4). | Pantalla |
| `STA-42` | 2 | Z | `50·P3` | «When do you play?». | «<Day> your busiest day» = día de la semana con más horas (valor de §6.4). | Pantalla |
| `STA-43` | 2 | Z | `50·P3` | «Session length»: leo tramos y pie. | Tramos «<30m», «30m–1h», «1–2h», «2–4h», «4h+» con los conteos de §6.4. «Median», «Under an hour» y «Longest» (40 h de P3). La sesión de 0 s se apunta en qué tramo cae. | Pantalla |
| `STA-44` | 2 | Z | `50·P3 (var: 19 sesiones medidas)` | Miro A1 «Hour by weekday». | Línea «Needs 1 more … to show this.». | Pantalla |
| `STA-45` | 2 | Z | `50·P3 (var: 20 sesiones medidas)` | Miro A1. | Se pinta la rejilla. Recuadro pico de 3 h. | Pantalla |
| `STA-46` | 2 | Z | `50·P3 (var: jugador de 22:00 a 02:00)` | Miro el recuadro pico de A1 y el titular de A8. | **SOSPECHA:** la franja pico no cruza la medianoche (`hourGrid.ts`) y se parte. Lo correcto: «22:00–01:00» como una franja. | Pantalla |
| `STA-47` | 2 | Z | `50·P3 (var: 49 logros con fecha fiable)` | Miro la pieza principal del capítulo. | A8 no está: la principal es A1. | Pantalla |
| `STA-48` | 2 | Z | `50·P3 (var: 50 logros)` | Igual. | A8 «Your clock, by achievements» es la principal, con un titular del tipo «Saturdays, 16:00–19:00». Varios logros de un juego en la misma hora cuentan uno. | Pantalla |
| `STA-49` | 2 | Z | `50·P3 (var: 7 / 8 semanas)` | A3 «One game at a time?» por debajo y en el umbral. | Con 7: línea «Needs …». Con 8: cifra «of the weeks were one-game weeks» y veredicto según ≥ 60 % / ≥ 40 %. | Pantalla |
| `STA-50` | 2 | Z | `50·P3 (var: 9 / 10 días activos)` | A5 «How often you play». | Con 9: línea. Con 10: «of your days had play» y «Longest run in YYYY: N days, from <fecha>. No countdown, no guilt.». Un día con 4 min no cuenta como activo. | Pantalla |
| `STA-51` | 2 | Z | `50·P3 (var: 2 / 3 sesiones con dato de mando)` | «Controller or keyboard». | Con 2: «No sessions measured for controller use…» o línea de muestra. Con 3: «X% of your measured time … was on a controller.». | Pantalla |
| `STA-52` | 2 | Z | `50·P3` | H5 «Days to remember»: pulso uno de los tres días. | Navega a `/sessions?day=YYYY-MM-DD` de ese día. La sesión cuenta en el día en que empieza. | Pantalla, URL |
| `STA-53` | 2 | Z | `40·P1` | Pulso «More detail in Sessions: every session, day by day». | Abre `/sessions`. Con un dispositivo elegido, `/sessions?device=<id>`. | URL |

#### §21.3.4 Overview › «What you played»

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `STA-54` | 1 | Z | `50·P3` | «Most played» en All time. | Top 6 por horas en el orden de §6.4. El líder dice «X% of all your hours». Cabecera «Top 6 of M, by hours». Clic en una portada abre su ficha. | Pantalla |
| `STA-55` | 2 | Z | `50·P3` | «Status breakdown» en All time y «Status changes» en un año. | All time: foto actual (Unplayed, Playing, Beaten, On hold, Dropped) con los recuentos de §6.4. Año: transiciones Started, Beaten, Dropped, Put on Hold. | Pantalla, copia de la base |
| `STA-56` | 3 | Z | `40·P1` | Busco la explicación de Status sin ratón (Tab). | **SOSPECHA:** el icono Info solo explica al pasar el ratón (`StatusBreakdown.tsx`). Lo correcto: alcanzable con el teclado o visible (§2.5). | Pantalla |
| `STA-57` | 2 | Z | `50·P3` | «Playtime by game age». | Reparto en «New releases», «1–5 years», «5–10 years», «10+ years»; «N games without a release year stays outside the ring.». | Pantalla |
| `STA-58` | 3 | Z | `50·P3 (var: juego que sale justo a los 5 años de jugarlo)` | Miro en qué tramo cae. | **SOSPECHA:** los tramos se solapan en 5. Lo correcto: un único tramo, documentado. | Pantalla |
| `STA-59` | 3 | Z | `50·P3 (var: juego jugado antes de su salida)` | Miro su tramo. | **SOSPECHA:** cuenta como «New releases». Lo correcto: se explica o se excluye. | Pantalla |
| `STA-60` | 3 | Z | `40·P1` | Pulso una fila de la leyenda de edad (tiene `aria-pressed`). | **SOSPECHA:** no hace nada. Lo correcto: filtra o no se presenta como botón. | Pantalla |
| `STA-61` | 1 | Z | `50·P3` | «Finished»: leo el pie de la portada de un juego terminado con precisión de año. | **SOSPECHA:** pinta día y mes inventados (`CompletedGallery.tsx`). Lo correcto: solo el año, como el tooltip. | Pantalla |
| `STA-62` | 2 | Z | `50·P2` | «Finished» con muchos terminados: «Older completions» hasta el final y «Newer completions». | El contador «1/N» avanza. Al agrandar la ventana, la página se acota sin quedar vacía (cicatriz). | Pantalla |
| `STA-63` | 3 | Z | `50·P3` | Busco el tooltip de una portada de Finished con Tab. | **SOSPECHA:** solo sale con el ratón (`group-hover`). Lo correcto: también con el foco. | Pantalla |
| `STA-64` | 2 | Z | `50·P3` | Borro un juego terminado y vuelvo a Finished. | Ya no aparece y no hay hueco ni error (se ignoran los eventos de juegos borrados). | Pantalla, consola |
| `STA-65` | 2 | Z | `50·P3 (var: 9 / 10 juegos)` | B1 «Your tag fingerprint». | Con 9: línea. Con 10: bloques «What you play» y «What you buy and don't play». Clic en una etiqueta abre el desglose «See the <tag> games». | Pantalla |
| `STA-66` | 1 | Z | `50·P3` | «Backlog movement» en un año concreto. | Neto = horas HLTB que entraron − horas que salieron (valor de §6.4). Textos «Your backlog grew» / «You gained ground on it» / «You broke even». | Pantalla |
| `STA-67` | 2 | Z | `50·P3 (var: neto 0)` | Igual con entradas y salidas que se compensan. | **SOSPECHA:** pinta «−0 hours» con flecha de bajada. Lo correcto: «0 hours» y «You broke even». | Pantalla |
| `STA-68` | 2 | Z | `50·P3 (var: en el año solo entran juegos sin HLTB)` | Igual. | **SOSPECHA:** dice «Your backlog didn't move in YYYY.» aunque entraron juegos. Lo correcto: decir «+ N games with no HowLongToBeat estimate». | Pantalla |
| `STA-69` | 2 | Z | `50·P3` | Juego añadido en 2026 con «completado en 2015». Miro Backlog 2026. | No cuenta (la salida es anterior a la entrada; cicatriz, `BacklogDebtCard.tsx`). | Pantalla |
| `STA-70` | 2 | Z | `50·P3` | «Spent per year» en All time y «Spent per month in YYYY» en un año. | Una barra por año desde la primera compra, con rótulos «'24». Sumas = §6.4. Sin gasto: «No purchases logged yet.». | Pantalla |
| `STA-71` | 3 | Z | `50·P2 (dos PC)` | Elijo un PC y bajo hasta el gasto. | **SOSPECHA:** «Spending is not tied to a device.» sale dos veces (capítulo y D3). Lo correcto: una vez. | Pantalla |
| `STA-72` | 2 | Z | `50·P3` | F2 «Where you play» en All time y en un año. | All time: «Started per year, by platform». Año: «Platform» y «How you got them». Pulsar la fila de emuladores abre sus juegos. | Pantalla |
| `STA-73` | 2 | Z | `50·P2 (dos PC; uno con 9 sesiones)` | G1 «Your machines, your habits». | El PC con 9 sesiones dice «9 sessions so far: needs 1 more to read its habits.». «See its sessions» abre `/sessions?device=`. | Pantalla, URL |

#### §21.3.5 Pestaña You

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `STA-74` | 2 | Z | `40·P1` | Abro You y cambio el año en Overview antes. | You dice «Traits from your whole history. This page does not change with the year.» y no cambia con el año. | Pantalla |
| `STA-75` | 2 | Z | `30·P0` | Abro You sin datos. | Los capítulos sin tarjetas no se pintan; la página no queda rota. Sale el Player DNA en su estado (ver §21.3.6). | Pantalla |
| `STA-76` | 2 | Z | `50·P3 (var: 5 / 6 meses)` | A6 «Your eras». | Con 5: línea. Con 6: titular «<Juego> held N months» o «Your time, spread thin»; hover y clic por era; «See the eras». | Pantalla |
| `STA-77` | 2 | Z | `50·P3 (var: mes con 4 / 5 partidas con fecha)` | F1 «Your shelf by state». | Con 4: «Needs a month with 5 dated playthroughs to show this.». Con 5: áreas Finished/Playing/Resting/Dropped; clic en un mes: «Your shelf at the end of …». | Pantalla |
| `STA-78` | 2 | Z | `50·P3 (var: 11 / 12 meses activos)` | A9. | Con 11: línea. Con 12: «N years at a glance» y celdas clicables. | Pantalla |
| `STA-79` | 2 | Z | `50·P3 (var: 2 / 3 juegos infinitos)` | F5 «Your endless games». | Con 2: línea. Con 3: por años; clic: «Endless games you came back to in YYYY». | Pantalla |
| `STA-80` | 2 | Z | `50·P3 (var: 1 / 2 años)` | A2 «Your typical year». | Con 1: línea. Con 2: barras por mes; clic en un mes y «See <Month> games». | Pantalla |
| `STA-81` | 2 | Z | `50·P3` | H2 «Your records and when you broke them»: «See the records». | Récords = §6.4 (sesión más larga 40 h…). | Pantalla |
| `STA-82` | 2 | Z | `50·P3 (var: 2 / 3 sagas de ≥ 2)` | B4 «Your series». | Con 2: línea. Con 3: estanterías y «See every series». | Pantalla |
| `STA-83` | 2 | Z | `50·P3 (var: 4 / 5 cerrados de nota ≥ 85)` | B2 «You versus the critics». | Con 4: «Needs 1 more finished or dropped games scored 85+ to compare.». Con 5 en cada grupo y 20 en total: la comparación. | Pantalla |
| `STA-84` | 3 | Z | `50·P3` | Busco la fuente de la nota de B2 sin ratón. | **SOSPECHA:** «Score from <fuente>» solo al pasar el ratón. Lo correcto: visible o con el foco. | Pantalla |
| `STA-85` | 2 | Z | `50·P3 (var: Plan con 9 / 10, nada salió del Plan / algo salió)` | B6 «From the Plan to the controller». | No aparece ni como línea con 9, ni con 10 si nada salió del Plan. Con 10 y salidas: «See what left your Plan». | Pantalla |
| `STA-86` | 2 | Z | `50·P3 (var: 19 / 20 cerrados con HLTB)` | C1 «Where playthroughs break». | Con 19: línea. Con 20: curva y «See the drops». Sin abandonos con HLTB: «You have not dropped a game with an HLTB time yet.». | Pantalla |
| `STA-87` | 2 | Z | `50·P3` | C7, C10, C9, C2, C3, A7, A4, C4, C5, C6: cada una justo por debajo de su mínimo (tabla de §21.1). | Cada una es una línea discontinua bajo su fila, con su texto propio (por ejemplo, «Needs 5 breaks of the same length to show a comeback rate.»). Ninguna tarjeta vacía con ejes. | Pantalla (atributo `data-insight-state="insufficient"`) |
| `STA-88` | 2 | Z | `50·P3` | Las mismas diez justo en el umbral. | Todas se pintan. Cifras de C3 «You vs HowLongToBeat» = ratio medio de §6.4. | Pantalla |
| `STA-89` | 1 | Z | `50·P3 (var: ningún gasto > 0)` | Bajo You entera. | El capítulo «What it costs» no aparece (`whatItCostsAdapter.ts`). | Pantalla |
| `STA-90` | 2 | Z | `50·P3` | D1 «The value of each purchase». | «Best value» y «Priciest per hour» con los juegos de §6.4; el juego de 0 h no rompe la gráfica log-log. | Pantalla, consola |
| `STA-91` | 2 | Z | `50·P3 (var: 11 / 12 compras)` | D4 «Your purchase calendar». | Con 11: línea con la frase del cálculo. Con 12: calendario y «See the purchases». | Pantalla |
| `STA-92` | 2 | Z | `50·P3` | La vitrina «The cabinet»: pulso «Your rarest trophy». | Abre la ficha del juego con ese logro destacado (flash). «X% of players» = rareza guardada. | Pantalla |
| `STA-93` | 2 | Z | `50·P3` | «Almost there»: pulso el icono de un logro que falta. | **SOSPECHA:** además de destacar el logro, abre la ficha (está dentro del botón, `AchievementsShowcase.tsx`). Lo correcto: un solo efecto, el que dice el tooltip. | Pantalla |
| `STA-94` | 3 | Z | `50·P3` | Leo el subtítulo de «Almost there». | **SOSPECHA:** dice «choose tonight's final push», contra §2.5 («nunca por el tiempo de esa noche»). Lo correcto: un texto sin «tonight». | Pantalla |
| `STA-95` | 2 | Z | `50·P2` | «Perfect games»: «More perfect games» hasta el final. | Páginas de 8; «N at 100%» = §6.4. | Pantalla |
| `STA-96` | 2 | Z | `30·P0` | You sin ningún logro. | La vitrina no aparece; sin errores. | Pantalla |
| `STA-97` | 1 | Z | `50·P3` | H3 «What if…?»: miro el valor inicial del deslizador y el aside. | Arranca en «Your recent pace: <h> a week» redondeado (valor de §6.4). Sin ritmo (< 7 días medidos o < 0,5 h a la semana) arranca en 6 h. | Pantalla |
| `STA-98` | 2 | Z | `50·P3` | Muevo el deslizador de 6 a 12 h. | Las fechas «~Apr 15, 2027» se adelantan; aparece «Back to your pace» y al pulsarlo vuelve al inicio. | Pantalla |
| `STA-99` | 2 | Z | `50·P3` | Enciendo «What if I skipped the ones over 40h?». | Los de más de 40 h salen tachados con «Skipped»; si todos lo son: «Everything in your queue is longer than 40h. Turn the switch off to see dates again.». | Pantalla |
| `STA-100` | 2 | Z | `50·P3` | Juego empezado sin tocar en 90 días y otro en 89. | El de 90 queda fuera de la cola de H3 (aparcado); el de 89, dentro. | Pantalla |
| `STA-101` | 2 | Z | `40·P1` | C8 «Will you finish it?» sin ningún juego empezado. | «Start a game and this shows how likely you are to finish it.». | Pantalla |
| `STA-102` | 2 | Z | `50·P2` | «Coming in your series». | Lanzamientos de tus sagas con «Out since <Mmm YYYY>» y «See your games». Sin novedades: «No new games announced in your series right now.». | Pantalla |
| `STA-103` | 2 | Z | `40·P1` | Desde la ficha de un juego con «For you», pulso «See it in Stats». | Abre `/stats?tab=you` y en ≤ 4 s baja hasta el capítulo; con reducir movimiento, sin animación. | Pantalla, tiempos |
| `STA-104` | 2 | Z | `50·P2` | Lo mismo con la veterana y Stats sin precargar (justo tras arrancar la app). | Llega al capítulo. **SOSPECHA:** con 4 s de espera puede quedarse arriba (`useOpenStatsChapter.ts`). Lo correcto: siempre baja. | Pantalla |

#### §21.3.6 Player DNA

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `STA-105` | 1 | Z | `20` sin claves + `40·P1` | Bajo al final de You. | «Who are you, player?», «Add your Anthropic key in Integrations to read your player DNA.» y «Open Integrations», que lleva a `/settings/integrations`. Ninguna llamada de red a Anthropic. | Pantalla, consola de red |
| `STA-106` | 2 | Z | `30·P0` | Con clave y menos de 3 juegos con horas. | «Play a few more games first: your DNA needs at least three games with play time.». | Pantalla |
| `STA-107` | 1 | Z | `40·P1` | Con clave y datos, sin DNA. Espero 2 min en You sin pulsar nada. | «Read my player DNA» y «Uses your Anthropic key, a few cents.». No se genera solo: ninguna llamada a Anthropic (§2.2). | Pantalla, red, consumo de la cuenta |
| `STA-108` | 1 | Z | `40·P1` | **(gasta)** Pulso «Read my player DNA». | «Reading your player DNA», «This takes a few seconds.» y pasos que cambian cada 2,2 s («Sorting your genres» … «Writing your character sheet»). Termina en la ficha «Player 1 · Your class». Coste apuntado. | Pantalla, bitácora |
| `STA-109` | 2 | Z | `40·P1` | **(gasta)** Pulso «Read my player DNA» dos veces seguidas muy deprisa. | Una sola generación y un solo cobro (`src/main/playerDna/service.ts`). | Consumo de la cuenta, registro de la app |
| `STA-110` | 2 | Z | `40·P1` | Tras STA-108, compruebo la ficha. | «Signature games» = los 3 de más horas. «LV» y «<h> played · <h> to LV n+1». «Next quest, from your Plan» es un juego del Plan. | Pantalla, copia de la base |
| `STA-111` | 2 | Z | `40·P1` | **(gasta, solo en el paso de generar)** Con DNA hecho, termino un juego y vuelvo a You. | Aviso «Out of date. You finished a game since this was written.» y «Regenerate». No se regenera solo. | Pantalla, red |
| `STA-112` | 2 | Z | `40·P1` | Con DNA hecho, juego 9 sesiones nuevas y luego 1 más. | Con 9 no hay aviso; con 10: «10 new sessions since this was written.» (umbral ≥ 10, `staleness.ts`). | Pantalla |
| `STA-113` | 2 | Z | `40·P1` | **(gasta)** Pulso «Regenerate». | Nueva ficha con «Since last reading (fecha)» y cambios de atributos ▲/▼ o «Your attributes held steady.». | Pantalla |
| `STA-114` | 3 | Z | `40·P1` | Tras regenerar con nivel menor que el anterior (forzar con datos), leo la barra de nivel. | **SOSPECHA:** dice «Up from LV n» aunque bajó (`PlayerDnaSheet.tsx`). Lo correcto: «Down from LV n» o nada. | Pantalla |
| `STA-115` | 2 | Z | `40·P1 + sin red` | **(intenta gastar)** Pulso «Read my player DNA» sin red. | «Signal lost», «Couldn't read your DNA. <error>» y «Try again». Al volver la red, «Try again» funciona. | Pantalla |
| `STA-116` | 2 | Z | `40·P1` | Con la clave de Anthropic inventada (formato válido, sin saldo), pulso leer. | Estado `error` con un mensaje que dice que la clave fue rechazada; sin cuelgue en «Reading». | Pantalla |
| `STA-117` | 2 | Z | `40·P1` | Con DNA ya generado, quito la clave de Anthropic en Settings y vuelvo. | **SOSPECHA:** el perfil se oculta y sale «no-key» (`PlayerDnaSection.tsx`). Lo correcto: enseñar el perfil guardado y avisar de que no se puede regenerar. | Pantalla |
| `STA-118` | 2 | Z | `40·P1` | **(gasta)** Durante «Reading your player DNA», cambio a Overview y vuelvo. | Sigue en «generating» (sondeo cada 1,5 s) y acaba en la ficha; no se lanza una segunda generación. | Pantalla, consumo |
| `STA-119` | 3 | Z | `40·P1` | Con reducir movimiento, mientras genera. | El paso fijo es «Writing your character sheet», sin rotar. | Pantalla |

#### §21.3.7 Pestaña Compare

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `STA-120` | 2 | Z | `40·P1` (un solo año) | Abro Compare. | «Compare two years — Comparing needs activity in at least two different years.». | Pantalla |
| `STA-121` | 1 | Z | `50·P3` | Abro Compare con varios años. | Par por defecto: el penúltimo frente al último. Las cifras de «Side by side» coinciden con §6.4 para esos dos años. | Pantalla |
| `STA-122` | 2 | Z | `50·P2` | Cambio el año A al mismo que B. | El selector de cada uno excluye el año elegido en el otro: no se puede. | Pantalla |
| `STA-123` | 2 | Z | `50·P2` | Elijo un par y voy a Overview; vuelvo a Compare. | DEDUCIDO: el par se pierde, porque cambiar de pestaña remonta el contenido (`key={tab}` en `screens/Stats.tsx`) y el par vive en el estado de `CompareTab`. Se apunta qué pasa; es un roce si sorprende. | Pantalla |
| `STA-124` | 2 | Z | `50·P3` | Lectura de «What changed most from A to B» y la conclusión «Of the N numbers you can compare, X went up and Y went down…». | X + Y ≤ N; la métrica que «moved most» es la de mayor cambio relativo de §6.4. | Pantalla |
| `STA-125` | 2 | Z | `50·P3 (var: el año A sin sesiones medidas)` | Miro «When you played» de Compare. | «Only YYYY has measured sessions: Afterplay started measuring in …». | Pantalla |
| `STA-126` | 2 | Z | `50·P3` | Fila «Controller time»: los dos años con ≥ 3 sesiones con dato, y luego uno con 2. | Con ≥ 3 en los dos sale la fila; con 2 en uno, no. | Pantalla |

#### §21.3.8 Journey

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `STA-127` | 2 | Z | `30·P0` | Abro Journey sin datos. | «Your journey starts here» / «Played and logged games will become part of it.». | Pantalla |
| `STA-128` | 1 | Z | `50·P3` | Abro Journey. Leo las tres cifras de la cabecera. | «N games played», «<h> played», «N sessions» = §6.4. | Pantalla |
| `STA-129` | 2 | Z | `40·P1` | Miro el bloque del mes en curso. | «<Mes>», «So far, live» y «The written story arrives when <Mmm> closes.». | Pantalla |
| `STA-130` | 2 | Z | `50·P2` | Pulso un año y luego un mes del índice «Journey date navigation». | Baja hasta él en ≤ 5 s y lo resalta; una rueda durante el viaje lo cancela al momento. | Pantalla |
| `STA-131` | 2 | Z | `50·P2` | Navego a `#/stats?view=journey&month=2023-05`. | Baja a mayo de 2023 y después la URL queda sin `month` ni `view`. | Pantalla, URL |
| `STA-132` | 2 | Z | `40·P1` | Navego a `?view=journey&month=` con el mes EN CURSO. | **SOSPECHA:** salta al año o no salta, y aun así borra el parámetro (`Journey.tsx`). Lo correcto: llegar al bloque del mes en curso. | Pantalla, URL |
| `STA-133` | 2 | Z | `40·P1` | Desde la ficha de un juego, «See in Journey». | Abre `?view=journey&follow=<id>`; chip «Following <juego>» y «N months with this game»; los demás juegos atenuados. | Pantalla, URL |
| `STA-134` | 2 | Z | `40·P1` | Cierro el chip con la X «Stop following <juego>». | Se quita `follow` y vuelven todos los juegos. | Pantalla, URL |
| `STA-135` | 2 | Z | `50·P3` | Mes con 7 juegos jugados: miro el mosaico. | **SOSPECHA:** pinta 6 y no dice «+1» (`MonthMosaic.tsx`). Lo correcto: indicar los que faltan. | Pantalla |
| `STA-136` | 2 | Z | `50·P3` | Paso el ratón y luego Tab por una portada del mosaico. | Panel con fechas, «played», «sessions» y el rastro, o «Manually logged playthrough». Sale también con el foco. | Pantalla |
| `STA-137` | 2 | Z | `50·P3` | Pulso un chip de evento del mes («Finished <juego> · Mar 4»). | Abre la ficha del juego. | Pantalla |
| `STA-138` | 1 | Z | `40·P1` | Sin clave de Anthropic, miro un mes cerrado sin relato. | «This month's story has not been written yet.» y SIN botón «Write it» (`RecapBlocks.tsx`). | Pantalla |
| `STA-139` | 1 | Z | `40·P1` | **(gasta)** Con clave, pulso «Write it» en un mes cerrado. | El relato aparece con su mood. Coste apuntado. | Pantalla, bitácora |
| `STA-140` | 2 | Z | `40·P1 + sin red` | **(intenta gastar)** «Write it» sin red. | **SOSPECHA:** el botón dice «Queued…» aunque falle (`RecapBlocks.tsx`). Lo correcto: un error visible y el botón de nuevo. | Pantalla |
| `STA-141` | 2 | Z | `50·P3` | **(gasta)** Relato antiguo v5: pulso «Rewrite this story». | Se reescribe con «The awards» y actos. | Pantalla |
| `STA-142` | 2 | Z | `50·P3` | **(gasta)** Mes tranquilo: «Write a line for this month». | Aparece una línea en el desplegable «A quiet month · …». | Pantalla |
| `STA-143` | 1 | A | `40·P1` | Arranco la app con clave y no toco nada durante 5 min. Miro si se generan relatos. | Se apunta cuántos relatos de periodos recién cerrados se generan solos (VERIFICADO que ocurre, `detect.ts`; PA-08). Cada llamada cuenta para el techo. | Consumo de la cuenta, red, bitácora |
| `STA-144` | 2 | M | `40·P1` | «Share as image» en un mes. Acepto el diálogo «Save image». | Guarda «Afterplay <Mes Año>.png» en Imágenes; toast «Image saved» con la ruta. La imagen es la tarjeta del mes, completa. | Disco, la imagen guardada |
| `STA-145` | 2 | M | `40·P1` | «Share as image» y cancelo el diálogo. | No pasa nada: ni toast ni fichero. | Pantalla, disco |
| `STA-146` | 3 | M | `40·P1` | «Share as image» con zoom de la ventana al 125 % (Ctrl +). | **SOSPECHA:** la captura usa px CSS y puede salir desplazada (`ShareCard.tsx`). Lo correcto: la tarjeta entera y centrada. | La imagen guardada |
| `STA-147` | 3 | M | `40·P1` | Mientras el diálogo de guardado está abierto, miro la ventana. | **SOSPECHA:** la tarjeta queda pintada arriba a la izquierda sobre la página. Lo correcto: no se ve. | Captura del canal C |
| `STA-148` | 2 | Z | `40·P1` | Desde Sessions, la tarjeta «Your <Month> story is ready» → «Read it in your Journey →». | Abre el Journey en ese mes. | Pantalla, URL |
| `STA-149` | 3 | Z | `40·P1` | Journey con reducir movimiento: pulso un año lejano. | Salto instantáneo, sin animación. | Pantalla |
| `STA-150` | 2 | Z | `40·P1` | Fuerzo un fallo de la consulta del Journey (base copiada con la tabla de recaps dañada, app cerrada). | **SOSPECHA:** Journey queda en blanco para siempre (`Journey.tsx`). Lo correcto: un mensaje de error y reintentar. | Pantalla, consola |

#### §21.3.9 GameStats (`/stats?game=<id>`) e insights fuera de Stats

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `STA-151` | 1 | Z | `50·P3` | Abro GameStats del juego de 2000 h en 900 sesiones. | «#N of M games by playtime», «X% of all your hours», «Total hours» = 2000h, «Sessions» = 900 y media = 2000h/900 (valor de §6.4). | Pantalla, copia de la base |
| `STA-152` | 2 | Z | `50·P3` | GameStats de un juego con 0 sesiones medidas. | «Sessions, no measured time»; «Cost per hour» con «—» si no hay horas. | Pantalla |
| `STA-153` | 2 | Z | `50·P3` | «Choose game», busco con texto que no existe. | «No games match.»; con texto válido, ≤ 40 resultados. | Pantalla |
| `STA-154` | 2 | Z | `50·P3` | Cambio de un juego con años 2021-2023 a uno solo de 2025 en GameStats. | El heatmap del juego vuelve al año más reciente del nuevo juego (cicatriz); su selector queda desactivado con una sola opción. | Pantalla |
| `STA-155` | 2 | Z | `40·P1` | `#/stats?game=<id inexistente>`. | «Couldn't load stats for this game.» con «Back to all games». | Pantalla |
| `STA-156` | 2 | Z | `50·P3` | «Trophy cabinet» del juego: Night Owl con 35 % y con 34 % de horas entre 22 y 06. | Con 35 % se gana; con 34 %, no (umbral ≥ 35 %). | Pantalla |
| `STA-157` | 2 | Z | `40·P1` | Con 10 sesiones medidas, cierro una sesión que es la más larga de siempre. | El aviso de sesión dice «Your longest session ever.». Con 9 sesiones previas: sin línea. | Aviso |
| `STA-158` | 2 | Z | `40·P1` | Ficha de un juego con 1 frase de «For you» y con 2. | Con 1, nada; con 2, la sección (mínimo 2). | Ficha del juego |

#### §21.3.10 Hover, desgloses y volumen

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `STA-159` | 2 | Z | `50·P2` | Paso el ratón por cada gráfica de Overview y de You, una por una, con capturas antes y durante. | Nada cambia de alto ni se mueve: solo aparece la ficha fija (cicatriz de `chartHoverMath.ts`). | Capturas comparadas píxel a píxel fuera de la ficha |
| `STA-160` | 2 | Z | `50·P3` | Abro un desglose («See the games») y pulso «Sessions» en una fila con día. | Navega a `/sessions?game=<id>&day=YYYY-MM-DD` y el panel se cierra. | URL |
| `STA-161` | 2 | Z | `50·P3` | Abro un desglose y lo cierro con Esc, luego con la X «Close», luego pulsando el velo. | Las tres cierran. | Pantalla |
| `STA-162` | 3 | Z | `50·P3` | Desglose de A6 o F1 con una fila sin juego. | **SOSPECHA:** «Open game» lleva a `/games/` vacío. Lo correcto: la fila no ofrece «Open game». | URL |
| `STA-163` | 2 | Z | `50·P3` | Abro «How it's calculated» de tres tarjetas con el teclado. | Se abre con Enter y se cierra con Esc; muestra fórmula, «Sample: …» y exclusiones. | Pantalla |
| `STA-164` | 2 | Z | `50·P2` | Abro Stats con la veterana; mido de pulsar a contenido pintado en Overview, You y Journey. | ≤ 1 s cada una (§30), con algo que diga que carga si pasa de 300 ms. | Tiempos del conductor |
| `STA-165` | 3 | Z | `50·P2` | Recorro todas las tarjetas buscando texto cortado o pisado a 1280 y a 1920 px. | Ningún texto informativo truncado (§2.5). | Capturas |

#### §21.3.11 Reloj, zona horaria y la app abierta

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `STA-166` | 2 | Z | `40·P1 + reloj a 23:58` | Abro Overview con el heatmap en All time. Espero a las 00:02 sin tocar nada y juego 5 min. Vuelvo a mirar sin recargar. | **SOSPECHA:** el heatmap sigue en el día anterior y no pinta la sesión nueva en hoy (`ActivityHeatmap.tsx`, `useMemo` sin fecha). Lo correcto: el día nuevo aparece. | Pantalla |
| `STA-167` | 2 | Z | `40·P1 + reloj al último día del mes, 23:58` | Journey abierto en el mes en curso. Paso la medianoche. | **SOSPECHA:** el bloque «So far, live» sigue siendo el mes viejo (`Journey.tsx`). Lo correcto: el mes viejo pasa a cerrado y aparece el nuevo. | Pantalla |
| `STA-168` | 2 | Z | `40·P1 + reloj a 31-dic 23:58` | Overview en el año en curso. Paso a 1 de enero. | Se apunta si la etiqueta «2026, still being written» cambia sola (se recalcula en cada render) y si aparece la pestaña del año nuevo. Lo correcto: año nuevo disponible y el viejo «the whole year». | Pantalla |
| `STA-169` | 2 | Z | `50·P3 + reloj fijo` | H3 «What if…?» y «Backlog movement» abiertos; adelanto el reloj un día. | **SOSPECHA:** las fechas y el saldo no se mueven (`now` al montar). Lo correcto: recalculan al cambiar el día, o al menos al volver a la pestaña. | Pantalla |
| `STA-170` | 1 | Z | `50·P3` | Sesión que cruza el cambio a horario de verano (29-mar-2026, 01:30 a 03:30 de reloj). Miro duración en GameStats, heatmap y Session length. | Duración real = 1 h (no 2 h); el heatmap no duplica ni pierde un día (`Math.round`, cicatriz). | Pantalla, copia de la base |
| `STA-171` | 1 | Z | `50·P3` | Sesión que cruza el cambio a horario de invierno (25-oct-2026, 01:30 a 02:30 de reloj, pasando dos veces por las 02). | Duración real = 2 h. | Pantalla, copia de la base |
| `STA-172` | 2 | Z | `50·P3` | Cambio la zona horaria de Windows a UTC−5 con la app cerrada y la abro. | Las sesiones de madrugada cambian de día y de hora en el heatmap y A1 de forma coherente; los totales no cambian. Se apunta cualquier cifra total que varíe. | Pantalla |
| `STA-173` | 2 | Z | `40·P1` | Cambio el formato de hora a 12h en Settings y miro el tooltip del heatmap y la fecha del logro más raro. | Horas en «7:30 PM»; en 24h, «19:30». | Pantalla |

#### §21.3.12 Variante TV

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `STA-174` | 2 | Z | `50·P3` | Comparo las cifras del Journey de escritorio con las de `/tv/journey` (portada: played, games, years). | Mismas horas y juegos. La navegación de TV se prueba en §26. | Pantalla de los dos modos |
| `STA-175` | 3 | Z | `50·P3` | Página de año en TV con un solo día jugado. | **SOSPECHA:** dice «1 days played» (`TvActivityHeatmap.tsx`). Lo correcto: «1 day played». | Pantalla TV |

### §21.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| «€» fijo para cualquier divisa y sumas de divisas distintas | `src/shared/format.ts` | `STA-33` |
| El Journey enseña la moneda real y Overview «€» | `src/renderer/src/components/stats/journey/format.ts` | `STA-34` |
| Terminados contados distinto en hero, Status changes y Finished | `src/renderer/src/components/stats/tabs/OverviewTab.tsx`, `StatusBreakdown.tsx`, `CompletedGallery.tsx` | `STA-32` |
| Finished pinta día y mes con precisión de año o desconocida | `src/renderer/src/components/stats/CompletedGallery.tsx` | `STA-61` |
| Backlog con neto 0 pinta «−0 hours» | `src/renderer/src/components/stats/BacklogDebtCard.tsx` | `STA-67` |
| Backlog «didn't move» aunque entraron juegos sin HLTB | `src/renderer/src/components/stats/BacklogDebtCard.tsx` | `STA-68` |
| Sin estados de error: Journey en blanco si falla su consulta | `src/renderer/src/components/stats/Journey.tsx` | `STA-150` |
| «Write it» dice «Queued…» aunque falle | `src/renderer/src/components/stats/journey/RecapBlocks.tsx` | `STA-140` |
| «Hoy» congelado al montar: heatmap | `src/renderer/src/components/stats/ActivityHeatmap.tsx` | `STA-166` |
| «Hoy» congelado: mes en curso del Journey | `src/renderer/src/components/stats/Journey.tsx` | `STA-167` |
| «Hoy» congelado: H3 y Backlog | `src/renderer/src/components/stats/cards/whatsNextAdapter.ts`, `BacklogDebtCard.tsx` | `STA-169` |
| DNA ya generado se oculta si falta la clave | `src/renderer/src/components/stats/PlayerDnaSection.tsx` | `STA-117` |
| «Up from LV n» aunque el nivel baje | `src/renderer/src/components/stats/PlayerDnaSheet.tsx` | `STA-114` |
| La franja pico de A1 y A8 no cruza la medianoche | `src/shared/domain/insights/hourGrid.ts` | `STA-46` |
| El mosaico del mes corta a 6 sin «+N» | `src/renderer/src/components/stats/journey/MonthMosaic.tsx` | `STA-135` |
| Tramos de edad solapados en 5 años | `src/renderer/src/components/stats/GameAgeDonut.tsx` | `STA-58` |
| Juego jugado antes de su salida cuenta como «New releases» | `src/renderer/src/components/stats/GameAgeDonut.tsx` | `STA-59` |
| Filas de edad con `aria-pressed` que no hacen nada | `src/renderer/src/components/stats/GameAgeDonut.tsx` | `STA-60` |
| Info de Status solo al pasar el ratón | `src/renderer/src/components/stats/StatusBreakdown.tsx` | `STA-56` |
| Tooltip de Finished sin foco | `src/renderer/src/components/stats/CompletedGallery.tsx` | `STA-63` |
| Fuente de la nota de B2 solo con el ratón | `src/renderer/src/components/stats/cards/B2CriticsVsYou.tsx` | `STA-84` |
| Share as image: tarjeta visible durante el diálogo | `src/renderer/src/components/stats/journey/ShareCard.tsx` | `STA-147` |
| Share as image: captura desplazada con zoom | `src/renderer/src/components/stats/journey/ShareCard.tsx` | `STA-146` |
| El año y el par de Compare no van en la URL y se pierden | `src/renderer/src/screens/Stats.tsx`, `tabs/CompareTab.tsx` | `STA-06`, `STA-123` |
| `?month=` del mes en curso borra el parámetro sin llegar | `src/renderer/src/components/stats/Journey.tsx` | `STA-132` |
| «Spending is not tied to a device.» duplicado | `src/renderer/src/components/stats/chapters/WhatYouPlayedChapter.tsx`, `cards/D3InGameSpend.tsx` | `STA-71` |
| Desglose con `gameId` vacío lleva a `/games/` | `src/renderer/src/components/stats/cards/A6Eras.tsx`, `F1ShelfOverTime.tsx` | `STA-162` |
| Icono de «Almost there» abre la ficha además del destello | `src/renderer/src/components/stats/AchievementsShowcase.tsx` | `STA-93` |
| «choose tonight's final push» contra §2.5 | `src/renderer/src/components/stats/AchievementsShowcase.tsx` | `STA-94` |
| «All time» significa cosas distintas según la tarjeta | `src/renderer/src/components/stats/ActivityHeatmap.tsx`, `HoursByMonthChart.tsx` | `STA-39` |
| Deep-link a capítulo con 4 s de espera se queda arriba en frío | `src/renderer/src/components/insights/useOpenStatsChapter.ts` | `STA-104` |
| Plural roto «1 days played» en TV | `src/renderer/src/tv/TvActivityHeatmap.tsx` | `STA-175` |
