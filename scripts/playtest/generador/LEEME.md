# Generador de personas (P2 y P3)

Escribe una base `Afterplay2.db` de la 2.0 lista para que la app instalada arranque sobre ella, para las personas de `docs/prueba-a-fondo/README.md` §6:

- **P2 · Veterana**: seis años de historia.
- **P3 · Límites**: la tabla de §6.4, fila a fila.

Después la abre en solo lectura y comprueba los 18 invariantes de §6.6.5, las cifras de la app y, en P3, las del oráculo.

## Cómo se escribe

- **Por la puerta de la app, nunca con SQL a mano:**
  - Migraciones reales de `drizzle-v2/`.
  - `openLocalDatabase`, `ensureThisDevice`, los `seed*` de `src/main/db/v2/queries/common/__tests__/fixtures.ts` (los mismos que usa `e2e/sandbox.ts`) y `asOtherDevice` para los otros equipos.
  - Las consultas reales `promotePlannedGame`, `moveToPlan`, `deleteGame`, `deleteIteration` y `setPlanPinned`.
  - Al final, `VACUUM INTO` a un solo fichero.
- **Determinista.** Con la misma semilla, el mismo «hoy» y el mismo equipo salen las mismas filas, ids y relojes. El fichero sale idéntico byte a byte salvo `__drizzle_migrations.applied_at`, que lo pone Drizzle con la hora real. Para conseguirlo, mientras escribe se sustituye el azar del sistema por uno sembrado.
- **Fechas.** Todo sale de «hoy», que por defecto es el día en que se ejecuta. Las fechas se escriben en hora de Madrid. Los relojes de sync no pasan de hoy a las 00:00.
- **Sin red y sin servicios.**
  - Títulos inventados, sin `igdbId`.
  - Los juegos con logros llevan un appid inventado (≥ 4 000 000 000, fuera de lo que usa Steam).
  - Las comprobaciones externas van como ya respondidas (P2).
- **Nunca toca `%APPDATA%`:** se niega a escribir dentro.
- **Nada de IA inventada.** No hay recaps, historias, curiosidades, ADN ni notas del cuaderno. Las tablas `generated_memories`, `game_curiosities`, `notebook_*` y `radar_games` van vacías.

## Comandos

Desde la raíz del repositorio, en el mismo commit que la compilación instalada (el manifiesto lo apunta):

```
npx tsx scripts/playtest/generador/generar.ts p2
npx tsx scripts/playtest/generador/generar.ts p2 --sin-recientes
npx tsx scripts/playtest/generador/generar.ts p3 --hoy 2026-12-10
npx tsx scripts/playtest/generador/generar.ts p3 --volumen --hoy 2026-12-10
npx tsx scripts/playtest/generador/generar.ts p2 --equipo-de D:\AfterplayPlaytest\personas\maquina.json
npx tsx scripts/playtest/generador/comprobar.ts D:\AfterplayPlaytest\personas\<carpeta>\Afterplay2.db
npx tsx --test scripts/playtest/generador/generador.test.ts
```

| Opción                     | Qué hace                                                                                                                                                                         |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `--semilla <texto>`        | Por defecto `20261130` (P2) y `20261210` (P3).                                                                                                                                   |
| `--hoy <AAAA-MM-DD>`       | Por defecto, hoy.                                                                                                                                                                |
| `--salida <carpeta>`       | Por defecto `D:\AfterplayPlaytest\personas\<persona>-<semilla>-<hoy>\`.                                                                                                          |
| `--equipo <machineId>`     | El id de la máquina de destino. La base la presenta como «este PC». Ver «La identidad».                                                                                          |
| `--equipo-de <fichero>`    | Lo mismo, leído de una COPIA de su `machine-saves.json`.                                                                                                                         |
| `--nombre-equipo <nombre>` | Cómo se llama «este PC». Por defecto `ESTE-PC`, o el de la copia.                                                                                                                |
| `--sin-recientes`          | P2: corta la actividad antes de la ventana de recaps automáticos: antes del mes que contiene «hoy − 92 días» (y, de enero a principios de abril, antes del 1 de enero anterior). |
| `--volumen`                | P3: añade el anexo de volumen (P3V).                                                                                                                                             |
| `--sin-oraculo`            | No ejecuta `p3oracle.py`, que necesita `python`.                                                                                                                                 |

Junto a la base quedan:

- `manifiesto.json`: commit, semilla, ids de los equipos, recuentos por tabla, invariantes, cifras y recaps.
- `machine-saves.json`: solo si no se dio el equipo.

Se tarda unos 2–3 s en total. La salida termina con la tabla de invariantes y las cifras.

## Qué lleva cada persona

### P2 · Veterana (`p2`)

Seis años: el actual y los cinco anteriores. Más un día suelto siete años atrás y horas a mano fechadas hasta 2015.

- **420 juegos en la biblioteca y 60 en el Plan.**
  - Unas 5 300 sesiones y unas 8 100 h medidas.
  - Mediana de unos 70 min, de 2 min a 9 h.
- **Costumbre.**
  - Entre semana, por la tarde; el fin de semana, desde la mañana.
  - Noches que cruzan la medianoche.
  - 1–2 pausas al año de 3–8 semanas y 2 atracones al año.
  - Pocos juegos con muchas horas, muchos con pocas y unos 85 sin sesiones.
- **Estados** (los de la semilla por defecto): Beaten ~156, Dropped ~70, On Hold ~38, Playing ~70, Resting ~18 y Unplayed ~68.
  - 15 juegos rejugados con 2–3 playthroughs.
  - Endless en Playing, Resting y Dropped.
- **Horas a mano.**
  - 20 juegos con fechas de precisión día, mes y año. `Slate Chronicle` se acabó en 2015, con precisión de año; `Beaten Without Start` tiene un Beaten sin started.
  - 20 sin ninguna fecha; `Undated Fifty-Nine` lleva 59 min.
- **Gasto.** Compras en el ~60 % de los juegos, en todos los años, unos 30 gastos dentro del juego y 3 en USD. 10 juegos del Plan con compra.
- **Tres equipos.**
  - Este PC.
  - `OTRO-PC`: ~6 % de las sesiones durante dos años. `Elsewhere Only` está instalado solo allí.
  - `BOLSILLO`, la portátil: el último año y medio. Con `Pocket Drift` hay 18 sesiones que se solapan con las de este PC.
- **Emulados.**
  - Dos emuladores, `EmuFalso A` y `EmuFalso B`, con ruta en este PC.
  - Unos 28 juegos emulados con sus sesiones asignadas.
  - 9 sesiones sin asignar antiguas y 2 de esta semana, pendientes.
- **Bordes de reloj**, en `Vesper Ferry` y en el año pasado completo:
  - madrugada;
  - cruce de medianoche;
  - 04:00–09:00, que cruza las 06:00;
  - lunes a las 02:00 (es del domingo);
  - fin de mes;
  - fin de año;
  - salto de primavera (1 h real);
  - cambio de otoño (3 h reales);
  - una sesión de 9 h.
- **Lo reciente** (no se escribe con `--sin-recientes`):
  - `Evergreen Orbit`: endless en Resting y jugado **hoy** de 06:20 a 07:00.
  - `Last Light Before Midnight`: acabado **ayer a las 23:59**.
  - `Frost Relay (N)`: en Playing con la última sesión hace exactamente 2, 3, 4, 8, 59, 60, 61, 89 y 90 días, de 06:30 a 07:30.
- **Plan.**
  - Fechas de salida: hace 2400 días con precisión de año, −400, −59, −10, hoy, +1, +6, +20, +34, +59, +60, +61, +90 y +91 días, el próximo último domingo de marzo (cambio de hora), +150 días con precisión de mes y +400 con precisión de año. El resto, sin fecha.
  - 8 en Up next; dos de ellos con la misma marca (PLN-63), y uno ya salido sin HLTB.
  - 15 llevan más de dos años esperando.
  - Hay uno endless y uno con título de 300 caracteres.
- **Logros** inventados (`Hito N`, sin iconos), con desbloqueos a lo largo de los años, en seis juegos:
  - el más jugado: 60 logros, 41 conseguidos;
  - `Perfect Pewter`: 50 de 50;
  - uno con 14 logros: dos ocultos con descripción y dos con el mismo nombre (`Twin Medal`);
  - `Twin Cartridge`: emulado, acabado dos veces, 20 de 20;
  - dos más con 11 de 25.
- **Notas.**
  - Unas 330 sesiones con nota. Un juego tiene notas en 5 sesiones seguidas, otra de 200 caracteres con emoji y japonés y otra de 1200.
  - Notas en cambios de estado y en juegos (algunas de 1500 caracteres).
  - Notas en el Plan.
- **Títulos.**
  - Combinador propio.
  - ~20 en otras escrituras: acentos, ß, æ, japonés, cirílico, árabe, griego y emoji.
  - Dos de 300 caracteres.
  - Dos iguales (`Twin Willow`).
- **Más juegos con un papel.**
  - `Lantern Hollow`: el `.exe` del banco vinculado en este PC (`C:\Juegos\Lantern Hollow\LanternHollow.exe`).
  - `Old Cobalt Vigil`: el único día de juego de hace siete años; el año siguiente queda sin sesiones.
- **Mando.** ~400 sesiones del último año con tiempo de mando medido.

### P3 · Límites (`p3`)

Las tablas A y B de README §6.4, exactas. Es lo que calcula `scripts/playtest/p3-oracle/p3oracle.py`.

- 35 juegos: 29 en la biblioteca, 6 en el Plan y 1 borrado.
- 928 sesiones.
- `OTRO-PC` como D2.
- Todas las fechas de la tabla son fijas. Solo la sesión abierta de G29 va a «hoy a las 10:00».

Para comparar con la tabla C, genera con `--hoy 2026-12-10` y pon la máquina en esa fecha a las 12:00 (README §6.4).

### P3V · Límites con volumen (`p3 --volumen`)

P3, más 300 juegos `V001…V300`:

- Títulos en ocho escrituras; 40 en el tope de 300 caracteres.
- Unas 3 800 sesiones más, del 2023 a anteayer, sin solaparse entre sí.
- Notas de sesión de 80 y 200 caracteres y notas de juego de 1200.

Las cifras por juego de la tabla C siguen valiendo. Las agregadas, no: las da la comprobación.

## Cifras esperadas

La salida de `generar.ts` (y `manifiesto.json` → `cifras`) trae la cabecera de Overview por periodo según la propia app:

- `yearTotals`, `measuredHoursIn` y `finishedGamesIn` de `src/shared/domain/statsTotals.ts`;
- `getGames`, `getSessionStats`, `getAllSpendEvents` y `getAllStateEvents`;
- el resumen de Sessions (`getSessionsSummary`): rachas, duración, estados, dispositivos y pendientes.

Se calcula a «hoy a las 12:00». **Al cambiar «hoy», cambian las de P2:** usa las de tu manifiesto.

**Semilla por defecto, hoy 2026-12-02:**

| Persona              | Horas totales | Medidas    | Juegos | Acabados | Gasto      | Sesiones | Racha más larga / actual |
| -------------------- | ------------- | ---------- | ------ | -------- | ---------- | -------- | ------------------------ |
| P2                   | 9,715h 24m    | 8,114h 1m  | 420    | 159      | €9,982.14  | 5279     | 31 / 22                  |
| P2 `--sin-recientes` | 9,174h 49m    | 7,753h 32m | 420    | 139      | €10,536.01 | 5015     | 34 / 0                   |

**P3 con `--hoy 2026-12-10`:**

| Periodo  | Horas      | Medidas    | Juegos | Acabados | Gasto         |
| -------- | ---------- | ---------- | ------ | -------- | ------------- |
| All time | 2,604h 32m | 2,079h 32m | 29     | 7        | €1,000,264.99 |
| 2024     | 1,008h 20m | 823h 20m   | 6      | 3        | €55.00        |
| 2025     | 876h 9m    | 864h 9m    | 10     | 3        | €269.98       |
| 2026     | 392h 3m    | 392h 3m    | 12     | 1        | €999,940.01   |

Más cifras de P3:

- Sessions: 928 sesiones, racha 900 / 1, ritmo de 90 días 14 400 s.
- Estados: Unplayed 3, Playing 16, Beaten 7, On Hold 1, Dropped 1 y Resting 1.

### Dónde la app ya no da la tabla C del README

Lo explica la propia comprobación. **No son fallos del generador:** las reglas cambiaron después de escribir la tabla.

- **Horas a mano negativas.** All time es 2,604h 32m y no 2,594h 32m; 2026 es 392h 3m y no 382h 3m, y G21 tiene 0h. Desde V14-2, unas horas a mano negativas cuentan como 0 (`countedManualHours`). Por eso el hallazgo candidato de C.6 «Horas de 2026» ya no se reproduce.
- **«Games finished» de All time** es 7 y no 8. Cuenta juegos, no finales (STA-H6), y G06 se acabó dos veces.
- **«Games played» de 2025** es 10 y no 9. Un juego cuenta si tiene cualquier sesión del año (V13-6), también la de 0 s de G02.
- **«When do you play?»** de All time y de 2026: las sesiones de G08 y G09 empiezan a las 01:30 de un domingo y la app las pone en su día de juego, el sábado (06:00–06:00, `src/shared/playDay.ts`). El pico de 2026 pasa de domingo a **sábado**.
- **Solape no previsto.** En las filas del propio README, la sesión de 40 h de G04 se solapa con la de G01 del 2025-11-15, además del solape previsto de G11 con G12.

## Cómo cargarla en una máquina de pruebas

**Nunca en el PC del dueño.** Siempre con Afterplay **cerrada**: «Quit» en la bandeja y ningún `Afterplay.exe` vivo.

1. **La identidad de la máquina (recomendado).** Trae su `machine-saves.json` al anfitrión. Desde PowerShell, en la raíz del repo:

   ```
   . .\scripts\playtest\vm\Playtest.ps1
   Get-PlaytestFile -Remote 'C:\Users\jugador\AppData\Roaming\Afterplay\machine-saves.json' -Local 'D:\AfterplayPlaytest\personas\maquina.json'
   ```

   Después genera con `--equipo-de D:\AfterplayPlaytest\personas\maquina.json`. Así la base presenta la máquina como «este PC» y no hay que tocar su identidad. Si te saltas este paso, la persona trae su propio `machine-saves.json` (ver abajo).

2. **Lleva la carpeta de la persona a la máquina**, por ejemplo a `C:\Playtest\personas\<carpeta>\`:
   - `Send-PlaytestFile` con `Afterplay2.db` y, si lo hay, `machine-saves.json`;
   - y también `cargar-persona.ps1`.

3. **Cierra Afterplay** desde la bandeja de la máquina.

4. **Carga la persona.** Dentro de la máquina, sin elevar, como `jugador`:

   ```
   powershell -NoProfile -ExecutionPolicy Bypass -File C:\Playtest\personas\cargar-persona.ps1 -Persona C:\Playtest\personas\<carpeta>
   ```

   - Aparta a `C:\Playtest\apartado\<fecha>\` la biblioteca que hubiera (`Afterplay2.db` con su `-wal` y su `-shm`).
   - Aparta también lo que haría saltar la migración o borrar la base al arrancar: `Afterplay.db` de la 1.x, `cutover-progress.json` y `Afterplay2.db.importing`.
   - Copia la base de la persona.
   - Si la persona trae `machine-saves.json`, aparta también el de la máquina (y su `.bak`).
   - Las claves (`credentials.json`) y `config.json` no se tocan.

   Con el ayudante, desde el anfitrión (`Invoke-PlaytestScript` no pasa parámetros). Lleva el guion con `-Bom`, que Windows PowerShell lo necesita para leer los acentos:

   ```
   Send-PlaytestFile -Local scripts\playtest\generador\cargar-persona.ps1 -Remote C:\Playtest\personas\cargar-persona.ps1 -Bom
   Invoke-PlaytestHelper -Path '/ejecuta' -Method POST -Body @{ cmd = 'powershell'; args = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', 'C:\Playtest\personas\cargar-persona.ps1', '-Persona', 'C:\Playtest\personas\<carpeta>'); timeoutMs = 120000 }
   ```

5. **Pon el reloj** (sin red si se aleja de la hora real, README §4.7):
   - A partir de «hoy» a las 07:00 para P2: lo de hoy acaba a las 07:00.
   - El 2026-12-10 a las 12:00 para P3 y P3V, como pide la tabla C.

   Nunca antes de «hoy» a las 00:00.

6. **Arranca Afterplay.** La primera vez actualiza la fila de este PC (versión, carpeta de usuario) y publica su `installNonce`.

**Volver atrás:** cierra Afterplay y ejecuta `cargar-persona.ps1 -Volver`. Aparta la base de la persona y devuelve lo apartado, identidad incluida. También vale volver al punto de control de antes (README §4.6).

### La identidad: cómo decide la app qué equipo es «este PC»

- La app saca su id de `%APPDATA%\Afterplay\machine-saves.json` (`machineId`, `src/main/saves/machine.ts`).
  - Si falta, lo lee de la copia `machine-saves.json.bak`.
  - Si faltan los dos, lo **adopta de la base**: `local_sync_state.shortDeviceIdFor`, que es justo el id con el que se generó.
  - Si ninguno vale, se inventa uno.
- En la base, «este PC» es la fila de `devices` con ese id. Las sesiones, instalaciones y copias son de quien dice su `deviceId`.
- **Si la base no se generó para la máquina**, todo lo sembrado sale como «de otro PC» (DAT-98): sus sesiones no se pueden cerrar y las rutas no son de aquí. Por eso:
  - **Con `--equipo` / `--equipo-de`:** la base usa el id de la máquina y no se toca nada más. Es lo recomendable, sobre todo para casos de partidas en la nube, porque la identidad de la máquina sigue siendo la suya.
  - **Sin ellos:** la base trae un id sembrado y, al lado, un `machine-saves.json` con ese id; `cargar-persona.ps1` lo pone y aparta el de la máquina. El camino propio de la app (borrar `machine-saves.json` y su `.bak` para que adopte el de la base) también funciona, pero pierde lo que guardaba el fichero de la máquina. Sin él, la identidad de las copias en la nube pasa a ser otra.
- **Nadie tiene que editar ficheros a mano.**
- Los otros equipos (`OTRO-PC`, `BOLSILLO`, D2) tienen ids sembrados que no son de ninguna máquina.
- La base no está emparejada con ningún hub: `hubId` es null.

## Qué verá quien pruebe en los juegos sin catálogo

Los títulos son inventados y no tienen `igdbId`, así que:

- No hay carátula ni fondo: sale el sustituto de la app.
- No hay sinopsis, valoraciones ni etiquetas de Steam.
- Géneros, año de salida y tiempos de HowLongToBeat son los inventados de `game_metadata` (P2) o ninguno (P3, salvo la salida de P32).
- **Refresh** o **Sync now** sobre ellos no encuentran nada o fallan contra el appid inventado. Eso es lo esperado, no un hallazgo.
- Ninguna pasada automática les pregunta nada:
  - el relleno de appids exige `igdbId`;
  - los logros solo buscan catálogos que faltan;
  - las comprobaciones de P2 ya están respondidas.

## IA: qué se pagaría al abrirla con una clave de Claude

**Lo único automático son los recaps.** Al arrancar y una vez al día, la app encola sola un recap por cada mes o año cerrado con actividad, sin recap y cerrado hace 92 días o menos (`src/main/memories/detect.ts`). Cada recap es una llamada de pago. La comprobación imprime cuántos serían con la regla real (`listClosedPeriodsWithActivity`):

| Persona                   | Recaps automáticos al arrancar | Si alguien pulsa el backfill de Ajustes |
| ------------------------- | ------------------------------ | --------------------------------------- |
| P2 (hoy 2026-12-02)       | 3 (2026-09, 2026-10, 2026-11)  | 92                                      |
| P2 `--sin-recientes`      | **0**                          | 97                                      |
| P3 / P3V (hoy 2026-12-10) | 3 (2026-09, 2026-10, 2026-11)  | 37 / 50                                 |

A esto se suma uno más cada vez que se cierre un mes con la app viva.

**No hay nada más automático:**

- Curiosidades: solo al dar de alta o promocionar un juego (una llamada por juego).
- ADN del jugador, «Write it» y Talk: solo a mano.

**Para no gastar**, por orden de preferencia:

1. Una máquina sin clave de Claude (en `afterplay-dev` no viaja ninguna).
2. P2 con `--sin-recientes`.
3. La red cortada desde antes del primer arranque (README §4.8).

No hay un ajuste de la app que lo apague.

## Lo que no cubre

Una base no puede dar lo que necesita la app viva, la red o el reloj en marcha:

- carátulas en caché (REN-10/14);
- descubrimientos del radar;
- recaps, ADN e historias generadas (ausentes a propósito);
- sesiones abiertas de este PC (el vigilante las cerraría al arrancar);
- estados de «0 o 1 juegos en Playing» y bibliotecas vacías, que son otras personas.

P2 recorta respecto a §6.6.6:

- Unas 5 300 sesiones y no 6 000.
- Su periodo va hasta hoy, salvo con `--sin-recientes`.
- Lleva la cola reciente que piden los casos bloqueados.
- No siembra curiosidades vacías, porque se pidió no escribir nada de IA.
