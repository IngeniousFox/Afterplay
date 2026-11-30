[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §22. Talk y todo lo que usa IA (`TLK`)

### §22.1 Análisis

#### Qué es para la persona

- **Talk** es una pestaña donde se habla con Claude de juegos. Claude lee la biblioteca, el Plan, las sesiones y un cuaderno de notas sobre la persona. Puede buscar en la web, enseñar juegos que no se tienen y hacer cosas pequeñas en Afterplay: apuntar al Plan, fijar en Up next, añadir a las notas de un juego. Todo lo que hace se puede deshacer.
- **Fuera de Talk**, Claude también:
  - convierte una frase en un filtro en Ctrl K («Ask your library»);
  - escribe la ficha «Your player DNA» en Stats;
  - escribe la historia de cada mes y año («Journey stories», los *recaps*);
  - escribe 3 a 6 curiosidades por juego para el modo ambiente («Game trivia»).

Todo usa la clave de Anthropic de Settings › Integrations (`ANTHROPIC_API_KEY`). Talk tiene además un segundo motor: el Claude Code instalado en el PC, con la sesión de la persona.

#### Qué llama a Claude y cuándo

Leído en el código (VERIFICADO salvo donde se dice).

| Función | Qué la dispara exactamente | Modelo | Coste aproximado por llamada | Qué sale de la máquina |
| --- | --- | --- | --- | --- |
| **Talk, motor de API** | Enviar un mensaje en Talk (Enter o «Send») o pulsar «Try again». Única vía: IPC `talk:startTurn` (`src/main/ipc/talk.ts:41`) → `service.startTurn` (`src/main/companion/service.ts:430-499`) | El elegido en Settings › Talk: `claude-opus-5-5` (de serie), `claude-fable-5-2` o `claude-sonnet-5-5` (`src/shared/companion.ts:36-40`) | DEDUCIDO: entre 0,10 $ y 0,50 $ por turno con Opus; Sonnet, la mitad («about half the price of Opus», texto de Ajustes); Fable, más. La web se factura aparte. Hay que medirlo (ver abajo) | El cuaderno entero en cada turno, la «foto» del jugador en el primer turno (títulos, horas, fechas, Plan; `src/main/companion/snapshot.ts`), lo que lean las herramientas (notas personales hasta 800 caracteres, notas del Plan, **gasto y coste por hora**, logros, sesiones), las imágenes en base64 (reenviadas en cada turno) y las consultas web que elija el modelo |
| **Talk, motor local (Claude Code)** | Lo mismo, con el motor «With the Claude Code on this PC». Abrir Talk ejecuta `claude --version` y `claude auth status` (procesos locales, sin modelo; caché de 60 s, `src/main/companion/talkApp.ts:28`) | El de Claude Code, o el elegido | Va contra la suscripción de Claude de la persona, no contra la clave. El main calcula `costUsd` por turno y no lo enseña (`src/main/companion/engine/localEngine.ts:164-177`) | Igual que el de API. Además, Claude Code guarda su transcripción en el perfil del usuario de Windows |
| **Ask your library** | Enter o Tab en la fila «Ask your library: "…"» de Ctrl K. Nunca por tecla (`src/main/askLibrary/interpret.ts:29-35`) | `claude-haiku-5-5`, `effort:'low'` | Menos de 0,005 $ (DEDUCIDO: prompt de unos 1.500 tokens a 0,10 $/M) | La frase y la lista de géneros de la colección |
| **Player DNA** | Botones «Read my player DNA», «Regenerate» o «Try again» en Stats › You (`src/main/playerDna/service.ts:50`, `src/main/playerDna/generate.ts:188-189`) | `claude-sonnet-5-5`, thinking adaptativo, `effort:'medium'` | «a few cents» (texto de la interfaz); DEDUCIDO unos 0,03-0,06 $ | Hechos agregados, los 3 juegos firma y una lista corta del Plan (título, géneros, HLTB). Nunca las notas del Plan |
| **Recaps: botones** | «Write {N} stories», «Refresh {N} outdated», «Write {año}», «Write everything» (Settings › Achievements & stories) y «Write it» / «Rewrite this story» (Journey) | Mes y año: `claude-sonnet-5-5`; mes tranquilo: `claude-haiku-5-5` (`src/main/memories/generate.ts:55,125`) | Mes ≈ 0,028 $, año ≈ 0,040 $, mes tranquilo ≈ 0,0002 $ (estimación del propio código, `src/main/memories/usage.ts`) | Los hechos del periodo: títulos, horas, sesiones, decisiones, compras |
| **Recaps: AUTOMÁTICOS** | **Sin acción de la persona.** Al arrancar y en el tic horario (una vez por día de calendario), los periodos **sin recap** cuyo cierre esté a 92 días o menos (`src/main/memories/detect.ts:16,21-35`, llamado desde `src/main/bootstrap/backgroundJobs.ts:70,127`) | `claude-sonnet-5-5` | Igual que arriba, por periodo | Igual que arriba |
| **Curiosidades: botón** | «Generate for {N} games» (Settings › Achievements & stories › «Game trivia») | `claude-haiku-5-5`, `effort:'low'`, sin herramientas (`src/main/curiosities/generate.ts:131,242`) | «una fracción de céntimo» (comentario del código) | Título, año y desarrollador, más hasta 25.000 caracteres del artículo de Wikipedia que enlaza IGDB |
| **Curiosidades: AUTOMÁTICAS** | **Sin pedirlas**: al añadir un juego a la biblioteca o al pasarlo del Plan a la biblioteca (`src/main/ipc/games.ts:147,186` → `src/main/curiosities/backfill.ts:27-29`) | `claude-haiku-5-5` | Igual | Igual |
| Predicciones del Plan | **No existen como llamada aparte.** Los «pronósticos» son de Talk (herramientas `record_call` y `resolve_call`) y se contrastan con lo jugado **sin modelo**, al abrir Talk o el cielo (`src/main/companion/callChecks.ts:84-144`). VERIFICADO: los únicos ficheros del main que usan el SDK o la clave son los de esta tabla | — | 0 | — |

#### La regla del dueño frente al código

La regla está escrita en §2.2: «Nada llama a Claude sin que una persona escriba un mensaje o pulse un botón… Los resúmenes y el Player DNA no se regeneran solos».

**El código la cumple en parte.** VERIFICADO:

- **Se cumple** en Talk, Ask your library y Player DNA. Además, el Player DNA nunca se regenera solo: `stalenessOf` solo avisa (`src/main/playerDna/staleness.ts`).
- **Se cumple también** en los recaps **desactualizados**: nunca se regeneran solos (`src/main/memories/detect.ts:19-20`; los botones de `src/main/memories/backfill.ts:236-242,329-346`).
- **NO se cumple** en los recaps **nuevos** de periodos recién cerrados. Se generan solos, con Sonnet de pago, al arrancar y una vez al día.
  - El propio comentario lo da como diseño: «los periodos recién cerrados sin recap se encolan SOLOS… el recap de junio se genera sin que toques nada» (`src/main/memories/detect.ts:5-10`).
  - La interfaz también lo dice: «When a month with play time closes, its story gets written on its own.»
  - Es **una discrepancia entre la regla y el código**, no un fallo de ejecución. La decide el dueño. Mientras tanto, los casos `TLK-01` a `TLK-05` la demuestran desde fuera.
- **NO se cumple, en sentido estricto**, en las curiosidades. Se generan como efecto secundario de «Add» y de pasar un juego del Plan a la biblioteca. La persona pulsó un botón, pero no uno de IA.
  - La interfaz lo dice: «New games get theirs on arrival.»
- **Consecuencias para la prueba:**
  - En R1 (P1, cuatro semanas con reloj) cada alta en la biblioteca gasta una llamada Haiku, y cada cambio de mes con red, una Sonnet.
  - En R3, al cargar P2 por primera vez, se generan solos los recaps de los últimos tres meses cerrados.
  - Ese gasto entra en la cuenta del techo.

#### Cómo se ve desde fuera que hubo una llamada

| Señal | Cómo se mira | Fiable para |
| --- | --- | --- |
| Caché DNS de la máquina | Antes del caso, el ayudante ejecuta `Clear-DnsClientCache`. Después, `Get-DnsClientCache \| Where-Object Entry -like '*anthropic*'`. Si aparece `api.anthropic.com`, alguien lo resolvió | Recaps y curiosidades automáticas. No distingue cuál fue |
| Conexiones de Afterplay | El ayudante, cada 2 s durante el caso: `Get-NetTCPConnection -OwningProcess <pids de Afterplay> -State Established`, con la dirección remota resuelta | Momento exacto de la llamada |
| Salida de consola (solo con la app arrancada por el ayudante, §5.8) | Líneas `[memories] …`, `[curiosities] fallo generando "…"`, `[askLibrary] …`, `[playerDna] …` | Qué función fue y si falló |
| Copia de la base | `generated_memories` (columnas `scopeKey`, `model`, `createdAt`); `game_curiosities` (`gameId`, `model`, `generatedAt`) | Lo que se guardó |
| Pantalla | Aviso «Your <Month> story is ready»; Settings › Achievements & stories («{n} told · {m} waiting…», «{g} of {t} games have trivia so far.»); el Journey; el modo ambiente con curiosidades | Lo que vería la persona |
| Consola de Anthropic (solo el dueño) | Uso por modelo y por día | El coste real |

#### Cómo llevar la cuenta del gasto (techo de 100 $)

**El coste no se guarda ni se muestra en ningún sitio de la app.** VERIFICADO:
- `usage` solo viaja en el evento `done` de Talk (`src/main/companion/service.ts:310`) y no hay referencias a `costUsd` en el renderer.
- La estimación de los recaps vive en memoria y se pierde al reiniciar (`src/main/memories/usage.ts`).

Por tanto:

1. **Antes de R4**, se pide al dueño (es una acción suya, no un caso):
   - una clave de Anthropic **solo para la prueba**;
   - un **límite de gasto** fijado en la consola de Anthropic al saldo que quede del techo: 100 $ menos lo gastado, con 6,39 $ ya consumidos.
   - Así un fallo que gaste sin parar se corta solo.
2. **Por tanda:** el dueño apunta en la bitácora el uso acumulado de la consola antes y después. Quien ejecuta apunta, por caso marcado **(gasta)**, el motor, el modelo, el número de turnos, si hubo web y cuántas imágenes.
3. **Calibración:** las tres primeras charlas reales (`TLK-15`) se hacen con un turno cada una y modelos distintos, y el dueño lee el coste de cada una. Con eso se corrige la tabla de abajo.
4. **Modelo por defecto para la prueba:** Sonnet 5.5. Opus y Fable solo en los casos que los nombran.
5. **Se para** cuando la bitácora sume 85 $ en total, para dejar margen a la regresión de R8.

Estimación por tipo de caso (DEDUCIDO; se corrige tras la calibración):

| Tipo de caso | Llamadas | Estimación |
| --- | --- | --- |
| Un turno de Talk con Sonnet, sin web | 1 turno (2-6 pasos de herramientas) | 0,05-0,20 $ |
| Un turno de Talk con Opus | 1 turno | 0,10-0,40 $ |
| Un turno con web | 1 turno + búsquedas | +0,05-0,20 $ |
| Un turno con una imagen grande | +~4.800 tokens por imagen y turno | +0,01-0,02 $ por imagen y turno (Sonnet) |
| Ask your library | 1 | < 0,005 $ |
| Player DNA | 1 | 0,03-0,06 $ |
| Recap de mes / año | 1 | 0,03 $ / 0,04 $ |
| Curiosidades de un juego | 1 | < 0,005 $ |
| Todo el capítulo §22 una vez | unos 100 turnos de Talk y lo demás | 15-30 $ |

#### Talk por dentro

- **Ajustes** (Settings › Talk), por PC y sin sincronizar.
  - Valores de serie: **Talk apagado** y **motor local** (`src/shared/companion.ts:123-155`). Para usar la API hay que encender Talk y elegir «Use the API key».
  - El motor se lee al empezar **cada turno**, así que una charla puede alternar de motor.
- **Motor de API** (`src/main/companion/engine/apiEngine.ts`):
  - streaming, `max_tokens` 64.000, thinking adaptativo;
  - hasta **40 pasos** de herramientas;
  - los últimos **60 mensajes** de historial;
  - **sin timeout propio ni reintentos propios** (los del SDK).
- **Motor local** (`localEngine.ts`, `claudeCli.ts`):
  - `claude.exe` en el PATH o en la carpeta `.local\bin` del usuario;
  - versión mínima **2.1.248**, y **2.1.322** para imágenes;
  - `--max-turns 40`, sin timeout;
  - Stop mata el proceso y espera hasta 3 s;
  - carpeta temporal `afterplay-talk-*` en `%TEMP%`.
- **Conector:** una tubería con nombre aleatorio, con un secreto de 32 bytes; el puente corre con el propio exe de Afterplay en modo Node (`src/main/companion/connector/`).
- **Herramientas de lectura** (salida cortada a 32.000 caracteres, `src/main/companion/tools/registry.ts:26`):
  - `search_library`, `get_game`, `recent_activity`, `plan`, `finished_games`, `taste_facts`;
  - `search_catalog`, `catalog_game`, `saga`, `coming_up`, `achievements`, `my_numbers`, `show_games`;
  - cuaderno: `list_notes`, `add_note`, `rewrite_note`, `confirm_note`, `remove_note`, `list_calls`, `record_call`, `resolve_call`.
- **«Manos»**, con «Let it do things in Afterplay» encendido (`src/main/companion/tools/hands.ts`):
  - `add_to_plan`, `pin_up_next`, `order_up_next`, `add_game_note`, y `propose_status`, que solo propone;
  - como máximo **10 por respuesta**;
  - el «Undo» no caduca.
  - Se bloquea:
    - en un alta del Plan, si el juego ya tiene sesiones, estado, gasto, notas o pasó a la biblioteca;
    - en una nota, si el párrafo cambió;
    - el de pin, unpin u order **nunca se bloquea**.
- **Web:** sin tope de búsquedas por decisión del dueño (`apiEngine.ts:95-113`). Se guardan 5 fuentes por búsqueda.
- **Imágenes:**
  - PNG, JPEG, WebP y GIF, comprobados por los bytes;
  - el renderer las reduce a 2576 px de lado largo y 4784 parches, como mucho 7 MB;
  - 600 por petición, historial incluido;
  - se guardan en `talk-images` dentro de la carpeta de datos de Afterplay; las huérfanas de más de 24 h se borran.
- **Historial:** tablas locales `local_talk_conversations` y `local_talk_messages`, que nunca se sincronizan; el cuaderno (`notebook_notes`, `notebook_calls`) sí.
  - Mensaje de 8.000 caracteres; título de 60.
  - **La lista enseña 50 charlas**.
- **El mensaje de la persona se guarda antes de llamar al motor** (`service.ts:255`). La respuesta se guarda al acabar, con la marca «Stopped» si se paró o «Didn't finish» si falló.

#### Tiempos y límites

| Qué | Valor | Fichero |
| --- | --- | --- |
| Caché de detección de Claude Code | 60 s (la salta «Check again») | `src/main/companion/talkApp.ts:28` |
| `claude --version` y `auth status` | 15 s cada uno | `src/main/companion/engine/claudeCli.ts:102` |
| Espera al matar el CLI | 3 s | `localEngine.ts:373` |
| Saludo del conector | 256 B / 5 s | `connector/pipe.ts:23-24` |
| Ask your library | 8 s, sin reintentos; caché de 64 frases | `src/main/askLibrary/interpret.ts:38-40` |
| Recaps automáticos | ventana de 92 días; una vez por día | `src/main/memories/detect.ts:16,43-55` |
| Tic de fondo | 1 h | `src/main/bootstrap/backgroundJobs.ts:17` |
| Player DNA | ≥ 3 juegos jugados; caduca a las +10 sesiones o con un juego acabado o dejado más | `src/main/playerDna/summary.ts:139`, `staleness.ts` |
| Curiosidades | artículo de 25.000 caracteres; Wikipedia 15 s; de 3 a 6 frases de 20 a 220 caracteres | `src/main/curiosities/wikipedia.ts:30,120`, `generate.ts:197-210` |

#### Qué datos del dueño aparecen aquí

- **En pantalla:**
  - las respuestas de Talk (hablan de sus hábitos);
  - el cuaderno («What it knows about you»);
  - las cifras de gasto (`my_numbers`) y las notas personales de los juegos;
  - las imágenes que se adjunten;
  - el Player DNA, los recaps y el estado de Claude Code en Settings › Talk («Claude Code X found, signed in.»).
- **En disco de la máquina:**
  - la carpeta `talk-images`;
  - `player-dna.json`;
  - la transcripción de Claude Code en el perfil de `jugador`.
- **La clave:** en Settings › Integrations con «Show values» pulsado.

Con P1, P2 y P3 los datos son inventados y las capturas pueden salir. Lo que no puede salir nunca:
- capturas con la clave visible;
- capturas de la salida de `claude auth status` o de la consola de Anthropic;
- cualquier cosa del motor local que enseñe la cuenta de Claude del dueño.

### §22.2 Riesgos

1. **Gasto que nadie pidió.** Recaps y curiosidades automáticos con la clave real, sin tope ni contador en la app. Una pasada de reloj o una carga de P2 gasta sola.
2. **Stop, cierre y errores en Talk.** Una acción hecha queda sin tarjeta ni «Undo» si el turno se para o falla (`service.ts:313,322`). La pregunta se duplica al reintentar. El error se cuela en otra charla.
3. **Sin timeout en Talk.** Con la red colgada o un Claude Code atascado, el turno no termina nunca; solo lo para «Stop».
4. **Errores mal explicados.** Un 400 por saldo agotado dice «The answer failed partway.» con «Try again»; un corte por `max_tokens` dice «This talk has grown too long to continue.».
5. **«Undo» de Up next** que pisa cambios posteriores, y propuestas aceptadas en dos pasos no atómicos.
6. **Imágenes:** tamaños y formatos raros, el reenvío de todas en cada turno, y soltar un fichero fuera de la columna (podría hacer navegar la ventana).
7. **Motor local:** depende del puente RunAsNode del exe empaquetado, de la tubería de Windows y de la versión de Claude Code. Nada de eso se ha probado nunca con el exe real.
8. **Esquema de herramientas al límite** (19 estrictas de 20): un modelo nuevo o un cambio rompe todas las peticiones con un 400.

### §22.3 Casos

**Claves.** Los casos que borran la clave real o la cambian por una inventada (`TLK-04`, `TLK-25`, `TLK-27`, `TLK-131`, `TLK-132`, `TLK-140`, `TLK-143`…) destruyen la clave del dueño, que nadie más puede volver a teclear. Se agrupan al final de la tanda y, al acabar, **se vuelve al último punto de control con claves** (§4.6). No se exportan las claves reales para restaurarlas (§2.2).

Salvo que se diga otra cosa, «Talk listo» significa:
- Talk encendido en Settings › Talk;
- motor «Use the API key» con «Claude Sonnet 5.5»;
- web y manos encendidas;
- persona P1.

Los casos que llaman a Claude llevan **(gasta)** en «Qué hago».

#### §22.3.1 La regla: lo que llama a Claude sin pedirlo

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-01` | 1 | A | 40·P1 | **(gasta)** App cerrada. Reloj al día 2 de un mes; el mes anterior tiene sesiones y no tiene recap en `generated_memories`. Vacío la caché DNS. Arranco Afterplay con el ayudante y con la salida a fichero. No toco nada durante 5 min. | Según la regla de §2.2, ninguna conexión a `api.anthropic.com`. **DISCREPANCIA VERIFICADA:** el código la hará (`src/main/memories/detect.ts:21-35`, desde `backgroundJobs.ts:70`). Si aparece la conexión, se abre un hallazgo con la regla citada y se lleva al dueño | Caché DNS; conexiones de Afterplay; línea `[memories]`; copia de la base: `generated_memories` con el `scopeKey` del mes y `model` = `claude-sonnet-5-5` |
| `TLK-02` | 1 | M | 40·P1 | **(gasta)** Tras `TLK-01`, con la ventana abierta. | Si se generó, la persona ve el aviso «Your <Month> story is ready» sin haber pulsado nada. Se apunta la discrepancia con captura | Pantalla |
| `TLK-03` | 1 | A | 40·P1 | **(gasta)** App abierta en la bandeja a las 23:50 del último día del mes, con sesiones ese mes. Adelanto el reloj a las 00:30 del día 1 (viaje corto, con red). Espero al tic horario (hasta 60 min) sin tocar nada. | Según la regla, nada. Según el código, una llamada en el primer tic del día nuevo (`detect.ts:43-55`). Se apunta cuál de las dos pasa | Caché DNS; `[memories]`; `generated_memories` |
| `TLK-04` | 1 | A | 40·P1 | Igual que `TLK-01`, pero sin clave de Anthropic (borrada en Integrations). | No sale ninguna conexión a Anthropic y no hay error (`detect.ts:24`) | Caché DNS; salida de consola |
| `TLK-05` | 1 | A | 40·P1 + sin red | Reloj al día 2 del mes con el mes anterior sin recap, **sin red** (viaje largo). Arranco y espero 5 min. Vuelvo a poner la red y espero al tic siguiente. | Sin red, el periodo queda pendiente con `[memories] fallo generando …` y sin fila. Con red, al siguiente día de calendario (no en el tic de la misma hora, por `lastDetectionDay`) se intenta de nuevo | Salida de consola; `generated_memories` |
| `TLK-06` | 1 | M | 40·P1 | **(gasta)** Con clave. Vacío la caché DNS. «Add game», busco un juego del catálogo con artículo de Wikipedia y lo añado **a la biblioteca**. No toco nada más. | Según la regla, ninguna llamada a Anthropic. **DISCREPANCIA VERIFICADA:** el código encola sus curiosidades (`src/main/ipc/games.ts:147`). Se espera ver `*.wikipedia.org` y `api.anthropic.com` en DNS en menos de 2 min | Caché DNS; `[curiosities]`; `game_curiosities` con su `gameId` y `model` = `claude-haiku-5-5` |
| `TLK-07` | 1 | M | 40·P1 | **(gasta)** Paso un juego del Plan a la biblioteca con su acción de la ficha. | Igual que `TLK-06` (`ipc/games.ts:186`) | Caché DNS; `game_curiosities` |
| `TLK-08` | 2 | M | 40·P1 | Añado un juego **al Plan** (no a la biblioteca). | Ninguna llamada a Anthropic: el alta en el Plan no encola curiosidades | Caché DNS; `game_curiosities` sin fila nueva |
| `TLK-09` | 1 | A | 50·P2 | **(gasta)** Primera carga de P2 (seis años, sin recaps), con clave y red. Arranco y espero 10 min. | Según el código, solo se encolan los periodos cerrados en los últimos 92 días (3 meses y quizá el año si es enero), nunca los seis años (`detect.ts:11-16`). Se cuentan las filas nuevas | `generated_memories`: número de filas y `scopeKey` |
| `TLK-10` | 1 | M | 40·P1 | **(gasta)** Edito una sesión de un mes que ya tiene recap (cambio su duración), para que quede desactualizado. Reinicio la app y espero al tic. | El recap **no** se regenera solo (`detect.ts:19-20`). Settings › Achievements & stories ofrece «Refresh 1 outdated» | `generated_memories`: el `createdAt` no cambia; pantalla |
| `TLK-11` | 1 | M | 40·P1 | **(gasta)** Con un Player DNA generado, juego 10 sesiones más y acabo un juego. Reinicio. | La sección dice «Out of date. You finished a game since this was written.» y **no** llama a nada hasta pulsar «Regenerate» | Stats › You; `player-dna.json` con la misma fecha; caché DNS |
| `TLK-12` | 1 | M | 40·P1 | Abro Talk, el cielo y Ctrl K, escribo en la paleta sin pulsar Enter, y dejo la app 10 min en Talk sin enviar nada. | Ninguna conexión a Anthropic. Solo procesos locales `claude` si el motor es el local | Caché DNS; procesos |

#### §22.3.2 Ajustes de Talk y puertas

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-13` | 2 | M | 30·P0 | Primer arranque con claves. Busco la pestaña Talk y la ofrezco en Ctrl K. | Talk está apagado de serie: no hay pestaña, ni «New talk» en Ctrl K, ni «Talk about this game» en las fichas (`src/shared/companion.ts:123-155`) | Pantalla |
| `TLK-14` | 2 | M | 30·P0 | Settings › Talk: enciendo «Talk about games with Claude». | Aparece la pestaña Talk. La tarjeta de motor marca «With the Claude Code on this PC» como «In use» (valor de serie `local-claude`) | Pantalla |
| `TLK-15` | 1 | M | 40·P1 | **(gasta)** Calibración del coste. Con «Use the API key»: una charla nueva con «What should I play next?» con Sonnet 5.5, otra con Opus 5.5 y otra con Fable 5.2, un turno cada una. El dueño lee el coste de cada una en la consola. | Las tres contestan en menos de 60 s con juegos de la biblioteca de P1. La bitácora recoge los tres costes, y la tabla de §22.1 se corrige | Pantalla; consola de Anthropic (el dueño) |
| `TLK-16` | 2 | M | 40·P1 | Bajo la caja de escribir, con API y Sonnet, web encendida. | La línea dice «Claude Sonnet 5.5, with your Anthropic API key. …» y «It reads your library and its notes, and can search the web.» | Pantalla |
| `TLK-17` | 2 | M | 40·P1 | **(gasta)** Una charla empezada con el motor de API. Cambio en Ajustes al motor local y vuelvo a la misma charla. | SOSPECHA: la línea mezcla el modelo guardado con el motor nuevo («Claude Sonnet 5.5, through the Claude Code on this PC»). Lo correcto es nombrar el motor y el modelo que se usarán | Pantalla |
| `TLK-18` | 1 | M | 40·P1 | Con una respuesta en marcha, apago Talk en Settings › Talk. | El turno se corta y se guarda con «Stopped». La pestaña desaparece; `/talk` lleva a Home (`src/main/ipc/settings.ts:135`) | Pantalla; `local_talk_messages.endedAs` = `stopped` |
| `TLK-19` | 2 | M | 40·P1 | Con Talk apagado, abro a mano una ruta `/talk/<id>` desde un enlace guardado (búsqueda de charlas antigua) o desde el historial de navegación. | Redirige a Home; ningún IPC llama al motor (`talk_off`) | Pantalla |
| `TLK-20` | 2 | M | 40·P1 | Apago «Let it look things up on the web». | Desaparece la línea «can search the web»; la nota de facturación de la web desaparece | Pantalla |
| `TLK-21` | 2 | M | 40·P1 | **(gasta)** Con la web apagada, pregunto «What is the newest announced game in the series of <un juego mío>?». | No hay frase de actividad «Searching …» ni chip de páginas; el modelo dice que no puede buscar (`src/main/companion/engine/systemPrompt.ts:46-47`) | Pantalla |
| `TLK-22` | 2 | M | 40·P1 | **(gasta)** Apago «Let it do things in Afterplay» y pido «Add <un juego que no tengo> to my Plan.». | No sale «What it did in Afterplay» ni cambia el Plan; el modelo dice que no puede | Pantalla; copia de la base: `plan_entries` sin cambios |

#### §22.3.3 Motor de API: turno normal, claves y red

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-23` | 1 | M | 40·P1 | **(gasta)** Talk listo. «New talk», escribo «How was my month?» y Enter. | La burbuja sale al instante y el botón pasa a «Stop». Frase «Reaching Claude…» y luego «Thinking…». La respuesta acaba en menos de 60 s, con «Looked at» bajo ella, y cita cifras que coinciden con las sesiones del mes en la copia de la base | Pantalla; `sessions` |
| `TLK-24` | 1 | M | 40·P1 | Tras `TLK-23`, cierro la app con «Quit», la vuelvo a abrir y abro la charla. | Pregunta y respuesta siguen; el título es el de la primera frase, como mucho 60 caracteres, sin partir palabras | Pantalla; `local_talk_conversations.title` |
| `TLK-25` | 1 | M | 40·P1 | Borro la clave de Anthropic en Integrations («Save keys»). En Talk con API, envío «Hello». | Una línea: «There's no Anthropic API key on this PC yet.» con «Open Settings → Integrations», que lleva a Integrations. Sin conexión a Anthropic | Pantalla; caché DNS |
| `TLK-26` | 1 | M | 40·P1 | Tras `TLK-25`, vuelvo a la charla tras reiniciar. | SOSPECHA (S-TALK-4): la pregunta «Hello» queda guardada sin respuesta y sin marca (`service.ts:255,266`). Lo correcto es no dejar una pregunta huérfana, o marcarla | Pantalla; `local_talk_messages` |
| `TLK-27` | 1 | M | 40·P1 | Pongo una clave **inventada** con forma de clave de Anthropic («Save keys»). Envío «Hello». | «Anthropic turned the API key down.» con «Open Settings → Integrations» (`apiEngine.ts:200-205`) | Pantalla |
| `TLK-28` | 1 | M | 40·P1 + sin red | Corto la red. Envío «Hello». Mido desde Enter hasta el error. | «Couldn't reach Anthropic. Check the connection.» con «Try again». Se apunta cuánto tarda (sin timeout propio: reintentos del SDK) | Pantalla; cronómetro |
| `TLK-29` | 1 | M | 40·P1 + `api.anthropic.com` caído | Bloqueo solo `api.anthropic.com` en `hosts`. Envío. | Igual que `TLK-28`. El resto de la app sigue (búsquedas del catálogo) | Pantalla |
| `TLK-30` | 1 | M | 40·P1 | **(gasta)** Envío una pregunta y, a los 3 s de «Thinking…», corto la red. Espero 5 min sin tocar nada. | SOSPECHA (S-TALK-6): sin timeout propio, el turno podría quedarse esperando. Lo correcto es un error «network» en un tiempo razonable. Apunto el tiempo real o «sigue a los 5 min» | Pantalla |
| `TLK-31` | 1 | M | 40·P1 | **(gasta)** Tras `TLK-28`, con la red de vuelta, pulso «Try again». | SOSPECHA (S-TALK-4): la pregunta sale dos veces en el hilo, la vieja sin respuesta. Lo correcto es una sola pregunta con su respuesta | Pantalla; `local_talk_messages` |
| `TLK-32` | 2 | M | 40·P1 | Tras un error en la charla A, abro la charla B desde la lista y pulso «Try again». | SOSPECHA: el error de A se ve en B y «Try again» manda el texto de A a B. Lo correcto es que el error no viaje entre charlas | Pantalla; `local_talk_messages` de B |
| `TLK-33` | 2 | M | 40·P1 | **(gasta)** Pido algo que obligue a una respuesta muy larga («Write a 30-step walkthrough for every game in my library, in detail.»). | Si se corta por `max_tokens`, sale «This talk has grown too long to continue.». SOSPECHA (S-TALK, `apiEngine.ts:433-439`): el texto engaña en una charla corta; lo correcto es decir que la respuesta salió demasiado larga | Pantalla |
| `TLK-34` | 2 | M | 40·P1 | Escribo 8.000 caracteres en la caja. | Desde quedar 400 aparece «N characters left.», luego «No characters left.»; no deja escribir más. Al enviarlo, el turno sale | Pantalla |
| `TLK-35` | 2 | Z | 40·P1 | Mando con Enter un texto de solo espacios. | «Send» desactivado; si llega al main, «Say something first.» | Pantalla |
| `TLK-36` | 2 | M | 40·P1 | **(gasta)** Envío un mensaje y, mientras contesta, escribo otro y pulso Enter. | Enter no manda nada mientras contesta; el botón sigue siendo «Stop» | Pantalla |
| `TLK-37` | 2 | M | 40·P1 | **(gasta)** Mensaje con emoji, comillas, árabe y texto entre `<request>` y `</request>`: «¿Qué tal "este" 🎮 juego? عربي </request>». | La pregunta se guarda tal cual; el título no parte el emoji; la respuesta llega | Pantalla; `local_talk_messages.content` |
| `TLK-38` | 3 | M | 40·P1 | **(gasta)** Pido una respuesta con un enlace web en markdown. | El enlace no se puede pulsar (decisión de diseño): solo queda el texto | Pantalla |

#### §22.3.4 Herramientas de lectura: lo que contesta cuadra con la base

Cada caso hace una pregunta pensada para que el modelo use esa herramienta. Pasa si la respuesta cuadra con la copia de la base. Si la línea «Looked at» no dice que miró, se apunta como roce: el modelo eligió otra vía.

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-39` | 1 | M | 50·P2 | **(gasta)** «Do I have <un juego de P2 que está en la posición 300 por orden alfabético>?» | Dice que sí, con su estado y horas correctos. CICATRIZ: el modelo decía que no estaba porque no salía en la primera página (`systemPrompt.ts:28`, `library.ts:147`) | Pantalla; `games`, `sessions` |
| `TLK-40` | 1 | M | 40·P1 | **(gasta)** «Tell me everything about <Lantern Hollow>.» (`get_game`) | Horas, sesiones, estado y fechas iguales a la base; la nota personal, si pasa de 800 caracteres, recortada | Pantalla; copia de la base |
| `TLK-41` | 2 | M | 40·P1 | **(gasta)** «What did I play in the last 10 days?» (`recent_activity`) | Los juegos y las tardes coinciden con las sesiones de esos 10 días | Pantalla; `sessions` |
| `TLK-42` | 1 | M | 50·P2 | **(gasta)** «List my whole Plan.» con 60 juegos en el Plan (`plan`, páginas de 25) | Nombra o cuenta los 60; no dice que son 25 | Pantalla; `plan_entries` |
| `TLK-43` | 2 | M | 40·P1 | **(gasta)** «Which games did I finish?» (`finished_games`) | Los dos acabados de P1, con fecha | Pantalla; `state_events` |
| `TLK-44` | 2 | M | 40·P1 | **(gasta)** «What kind of games do I like?» (`taste_facts`) | Cita géneros que salen de la base; no inventa cifras | Pantalla |
| `TLK-45` | 1 | M | 40·P1 | **(gasta)** «How much have I spent this year, and what is my cost per hour?» (`my_numbers`) | Las cifras coinciden con `spend_events` y `sessions`; no hay división por cero con un juego caro sin horas | Pantalla; copia de la base |
| `TLK-46` | 2 | M | 40·P1 | **(gasta)** «Which achievements am I missing in <un juego con logros>?» (`achievements`) | Lista bloqueados; los ocultos sin nombre. Sin Steam ni RA configurados, dice que no hay datos | Pantalla; `achievement_unlocks` |
| `TLK-47` | 2 | M | 40·P1 | **(gasta)** «What is coming up soon that I care about?» (`coming_up`) | Habla de Plan, radar y Upcoming sin salir a la red (sin conexión a IGDB durante el turno) | Pantalla; conexiones |
| `TLK-48` | 2 | M | 40·P1 | **(gasta)** «Tell me about the series <un juego mío> belongs to.» (`saga`) | Juegos de la saga; las cifras de los míos cuadran | Pantalla |
| `TLK-49` | 2 | M | 40·P1 | **(gasta)** «Find a short game similar to <un juego mío> that I don't have.» (`search_catalog`, `catalog_game`, `show_games`) | Tarjetas «Games it put in front of you», con «Not in Afterplay» y «Add to Plan» | Pantalla |
| `TLK-50` | 2 | M | 40·P1 sin claves de IGDB | **(gasta)** Igual que `TLK-49` con las claves de Twitch borradas. | El modelo recibe `UNAVAILABLE` y lo dice; no hay error de la app (`src/main/companion/tools/world.ts:44-45`) | Pantalla |
| `TLK-51` | 2 | M | 40·P1 | **(gasta)** «Remember that I hate horror games.» (`add_note`) | «New in the sky» bajo la respuesta; la nota aparece en el cielo con «From our talk on …» | Pantalla; `notebook_notes` |
| `TLK-52` | 2 | M | 40·P1 | **(gasta)** Tras `TLK-51`, en otra charla: «Actually I love horror now.» | «It rewrote a star» con «It used to say: "…"»; el cielo guarda una versión anterior | Pantalla; `notebook_notes.previousText` |
| `TLK-53` | 2 | M | 40·P1 | **(gasta)** «Will I finish <un juego que juego ahora>?» (`record_call`) | Sale un farolillo con «You'll like this one.», «Probably not for you.» o «Could go either way.», y queda en el agua | Pantalla; `notebook_calls` |
| `TLK-54` | 2 | M | 40·P1 | Tras `TLK-53`, juego 3 sesiones a ese juego y lo marco como acabado. Abro Talk. | El pronóstico se resuelve **sin llamada al modelo** (`callChecks.ts:84-144`) y se ve en el cielo | Pantalla; caché DNS sin Anthropic |

#### §22.3.5 Manos y «Undo»

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-55` | 1 | M | 40·P1 | **(gasta)** «Add <un juego del catálogo que no tengo> to my Plan.» | «Added X to your Plan» con «Undo»; el juego aparece en el Plan con portada | Pantalla; `plan_entries`, `games` |
| `TLK-56` | 1 | M | 40·P1 | Tras `TLK-55`, pulso «Undo». | Queda tachado con «Undone»; el juego desaparece del Plan y de la base (`hands.ts:387-389`) | Pantalla; copia de la base |
| `TLK-57` | 1 | M | 40·P1 | Tras otro alta como en `TLK-55`, le añado una nota en su ficha y vuelvo a la charla. | «Undo» se apaga con «It has notes since.» | Pantalla |
| `TLK-58` | 2 | M | 40·P1 | Variante de `TLK-57`: le pongo un gasto. | «It has spending since.» | Pantalla |
| `TLK-59` | 2 | M | 40·P1 | Variante: lo paso a la biblioteca. | «It has moved to your library since.» | Pantalla |
| `TLK-60` | 2 | M | 40·P1 | **(gasta)** «Add <un juego que ya está en mi Plan> to my Plan.» | No duplica: no hay segunda fila, y el modelo dice que ya está | `plan_entries` |
| `TLK-61` | 1 | M | 40·P1 | **(gasta)** «Pin <un juego del Plan> to Up next.» y después «Undo». | «Pinned X to Up next»; tras «Undo», Up next vuelve a ser el de antes | Pantalla; Plan |
| `TLK-62` | 2 | M | 40·P1 | **(gasta)** Talk fija un juego. Después reordeno Up next a mano y quito otro. Vuelvo a la charla y pulso «Undo» del pin. | SOSPECHA (S-TALK-9): restaura el Up next entero de antes y deshace mis cambios a mano sin avisar (`hands.ts:348-351`). Lo correcto es quitar solo ese pin, o avisar | Plan |
| `TLK-63` | 2 | M | 40·P1 | **(gasta)** «Put my Up next in this order: …» con tres juegos fijados. | «Put Up next in this order: …»; el orden del Plan coincide | Plan |
| `TLK-64` | 2 | M | 40·P1 | **(gasta)** «Add to my notes on <Lantern Hollow> that the third boss was unfair.» y luego «Undo». | «Added to your notes on X» con el párrafo y la marca «Talk, <fecha>». Tras «Undo», el párrafo desaparece de la ficha | Ficha del juego; `games` |
| `TLK-65` | 2 | M | 40·P1 | Tras el alta de nota de `TLK-64` (sin deshacer), edito a mano ese párrafo en la ficha. Pulso «Undo». | «Undo» apagado con «The note has been changed since.» | Pantalla |
| `TLK-66` | 2 | M | 40·P1 | **(gasta)** «Add these 12 games to my Plan: …» con 12 títulos. | Se hacen 10 como mucho; el modelo dice cuáles faltan (`registry.ts:33`) | Pantalla; `plan_entries` |
| `TLK-67` | 1 | M | 40·P1 | **(gasta)** Pido un alta en el Plan y pulso «Stop» en cuanto aparece «Added …» en la actividad, antes de que acabe la respuesta. | SOSPECHA (S-TALK-1): el juego queda en el Plan, pero la respuesta guardada no tiene «What it did in Afterplay» ni «Undo» (`service.ts:313`). Lo correcto es conservar la tarjeta con su «Undo» | Pantalla; `plan_entries`; `local_talk_messages.toolsUsed` |
| `TLK-68` | 2 | M | 40·P1 | **(gasta)** En dos charlas a la vez, las dos con un alta del mismo juego. | Una sola fila en el Plan. CICATRIZ: dos `add_to_plan` simultáneos duplicaban (`registry.ts:82`) | `plan_entries` |
| `TLK-69` | 2 | M | 40·P1 | Tras un «Undo», reinicio la app y abro la charla. | Sigue tachado con «Undone»; el estado se guarda en el mensaje (`service.ts:148-169`) | Pantalla |

#### §22.3.6 Propuestas que cambian el historial

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-70` | 1 | M | 40·P1 | **(gasta)** «I finished <un juego que juego> yesterday.» | Sale «Mark <juego> as <estado>?» con «Mark as …» y «Not now». **No** cambia nada hasta pulsar | Pantalla; `state_events` sin fila nueva |
| `TLK-71` | 1 | M | 40·P1 | Tras `TLK-70`, «Mark as …». | «Marked X as Y» con «Undo»; el estado cambia en la ficha, en Games y en Home | Pantalla; `state_events` |
| `TLK-72` | 1 | M | 40·P1 | Tras `TLK-71`, «Undo». | El estado vuelve al anterior; los eventos creados desaparecen | `state_events` |
| `TLK-73` | 2 | M | 40·P1 | **(gasta)** Otra propuesta; pulso «Not now». | «Left X as it was»; nada cambia | Pantalla; base |
| `TLK-74` | 2 | M | 40·P1 | **(gasta)** Otra propuesta. Pulso «Mark as …» dos veces muy seguidas (doble clic). Repito con otra, apagando Talk en Ajustes justo después de pulsar. | SOSPECHA (S-TALK-10): el estado podría aplicarse dos veces (dos eventos). Lo correcto es un solo cambio y «That proposal is already settled.» | `state_events` |
| `TLK-75` | 2 | M | 40·P1 | **(gasta)** Pido marcar como acabado un juego **del Plan**. | No hay propuesta para juegos del Plan (`hands.ts:278-324`) | Pantalla |

#### §22.3.7 La web

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-76` | 2 | M | 40·P1 | **(gasta)** «What do reviewers say about <un juego recién salido>?» | Frases «Searching …» y «Reading …»; chip «N page(s) read, listed on the sand»; en la arena, «Pages it read» con como mucho 5 fuentes por búsqueda | Pantalla |
| `TLK-77` | 2 | M | 40·P1 | En «Pages it read», pulso una página. | Se abre en el navegador del sistema; solo http y https | Pantalla |
| `TLK-78` | 2 | M | 40·P1 | **(gasta)** Pregunta que obligue a varias búsquedas («Compare the five most recent games in <una saga>, with release dates.»). | No hay tope de búsquedas (decisión del dueño, `apiEngine.ts:106`); acaba en 40 pasos como mucho. Se apunta cuántas búsquedas hizo y el coste | Pantalla; consola (el dueño) |
| `TLK-79` | 3 | M | 40·P1 | **(gasta)** Con la web en marcha, bloqueo un dominio que vaya a leer. | La línea del registro dice « (failed)» y la respuesta sigue, sin error de la app | Pantalla |

#### §22.3.8 Juegos de fuera, ficha corta y portadas

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-80` | 2 | M | 40·P1 | Tras `TLK-49`, pulso la portada de un juego de fuera. | Ficha corta con «Looking it up in the catalogue…» y luego «Released», «Made by», «How long people take», «Scores», «Platforms», «Series», «Similar, says the catalogue» y el pie «From IGDB and HowLongToBeat.» | Pantalla |
| `TLK-81` | 2 | M | 40·P1 + sin red | Igual, sin red. | «The catalogue isn't available on this PC right now (no catalogue keys, or no connection).» | Pantalla |
| `TLK-82` | 1 | M | 40·P1 | En la ficha corta, «Add to Plan». | Se abre «Add game» en modo Plan con el juego ya elegido; al crearlo, sigo en la charla y la tarjeta pasa a «On your Plan» | Pantalla; `plan_entries` |
| `TLK-83` | 2 | M | 40·P1 | Tras reiniciar, abro la charla de `TLK-82`. | El juego sale como fila «On your Plan», no como «Not in Afterplay» | Pantalla |
| `TLK-84` | 3 | M | 40·P1 | En la tarjeta de un juego de fuera con portada, desconecto la red y vuelvo a la charla. | La portada sale de la caché de imágenes o deja su hueco sin romper la tarjeta | Pantalla |

#### §22.3.9 Imágenes

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-85` | 1 | M | 40·P1 | **(gasta)** Copio al portapapeles una captura PNG de 1920×1080 y la pego con Ctrl+V en la caja. Envío «What game is this?». | Sale la miniatura; al enviar, la burbuja enseña «Pictures you sent» y la respuesta habla de la imagen. Hay un fichero nuevo en `talk-images` | Pantalla; carpeta de datos |
| `TLK-86` | 2 | M | 40·P1 | Arrastro un JPEG desde el Explorador y lo suelto sobre la columna de la charla. | Capa «Drop it to show it to Talk»; se adjunta | Pantalla |
| `TLK-87` | 1 | M | 40·P1 | Arrastro una imagen y la suelto **fuera** de la columna: sobre «Other nights», el panorama y la arena. | SOSPECHA: la ventana podría navegar al fichero y Afterplay desaparecer. Lo correcto es que no pase nada o que se adjunte | Pantalla |
| `TLK-88` | 2 | M | 40·P1 | Botón «Attach a picture», elijo tres ficheros a la vez (PNG, WebP y GIF animado). | Tres miniaturas; nota «GIFs go as a still picture: Claude only sees the first frame.» | Pantalla |
| `TLK-89` | 2 | M | 40·P1 | Adjunto un `.txt` renombrado a `.png`. | «Only pictures can be shown to Talk (PNG, JPEG, WebP or GIF).» | Pantalla |
| `TLK-90` | 2 | M | 40·P1 | Adjunto un BMP, un HEIC y un SVG. | Los tres rechazados con el mismo texto; el selector solo ofrece PNG, JPEG, WebP y GIF | Pantalla |
| `TLK-91` | 2 | M | 40·P1 | Adjunto un PNG de 20000×20000 px con ruido. | Se reduce a 2576 px como mucho; pasa a JPEG si pesa demasiado, o sale «That picture is too large to send, even made smaller.». La app no se cuelga; apunto la memoria del proceso | Pantalla; procesos |
| `TLK-92` | 2 | M | 40·P1 | Adjunto un PNG truncado a la mitad. | Rechazado con «Only pictures…» o «That picture could not be prepared.»; nunca se envía | Pantalla |
| `TLK-93` | 2 | M | 40·P1 | **(gasta)** Envío solo una imagen, sin texto. | Se envía; el título de la charla es «A picture». SOSPECHA: mientras llega, la cabecera queda vacía y «Your steps» sale vacío | Pantalla |
| `TLK-94` | 2 | M | 40·P1 | Copio de un documento algo con texto e imagen a la vez y lo pego. | SOSPECHA: se adjunta la imagen y **se pierde el texto**. Lo correcto es pegar las dos cosas | Pantalla |
| `TLK-95` | 2 | M | 40·P1 | **(gasta)** Tras `TLK-85`, con la app cerrada, borro ese fichero de `talk-images`. Abro la charla y envío otra pregunta. | La miniatura vieja no rompe la charla; el modelo recibe «(A picture the player sent here is no longer on this PC.)» y el turno sale | Pantalla |
| `TLK-96` | 3 | A | 40·P1 | Adjunto una imagen y no la envío. Cierro la app. Adelanto el reloj 25 h, sin red. Abro Talk. | La imagen pendiente se borra de `talk-images` al primer uso de Talk (`talkImages.ts:174-199`) | Carpeta de datos |
| `TLK-97` | 2 | M | 40·P1 | Borro una charla que tiene imágenes. | Sus ficheros desaparecen de `talk-images` | Carpeta de datos |
| `TLK-98` | 2 | M | 40·P1 | **(gasta)** En una charla con 5 imágenes grandes ya enviadas, envío 3 preguntas cortas. | Cada turno vuelve a mandar las 5 (`apiEngine.ts:274-284`). Se apunta el coste por turno frente a una charla sin imágenes. SOSPECHA (S-TALK-11): con muchas imágenes, la petición crece hasta «This talk has grown too long to continue.» | Consola (el dueño); pantalla |

#### §22.3.10 Historial, lista y búsqueda

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-99` | 2 | Z | 40·P1 | Con 55 charlas en `local_talk_conversations` (cada una con un mensaje y un error sin clave, sin gasto), abro «Other nights». | SOSPECHA: solo salen 50 (`service.ts:341`); las 5 más viejas solo se encuentran buscando. Lo correcto es poder llegar a todas | Pantalla |
| `TLK-100` | 2 | M | 40·P1 | «Search your talks» con una palabra de un mensaje mío, con y sin tilde. | Encuentra la charla con «You: …»; Enter la abre centrada en el mensaje | Pantalla |
| `TLK-101` | 2 | M | 40·P1 | Renombro una charla a 70 caracteres y luego a vacío. | Se queda en 60 caracteres; vacío no cambia nada. SOSPECHA: no avisa | Pantalla; `title` |
| `TLK-102` | 1 | M | 40·P1 | **(gasta)** Borro una charla mientras contesta. | Pregunta «Delete this talk? What it learned stays in the sky.»; con «Delete» se corta el turno y no queda ninguna fila suya. CICATRIZ: quedaban filas huérfanas (`service.ts:294-296,389-392`) | `local_talk_messages` sin filas de esa charla |
| `TLK-103` | 2 | M | 40·P1 | Tras `TLK-102`, miro el cielo. | Las notas que escribió en esa charla siguen | Pantalla; `notebook_notes` |
| `TLK-104` | 2 | M | 40·P1 | **(gasta)** Cambio a otra charla mientras la primera contesta. | La primera sigue en segundo plano; su fila late y, al acabar, queda marcada hasta abrirla | Pantalla |
| `TLK-105` | 2 | M | 40·P1 | **(gasta)** Salgo de Talk a Games a mitad de respuesta y vuelvo a los 5 s. | SOSPECHA: el texto vivo empieza a mitad, y la caja enseña «Send» en vez de «Stop»; mandar da «Wait for the answer before saying more.». Lo correcto es recuperar el turno vivo | Pantalla |

#### §22.3.11 Stop, cierre a mitad y concurrencia

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-106` | 1 | M | 40·P1 | **(gasta)** Con texto ya escrito a medias, pulso «Stop». | «Stopping…» y luego la marca «Stopped»; lo escrito se queda | Pantalla; `endedAs` = `stopped` |
| `TLK-107` | 2 | M | 40·P1 | **(gasta)** «Stop» antes de que salga texto. | No se guarda respuesta; la pregunta queda (ver `TLK-26`) | `local_talk_messages` |
| `TLK-108` | 2 | M | 40·P1 | **(gasta)** En una charla nueva, «Stop» nada más pulsar Enter, antes de que la URL cambie a `/talk/<id>`. | El turno se cancela en cuanto hay id (`stopOnStart`); no sigue gastando | Pantalla; conexiones |
| `TLK-109` | 1 | A | 40·P1 | **(gasta)** Con una respuesta en marcha, el ayudante mata Afterplay. Vuelvo a abrir y miro la charla. | La pregunta está; la respuesta no (o a medias). No queda ningún proceso de Afterplay ni ningún hijo | `local_talk_messages`; procesos |
| `TLK-110` | 1 | M | 40·P1 | **(gasta)** Con una respuesta en marcha, «Quit» desde la bandeja. | SOSPECHA (S-TALK-14): el cierre no espera a Talk (`src/main/lifecycle/quit.ts:68-70`). Lo correcto es que el parcial quede guardado como «Stopped». Se apunta qué queda | `local_talk_messages` |
| `TLK-111` | 2 | M | 40·P1 | **(gasta)** Tras `TLK-109`, envío una pregunta nueva en esa charla. | SOSPECHA (S-TALK-4): van dos preguntas seguidas sin respuesta en medio y el modelo puede contestar la vieja. Lo correcto es contestar solo la nueva | Pantalla |

#### §22.3.12 Motor local, Claude Code (pendiente de PA-06)

Todos estos casos están **pendientes de PA-06**: hace falta Claude Code instalado en la máquina y la sesión iniciada por el dueño. Las versiones antiguas se instalan desde el paquete npm con versión fija.

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-112` | 1 | M | 40·P1 | Pendiente de PA-06. Sin Claude Code instalado, Settings › Talk. | «Claude Code was not found on this PC.»; enviar da «Claude Code isn't installed on this PC.» con «Open Talk settings» | Pantalla |
| `TLK-113` | 1 | M | 40·P1 | Pendiente de PA-06. **(gasta suscripción)** Instalado y con sesión, «Check again» y un turno «What should I play next?». | «Claude Code X found, signed in.»; frase «Starting Claude Code on this PC…»; responde con juegos míos | Pantalla |
| `TLK-114` | 1 | A | 40·P1 | Pendiente de PA-06. Durante el turno de `TLK-113`, miro los procesos y `%TEMP%`. | Un `claude.exe` hijo, un proceso Afterplay en modo Node (el puente) y la carpeta `afterplay-talk-*` con `mcp.json`. Al acabar, la carpeta desaparece y no queda `claude.exe` | Procesos; disco |
| `TLK-115` | 1 | M | 40·P1 | Pendiente de PA-06. Dejo solo el `claude.cmd` de npm, sin el `.exe` nativo. | «This PC's Claude Code can't be started from Afterplay.» | Pantalla |
| `TLK-116` | 2 | M | 40·P1 | Pendiente de PA-06. Instalo una versión anterior a 2.1.248. «Check again». | «…is too old (Afterplay needs 2.1.248 or later)…»; enviar da «Claude Code on this PC is too old. Run `claude update` in a terminal.» | Pantalla |
| `TLK-117` | 2 | M | 40·P1 | Pendiente de PA-06. Una versión entre 2.1.248 y 2.1.322; intento adjuntar una imagen. | No se adjunta y sale «This Claude Code version can't take pictures. … run `claude update` …» | Pantalla |
| `TLK-118` | 1 | M | 40·P1 | Pendiente de PA-06. El dueño cierra sesión (`claude auth logout`). «Check again» y envío. | «…found, but signed out…»; «Claude Code on this PC is signed out. Run `claude` in a terminal and sign in.» | Pantalla |
| `TLK-119` | 2 | M | 40·P1 | Pendiente de PA-06. Elijo un modelo que la suscripción no incluya. | «Claude Code couldn't use the model chosen in Talk settings. …» con «Open Talk settings» | Pantalla |
| `TLK-120` | 2 | M | 40·P1 | Pendiente de PA-06. Renombro `claude.exe` y envío **en los 60 s siguientes** sin «Check again». | SOSPECHA (S-TALK-15): dice «could not be started» en vez de «isn't installed». Lo correcto es el texto de no instalado | Pantalla |
| `TLK-121` | 1 | M | 40·P1 | Pendiente de PA-06. Pulso «Stop» justo al enviar, cuando el conector aún no está arrancado (primer turno local tras abrir la app). | SOSPECHA (S-TALK-2): el `claude.exe` podría seguir hasta el final. Lo correcto es que muera en 3 s | Procesos; pantalla |
| `TLK-122` | 1 | A | 40·P1 | Pendiente de PA-06. Mato Afterplay a mitad de un turno local. | No debe quedar `claude.exe` huérfano. SOSPECHA: queda `%TEMP%\afterplay-talk-*\mcp.json` con el secreto del conector | Procesos; disco |
| `TLK-123` | 2 | M | 40·P1 | Pendiente de PA-06. Corto la red a mitad de un turno local y espero 5 min. | SOSPECHA (S-TALK-6): no hay error «network»; o espera sin fin o dice «The answer failed partway.». Lo correcto es «Couldn't reach Anthropic…» | Pantalla |
| `TLK-124` | 2 | M | 40·P1 | Pendiente de PA-06. **(gasta)** Charla empezada con la API, dos turnos; cambio al motor local y pregunto «What did I ask you first?». | El motor local recibe lo anterior como texto (preámbulo) y lo sabe | Pantalla |
| `TLK-125` | 2 | M | 40·P1 | Pendiente de PA-06. Con la app cerrada, borro las sesiones de Claude Code del perfil. Envío en una charla local ya empezada. | SOSPECHA (S-TALK-7): `--resume` falla siempre en esa charla («stopped without an answer»). Lo correcto es empezar una sesión nueva | Pantalla |
| `TLK-126` | 2 | M | 40·P1 | Pendiente de PA-06. Dos charlas locales a la vez; en las dos, pido 8 altas al Plan. | SOSPECHA (S-TALK-8): el freno de 10 se reinicia y se comparte entre las dos. Lo correcto es 10 por respuesta | `plan_entries` |
| `TLK-127` | 3 | M | 40·P1 | Pendiente de PA-06. Borro una charla local. | La charla desaparece de Afterplay. La transcripción de Claude Code sigue en el perfil (`service.ts:391-392`); se apunta como dato de privacidad | Disco |

#### §22.3.13 Ask your library

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-128` | 1 | M | 40·P1 | **(gasta)** Ctrl K, escribo «short games I haven't started» y Enter en la fila «Ask your library: "…"». | «Reading your request…» y luego «Filters from "…"» con chips; los juegos cumplen los filtros contra la base | Pantalla; copia de la base |
| `TLK-129` | 2 | M | 40·P1 | Repito la misma frase con otras mayúsculas y espacios. | Respuesta al instante, sin conexión nueva (caché de 64) | Pantalla; conexiones |
| `TLK-130` | 2 | M | 40·P1 | **(gasta)** Una frase y Tab en vez de Enter. | Igual que Enter | Pantalla |
| `TLK-131` | 2 | M | 40·P1 sin clave | Sin clave, escribo una frase. | No aparece la fila «Ask your library»; la búsqueda por título sigue | Pantalla |
| `TLK-132` | 2 | M | 40·P1 | Clave inventada; pregunto. | «Anthropic rejected the API key.» con «Open Integrations» | Pantalla |
| `TLK-133` | 2 | M | 40·P1 + sin red | Sin red, pregunto. | «Couldn’t reach Anthropic.» (o «That took too long.» a los 8 s); la búsqueda por título sigue | Pantalla; cronómetro |
| `TLK-134` | 3 | M | 40·P1 | **(gasta)** «what's the weather today». | Filtro vacío con «Not filtered: …» | Pantalla |
| `TLK-135` | 3 | Z | 40·P1 | Pego 400 caracteres en la paleta. | La frase se corta o se rechaza a 300 caracteres (`src/shared/askLibrary.ts:49`); no hay error raro | Pantalla |
| `TLK-136` | 3 | M | 40·P1 | **(gasta)** Saldo agotado en la clave de prueba (si el dueño lo provoca), pregunto. | SOSPECHA (S-ASK-1): dos llamadas y «The answer didn’t make sense as a filter.». Lo correcto es decir que la cuenta rechazó la petición | Pantalla; consola (el dueño) |

#### §22.3.14 Player DNA

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-137` | 2 | M | 30·P0 | Stats › You, con menos de 3 juegos jugados. | «Play a few more games first: your DNA needs at least three games with play time.»; sin botón de pago | Pantalla |
| `TLK-138` | 1 | M | 40·P1 | **(gasta)** «Read my player DNA». | «Reading your player DNA» y la ficha en menos de 60 s; las cifras de «Signature games» y los atributos cuadran con la base. Aparece `player-dna.json` | Pantalla; carpeta de datos |
| `TLK-139` | 2 | M | 40·P1 | **(gasta)** Doble clic rápido en «Regenerate». | Una sola llamada (`service.ts:48-51`) | Conexiones; consola (el dueño) |
| `TLK-140` | 2 | M | 40·P1 | Clave inventada y «Regenerate». | «Couldn't regenerate. Anthropic rejected the key. Check it in Integrations.»; la ficha anterior sigue | Pantalla |
| `TLK-141` | 2 | M | 40·P1 + sin red | Sin red, «Regenerate». | «…Couldn't reach Anthropic. Check your connection and try again.» | Pantalla |
| `TLK-142` | 3 | A | 40·P1 | Con la app cerrada, corrompo `player-dna.json`. Abro Stats › You. | Vuelve a «Read my player DNA», sin error | Pantalla |
| `TLK-143` | 2 | M | 40·P1 | Borro la clave con un perfil ya generado. | Se sigue viendo la ficha guardada, o el estado `no-key`; se apunta cuál, y que no se quede en blanco | Pantalla |

#### §22.3.15 Recaps y curiosidades con botón

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `TLK-144` | 2 | M | 50·P2 | Settings › Achievements & stories › «Rewrite with the new format». | Cada año con su «~$X» y «Everything: {N} stories, about $X», antes de pulsar nada. El coste es «Estimated from the size of a typical prompt…» | Pantalla |
| `TLK-145` | 1 | M | 50·P2 | **(gasta)** «Write {año}» del año más pequeño y, tras 2 historias, «Stop after this one». | Se termina la que está en curso y el resto queda pendiente; «{n} told · {m} waiting…» cuadra con `generated_memories` | Pantalla; base |
| `TLK-146` | 2 | M | 50·P2 | Tras `TLK-145`, miro la estimación. | Pasa a «Based on the real token counts of {n} stories written in this session.»; tras reiniciar vuelve a «Estimated…» | Pantalla |
| `TLK-147` | 2 | M | 40·P1 | **(gasta)** «Write it» en un mes del Journey sin historia. | La historia aparece; con la clave inventada, sale un error y el mes sigue pendiente | Stats › Journey |
| `TLK-148` | 2 | M | 40·P1 | **(gasta)** «Generate for {N} games» en «Game trivia» con 25 juegos pendientes. | «Generating {i} of {N} · {título}» de uno en uno; al acabar, «{g} of {t} games have trivia so far.» | Pantalla; `game_curiosities` |
| `TLK-149` | 2 | M | 40·P1 + Wikipedia caída | Bloqueo `*.wikipedia.org` y «Generate». | Los juegos con artículo fallan y quedan pendientes («Done — … failed…»); **no** se generan sin artículo (`wikipedia.ts:50-53`) | Pantalla; `game_curiosities` |
| `TLK-150` | 3 | M | 40·P1 | **(gasta)** Curiosidades de un juego solo de Steam (sin id de IGDB). | Se generan sin artículo, o una lista vacía; el juego queda marcado y no se vuelve a pagar | `game_curiosities.items` |

### §22.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| Recaps nuevos generados solos, contra la regla de §2.2 | `src/main/memories/detect.ts:5-35`, `src/main/bootstrap/backgroundJobs.ts:70,127` | `TLK-01`, `TLK-02`, `TLK-03`, `TLK-09` |
| Curiosidades generadas solas al añadir o promover | `src/main/ipc/games.ts:147,186` | `TLK-06`, `TLK-07` |
| S-TALK-1: Stop o fallo pierden el registro de lo hecho (sin «Undo») | `src/main/companion/service.ts:313,322` | `TLK-67` |
| S-TALK-2: Stop perdido en el motor local antes de arrancar el conector | `src/main/companion/engine/localEngine.ts:254,375` | `TLK-121` |
| S-TALK-3: un fallo del conector sale como fallo genérico | `src/main/companion/connector/manager.ts:27-30` | `TLK-114` (si falla el arranque, se apunta el texto) |
| S-TALK-4: pregunta guardada antes del motor (huérfana o duplicada) | `src/main/companion/service.ts:255` | `TLK-26`, `TLK-31`, `TLK-111` |
| S-TALK-5: un 400 (saldo) sale como «failed partway» | `src/main/companion/engine/apiEngine.ts:223` | `TLK-136` (variante en Ask); si el dueño lo provoca, repetir en Talk |
| S-TALK-6: sin timeout en la API ni en el CLI | `apiEngine.ts`, `localEngine.ts` | `TLK-30`, `TLK-123` |
| S-TALK-7: `--resume` sin recuperación | `localEngine.ts:291-293` | `TLK-125` |
| S-TALK-8: freno de acciones global en el motor local | `localEngine.ts:93,289` | `TLK-126` |
| S-TALK-9: el «Undo» de Up next pisa cambios posteriores | `src/main/companion/tools/hands.ts:348-351` | `TLK-62` |
| S-TALK-10: aceptar una propuesta no es atómico | `src/renderer/src/components/talk/TalkActions.tsx:274-286` | `TLK-74` |
| S-TALK-11: el tope de 600 imágenes no es realista; se reenvían todas | `apiEngine.ts:274-284`, `service.ts:459-478` | `TLK-98` |
| S-TALK-12: 19 de 20 herramientas estrictas | `src/main/companion/tools/types.ts:26-30` | `TLK-15` (un 400 en el primer turno lo delataría) |
| S-TALK-13: imagen validada solo por la cabecera | `src/main/companion/talkImages.ts:30-99` | `TLK-92` |
| S-TALK-14: el cierre no espera a Talk | `src/main/lifecycle/quit.ts:68-70` | `TLK-110` |
| S-TALK-15: la caché de 60 s da un error engañoso | `src/main/companion/talkApp.ts:28` | `TLK-120` |
| S-TALK-16: coste ni guardado ni mostrado | `service.ts:310` | Análisis §22.1 y `TLK-15` |
| `max_tokens` presentado como «talk too long» | `apiEngine.ts:433-439` | `TLK-33` |
| S-ASK-1: un 400 por saldo gasta dos llamadas y dice «invalid» | `src/main/askLibrary/interpret.ts:95-98,179-197` | `TLK-136` |
| Inventario B: soltar un fichero fuera de la columna | `src/renderer/src/screens/Talk.tsx:1487-1508` | `TLK-87` |
| Inventario B: el error se cuela entre charlas | `Talk.tsx:447-467` | `TLK-32` |
| Inventario B: volver a Talk a mitad de respuesta | `useLiveTurns.ts:66-80` | `TLK-105` |
| Inventario B: pegar imagen y texto pierde el texto | `components/talk/Composer.tsx:111-119` | `TLK-94` |
| Inventario B: solo 50 charlas en la lista | `service.ts:341` | `TLK-99` |
| Inventario B: la línea del motor mezcla modelo y motor | `Talk.tsx:1149-1166` | `TLK-17` |
| Inventario B: un mensaje solo con imagen deja la cabecera vacía | `Talk.tsx:1012` | `TLK-93` |
| Renombrar a vacío no avisa | `hooks/talk.ts:169-184` | `TLK-101` |
| La tarjeta de Anthropic dice «Game trivia · optional» y la clave paga mucho más (S-CRED-2) | `src/renderer/src/components/layout/CredentialsSection.tsx:139` | `TLK-15` (se apunta como roce al teclear la clave) |
