# Kit de tarjetas de Stats

Lo que usan todas las tarjetas de los capítulos (`../chapters/*`). Léelo antes de añadir una.

## Dónde va cada cosa

| Pestaña  | Capítulo (fichero)                                                                                                                                                                         | Responde a              |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- |
| Overview | `OverviewHero` (0), `WhenYouPlayedChapter` (1), `WhatYouPlayedChapter` (2)                                                                                                                 | Year y Device           |
| You      | `YourHistoryChapter` (3), `WhatDrawsYouChapter` (4), `HowYouFinishChapter` (5), `WhatItCostsChapter` (6), `CabinetChapter` (7), `WhatsNextChapter` (8), `YourSheetChapter` (9, Player DNA) | Nada: todo el historial |
| Compare  | `../tabs/CompareTab`                                                                                                                                                                       | Sus propios dos años    |
| Journey  | `../Journey.tsx`                                                                                                                                                                           | —                       |

Cada capítulo lista sus **SLOTS** en la cabecera, con el id de la idea de la propuesta (A1, C7…) y un comentario `{/* n. Hueco X */}` en el JSX donde va la tarjeta. Un agente toca solo el fichero de su capítulo y el de su tarjeta.

## Añadir una tarjeta

1. Crea la tarjeta en `components/stats/cards/<IdeaId><Nombre>.tsx` (p. ej. `cards/C7FinishByLength.tsx`). Los cálculos, puros y con test, en `src/shared/domain/` (o en un `.ts` junto a la tarjeta si solo son de presentación).
2. Lee los datos con los hooks cacheados: `useStatsInsights()` (hechos por juego y partida), `useSessionStats()`, `useGames()`… No pidas nada nuevo al main si el DTO ya lo trae.
3. Monta la tarjeta con `InsightCard`:

```tsx
const { insights } = useStatsInsights();
const closed = closedPlaythroughsOf(insights); // dominio puro
const drilldown = useDrilldown();
return (
  <InsightCard
    id="how-you-finish.finish-by-length"
    title="Do you finish the long ones?"
    conclusion={
      <>
        You finish <b>{formatShare(rate)}</b> of games under 20 hours.
      </>
    }
    sample={{
      n: closed.length,
      unit: 'closed playthrough',
      min: SAMPLE_MINIMUMS.closedPlaythroughs,
    }}
    howCalculated={{
      formula: 'Finished ÷ (finished + dropped), by HowLongToBeat main story band.',
      exclusions: ['Endless games', 'Games without a HowLongToBeat estimate'],
    }}
    onDrilldown={() => drilldown.open({ title: 'Long games you finished', items })}
  >
    {/* la gráfica */}
  </InsightCard>
);
```

4. Ponla en su hueco del capítulo, en el orden de la cabecera. Si necesita datos que el capítulo ya tiene, pásalos por props; si no, que los lea ella.
5. Si la tarjeta dice algo raro del periodo, propón un titular (solo en Overview): `useHeadlineCandidate('when-you-played.mi-id', miCandidato(...))`, con un constructor puro en `headlineCandidates.ts` y su test.
6. Tests: el cálculo en `src/shared/domain/__tests__`, la frase en `kit/__tests__`. E2E: la tarjeta lleva `data-insight="<id>"` y `data-insight-state="ready" | "insufficient"`.

## API

### `InsightCard` (`InsightCard.tsx`)

| Prop                              | Qué                                                                                                                                                 |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`                              | Estable. Sale en `data-insight`.                                                                                                                    |
| `title`                           | El título de la tarjeta.                                                                                                                            |
| `conclusion?`                     | La frase de conclusión (plantilla, sin IA). `<b>` resalta la cifra en fósforo.                                                                      |
| `coverage?`                       | «Measured sessions only, since Jul 2026» en gráficas temporales (`measuredCoverageLabel`).                                                          |
| `sample?`                         | `{ n, unit, unitPlural?, min }`. Pinta «n = 112 games» en el pie; si `n < min`, la tarjeta entera es **una línea** («Needs 3 more … to show this»). |
| `insufficientText?`               | Sustituye a esa línea.                                                                                                                              |
| `empty?`                          | Fuerza la línea (p. ej. todo a cero).                                                                                                               |
| `howCalculated?`                  | `{ formula, sample?, exclusions? }` → popover «How it's calculated».                                                                                |
| `onDrilldown?`, `drilldownLabel?` | Botón de desglose del pie (por defecto «See the games»).                                                                                            |
| `aside?`                          | Algo pequeño a la derecha del título.                                                                                                               |
| `children`                        | El cuerpo (la gráfica).                                                                                                                             |

`InsightLine({ id, title, text })` es la versión de una línea, para usarla sola (los capítulos la usan para las gráficas existentes sin datos).

### Desglose (`drilldown.ts`, `DrilldownPanel.tsx`)

`useDrilldown().open({ title, subtitle?, items })` abre el panel lateral. Cada `DrilldownItem` es `{ key, gameId, title, coverUrl, value?, detail?, sessions? }`. Cada fila enlaza a la ficha (`/games/<id>`) y, si lleva `sessions`, a Sessions (`true` = todas las del juego; `{ day: ms }` = ese día). `sessionsHref(gameId, sessions)` da la URL. El `DrilldownProvider` lo monta `screens/Stats.tsx`.

### Titulares (`headlineScore.ts`, `useHeadlines.ts`, `headlines.tsx`, `headlineCandidates.ts`)

- `HeadlineCandidate = { id, text: { before, emphasis, after }, rarity: 0..1, source }`.
- `rarityVsHistory(value, otrosPeriodos, { direction, minHistory })`, `rarityOfMultiple(ratio)`, `topHeadlines(candidatos, 3)`.
- `useHeadlineCandidate(id, candidato | null)` registra; `useTopHeadlines(3)` lee (el hero). `HeadlinesProvider` envuelve Overview.
- Candidatos ya hechos: `finishesHeadline`, `spendHeadline`, `longestSessionHeadline`, `peakMonthHeadline`, `leaderShareHeadline`.

### Frases (`phrases.ts`)

`plural(n, 'game')`, `listPhrase([...])`, `fill('You finish {rate}.', { rate })`, `versusHistory(valor, otros)` («your most in any year», «more than in 7 of your 9 other years»), `multipleOf(ratio)`.

### Cifras (`format.ts`)

`formatNumber`, `formatPercent`, `formatShare`, `formatRatio`, `formatHours`, `formatWholeHours`, `formatMoney`, `formatMonthYear`, `formatLongMonthYear`, `formatDay`, `dayParam`, `measuredCoverageLabel(days)`.

### Muestras (`sample.ts`)

`SAMPLE_MINIMUMS` (los de Player DNA, `shared/domain/playerFacts` `FACT_MINIMUMS`, más los de las tarjetas), `hasEnough`, `missingFor`, `sampleLabel`, `insufficientLine`.

## Reglas de la obra (no se saltan)

- Lo medido (sesiones) nunca se mezcla con lo reconstruido (estados, logros, compras) ni con lo registrado a mano sin decirlo. Las gráficas temporales llevan su `coverage`.
- Cada tarjeta dice su `n` y, sin mínimo, es una línea. Nunca un cero como titular.
- Los juegos `endless` van aparte en tasas de terminados y abandonos.
- Fechas `unknown` (papeleo del alta) fuera de lo temporal; `reliable: false` (logros) también.
- Las mismas cifras que Player DNA salen de `shared/domain/playerFacts`.
- UI en inglés, Fósforo, primitivas de `components/fx/` y reduced motion.

## Que no todas sean la misma caja

Veinte tarjetas con el mismo molde (título, frase con la cifra en ámbar, gráfica, pie) se leen como un panel de control. Tres herramientas para romperlo:

- **`variant`** de `InsightCard`: `'card'` (el panel, por defecto), `'bare'` (sin caja, sobre el fondo de la página: una cifra suelta, una tira de portadas, una comparación) y `'feature'` (la pieza principal del capítulo, de lado a lado y con el titular en grande; una por capítulo como mucho). Sale en `data-insight-variant`.
- **`headline`**: un titular de tres a seis palabras en la tipografía de cifras («Archaeologist, not day-one») en lugar de la frase larga. El título pasa a etiqueta pequeña y `conclusion` queda de apoyo, opcional. No todas lo llevan: dentro de un capítulo deben alternar titular corto, frase y cifra sola, y no abrir siempre con «You».
- **Portadas** (`CoverStrip`, `CoverThumb`): donde una cifra habla de juegos concretos, van sus carátulas. Siempre por estos componentes (usan `GameCover`, el cargador con caché local): una URL de portada en crudo no se pinta en un `<img>`.

## El hover de las gráficas (`chartHover.tsx`, `chartHoverMath.ts`, `chartHoverDom.ts`, `useHoverMarks.ts`)

Todas las gráficas se comportan igual al señalar un dato, y **ninguna mueve nada al hacerlo**. La referencia es `cards/D1PurchaseValue.tsx`.

- El detalle va en una ficha flotante junto al dato: `ChartTip` + `ChartTipBody` (portada opcional, título, cifra grande, línea de detalle), colocada con `chartTipPosition`. Nunca en una línea encima o debajo que cambie de alto al señalar: empuja la gráfica.
- Se señala el dato más cercano al puntero (`nearestPoint` para nubes, `nearestIndex` para columnas o meses, con `pointerIn`), no hace falta pisar una marca pequeña.
- Con ejes, una mira (`Crosshair`) lleva del dato a cada eje y escribe encima el valor exacto.
- El resto de marcas se apagan (`hoverDim`) y la señalada pasa a fósforo (`hoverMark`), con `hoverTransition`.
- Sin `<title>` de SVG (el cartel gris del sistema duplica la ficha); lo que una marca dice a un lector de pantalla va en `aria-label`.
- Una marca que además abre algo sigue siendo un botón con foco visible, y el foco señala igual que el ratón.
- Gráficas HTML (barras, tiras, filas y mosaicos de `<div>`): cada marca lleva `data-hover-mark={índice}` y el contenedor `relative` recibe `{...hover.bind}` de `useHoverMarks('x' | 'y' | 'xy')`, que señala la más cercana midiendo las cajas reales. Clases: `hoverMarkBar` y `hoverTransitionHtml`. Para medir a mano: `boxIn` (la caja de una marca en px del contenedor), `columnCenters` (entrada de `nearestIndex`) y `tipIn` (ficha junto a un punto sin salirse).
- Otras colocaciones de la ficha: `tipBeside` (debajo o encima de una fila o tira, para no tapar su rótulo) y `tipBesideOrAbove` (al lado, y encima si la gráfica es estrecha).
