[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §14. Games y la página de un juego (`BIB`)

### §14.1 Análisis

**Qué es para la persona.** «Library» es la lista de los juegos que tiene: la pestaña de la barra superior dice «Library», pero la ruta es `#/games`. La página de un juego (`#/games/:id`) reúne todo lo que la app sabe de él: el edificio de sus horas, sus sesiones, logros, partidas, notas, gasto y estado. Desde aquí se corrige con «Edit game». Un juego del Plan tiene su propia página, más corta (`#/plan/:id`).

**La lista (`src/renderer/src/screens/Library.tsx`, `src/renderer/src/components/layout/GameFilterPanel.tsx`, `src/renderer/src/lib/gameFilters.ts`), VERIFICADO**

| Pieza | Comportamiento |
| --- | --- |
| Buscador | Placeholder «Filter by title…». Esc lo borra. La X se llama «Clear search». Normaliza con `src/renderer/src/lib/search.ts`: quita acentos y apóstrofos, y convierte en espacio todo lo que no sea `[a-z0-9 ]`. Busca por subcadena. |
| «Status» | «All games», «Playing», «On Hold», «Resting», «Beaten», «Dropped», «Unplayed», cada uno con su recuento. Dentro del grupo combinan con OR. |
| «Kind» | «Endless», «Emulated». Combinan con **AND** dentro del grupo. |
| «Time played» | «Untouched» (≤0), «Under 5h», «5–20h» (5 ≤ h < 20), «Over 20h» (≥20). |
| «Released» | «2020s», «2010s», «2000s», «'90s & older». Un juego sin año no entra en ninguno. |
| «Genre» | Solo los géneros presentes, ordenados por número de juegos. Se ven 8 y se despliegan con «Show all N» / «Show fewer». Combinan con **AND** dentro del grupo. |
| «Order» | «Last played» (por defecto), «Title (A–Z)», «Most played», «Least played», «Recently added», «Newest release». |
| Pie | Solo con filtros activos: «Showing {shown} of {total}» y «Clear filters». No toca la búsqueda ni el orden. |
| Tamaño de portada | Deslizador de 110 a 300 en pasos de 10; por defecto 150. Doble clic lo devuelve a 150. Se guarda 500 ms después de soltar, en la configuración del PC (clave `libraryCoverSize`, `src/main/config/store.ts`). |
| Tarjeta | Botón. Clic, Enter o Espacio abren la ficha. Sin menú contextual. |
| Teclado | ←/→ mueven una tarjeta, ↑/↓ una fila, Home/End van al principio y al final (`src/renderer/src/components/library/GameGrid.tsx`). |

- La búsqueda, los filtros, el orden y la última tarjeta abierta viven **en memoria**: sobreviven a abrir una ficha, no a reiniciar la app.
- **Estados:**
  - Cargando: «Loading your library…».
  - Error: «Something went wrong loading your library. Try again in a moment.» con «Try again».
  - Sin resultados: «No games match “X”.».
  - Vacía: el onboarding de tres pasos (`src/renderer/src/components/library/LibraryOnboarding.tsx`).
- Los juegos del Plan **no** salen en la lista: `getGames` los excluye.

**Edit game (`src/renderer/src/components/library/EditGameModal.tsx`, `edit-game/*`), VERIFICADO**

- **Qué se edita:** título, playthrough elegido (etiqueta, fechas, «Extra content only», estado, horas, plataforma, formato y origen), endless, emulado, ejecutable, carpeta y notas.
- **Corrección del historial** (`edit-game/handleSave.ts`):
  - Cambia el tipo del evento final y conserva su fecha.
  - On Hold → Playing añade un `started`.
  - Beaten o Dropped → Playing borra los desenlaces posteriores al último `started`.
- **Borrado de playthrough:** «Remove playthrough» borra al momento, sin esperar a «Save changes».
- **Lo que no se puede vaciar:**
  - El título: si se deja vacío, se guarda el anterior.
  - La etiqueta: solo se envía si tiene texto.
  - Una fecha: la X de borrar se ignora.

**La página de un juego (`src/renderer/src/screens/GameDetail.tsx`), VERIFICADO**

- **Pestañas:** «Overview», «Sessions», «Achievements», «Saves», «Notes». Se recorren con ←/→ y Home/End.
- **Cabecera de una línea:**
  - Enlace de volver con la etiqueta de la pantalla de origen (`src/renderer/src/lib/backLink.ts`).
  - Control de estado.
  - Play/Stop.
  - «Link installation».
  - «Add spend».
  - «Edit».
  - «Move to Plan».
  - Cuatro iconos: «Change cover / hero», «Open install folder», «Refresh everything for this game», «Delete game».
- **Play** (`src/renderer/src/components/library/detail/useGameActions.ts`):
  - Lanza el `.exe` de este PC. Solo si arranca, abre la sesión, tras un ciclo de sync de hasta 3 s.
  - Si el `.exe` no arranca, no abre sesión.
- **Stop:** cierra la sesión, pero no mata el juego.
- **Overview:** la calle con el edificio (60 px/h como máximo), el «LengthChooser», el titular, las cifras, la tabla de las 5 últimas sesiones, «When you played it», el panel «This playthrough», notas, «For you», «What people say», «History» y «What it is».
- **Sessions:** edificio por días y lista agrupada. Las sesiones de menos de 120 s sin nota ni logros se pliegan.
- **Notes:** Markdown (`react-markdown`) y notas de sesión de solo lectura.
- **Moneda:** siempre €.
- **Fechas:**
  - en-GB («24 Oct 2026») en el Overview;
  - en-US («November 24, 2026») en la pestaña Sessions.
- **Ficha del Plan** (`src/renderer/src/screens/PlanGameDetail.tsx`):
  - Pestañas «Overview», «Achievements», «Notes».
  - «Add to library», «Pin to Up next».
  - Sin estado, sin Play y sin Sessions.

**Tiempos (VERIFICADO)**

| Qué | Valor |
| --- | --- |
| Cronómetros en vivo (pastilla, fila, línea) | cada 1 s; en pausa con la ventana oculta |
| «No signal for X» | a partir de 3 min sin señal; reloj cada 15 s |
| `now` de la pestaña Sessions con sesión viva | cada 30 s |
| `now` del Overview | congelado al montar la ficha (DEDUCIDO de `elevation/GameOverview.tsx`) |
| Cifras que cuentan | 900 ms; sin conteo con reduced motion |
| Parpadeo de aterrizaje | 450 ms de espera y 2 × 1,1 s |
| Aviso de sesión cerrada | 15 s |
| Reanimación de la pestaña | 240 ms (180 ms de fundido con reduced motion) |
| Ticker de la cifra de Library | 520 ms |

**Servicios**

| Qué | Servicio | Sin él |
| --- | --- | --- |
| Metadatos y capturas | IGDB (claves de Twitch) | Fichas sin capturas, saga oculta |
| Saga | IGDB | Desaparece tras unos 7 s de esqueleto |
| Portadas alternativas | SteamGridDB (`STEAMGRIDDB_API_KEY`) | Sin aviso: solo IGDB |
| «Refresh ratings» | IGDB y Steam store | — |
| Duraciones | HowLongToBeat (sin clave) | — |
| Logros | Steam Web API y RetroAchievements; descripciones ocultas de Steam Hunters (§23) | — |
| Partidas | ludusavi y S3 (§24) | — |

Lo que no hay que olvidar: nada de esta zona llama a Claude, salvo la entrada a Talk del panel «For you», que es de §22.

### §14.2 Riesgos

1. **Notas con enlaces.** Un enlace en el Markdown de las notas puede navegar la ventana principal fuera de la app: no hay `will-navigate` ni interceptor (`src/renderer/src/components/library/detail/NotesMarkdown.tsx`).
2. **Estado preseleccionado.** El control de estado preselecciona «Mark as Beaten» en un juego sin jugar. Un «Save status» distraído crea un playthrough, un `started` y un `completed` (`detail/StatusCard.tsx`).
3. **Play/Stop sin manejo de errores** (`detail/useGameActions.ts`). Un juego puede quedar lanzado sin sesión, o un Stop fallar, sin ningún aviso.
4. **«Edit game» descarta y borra sin avisar.**
   - Esc dentro de un desplegable, o un clic fuera, descarta el formulario.
   - «Remove playthrough» borra al instante, aunque luego se pulse Cancel.
   - Vaciar el título, la etiqueta o una fecha parece funcionar y no hace nada.
5. **«Edit notes»** pierde el borrador con Esc o con un clic fuera. Esc en su campo de enlace también.
6. **El aterrizaje en una sesión corta plegada** deja el parpadeo pendiente: la temporada queda forzada y Sessions se reabre sola (`detail/SessionHistoryList.tsx`).
7. **La pestaña Achievements** queda en blanco si falla la consulta, o se abre sola por una petición de otro juego.
8. **Ficha equivocada.** Un juego del Plan abierto en `#/games/:id` se pinta como de biblioteca, y al revés.
9. **Validaciones mudas** en el gasto y en el Steam App ID. A eso se suma la coma decimal de Windows en español.
10. **El buscador con títulos no latinos** no encuentra nada, y una consulta no latina devuelve todo.

### §14.3 Casos

#### §14.3.1 La lista: búsqueda y estados

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-01` | 1 | Z | 40·P1 | Abro «Library». Escribo en «Filter by title…» tres letras del título de un juego mío. | La rejilla muestra solo los juegos cuyo título contiene esas letras. La cifra grande pasa a «N of {total} games». | Pantalla |
| `BIB-02` | 1 | Z | 40·P1 + Cañón Ñandú dado de alta | Busco «canon nandu», sin acentos ni eñes. | Aparece Cañón Ñandú (`src/renderer/src/lib/search.ts` quita los diacríticos). | Pantalla |
| `BIB-03` | 2 | Z | 40·P1 + 夜明けの塔 dado de alta | Busco «夜明け». | **SOSPECHA:** la consulta se normaliza a vacío y se ve **toda** la biblioteca (`src/renderer/src/lib/search.ts`). Lo correcto: solo 夜明けの塔. | Pantalla, número de tarjetas |
| `BIB-04` | 2 | Z | 40·P1 + 夜明けの塔 | Busco «tower» y «yoake». | No aparece 夜明けの塔. Es un hecho a apuntar como roce: un título no latino no se puede encontrar escribiéndolo. | Pantalla |
| `BIB-05` | 3 | Z | 40·P1 | Busco «!!!». | **SOSPECHA:** salen todos los juegos. Lo correcto: «No games match “!!!”.». | Pantalla |
| `BIB-06` | 2 | Z | 50·P3 (título con apóstrofo y guion) | Busco el título sin el apóstrofo y con espacio en lugar del guion. | Lo encuentra (`search.ts` quita los apóstrofos y convierte `-` y `:` en espacio). | Pantalla |
| `BIB-07` | 2 | Z | 40·P1 | Con texto en el buscador, pulso Esc. | El texto se borra y vuelve la lista completa. | Pantalla |
| `BIB-08` | 2 | Z | 40·P1 | Con texto, pulso la X «Clear search». | Se borra. Sin texto, la X no se ve. | Pantalla |
| `BIB-09` | 2 | Z | 40·P1 | Busco «zzzzqq». | «No games match “zzzzqq”.» y «Check the spelling, or clear the search and filters.». | Pantalla |
| `BIB-10` | 2 | Z | 40·P1 | Con «zzzzqq» y el filtro «Beaten», leo el vacío. Pulso «clear the search and filters». | Primero dice «… with these filters». Tras el enlace, búsqueda y filtros vacíos y el orden sin tocar. | Pantalla |
| `BIB-11` | 2 | Z | 40·P1 | Escribo en el buscador letra a letra. | La animación de entrada de las tarjetas **no** se repite con cada letra (`Library.tsx`, `dealKey`). | Pantalla, vídeo corto |
| `BIB-12` | 1 | Z | 50·P2 | Abro «Library» con 420 juegos. | Todos accesibles con scroll. El primer pintado llega en menos de 2 s. La cifra dice «420 games». | Pantalla, tiempo |
| `BIB-13` | 2 | Z | 30·P0 + un solo juego | Abro «Library». | La cifra dice «1» y el texto «game», en singular. | Pantalla |
| `BIB-14` | 2 | Z | 40·P1 | Fuerzo un fallo de lectura: abro «Library» justo tras restaurar una base dañada (§29). | «Something went wrong loading your library. Try again in a moment.» y «Try again» relee. | Pantalla |
| `BIB-15` | 2 | Z | 40·P1 | Abro la ficha de un juego y vuelvo con «Back to Library». | La búsqueda, los filtros, el orden y el scroll siguen igual. La última tarjeta abierta lleva un anillo y tiene el foco. | Pantalla, foco |
| `BIB-16` | 2 | Z | 40·P1 | Pongo búsqueda y filtros. Cierro la app desde la bandeja y la reabro. | Búsqueda, filtros y orden vuelven a sus valores por defecto («Last played»). Es lo esperado: viven en memoria. | Pantalla |
| `BIB-17` | 3 | Z | 40·P1 | Leo la tarjeta de un juego sin portada. | Muestra hasta 2 iniciales del título. | Pantalla |
| `BIB-18` | 2 | M | 40·P1 + Lantern Hollow en marcha | Miro su tarjeta. | La franja muestra un cronómetro `HH:MM:SS` que avanza y el LED rojo late. El aria dice «… Playing now …». | Pantalla, árbol de accesibilidad |
| `BIB-19` | 3 | A | 50·P3 (juego con 20 s medidos) | Miro su tarjeta y filtro «Under 5h». | **SOSPECHA:** la franja dice «0h», pero el filtro lo cuenta como jugado. Lo correcto: un texto coherente con «Untouched» / «Under 5h». | Pantalla; copia de la base, `sessions.durationSec` |

#### §14.3.2 Filtros y orden

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-20` | 1 | Z | 40·P1 | Marco «Playing». | Solo juegos en Playing. El recuento de la fila coincide con las tarjetas. | Pantalla; copia de la base, último `state_events.type` por juego |
| `BIB-21` | 2 | Z | 40·P1 | Marco «Playing» y «Beaten». | Salen los dos estados (OR dentro del grupo). | Pantalla |
| `BIB-22` | 2 | Z | 40·P1 | Con estados marcados, pulso «All games». | Se desmarcan todos los estados. «All games» queda pulsado (`aria-pressed`). | Pantalla, accesibilidad |
| `BIB-23` | 2 | Z | 50·P3 | Recorro «On Hold», «Resting», «Dropped» y «Unplayed». | Cada uno muestra exactamente los juegos de ese estado según el manifiesto de P3. | Pantalla; manifiesto de §6.4 |
| `BIB-24` | 2 | Z | 50·P3 | Marco «Endless». | Salen los endless, incluidos los que están en Dropped (`src/renderer/src/lib/gameFilters.ts`). | Pantalla; copia de la base, `games.endless` |
| `BIB-25` | 2 | Z | 50·P3 | Marco «Endless» y «Emulated». | Solo los que son las dos cosas (AND dentro de «Kind»). | Pantalla; `games.endless`, `games.isEmulated` |
| `BIB-26` | 2 | Z | 50·P3 | Marco «Untouched». | Solo los juegos con 0 h. | Pantalla |
| `BIB-27` | 2 | Z | 50·P3 (juegos con exactamente 5 h y 20 h) | Marco «5–20h» y después «Over 20h». | 5 h entra en «5–20h». 20 h entra en «Over 20h», no en «5–20h». | Pantalla |
| `BIB-28` | 2 | Z | 50·P3 (juego de 2000 y de 1999) | Marco «2000s» y luego «'90s & older». | El del 2000 en «2000s». El de 1999 en «'90s & older». | Pantalla |
| `BIB-29` | 2 | Z | 50·P3 (juego sin año) | Marco cada década una a una. | El juego sin año no aparece en ninguna (`gameFilters.ts`: «sería inventarse el dato»). | Pantalla |
| `BIB-30` | 2 | Z | 50·P2 | Abro «Genre». | Se ven 8 géneros, ordenados por número de juegos. «Show all N» despliega el resto y «Show fewer» lo recoge. | Pantalla |
| `BIB-31` | 2 | Z | 50·P2 | Marco dos géneros. | Solo los juegos que tienen **los dos** (AND). El recuento baja respecto a marcar uno. | Pantalla |
| `BIB-32` | 3 | Z | 50·P2 | Despliego, marco el 12.º género y pulso «Show fewer». | El género marcado sigue visible aunque el grupo esté plegado. | Pantalla |
| `BIB-33` | 2 | Z | 40·P1 | Marco «Playing» y «Over 20h». | Intersección (AND entre grupos). Los recuentos de «Status» se recalculan con «Over 20h» aplicado. | Pantalla |
| `BIB-34` | 2 | Z | 40·P1 | Activo un filtro. | Aparece el pie «Showing {shown} of {total}» con cifras correctas. | Pantalla |
| `BIB-35` | 2 | Z | 40·P1 | Cambio solo el orden, sin filtros. | El pie **no** aparece (el orden no cuenta como filtro). | Pantalla |
| `BIB-36` | 2 | Z | 40·P1 | Con búsqueda, filtros y orden «Most played», pulso «Clear filters». | Se quitan los filtros. La búsqueda y el orden se quedan. | Pantalla |
| `BIB-37` | 1 | Z | 40·P1 | Orden «Last played». | El último jugado va primero. Los nunca jugados van al final. | Pantalla; `sessions.startedAt` |
| `BIB-38` | 2 | A | 40·P1 + juego recién dado de alta sin jugar | Con «Last played», busco el juego nuevo. | Va al final, no arriba. Cicatriz `src/shared/playthroughState.ts`: el evento de alta subía juegos sin jugar arriba del todo. | Pantalla |
| `BIB-39` | 2 | Z | 50·P3 | Orden «Title (A–Z)». | Orden alfabético sin distinguir mayúsculas ni acentos. El título con espacios al principio no se pone el primero por los espacios. | Pantalla |
| `BIB-40` | 2 | Z | 50·P2 | Recorro «Most played», «Least played», «Recently added» y «Newest release». | Cada orden coincide con el calculado en la copia de la base. Con «Newest release», los juegos sin año van al final. | Pantalla; copia de la base |
| `BIB-41` | 3 | Z | 30·P0 + 0 juegos | Miro el panel de filtros. | Todas las filas están desactivadas y atenuadas. | Pantalla |

#### §14.3.3 Tamaño de portada y teclado

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-42` | 2 | Z | 40·P1 | Muevo «Cover size» al mínimo y al máximo. | Las tarjetas miden 110 y 300 px de ancho, en pasos de 10. | Pantalla, DOM |
| `BIB-43` | 2 | Z | 40·P1 | Con el tamaño cambiado, hago doble clic en el deslizador. | Vuelve a 150. | Pantalla |
| `BIB-44` | 2 | M | 40·P1 | Pongo 220. Espero 1 s. Cierro la app desde la bandeja y la reabro. | Sigue en 220. | Pantalla; configuración de la carpeta de datos, `libraryCoverSize` |
| `BIB-45` | 3 | Z | 40·P1 | Paso el ratón por el deslizador. | Tooltip «Cover size» / «Double-click to reset». | Pantalla |
| `BIB-46` | 2 | Z | 40·P1 | Tabulo hasta una tarjeta. Pulso → y luego ↓. | El foco pasa a la siguiente tarjeta y luego a la misma columna de la fila de abajo. | Foco |
| `BIB-47` | 2 | Z | 40·P1 | Con el foco en una tarjeta, pulso End y luego Home. | Va a la última y a la primera. | Foco |
| `BIB-48` | 3 | Z | 40·P1 | Con el foco en la última fila, pulso ↓. | Se queda en la última tarjeta, sin salir de la rejilla. | Foco |
| `BIB-49` | 1 | Z | 40·P1 | Con el foco en una tarjeta, pulso Enter. Vuelvo y repito con Espacio. | Las dos teclas abren su ficha. | Pantalla |
| `BIB-50` | 3 | Z | 40·P1 | Clic derecho en una tarjeta. | No hay menú contextual propio ni acción. Es lo esperado: dejarlo anotado. | Pantalla |
| `BIB-51` | 3 | Z | 40·P1 + «Reducir movimiento» de Windows activo | Cambio de filtro. | Las tarjetas aparecen sin animación de entrada y sin elevación al pasar el ratón. | Pantalla |

#### §14.3.4 Biblioteca vacía (onboarding)

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-52` | 1 | M | 20 (sin claves) | Primer arranque y abro «Library». | Título «Your library starts here» y tres pasos: «Add your API keys», «Point at your game folders» y «Add your first game». El primero marcado como actual. | Pantalla, `aria-current="step"` |
| `BIB-53` | 2 | Z | 20 | Miro la primera casilla «+» «Add game». | Parpadea 4 veces y después se queda quieta (`Library.tsx`, WCAG 2.2.2). | Pantalla, vídeo |
| `BIB-54` | 2 | Z | 20 | Pulso «Open Integrations». | Abre Settings › Integrations. | Pantalla |
| `BIB-55` | 2 | M | 30·P0 | Con claves de IGDB puestas, miro el paso 1. | Check «Done», el botón dice «Review keys» y el texto «Your IGDB keys are in place.». | Pantalla |
| `BIB-56` | 3 | M | 30·P0 + solo claves de IGDB, sin SteamGridDB | Miro el paso 1. | **SOSPECHA:** marca hecho aunque el texto pide también SteamGridDB (`LibraryOnboarding.tsx`). Lo correcto: no darlo por hecho, o no pedir SteamGridDB. | Pantalla |
| `BIB-57` | 2 | Z | 30·P0 | Pulso «Add a folder» y elijo `C:\Juegos`. | El paso 2 queda hecho con «1 folder to scan.». | Pantalla |
| `BIB-58` | 3 | Z | 30·P0 | Pulso «Add a folder» y elijo otra vez `C:\Juegos`. | Sigue «1 folder to scan.»: no se duplica. | Pantalla |
| `BIB-59` | 1 | Z | 30·P0 | Pulso «Add game» del paso 3. | Se abre «Add game» con el destino «I have it». | Pantalla |
| `BIB-60` | 2 | Z | 30·P0 | Pulso «Join with a code». | Abre Settings en la sección Sync. | Pantalla |
| `BIB-61` | 3 | Z | 30·P0 | Miro la cabecera del onboarding. | No hay buscador ni deslizador de portada. La cifra está en color fósforo. | Pantalla |

#### §14.3.5 Edit game

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-62` | 1 | Z | 40·P1 | En la ficha, pulso «Edit». Cambio «Title» y pulso «Save changes». | El modal se cierra. El título nuevo sale en la ficha, en «Library» y en Ctrl K. | Pantalla; `games.title` |
| `BIB-63` | 2 | Z | 40·P1 | En «Edit game», vacío «Title» y pulso «Save changes». | **SOSPECHA:** se guarda el título anterior sin avisar (`edit-game/handleSave.ts`). Lo correcto: un aviso o el botón desactivado. | Pantalla; `games.title` |
| `BIB-64` | 2 | Z | 50·P3 (título de 150 caracteres con emoji y comillas) | Lo abro en «Edit game» y guardo sin tocar. | El título se conserva idéntico, sin recortar ni escapar. | `games.title` |
| `BIB-65` | 3 | Z | 40·P1 | Miro «Developer» y «Publisher». | Son de solo lectura. | Pantalla |
| `BIB-66` | 1 | Z | 40·P1 (juego Beaten con fecha) | Cambio «Status» a «Dropped» y guardo. | El mismo evento cambia de tipo a `dropped` y conserva su fecha. No se crea una fila nueva. | Pantalla, History; `state_events.type`, `occurredAt` |
| `BIB-67` | 1 | Z | 40·P1 (juego On Hold) | Cambio a «Playing» y guardo. | Se añade un `started` con la hora de ahora. La pausa sigue en History. | `state_events` |
| `BIB-68` | 1 | Z | 40·P1 (juego Beaten) | Cambio a «Playing» y guardo. | Se borra el `completed` posterior al último `started`. El juego vuelve a Playing **en el mismo playthrough**. | `state_events`; `playthroughs` (mismo número de filas) |
| `BIB-69` | 1 | Z | 50·P3 (juego creado ya Beaten, sin `started`) | Cambio a «Playing» y guardo. | El `completed` se convierte en `started` con su misma fecha. | `state_events` |
| `BIB-70` | 1 | Z | 40·P1 (juego Playing) | Cambio a «Beaten» poniendo «Finished / left» con precisión de mes. Guardo. | Evento `completed` con esa fecha y `datePrecision` de mes. | `state_events.occurredAt`, `datePrecision` |
| `BIB-71` | 2 | Z | 40·P1 (juego Playing) | Cambio a «Beaten» sin fecha y guardo. | Evento con la hora de ahora y precisión `datetime`. | `state_events` |
| `BIB-72` | 1 | Z | 40·P1 (juego Beaten) | Abro «Edit game» y guardo sin tocar «Status». | El historial queda igual: ni un Beaten nuevo ni uno perdido. Cicatriz `edit-game/types.ts`. | History; `state_events` (recuento antes y después) |
| `BIB-73` | 2 | Z | 30·P0 + juego Unplayed | Abro el desplegable «Status». | Se ofrece «Unplayed». Guardar sin tocar no escribe ningún evento. | Pantalla; `state_events` |
| `BIB-74` | 2 | Z | 40·P1 | Leo la nota bajo «Status». | Dice «This corrects the record. To log a change that just happened, use the status button on the game's page.». | Pantalla |
| `BIB-75` | 2 | Z | 40·P1 (juego con una sesión medida) | Miro «Started». | Es de solo lectura, con «(auto)» y el tooltip «Derived from this playthrough's sessions.». | Pantalla |
| `BIB-76` | 2 | Z | 40·P1 (juego Beaten) | Pulso la X de «Finished / left» y guardo. | **SOSPECHA:** la fecha sigue igual (`edit-game/handleSave.ts`). Lo correcto: que se borre, o que no se ofrezca la X. | Pantalla; `state_events.occurredAt` |
| `BIB-77` | 2 | Z | 40·P1 (playthrough con etiqueta «NG+») | Vacío «Label» y guardo. | **SOSPECHA:** sigue «NG+», porque la etiqueta vacía no se envía. Lo correcto: volver a «Playthrough N». | Pantalla; `playthroughs.customLabel` |
| `BIB-78` | 2 | Z | 40·P1 (juego con 2 playthroughs sin etiqueta propia) | Abro el desplegable de playthroughs. | Las opciones dicen «Playthrough 1» y «Playthrough 2» (el main las calcula), no filas en blanco. | Pantalla |
| `BIB-79` | 1 | Z | 40·P1 (2 playthroughs, el 1 con 3 sesiones) | Elijo el 1 y pulso «Remove playthrough». | El diálogo dice «This permanently deletes Playthrough 1 and its 3 tracked sessions, along with its status history. … This can't be undone.». | Pantalla |
| `BIB-80` | 1 | Z | tras `BIB-79` | Pulso «Remove playthrough» en el diálogo y luego «Cancel» en «Edit game». | El playthrough ya está borrado, con sus sesiones y eventos, aunque se cancele Edit. Las horas del juego bajan. | Ficha; `playthroughs`, `sessions`, `state_events` |
| `BIB-81` | 2 | Z | 40·P1 | Abro «Remove playthrough» y pulso «Cancel» en el diálogo. | No se borra nada. | `playthroughs` |
| `BIB-82` | 2 | Z | 40·P1 | Añado dos «Add manual playthrough» con horas y estado, y guardo. | Se crean dos playthroughs numerados a continuación, con sus horas y su evento. | Ficha, Sessions; `playthroughs.manualHours`, `state_events` |
| `BIB-83` | 2 | Z | 40·P1 + base bloqueada a mitad del guardado (§29) | Preparo dos «Add manual playthrough». Bloqueo la base justo después de que se cree el primero. Pulso «Save changes». Desbloqueo y vuelvo a pulsar «Save changes». | El primer pendiente no se duplica: el formulario quita los ya creados (cicatriz `EditGameModal.tsx`). | `playthroughs` (recuento) |
| `BIB-84` | 2 | Z | tras `BIB-83` | Pulso «Cancel» y vuelvo a abrir «Edit game». | **SOSPECHA:** el aviso «Couldn't save your changes — …» del intento anterior sigue a la vista. Lo correcto: el modal limpio. | Pantalla |
| `BIB-85` | 3 | Z | 40·P1 | Intento reordenar los playthroughs. | No hay forma. Anotar como hecho; no es un fallo. | Pantalla |
| `BIB-86` | 2 | Z | 40·P1 | Marco «Extra content only» y guardo. | `extraContent` se guarda y la ficha lo muestra en «Copy». | `playthroughs.extraContent`; panel «This playthrough» |
| `BIB-87` | 1 | Z | 40·P1 (juego normal con historial de estados) | Marco «Endless game». | Aparece el aviso «Saving clears its status history and playthrough outcomes — tracked sessions and hours are kept; …». | Pantalla |
| `BIB-88` | 1 | Z | tras `BIB-87` | Guardo. | Se borran los eventos de estado. Se conservan las sesiones y las horas. La ficha muestra «Endless game». | `state_events` (0 filas del juego); `sessions` (mismas) |
| `BIB-89` | 2 | Z | 40·P1 con pendientes manuales preparados | Marco «Endless game». | El aviso añade «The manual playthroughs you prepared will be discarded.». Al guardar no se crean. | Pantalla; `playthroughs` |
| `BIB-90` | 2 | Z | 40·P1 (juego en «Dropped») | Convierto a endless y guardo. | El estado queda en uno que la ficha de un endless ofrece (Playing, Resting o Dropped). Cicatriz `EditGameModal.tsx`: el juego quedaba en un estado inalcanzable. | Ficha, control de estado |
| `BIB-91` | 2 | Z | 30·P0 + juego Unplayed | Convierto a endless y guardo. | No se inventa un Resting: sigue sin estado (lo cubre `edit-game-status.spec.ts`; repetir en la app empaquetada). | `state_events` |
| `BIB-92` | 2 | Z | 40·P1 (juego con plataforma «Steam») | Marco «Emulated game» y guardo. | La plataforma del playthrough **no** cambia (en «Add game» sí cambia). El ejecutable pasa a null. El campo «Executable (this PC)» desaparece. | `playthroughs.playedPlatform`; `game_installs.executablePath` |
| `BIB-93` | 1 | Z | 40·P1 | En «Executable (this PC)», pulso «Browse» y elijo `C:\Juegos\Lantern Hollow\LanternHollow.exe`. Guardo. | El ejecutable queda vinculado. Al lanzar Lantern Hollow desde fuera, la app lo detecta en 10 s o menos. | `game_installs.executablePath`; ficha en vivo |
| `BIB-94` | 2 | Z | 40·P1 | En «Edit game», abro el desplegable «Status» y pulso Esc. | **SOSPECHA:** se cierra todo el modal y se pierde lo escrito (`add-game/Dropdown.tsx`). Lo correcto: Esc solo cierra el desplegable. | Pantalla |
| `BIB-95` | 2 | Z | 40·P1 | Cambio el título y hago clic fuera del modal. | **SOSPECHA:** se cierra sin preguntar y el cambio se pierde (`src/renderer/src/components/ui/modal-shell.tsx`). Lo correcto: confirmar el descarte. | Pantalla; `games.title` |
| `BIB-96` | 2 | M | 40·P1 + Lantern Hollow vinculado | Abro «Edit game». Lanzo Lantern Hollow desde fuera. Espero 15 s. Cambio las horas y guardo. | **SOSPECHA:** se guarda contra la foto vieja (comentario en `EditGameModal.tsx`). Lo correcto: no deshacer el estado ni la sesión que abrió el watcher. | Ficha; `state_events`, `sessions` |
| `BIB-97` | 2 | Z | 40·P1 | En «Hours played», escribo «68» y, con el foco dentro, muevo la rueda del ratón. | El valor sigue en 68: la rueda quita el foco. Cicatriz `src/renderer/src/components/ui/number-input.tsx`: «metí 68 y se guardó 65». | `playthroughs.manualHours` |
| `BIB-98` | 2 | Z | 40·P1 | En «Hours played», escribo «-5» y guardo. Repito con «1e3». | **SOSPECHA:** se aceptan (`add-game/types.ts`). Lo correcto: rechazar los negativos y la notación científica. | `playthroughs.manualHours` |

#### §14.3.6 La ficha: rutas, pestañas y cabecera

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-99` | 2 | Z | 40·P1 | Navego a `#/games/abc`. | «Couldn't load this game.» y «Back to library», que lleva a `#/games`. | Pantalla |
| `BIB-100` | 2 | Z | 40·P1 | Navego a `#/games/` seguido de un identificador válido de un juego borrado. | El mismo placeholder, sin pantalla en blanco ni error sin gestionar. | Pantalla, consola |
| `BIB-101` | 2 | Z | 40·P1 (juego del Plan) | Navego a `#/games/<id del juego del Plan>`. | **SOSPECHA:** se pinta como ficha de biblioteca, con Play y estado. Lo correcto: redirigir a `#/plan/<id>` (`src/renderer/src/screens/GameDetail.tsx`). | Pantalla |
| `BIB-102` | 2 | Z | 40·P1 | Navego a `#/plan/<id de un juego de la biblioteca>`. | **SOSPECHA:** se pinta como ficha del Plan. Lo correcto: redirigir a `#/games/<id>`. | Pantalla |
| `BIB-103` | 1 | Z | 40·P1 | Abro una ficha y recorro las pestañas con ←/→, Home y End. | El orden es «Overview», «Sessions», «Achievements», «Saves», «Notes», con vuelta circular. Al cambiar, el scroll sube arriba. | Pantalla, foco |
| `BIB-104` | 2 | Z | 40·P1 | Miro los contadores de las pestañas. | «Sessions» lleva el número de sesiones y «Achievements» lleva «desbloqueados/total», igual que la base. | Pantalla; `sessions`, `achievement_unlocks` |
| `BIB-105` | 2 | Z | 40·P1 | Entro desde Home, desde «Library», desde Sessions y desde Stats. | El enlace de volver dice «Home», «Library», «Sessions» o «Stats», y lleva allí conservando sus filtros. | Pantalla |
| `BIB-106` | 2 | Z | 40·P1 | Entro a una ficha y desde un vecino de la calle paso a otra ficha. | El enlace dice el título del primer juego. Al volver, vuelvo a él. | Pantalla |
| `BIB-107` | 3 | Z | 40·P1 | Escribo la URL de una ficha a mano. | Como no se sabe de dónde vengo, el enlace dice «Library» y lleva a `#/games` (`src/renderer/src/lib/backLink.ts`). | Pantalla |
| `BIB-108` | 3 | Z | 50·P3 (título de 150 caracteres) | Entro a otra ficha desde la suya y leo el enlace de volver. | El texto baja de línea, como mucho a 22ch de ancho, y no se trunca. | Pantalla |
| `BIB-109` | 3 | Z | 40·P1 (juego sin hero) | Miro la cabecera. | Fondo de anillos de fósforo, sin hueco roto. | Pantalla |
| `BIB-110` | 2 | Z | 40·P1 | Miro la línea bajo el título. | «<género> and <género>, by <developer>, <año>», sin punto final. Sin géneros empieza por «A game». | Pantalla |
| `BIB-111` | 2 | Z | 40·P1 (juego sin `canMoveToPlan`, con sesiones) | Busco «Move to Plan». | No aparece. | Pantalla |
| `BIB-112` | 2 | Z | 30·P0 + juego recién añadido sin jugar | Pulso «Move to Plan». | Toast «Moved to your Plan», navega a `#/plan/<id>` y el juego desaparece de «Library». | Pantalla; `plan_entries` (fila viva) |
| `BIB-113` | 2 | Z | 40·P1 | Pulso «Refresh everything for this game». | El icono gira mientras trabaja. Luego toast «<título> refreshed» con la lista de lo actualizado. | Pantalla; `game_metadata` |
| `BIB-114` | 2 | Z | 40·P1 + sin red | Pulso «Refresh everything for this game». | **SOSPECHA:** toast de éxito «Nothing new came back — everything is kept as it was.» (`src/renderer/src/hooks/useRefreshGame.ts`). Lo correcto: decir que no hay conexión. | Pantalla |
| `BIB-115` | 2 | Z | 40·P1 (juego sin carpeta) | Paso el ratón por «Open install folder». | Está deshabilitado, con el tooltip «No install folder set (Edit)». | Pantalla |
| `BIB-116` | 2 | M | 40·P1 (Glasswork con carpeta en `G:`) | Desconecto `G:` y pulso «Open install folder». | Mensaje rojo «Couldn’t find the install folder — it may have been moved or deleted. Check the path in Edit.». | Pantalla |
| `BIB-117` | 2 | M | 40·P1 (Lantern Hollow con carpeta) | Pulso «Open install folder». | Se abre el Explorador en `C:\Juegos\Lantern Hollow`. | Ventana del Explorador |

#### §14.3.7 Play, Stop y el ejecutable

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-118` | 1 | M | 40·P1 + Lantern Hollow vinculado | Pulso «Play» en su ficha. Lo cierro a los 60 s. | El botón pasa por «Launching…» y luego «Stop». El juego arranca una vez. Queda una sesión de entre 55 y 70 s. | Registro del juego falso; `sessions.durationSec`, `startedBy` |
| `BIB-119` | 1 | M | tras `BIB-118` en marcha | Pulso «Stop». | La sesión se cierra a esa hora, pero **el juego sigue abierto** (`useGameActions.ts`). No se reabre otra sesión mientras siga vivo. | Procesos; `sessions.endedAt`, `closedBy='user'` |
| `BIB-120` | 1 | M | tras `BIB-119` con el juego aún abierto | Pulso «Play» otra vez. | Se lanza una segunda instancia del juego falso y se abre una sesión nueva. Anotar si dos instancias es aceptable. | Procesos; `sessions` |
| `BIB-121` | 1 | M | 40·P1 + Pinwheel (`exitAfter=2`) vinculado | Pulso «Play». | Se abre la sesión y se cierra sola en el siguiente sondeo, con una duración de 10 s o menos. No queda una sesión abierta fantasma. | `sessions.endedAt` no null |
| `BIB-122` | 1 | M | 40·P1 + Cinder and Oak (`crashAfter=3`) vinculado | Pulso «Play». | La sesión se cierra sola tras el crash. La app no se cae. | `sessions`; Visor de eventos |
| `BIB-123` | 1 | M | 40·P1 + Glasswork en `G:` vinculado | Desconecto `G:` y pulso «Play». | Error rojo «Couldn’t find the executable — it may have been moved or uninstalled. Check the path in Edit.» y **no** se abre sesión (cicatriz `useGameActions.ts`). | Pantalla; `sessions` (sin fila nueva) |
| `BIB-124` | 2 | M | 40·P1 + Lantern Hollow vinculado | Muevo el `.exe` a otra carpeta y vuelvo a la ventana de la app. | Banda ámbar «The executable is no longer at this path» con «Choose another…». | Pantalla |
| `BIB-125` | 2 | M | tras `BIB-124` | Pulso «Choose another…» y elijo el `.exe` en su nueva ruta. | La banda desaparece. La ruta queda guardada. «Open install folder» no cambia (solo se guarda el `.exe`). | `game_installs.executablePath`, `installDirectory` |
| `BIB-126` | 2 | M | 40·P1 | Pulso «Choose another…» y cancelo el selector. | No cambia nada. | `game_installs` |
| `BIB-127` | 2 | Z | 40·P1 (juego sin ejecutable en ningún PC) | Paso el ratón por «Play». | Está deshabilitado, con el tooltip «Not installed on this PC». **SOSPECHA:** no hay «Link installation» y la única salida es «Edit». Lo correcto: ofrecer vincular. | Pantalla |
| `BIB-128` | 2 | Z | 40·P1 (juego emulado sin `.exe`) | Paso el ratón por «Play». | Deshabilitado, con el tooltip «Emulated games start from their emulator». No hay «Link installation». | Pantalla |
| `BIB-129` | 2 | M | 40·P1 + Lantern Hollow | Abro una ficha en la que se ve «Link installation» (instalado en otro dispositivo de la base, nunca en este). Lo pulso y elijo el `.exe`. | Se vincula. El aviso «Not installed on this PC» desaparece y «Play» se activa. BLOQ por entorno si no hay un segundo dispositivo en la base (P2 generada sí lo tiene). | `game_installs` del dispositivo local |
| `BIB-130` | 1 | M | 40·P1 + Lantern Hollow en marcha lanzado desde fuera | Abro su ficha. | Pastilla roja con «Playing now for» y un cronómetro que avanza cada segundo. «Play» se ha convertido en «Stop». | Pantalla |
| `BIB-131` | 2 | M | tras `BIB-130` | Minimizo 2 min y vuelvo. | El cronómetro se pone en hora de golpe: no se queda atrás 2 min (`src/renderer/src/hooks/useLiveTimer.ts`). | Pantalla frente a registro del juego |
| `BIB-132` | 1 | M | 40·P1 + Lantern Hollow vinculado; tras matar el proceso de Afterplay a mitad de una sesión lanzada con «Play» | Reabro la app. | No queda una sesión abierta fantasma: se cierra con la última hora vista. | `sessions.endedAt`, `closedBy` |
| `BIB-133` | 1 | M | 40·P1 + Lantern Hollow vinculado | Hago doble clic rápido en «Play». | Una sola instancia y una sola sesión. | Procesos; `sessions` |
| `BIB-134` | 2 | M | 40·P1 + la base bloqueada a mitad de abrir la sesión (§29) | Pulso «Play». | **SOSPECHA:** el juego arranca y no hay sesión ni aviso (`useGameActions.ts`, `startForGame` sin `catch`). Lo correcto: un error visible. | Procesos; `sessions`; consola |
| `BIB-135` | 2 | M | 40·P1 + sesión abierta y la base bloqueada (§29) | Pulso «Stop». | **SOSPECHA:** no hay aviso y el botón sigue en «Stop». Lo correcto: un error visible. | Pantalla; consola |
| `BIB-136` | 2 | M | 40·P1 + sesión del juego abierta en otro dispositivo (P2) | Abro la ficha. | «Playing on <dispositivo>». Con más de 3 min sin señal, «No signal for X» en gris. «Stop timer» solo aparece si la empezó un cronómetro. BLOQ por entorno sin un segundo dispositivo activo (§27). | Pantalla |

#### §14.3.8 El control de estado

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-137` | 1 | Z | 40·P1 (juego Playing desde el 22 de octubre) | Leo el botón de estado. | «Playing since 22 Oct» y aria «Playing, since 22 Oct. Change status». | Pantalla, accesibilidad |
| `BIB-138` | 1 | Z | 30·P0 + juego Unplayed | Abro el control de estado. | **SOSPECHA:** viene preseleccionado «Mark as Beaten» (`detail/StatusCard.tsx`). Lo correcto: nada elegido, o «Mark as Playing». | Pantalla |
| `BIB-139` | 1 | Z | tras `BIB-138` | Pulso «Save status» sin tocar nada. | **SOSPECHA:** el juego queda Beaten, con un playthrough nuevo, un `started`, un `completed` y chispas. Lo correcto: no cambiar sin una elección explícita. | `playthroughs`, `state_events` |
| `BIB-140` | 1 | Z | 40·P1 (juego Playing) | Elijo «Put on Hold», escribo la nota «Chapter 3» y guardo. | El popover se cierra. Nuevo evento `on_hold` con la nota y la hora de ahora. «Library» lo muestra en «On Hold». | `state_events.type`, `note` |
| `BIB-141` | 1 | Z | 40·P1 (juego Beaten) | Elijo «Mark as Playing» y guardo. | Se crea un playthrough **nuevo** con un `started`. El anterior sigue Beaten. | `playthroughs` (+1), `state_events` |
| `BIB-142` | 2 | Z | 40·P1 (juego Playing) | Elijo «Mark as Playing» sin nota. | «Save status» está deshabilitado. El tooltip dice «Already mark as playing — add a note to log it again». La gramática es errónea: **roce G4**. | Pantalla |
| `BIB-143` | 2 | Z | tras `BIB-142` | Escribo una nota y guardo. | Se escribe otro `started` con la nota (es lo permitido). | `state_events` |
| `BIB-144` | 2 | Z | 40·P1 (endless) | Abro el control. | Opciones «Mark as Playing», «Rest» y «Drop». No hay «Mark as Beaten». | Pantalla |
| `BIB-145` | 2 | Z | 40·P1 (endless en Dropped) | Elijo «Mark as Playing» y guardo. | Reutiliza su único playthrough; no se crea un segundo. Cicatriz `src/renderer/src/lib/statusChange.ts`. | `playthroughs` (sigue 1) |
| `BIB-146` | 2 | Z | 40·P1 (emulado sin playthroughs) | Elijo «Mark as Playing» y guardo. | El playthrough nuevo tiene la plataforma «Emulated». Cicatriz `statusChange.ts`. | `playthroughs.playedPlatform` |
| `BIB-147` | 2 | Z | 40·P1 | Cambio la elección, escribo una nota y pulso Esc. | Se cierra sin guardar. Al reabrir, el formulario está como al principio. | Pantalla; `state_events` |
| `BIB-148` | 2 | Z | 40·P1 + base bloqueada (§29) | Guardo un cambio de estado. | «Couldn't save — <msg>» y el popover sigue abierto con la nota. Cicatriz `StatusCard.tsx`. | Pantalla |
| `BIB-149` | 3 | Z | 40·P1 + reduced motion | Marco «Mark as Beaten» y guardo. | Un destello en lugar de chispas. | Pantalla |
| `BIB-150` | 2 | Z | 40·P1 (2 playthroughs, el #1 elegido en «Which») | Cambio el estado desde «Status» del panel. | **SOSPECHA:** cambia el playthrough activo o el último, no el #1 que se ve (`detail/PlaythroughPanel.tsx`). Lo correcto: que quede claro a cuál afecta. | `state_events.playthroughId` |
| `BIB-151` | 2 | Z | 40·P1 | Pulso la 4.ª estrella de «Your rating», luego otra vez la 4.ª. | Se guarda 4 y después se borra. | `playthroughs.rating` |
| `BIB-152` | 3 | Z | 40·P1 + base bloqueada | Pulso una estrella. | **SOSPECHA:** las estrellas vuelven atrás sin aviso (`PlaythroughPanel.tsx`, `mutate` sin `onError`). Lo correcto: un aviso de error. | Pantalla |

#### §14.3.9 Overview

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-153` | 1 | Z | 40·P1 (juego jugando, con 5 sesiones) | Miro el edificio. | Una franja por sesión, grúa en el tejado y placa con el total igual a la suma de las sesiones más las horas manuales. | Pantalla; `sessions.durationSec` + `playthroughs.manualHours` |
| `BIB-154` | 2 | Z | 40·P1 | Paso el ratón por una franja. | Tarjeta con «<día largo>», «HH:MM to HH:MM, 1h 33m», los logros y la nota. | Pantalla |
| `BIB-155` | 2 | Z | 40·P1 | Pulso una franja. | Va a la pestaña Sessions con ese día a la vista y marcado. | Pantalla |
| `BIB-156` | 2 | Z | 40·P1 | Paso el ratón por una fila de la tabla de sesiones. | La misma sesión se enciende en el edificio y en el calendario. | Pantalla |
| `BIB-157` | 2 | Z | 30·P0 + juego sin sesiones | Abro el Overview. | «Not started yet.», el solar a trazos «Its plot» / «Nothing built yet», y el recuadro «No sessions yet» con Play y «Write down hours played before». | Pantalla |
| `BIB-158` | 2 | Z | tras `BIB-157` | Pulso «Write down hours played before». | Abre «Edit game» entero, no un campo suelto. | Pantalla |
| `BIB-159` | 2 | Z | 40·P1 (juego con 12h main, 23h extras y 35h completionist en HLTB) | Miro el «LengthChooser». | Tres botones: «Usual ending», «With the extras» y «Everything», con «12h», «23h» y «35h». «Usual ending» está elegido. | Pantalla; `game_metadata.hltbMain`, `hltbMainExtras`, `hltbCompletionist` |
| `BIB-160` | 2 | Z | tras `BIB-159` | Elijo «With the extras». | Esa línea pasa a sólida, el eje se estira y la segunda frase del titular habla de los extras. Al salir y volver, se vuelve a «Usual ending». | Pantalla |
| `BIB-161` | 2 | Z | 40·P1 (juego sin datos de HLTB) | Miro el Overview. | Recuadro «How long to beat» / «No confident match yet, so the building has no lines.» con «Look it up again». | Pantalla |
| `BIB-162` | 2 | Z | tras `BIB-161` | Pulso «Look it up again». | Toast «Times found on HowLongToBeat.» o «HowLongToBeat still has no confident match for this game.». | Pantalla |
| `BIB-163` | 2 | Z | 40·P1 + sin red | Pulso el refresco del «LengthChooser». | Toast «Could not reach HowLongToBeat.». | Pantalla |
| `BIB-164` | 2 | Z | 40·P1 (juego Beaten en 10 h con «Usual ending» de 12 h) | Leo el titular. | «Finished in 10h.» y una frase «… less than most people take…». | Pantalla |
| `BIB-165` | 2 | Z | 40·P1 (endless) | Abro el Overview. | «<h>, and no roof.». No hay «LengthChooser», ni Started/Finished/Copy, y aparece «Endless game». | Pantalla |
| `BIB-166` | 2 | Z | 50·P3 (juego con horas solo a mano) | Miro el edificio y la leyenda. | Base rayada y la leyenda «the hatched base is …h written down by hand». En el calendario: «Its sessions were written down by hand, without a time, …». | Pantalla |
| `BIB-167` | 1 | Z | 40·P1 | Miro las cifras «Average sitting», «Sessions» y «Last played». | Coinciden con el cálculo sobre la copia de la base (mediana o media según la definición de §21). | Pantalla; `sessions` |
| `BIB-168` | 2 | Z | 40·P1 | Pulso «Sessions», «Achievements» y «Last played» en el panel de cifras. | Llevan a la pestaña Sessions, a la pestaña Achievements y al día en Sessions. | Pantalla |
| `BIB-169` | 2 | Z | 40·P1 (juego sin gasto) | Busco «Spent» y «Per hour». | No aparecen. | Pantalla |
| `BIB-170` | 2 | Z | 40·P1 (3 sesiones medidas con mando) | Leo la línea de mando. | «Mostly on controller: NN%», con el tooltip «From 3 sessions measured for controller use». BLOQ por entorno: sin mando físico, solo con datos generados (P2). | Pantalla; `sessions.controllerSec` |
| `BIB-171` | 2 | Z | 40·P1 (2 playthroughs) | Miro la tabla de sesiones. | Solo las del playthrough actual (como mucho 5). Debajo: «Your first time: N sessions, Xh. See them in Sessions». | Pantalla |
| `BIB-172` | 2 | Z | 40·P1 | En una fila, pulso «Delete session» y confirmo. | La sesión desaparece y las horas bajan en el edificio y en «Library». | `sessions` |
| `BIB-173` | 2 | M | 40·P1 + Lantern Hollow en marcha | Miro la fila viva de la tabla. | Borde rojo, «since HH:MM» y cronómetro. «Delete session» deshabilitado con el tooltip «A session in progress cannot be deleted». | Pantalla |
| `BIB-174` | 3 | M | 40·P1 + Lantern Hollow en marcha 3 min con la ficha abierta | Miro el edificio y la línea en vivo. | **SOSPECHA:** la línea «Sitting down now, 3m into it.» avanza, pero el edificio y «Reached» no crecen (`now` congelado en `elevation/GameOverview.tsx`). Lo correcto: que el edificio crezca. | Pantalla |
| `BIB-175` | 3 | M | 40·P1 + reloj a 23:58 | Abro una ficha y dejo pasar la medianoche. | **SOSPECHA:** «36 days ago», «Last played» y «since …» no cambian de día hasta reabrir. Lo correcto: que se actualicen. | Pantalla |
| `BIB-176` | 2 | Z | 40·P1 | Miro «History» en el Overview. | Cinta de estados con tooltips «<estado>» / «<fecha> to <fecha>, N days». Debajo, 5 filas y «Show all N». | Pantalla |
| `BIB-177` | 2 | Z | 40·P1 | En una fila de estado, pulso «Edit entry», cambio la nota y pulso Enter. | Se guarda la nota y **la hora no cambia** (la fecha solo viaja si se toca). | `state_events.note`, `occurredAt` |
| `BIB-178` | 2 | Z | 40·P1 | En una fila de gasto, pulso «Edit entry», vacío «Amount (€)» y guardo. | El importe anterior se conserva: vacío o 0 se ignoran. | `spend_events.amount` |
| `BIB-179` | 2 | Z | 40·P1 | En la cinta, paso por los tramos con Tab. | Cada tramo y cada marca de gasto reciben el foco y enseñan su tooltip. | Foco |
| `BIB-180` | 2 | Z | 40·P1 | Leo «What it is». | «Made by», «Released», «Genres», «How long people take», «Steam App ID», «Installed at» con su tamaño. «Published by» solo aparece si es distinto del desarrollador. | Pantalla |
| `BIB-181` | 2 | Z | 40·P1 | Pulso «Refresh ratings». | Toast «Ratings updated from IGDB and Steam.» o «No ratings for this game yet.». | Pantalla; `game_metadata.ratingCritics` |
| `BIB-182` | 2 | Z | 40·P1 | Pulso el vecino «‹ Título». | Abre la ficha de ese juego, que es el anterior en el orden «Last played» de «Library» sin filtros. | Pantalla |
| `BIB-183` | 3 | Z | 40·P1, ventana a 1000×700 | Abro el Overview. | Sin scroll horizontal. El panel baja debajo, en 2 columnas. **SOSPECHA:** la calle tiene un mínimo de 340 px y podría desbordar. | Pantalla |
| `BIB-184` | 3 | Z | 40·P1, ventana a 1920 | Abro el Overview. | Tres zonas lado a lado: calle, centro y panel. | Pantalla |
| `BIB-185` | 3 | Z | 40·P1 + reduced motion | Abro una ficha. | Las cifras no cuentan, el LED no late y el refresco no gira. | Pantalla |

#### §14.3.10 La pestaña Sessions del juego

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-186` | 1 | Z | 40·P1 | Abro «Sessions» en la ficha. | Marcador con «Played», «Sessions», «Average sitting», «Longest sitting» y «Days lit». «Played» coincide con la placa del edificio. | Pantalla; `sessions` |
| `BIB-187` | 3 | Z | 40·P1 (2 playthroughs) | Elijo «All playthroughs». | **SOSPECHA:** el marcador sigue diciendo «This playthrough» (`detail/SessionHistoryList.tsx`). Lo correcto: un título acorde. | Pantalla |
| `BIB-188` | 2 | Z | 50·P2 (juego con varias temporadas) | Miro «Its lights». | La última temporada se ve de cerca y las anteriores con «Look closer at <rango>». Entre ellas, «N dark nights». | Pantalla |
| `BIB-189` | 2 | Z | 40·P1 + 3 sesiones de Pinwheel de menos de 120 s | Miro la lista. | Las tres van plegadas en un botón con la frase del resumen. Al pulsarlo pasa a «Hide the short starts». | Pantalla |
| `BIB-190` | 2 | M | 40·P1 + Pinwheel | Juego Pinwheel (`exitAfter=2`). Pulso el toast de sesión cerrada para abrir la ficha. | **SOSPECHA:** la sesión corta está plegada y no parpadea. La temporada queda forzada y la próxima vez Sessions se abre sola (`SessionHistoryList.tsx`). Lo correcto: desplegarla y parpadear una vez. | Pantalla |
| `BIB-191` | 2 | M | 40·P1 + Lantern Hollow 3 min | Cierro el juego y pulso el título en el toast de sesión cerrada. | Abre la ficha en «Sessions» y la fila parpadea en dorado 2 veces, tras 450 ms. | Pantalla |
| `BIB-192` | 2 | Z | 50·P3 (sesión con precisión de mes) | Miro la lista. | Sale en «Written down by hand, without a day». | Pantalla |
| `BIB-193` | 2 | Z | 40·P1 | En una fila, pulso «Add a note», escribo «Boss 2» y pulso Enter. | La nota queda guardada y se ve como botón «Edit note». | `sessions.note` |
| `BIB-194` | 2 | Z | tras `BIB-193` | Abro «Edit note», borro todo y pulso Enter. | La nota se borra (null, no cadena vacía). | `sessions.note` |
| `BIB-195` | 3 | Z | 40·P1 | Abro «Add a note», escribo y pulso Esc. | No se guarda nada. | `sessions.note` |
| `BIB-196` | 2 | Z | 40·P1 + base bloqueada | Guardo una nota de sesión. | Toast «Could not save the note — try again.» y el editor sigue abierto con el texto. Cicatriz `src/renderer/src/components/sessions/SessionNote.tsx`. | Pantalla |
| `BIB-197` | 2 | Z | 40·P1 (juego con 2 dispositivos en la base, P2) | Miro «Time by device». | Barras por dispositivo que suman el total. Con un solo dispositivo, la sección no aparece. | Pantalla |
| `BIB-198` | 2 | Z | 40·P1 | Pulso «See it in your building (N sessions)». | Va a `#/sessions?game=<id>`. | Pantalla, URL |

#### §14.3.11 Notes

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-199` | 1 | Z | 40·P1 (juego sin notas) | En «Notes», pulso «Add notes about this game — markdown supported.». Escribo un título, una lista y negrita. Pulso «Save notes». | Se ven renderizados en la pestaña y en el panel del Overview. Siguen tras reiniciar la app. | Pantalla; `games.notes` (Markdown) |
| `BIB-200` | 1 | Z | 40·P1 | En «Edit notes», selecciono una palabra. Pulso «Add link», pego `https://example.com` y pulso «Apply». Guardo. En la nota renderizada, pulso el enlace. | **SOSPECHA:** la ventana principal navega a la web y sale de la app (`detail/NotesMarkdown.tsx`; sin `will-navigate` en `src/main/windows/mainWindow.ts`). Lo correcto: abrir el navegador del sistema y que la app siga donde estaba. | Pantalla; navegador del sistema |
| `BIB-201` | 1 | Z | 40·P1 | Con un borrador largo en «Edit notes», pulso Esc. | **SOSPECHA:** se cierra sin confirmar y el borrador se pierde. Lo correcto: pedir confirmación. | Pantalla; `games.notes` |
| `BIB-202` | 2 | Z | 40·P1 | En «Edit notes», abro «Add link», escribo en «Link URL» y pulso Esc. | Lo correcto: se cierra solo el campo del enlace. **SOSPECHA:** se cierra el modal entero (`detail/RichNotesEditor.tsx`). | Pantalla |
| `BIB-203` | 2 | Z | 40·P1 | Escribo `www.example.com` como texto normal en el editor. | No se convierte en enlace (`autolink` desactivado). | Pantalla |
| `BIB-204` | 2 | Z | 40·P1 | Pruebo Ctrl+B, Ctrl+I, Ctrl+Z y Ctrl+Y. | Negrita, cursiva, deshacer y rehacer. Los botones «Undo (Ctrl+Z)» y «Redo (Ctrl+Y)» se desactivan cuando no hay nada que hacer. | Pantalla |
| `BIB-205` | 2 | Z | 40·P1 | Borro todo el texto de la nota y guardo. | La nota queda vacía (null) y vuelve el botón «Add notes about this game — markdown supported.». | `games.notes` |
| `BIB-206` | 2 | Z | 40·P1 + 5 notas de sesión | Miro el panel «Your notes» del Overview. | 4 notas de sesión y «See all 5 session notes», que lleva a «Notes». | Pantalla |
| `BIB-207` | 2 | Z | 40·P1 | En «Notes», miro «Session notes». | Todas, la más nueva arriba, con fecha «Nov 24, 2026 · 21:03». No se pueden editar aquí. | Pantalla |
| `BIB-208` | 2 | Z | 40·P1 + base bloqueada | Guardo «Edit notes». | «Couldn't save your notes — <msg>» y el modal sigue abierto con el texto. | Pantalla |
| `BIB-209` | 3 | Z | 50·P3 | Pego en el editor un texto de 50 000 caracteres con emoji y texto árabe. | Se guarda y se vuelve a leer igual. La interfaz no se congela más de 2 s. | `games.notes`; tiempo |

#### §14.3.12 Diálogos: borrar, portada, historial, fusionar

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-210` | 1 | Z | 40·P1 | Pulso «Delete game». Escribo el título en mayúsculas y pulso «Delete forever». | Se borra el juego con sus sesiones, playthroughs, estados y gastos, y vuelvo a `#/games`. Las copias de partidas **no** se borran. | `games`, `sessions`, `state_events`, `spend_events`, `save_backups` |
| `BIB-211` | 1 | Z | 40·P1 | En «Delete game», escribo el título con una letra de menos. | «Delete forever» sigue deshabilitado. | Pantalla |
| `BIB-212` | 2 | Z | 50·P3 (título con espacios al principio y al final) | Escribo el título sin esos espacios. | El botón se activa (se compara recortado). | Pantalla |
| `BIB-213` | 2 | Z | 40·P1 + base bloqueada | Intento borrar, cierro el diálogo y vuelvo a abrirlo. | **SOSPECHA:** el error «Couldn't delete the game — …» sigue a la vista (`detail/DeleteGameDialog.tsx`, sin `reset()`). Lo correcto: el diálogo limpio. | Pantalla |
| `BIB-214` | 2 | Z | 40·P1 + claves de IGDB y SteamGridDB | Pulso «Change cover / hero», luego la portada, y elijo otra. Pulso «Save changes». | La portada nueva sale en la ficha, en «Library» y en Home. | `games.coverOverride` |
| `BIB-215` | 2 | Z | 40·P1 + sin clave de SteamGridDB | Abro el selector de portada. | Solo candidatas de IGDB, sin mensaje de error (anotar como roce). | Pantalla |
| `BIB-216` | 3 | Z | 40·P1 | En «Change cover / hero», escribo «-3.5» en «SteamGridDB ID» y guardo. | **SOSPECHA:** se acepta sin validar. Lo correcto: solo enteros positivos. | `games.sgdbId` |
| `BIB-217` | 3 | Z | 40·P1 | Miro las miniaturas de portada y hero sin pasar el ratón. | **SOSPECHA:** «Change» y «Choose hero» solo aparecen con el ratón encima (regla de §2.5). Lo correcto: a la vista. | Pantalla |
| `BIB-218` | 2 | Z | 40·P1 | En «History», pulso «Delete status entry» del último estado y confirmo con «Delete entry». | El texto decía «Its current status and playthrough dates will re-derive …». El estado actual retrocede al anterior. | `state_events`; botón de estado |
| `BIB-219` | 2 | Z | 40·P1 | Borro una entrada de gasto. | El texto decía «Spend totals and stats will update; nothing else changes.». «Spent» baja. | `spend_events` |
| `BIB-220` | 2 | Z | 40·P1 + base bloqueada | Fallo al borrar una entrada. Cierro y abro la de otra fila. | **SOSPECHA:** el error viejo aparece en la otra entrada (`detail/DeleteHistoryEntryDialog.tsx`). Lo correcto: limpio. | Pantalla |
| `BIB-221` | 2 | A | 50·P3 (juego con 2 playthroughs activos a la vez) | Abro su ficha. | Aviso «Two playthroughs are in progress» / «Probably started on two PCs at once.» con «Merge into <etiqueta>». | Pantalla |
| `BIB-222` | 1 | Z | tras `BIB-221` | Pulso «Merge into …» y luego «Merge». | Toast «Merged into “…”». Queda un playthrough con todas las sesiones, eventos y gastos. Las horas totales no cambian. | `playthroughs`, `sessions.playthroughId`; total de horas |
| `BIB-223` | 2 | Z | 40·P1 | En la tabla, pulso «Delete session» y confirmo «Delete session». | El texto decía «This permanently deletes <título>, <día largo>, <duración> and its tracked time. …». La fila desaparece. | `sessions` |
| `BIB-224` | 2 | Z | 40·P1 + base bloqueada | Fallo al borrar una sesión. Cierro y abro el diálogo de otra. | El error ya no se ve (cicatriz `src/renderer/src/components/sessions/DeleteSessionDialog.tsx`). | Pantalla |

#### §14.3.13 Steam App ID y gasto

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-225` | 2 | Z | 40·P1 | En «What it is», pulso «Steam App ID» («Not set»). Escribo «480» y pulso «Save App ID». | Toast «Steam App ID saved». Se guarda como manual y se encolan los logros. | `games.steamAppId`, `steamAppIdSource` |
| `BIB-226` | 2 | Z | 40·P1 | Escribo «012» y pulso «Save App ID». | Se ve «Enter a valid numeric App ID.». **SOSPECHA:** el botón está activo y no hace nada. Lo correcto: desactivarlo. | Pantalla; `games.steamAppId` |
| `BIB-227` | 3 | Z | 40·P1 | Escribo «4294967296» (uno más que el máximo). | Inválido: «Enter a valid numeric App ID.». | Pantalla |
| `BIB-228` | 3 | Z | 40·P1 (juego con App ID) | Intento quitar el App ID dejando el campo vacío. | **SOSPECHA:** no se puede quitar (vacío no es válido). Lo correcto: poder volver a «Not set». | `games.steamAppId` |
| `BIB-229` | 1 | Z | 40·P1 | Pulso «Add spend». Tipo «Purchase», «Amount (€)» «19.99», fecha de hoy, nota «Winter sale». Pulso «Add spend». | Se cierra. «Spent» muestra «€19.99» y «Per hour» se recalcula. History tiene la entrada. | `spend_events.amount=19.99`, `currency`, `type` |
| `BIB-230` | 2 | Z | 40·P1 | Pulso «Add spend» con el importe vacío. | **SOSPECHA:** no pasa nada y no hay mensaje (`detail/AddSpendPopover.tsx`). Lo correcto: decir qué falta. | Pantalla; `spend_events` |
| `BIB-231` | 2 | Z | 40·P1 | Escribo «12,50» con Windows en español. | El importe se interpreta como 12,50 € o el campo avisa. Nunca se guarda 1250 ni 0. | `spend_events.amount` |
| `BIB-232` | 3 | Z | 40·P1 | Escribo «0.001» y guardo. | **SOSPECHA:** se acepta y se muestra «€0.00». Lo correcto: rechazar importes por debajo de un céntimo. | Pantalla; `spend_events.amount` |
| `BIB-233` | 2 | Z | 40·P1 | En el popover, abro el calendario de la fecha y elijo un día. | El popover del gasto sigue abierto y con lo escrito: no se cierra ni se vacía. | Pantalla |
| `BIB-234` | 2 | Z | 40·P1 | Pulso la X de la fecha y luego «Add spend». | No hace nada sin avisar (fecha null). Mismo hallazgo que `BIB-230`. | Pantalla |
| `BIB-235` | 2 | Z | 40·P1 | Escribo datos, cierro el popover con Esc y lo reabro. | El formulario está vacío. Es lo esperado: se resetea al cerrar. | Pantalla |

#### §14.3.14 Logros, partidas, saga y capturas en la ficha

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-236` | 2 | Z | 40·P1 (juego sin App ID) | Abro «Achievements». | «No achievements yet. Afterplay finds them through the game’s Steam App ID (see What it is, in Overview).». | Pantalla |
| `BIB-237` | 2 | Z | 40·P1 + sin red, juego con App ID nunca consultado | Abro «Achievements». | **SOSPECHA:** pestaña en blanco (`GameDetail.tsx` solo pinta el vacío con datos). Lo correcto: un estado de carga o de error. | Pantalla |
| `BIB-238` | 2 | Z | 40·P1 | Desde Home pulso «Latest achievement: …», pero antes de que cargue la ficha vuelvo y abro la ficha de **otro** juego. | **SOSPECHA:** la otra ficha se abre en «Achievements» (`GameDetail.tsx`). Lo correcto: abrir en «Overview». | Pantalla |
| `BIB-239` | 2 | Z | 40·P1 (juego con más de 12 logros) | Pulso la medalla grande. | El buscador se vacía, el filtro pasa a «All», la lista se despliega y la fila parpadea dos veces. | Pantalla |
| `BIB-240` | 3 | Z | 40·P1 + reduced motion | Repito `BIB-239`. | **SOSPECHA:** scroll suave y parpadeo dorado igualmente (`src/renderer/src/hooks/useFlashLanding.ts`). Lo correcto: sin animación. | Pantalla |
| `BIB-241` | 2 | Z | 40·P1 + sin claves de Steam ni de RetroAchievements | Pulso «Refresh achievements». | **SOSPECHA:** la rueda se para al instante sin ningún mensaje (`src/renderer/src/hooks/achievements.ts`). Lo correcto: decir que faltan las claves. | Pantalla |
| `BIB-242` | 2 | Z | 40·P1 | Miro la pestaña «Saves» de un juego con cambios sin copiar. | El punto de atención tiene el tooltip «Saves have changes that are not backed up». El fondo de esta pestaña es §24. | Pantalla |
| `BIB-243` | 2 | A | 40·P1 (cualquier juego) | Abro la ficha en «Overview» sin entrar en «Saves». | **SOSPECHA:** se lanza `ludusavi --preview` (`GameDetail.tsx`). Lo correcto: solo al abrir «Saves». | Procesos (`ludusavi.exe`) |
| `BIB-244` | 2 | Z | 40·P1 (juego de una saga con 3 o más entregas) | Miro «The saga». | Contador «1/N», «Previous game» y «Next game», y «YOU'RE HERE» en la carátula del juego actual, que está deshabilitada. | Pantalla |
| `BIB-245` | 2 | Z | tras `BIB-244` | Pulso la carátula de una entrega que no tengo. | Abre «Add game» en modo Plan con el juego ya elegido. Al añadirlo, navega a `#/plan/<id>`. | Pantalla; `plan_entries` |
| `BIB-246` | 3 | Z | 40·P1 + sin red | Abro la ficha de un juego con saga. | Esqueleto unos segundos y luego la sección desaparece sin aviso (anotar como roce). | Pantalla |
| `BIB-247` | 2 | Z | 40·P1 (juego con tráiler y capturas) | Pulso una captura y en el lightbox pulso Esc y luego ←. | **SOSPECHA:** ni Esc cierra ni ← cambia (`detail/ScreenshotLightbox.tsx`). Lo correcto: las dos teclas funcionan. | Pantalla |
| `BIB-248` | 2 | Z | tras `BIB-247` | Pulso «Next» hasta el final y luego el fondo. | Avanza con el contador «i / n». El clic en el fondo cierra. El clic en la imagen no cierra. | Pantalla |
| `BIB-249` | 3 | Z | 40·P1 + sin red | Abro el carrusel de capturas. | **SOSPECHA:** miniaturas en esqueleto para siempre y lightbox vacío. Lo correcto: un estado «sin conexión». | Pantalla |
| `BIB-250` | 3 | Z | 40·P1 | Leo «How long people take» en «What it is». | «12h. With the extras, 23h; everything, 35h», o «Nobody has timed it yet». En un endless no aparece. | Pantalla |

#### §14.3.15 La ficha de un juego del Plan

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-251` | 1 | Z | 40·P1 | Abro un juego del Plan. | Solo tres pestañas, «Overview», «Achievements» y «Notes». Sin control de estado, sin Play y sin «Edit». | Pantalla |
| `BIB-252` | 1 | Z | tras `BIB-251` | Pulso «Add to library», completo «Add game» y pulso «Add to library». | Navega a `#/games/<id>`. El juego sale en «Library» y desaparece del Plan. | `plan_entries` (borrado lógico); `games.promotedAt` |
| `BIB-253` | 2 | Z | 40·P1 | Pulso «Pin to Up next» y luego «Up next». | Toasts «Pinned to Up next» y «Removed from Up next». | `plan_entries.pinnedAt` |
| `BIB-254` | 2 | Z | 40·P1 (juego del Plan que aún no ha salido) | Miro la cabecera. | «On your Plan, not out yet». Solar con cartel. | Pantalla |
| `BIB-255` | 2 | Z | 40·P1 (juego del Plan con gasto) | Miro «Already spent» y pulso «Add spend». | Se abre el mismo popover. Tras guardar, la cifra sube. | `spend_events` |
| `BIB-256` | 2 | Z | 40·P1 | En la ficha del Plan, pulso «Achievements». | Sin datos: «No achievements found for this game.», aunque no tenga App ID (texto distinto del de la biblioteca, roce G4). | Pantalla |

#### §14.3.16 Palabras y formatos

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `BIB-257` | 3 | Z | 40·P1 | Comparo la fecha de una sesión en la tabla del Overview y en la pestaña Sessions. | **Roce:** «24 Oct 2026» frente a «November 24, 2026». Lo correcto (§2.5, una palabra por cosa): un solo formato. | Pantalla |
| `BIB-258` | 3 | Z | 40·P1 | Comparo el Overview («Average sitting», «Its last sessions») con la pestaña «Sessions». | **Roce:** «sitting» y «session» para lo mismo. | Pantalla |
| `BIB-259` | 3 | Z | 40·P1 | Comparo los nombres de las duraciones de la ficha con los de Stats › juego. | **Roce:** «Usual ending», «With the extras» y «Everything» frente a «Main Story», «+ Extra» y «100%». | Pantalla; `/stats?game=<id>` |
| `BIB-260` | 3 | Z | 40·P1 | Compruebo el formato de las duraciones en la ficha, la tarjeta de «Library» y la cinta. | Solo `2h 30m`, `45m` y `12h` (§2.5). Ningún «2.5 h» ni «150 min». | Pantalla |
| `BIB-261` | 3 | Z | 40·P1 | Busco cualquier selector de moneda en gasto, History o Edit. | No existe: siempre «€». Anotar como hecho; la moneda sí se guarda. | Pantalla; `spend_events.currency` |
| `BIB-262` | 3 | Z | 40·P1 | Compruebo que la pestaña dice «Library» y la cifra grande «games», y que la ruta es `#/games`. | **Roce:** «Library» y «Games» se usan para la misma lista (el plan la llama «Games»). | Pantalla |

### §14.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| Una consulta no latina, o solo de signos, devuelve toda la biblioteca. | `src/renderer/src/lib/search.ts` | `BIB-03`, `BIB-05` |
| Un juego con unos segundos medidos dice «0h» y cuenta como jugado. | `src/renderer/src/components/library/GameCard.tsx`, `src/shared/format.ts` | `BIB-19` |
| El onboarding da por hecho el paso de claves solo con IGDB. | `src/renderer/src/components/library/LibraryOnboarding.tsx` | `BIB-56` |
| Vaciar el título en «Edit game» guarda el anterior sin avisar. | `src/renderer/src/components/library/edit-game/handleSave.ts` | `BIB-63` |
| La X de «Finished / left» se ignora. | `edit-game/handleSave.ts` | `BIB-76` |
| Vaciar la etiqueta no la borra. | `edit-game/handleSave.ts` | `BIB-77` |
| Los playthroughs sin etiqueta propia saldrían en blanco (probablemente falsa: el main calcula «Playthrough N» en `getGameById.ts`). | `edit-game/IterationSection.tsx` | `BIB-78` |
| El error de guardado de «Edit game» persiste al reabrir. | `src/renderer/src/components/library/EditGameModal.tsx` | `BIB-84` |
| Esc en un desplegable cierra el modal entero. | `src/renderer/src/components/library/add-game/Dropdown.tsx` | `BIB-94` |
| Clic fuera cierra sin confirmar. | `src/renderer/src/components/ui/modal-shell.tsx` | `BIB-95`, `BIB-201` |
| «Edit game» guarda contra una foto vieja si el watcher cambia algo. | `EditGameModal.tsx` | `BIB-96` |
| Horas negativas o en notación científica aceptadas. | `src/renderer/src/components/library/add-game/types.ts` | `BIB-98` |
| Ficha de la sección equivocada por URL. | `src/renderer/src/screens/GameDetail.tsx`, `PlanGameDetail.tsx` | `BIB-101`, `BIB-102` |
| «Refresh everything» sin red da un toast de éxito. | `src/renderer/src/hooks/useRefreshGame.ts` | `BIB-114` |
| Juego sin instalación en ningún PC: sin «Link installation». | `src/renderer/src/components/library/detail/ActionBar.tsx`, `src/shared/devices.ts` | `BIB-127` |
| Play y Stop sin manejo de errores. | `src/renderer/src/components/library/detail/useGameActions.ts` | `BIB-134`, `BIB-135` |
| «Mark as Beaten» preseleccionado en un juego sin jugar. | `src/renderer/src/components/library/detail/StatusCard.tsx` | `BIB-138`, `BIB-139` |
| Tooltip con gramática rota. | `detail/StatusCard.tsx` | `BIB-142` |
| «Status» del panel cambia otro playthrough. | `detail/PlaythroughPanel.tsx` | `BIB-150` |
| La valoración falla en silencio. | `detail/PlaythroughPanel.tsx` | `BIB-152` |
| `now` congelado: el edificio no crece y los días no cambian. | `detail/elevation/GameOverview.tsx`, `detail/StatusControl.tsx` | `BIB-174`, `BIB-175` |
| La calle desborda con ventanas estrechas. | `detail/elevation/OverviewParts.tsx` | `BIB-183` |
| Marcador «This playthrough» con «All playthroughs». | `detail/SessionHistoryList.tsx` | `BIB-187` |
| Aterrizaje en una sesión corta plegada. | `detail/SessionHistoryList.tsx` | `BIB-190` |
| Enlaces de las notas que navegan la ventana. | `detail/NotesMarkdown.tsx`, `src/main/windows/mainWindow.ts` | `BIB-200` |
| «Edit notes» pierde el borrador; Esc en el campo de enlace cierra el modal. | `ui/modal-shell.tsx`, `detail/RichNotesEditor.tsx` | `BIB-201`, `BIB-202` |
| El diálogo de borrar juego no resetea el error. | `detail/DeleteGameDialog.tsx` | `BIB-213` |
| SteamGridDB ID sin validar. | `add-game/ImagesField.tsx` | `BIB-216` |
| Pistas de portada solo al pasar el ratón. | `add-game/ImagesField.tsx` | `BIB-217` |
| El diálogo de borrar entrada no resetea el error. | `detail/DeleteHistoryEntryDialog.tsx` | `BIB-220` |
| «Save App ID» activo con un valor inválido; el App ID no se puede quitar. | `detail/SteamAppIdEditor.tsx` | `BIB-226`, `BIB-228` |
| Gasto: validación muda e importes por debajo del céntimo. | `detail/AddSpendPopover.tsx` | `BIB-230`, `BIB-232`, `BIB-234` |
| Pestaña de logros en blanco o abierta por otro juego. | `src/renderer/src/screens/GameDetail.tsx`, `detail/AchievementsSection.tsx` | `BIB-237`, `BIB-238` |
| El aterrizaje no respeta reduced motion. | `src/renderer/src/hooks/useFlashLanding.ts` | `BIB-240` |
| Refrescar logros sin claves no dice nada. | `src/renderer/src/hooks/achievements.ts` | `BIB-241` |
| Cada ficha lanza el preview de ludusavi. | `src/renderer/src/screens/GameDetail.tsx` | `BIB-243` |
| Lightbox sin teclado. | `detail/ScreenshotLightbox.tsx` | `BIB-247` |
| Capturas sin red en esqueleto infinito. | `detail/ScreenshotsCarousel.tsx` | `BIB-249` |
