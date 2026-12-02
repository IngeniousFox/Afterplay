# Resultados · la pasada de «varios años de datos» (persona P2) · 44

Fecha: 2026-12-02 · Compilación: `2.0.0-playtest.17` · Máquina: `afterplay-playtest-2` (`AP-PLAYTEST-2`) · Evidencia: `D:\AfterplayPlaytest\salida\2026-12-02\m2-p2-*` · Hallazgos: `44-varios-anos-hallazgos.md` (ids `P2-H1` a `P2-H17` y la idea `P2-I1`)

Estado: **hecho en lo que cabía** con P2. **P3 no se cargó** (no hubo tiempo): los casos que piden la tabla C de P3 (`SES-17`, `18`, `73`, `79`, `99` por cifras exactas, `STA-31`, `38`, `44`…`48`, `58`, `59`, `61`, `67`, `68`, `84`, `88`, `124` por valores, `DAT-91`, `92`, `TRA-02` entero…) siguen bloqueados.

## Montaje

| Paso                           | Qué se hizo                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Estado de partida              | Máquina emparejada con el hub desechable, al día (portproxy `127.0.0.1:8787 → 172.23.60.145:8787`). App cerrada con «Quit» de la bandeja (clic de verdad).                                                                                                                                                                                                                                                                  |
| Punto `99-emparejada-v16`      | Creado con la app cerrada, a las 11:11.                                                                                                                                                                                                                                                                                                                                                                                     |
| Punto `93-antes-de-playtest16` | Aplicado. Reloj de dentro 2 h 10 min atrasado (09:01): servicio de integración «Sincronización de hora» apagado y encendido; a los 40 s coincidía con el anfitrión (UTC del ayudante 10:15:22.453 frente a 10:15:21.8-22.6 del anfitrión). `netsh interface portproxy show all` vacío. Settings › Sync: «Not paired.» (con `.17` ya instalada, ver abajo).                                                                  |
| Instalación de la `.17`        | `Afterplay-2.0.0-playtest.17-setup.exe` (159 354 116 B) copiado a `C:\Playtest\` (2,9 s) y `/S`: código 0, **94,9 s**. Settings › About: `2.0.0-playtest.17`; desinstalador `DisplayVersion 2.0.0-playtest.17`. Con la app cerrada antes.                                                                                                                                                                                   |
| Generación de P2               | `npx tsx scripts/playtest/generador/generar.ts p2 --equipo-de D:\AfterplayPlaytest\personas\maquina-m2.json --salida D:\AfterplayPlaytest\personas\p2-m2-20261130-2026-12-02` (commit `f89ec441`, semilla `20261130`, hoy `2026-12-02`; `machine-saves.json` traído con `Get-PlaytestFile`, 312 B, no se abrió). 1,3 s de escritura, 7313 escrituras. `comprobar.ts`: 18 de 18 invariantes ✓ y 11 de 11 cruces de cifras ✓. |
| Carga                          | `cargar-persona.ps1 -Persona C:\Playtest\personas\p2-m2` con la app cerrada: apartó `Afterplay2.db` (sin `-wal` ni `-shm`) en `C:\Playtest\apartado\20261202-112250`; no tocó `credentials.json` ni `config.json` ni `machine-saves.json` (la base ya trae el id de la máquina).                                                                                                                                            |
| Primer arranque                | Hora de dentro 11:22. 3 recaps automáticos escritos en 10,4 s (ver «IA»). Home sana. Punto `94-persona-p2-v17` creado con la app abierta (11:23:59).                                                                                                                                                                                                                                                                        |
| Nada llegó al hub              | La máquina estuvo sin emparejar todo el rato (Settings › Sync «Not paired.», `hubId` nulo en la base). Sin reenvío de puerto.                                                                                                                                                                                                                                                                                               |

## Cifras de la persona (salida de `generar.ts` y `comprobar.ts`)

| Periodo  | Horas      | Medidas    | Juegos | Acabados | Gasto     | €/h   | Líder (cuota)                          |
| -------- | ---------- | ---------- | ------ | -------- | --------- | ----- | -------------------------------------- |
| All time | 9,715h 24m | 8,114h 1m  | 420    | 159      | €9,982.14 | €1.03 | Gale Road (5 %)                        |
| 2015     | 8h 12m     | 0m         | 1      | 1        | €48.99    | €5.97 | Slate Chronicle (100 %)                |
| 2017     | 121h 18m   | 0m         | 3      | 2        | €43.99    | €0.36 | Tallow Lullaby III (47 %)              |
| 2018     | 170h 48m   | 0m         | 4      | 3        | €154.95   | €0.91 | Saltmarsh Vigil: The Long Night (41 %) |
| 2019     | 143h 48m   | 3h 12m     | 3      | 2        | €70.98    | €0.49 | Sable Tactics Zero (54 %)              |
| 2021     | 1,721h 48m | 1,669h 42m | 56     | 23       | €1,888.45 | €1.10 | LumenGambit: Second Tide (22 %)        |
| 2022     | 1,568h     | 1,478h 6m  | 86     | 38       | €1,885.46 | €1.20 | Marrow Spire (6 %)                     |
| 2023     | 1,525h 42m | 1,375h     | 69     | 35       | €1,361.61 | €0.89 | MarrowFall: Second Tide (13 %)         |
| 2024     | 1,354h 18m | 1,319h 6m  | 21     | 6        | €1,388.61 | €1.03 | QuillAtlas (28 %)                      |
| 2025     | 1,416h 14m | 1,173h 2m  | 62     | 26       | €1,543.56 | €1.09 | Gale Road (19 %)                       |
| 2026     | 1,095h 53m | 1,095h 53m | 69     | 27       | €1,595.54 | €1.46 | Gale Fall 64 (17 %)                    |

Más: 420 juegos y 60 en el Plan (8 en Up next); estados Unplayed 68, Playing 70, Beaten 156, On Hold 38, Dropped 70, Resting 18; 5279 sesiones asignadas más 11 por asignar; 8,114h 1m medidas, mediana 4194 s, más larga 9h 1m (Thistle Line); racha 31 días y actual 22; dispositivos AP-PLAYTEST-2 4816 sesiones / 7,397h 24m, OTRO-PC 344 / 537h 7m, BOLSILLO 130 / 187h 29m; 18 pares de sesiones solapadas entre equipos; 589h 23m de horas a mano sin fecha. IA: 3 recaps automáticos (2026-09, 2026-10, 2026-11); 92 si alguien pulsara el backfill (no se pulsó).

**Lo que la app enseña y coincide con esas cifras** (sin tocar nada): Overview All time `9,715h 24m`, `8,114h 1m`, `420`, `159`, `€9,982.14`, `€1.03`, líder Gale Road `5 %` y `456h 45m`; los diez periodos de año (2023: `1,525h 42m`, `1,375h`, `69`, `35`, `€1,361.61`, `€0.89`; 2024; 2025; 2026: `1,095h 53m`, `69`, `27`, `€1,595.54`, `€1.46`); Library `420` con 70/38/18/156/70/68 por estado; Sessions `5279` sesiones, `9h 1m` Thistle Line, racha `31 d` y `22 days running`, 11 pendientes, OTRO-PC `344` y `537h 7m`, BOLSILLO `130` y `187h 29m`; Home «Finished in 2026 · 27 games»; TV `Playing 70`, `Beaten 156`, `Unplayed 68`, `Endless 28` y `420 games · 9,715h 24m`.

## Casos elegidos y qué datos pedían

53 casos mirados (el resto de los de la lista de bloqueados de esas categorías o necesitan P3, o piden preparar un estado a mano —`HOM-04`, `05`, `ARM-60`…—, o no tienen un dato de P2 que los ejercite).

| Caso            | Cap. | Datos que pedía                                       |
| --------------- | ---- | ----------------------------------------------------- |
| `STA-20`        | 21   | actividad en dos años seguidos                        |
| `STA-22`        | 21   | «More years» (más años de los que caben)              |
| `STA-25`        | 21   | un segundo PC con sesiones                            |
| `STA-33`        | 21   | compras en EUR y USD el mismo año                     |
| `STA-34`        | 21   | la misma compra en USD (Journey y Overview)           |
| `STA-71`        | 21   | un segundo PC y el gasto                              |
| `STA-73`        | 21   | varios PC (G1 «Your machines, your habits»)           |
| `STA-95`        | 21   | juegos al 100 % de logros                             |
| `STA-121`       | 21   | Compare con varios años                               |
| `STA-124`       | 21   | Compare con varios años (lectura de cambios)          |
| `STA-126`       | 21   | tiempo de mando en dos años                           |
| `STA-175`       | 21   | un año con un solo día jugado (vista TV)              |
| `SES-51`        | 20   | dos o más dispositivos                                |
| `SES-71`        | 20   | Diary con muchos tramos                               |
| `SES-72`        | 20   | Diary con muchos tramos                               |
| `SES-99`        | 20   | marcador de All time frente a la base                 |
| `SES-113`       | 20   | dos dispositivos y una pendiente                      |
| `SES-142`       | 20   | 5000 sesiones                                         |
| `HOM-06`        | 15   | 25 o más juegos en Playing                            |
| `HOM-54`        | 15   | más de 4 pedidos                                      |
| `HOM-131`       | 15   | muchos terminados este año                            |
| `HOM-159`       | 15   | muchos años de terminados                             |
| `HOM-170`       | 15   | un Dropped con muchas horas                           |
| `HOM-179`       | 15   | 60 lomos y 30 losas                                   |
| `PLN-16`        | 19   | un endless y juegos sin HLTB en el Plan               |
| `PLN-139`       | 19   | 60 juegos en el Plan                                  |
| `BIB-12`        | 14   | 420 juegos                                            |
| `BIB-21`        | 14   | varios estados a la vez                               |
| `BIB-23`        | 14   | juegos en On Hold, Resting, Dropped y Unplayed        |
| `BIB-24`        | 14   | endless y emulados                                    |
| `BIB-26` a `28` | 14   | juegos sin horas, de 5 y 20 h, de 1999 y 2000         |
| `ARM-02`        | 11   | 420 juegos al arrancar                                |
| `TVM-15`        | 26   | 420 juegos, arranque en frío con `--bigpicture`       |
| `TVM-16`        | 26   | ídem, entrando a Library                              |
| `TVM-17`        | 26   | ídem, entrando a Journey                              |
| `TVM-40`        | 26   | 420 juegos en las estanterías de TV                   |
| `TVM-70`        | 26   | 420 juegos, `↓` mantenida                             |
| `TVM-96`        | 26   | varios años en el Journey de TV                       |
| `TVM-98`        | 26   | un año con un solo día jugado                         |
| `TLK-09`        | 22   | P2 recién cargada, con clave                          |
| `TLK-39`        | 22   | un juego en la posición 300 por orden alfabético      |
| `TLK-42`        | 22   | 60 juegos en el Plan                                  |
| `DAT-94`        | 28   | cargar una base y contar las llamadas a Claude        |
| `DAT-96`        | 28   | P2 con el mismo `machine-saves.json`                  |
| `REN-02`        | 30   | arranque con años de datos                            |
| `REN-09`        | 30   | tiempo de pantallas con volumen                       |
| `REN-10`        | 30   | Library con 420 juegos                                |
| `REN-11`        | 30   | Sessions con 5000 sesiones                            |
| `REN-12`        | 30   | Ctrl K con 420 juegos                                 |
| `REN-13`        | 30   | filtros y orden con 420 juegos                        |
| `REN-14`        | 30   | tamaño en disco                                       |
| `REN-15`        | 30   | ficha con muchas sesiones                             |
| `RES-06`        | 29   | copia de una base grande                              |
| `TRA-02`        | 31   | títulos larguísimos (los dos de 300 caracteres de P2) |

## Resumen

| Concepto        | Casos                                                                                                                                                          |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Casos mirados   | 53 de la lista de bloqueados (los de la tabla de arriba, con `BIB-26` a `28` contados como tres) más 3 de paso (`REN-09`, `REN-12`, `REN-13`)                  |
| `OK`            | 34, de ellos 14 «parcial»: `STA-25`, `73`, `95`, `PLN-16`, `139`, `BIB-24`, `26`, `27`, `28`, `TVM-16`, `17`, `40`, `REN-14`, `RES-06` (sin la copia a medias) |
| `FALLA`         | 5: `STA-33`, `STA-34`, `SES-99`, `SES-113`, `ARM-02`                                                                                                           |
| `ROCE`          | 7: `STA-71`, `HOM-06`, `HOM-54`, `REN-02`, `REN-11`, `TRA-02` y `TVM-15` (el destello del escritorio)                                                          |
| `N/A` con P2    | 3: `HOM-131`, `HOM-159` y `STA-175` (en escritorio; en TV es `OK`)                                                                                             |
| `BLOQ` (siguen) | Todo lo que pide P3; `STA-26`, `62`, `122`, `123`, `SES-40`, `60`, `109`, `PLN-138`, `BIB-25`, `HOM-117`, `118` (no se llegó o P2 no los ejercita)             |

Hallazgos nuevos: **17 y una idea** (`P2-H1` a `P2-H17`, `P2-I1`; 1 G2, 7 G3, 9 G4). Ver el otro fichero. El más serio: `P2-H15` (las páginas de año del Journey de TV cuentan horas distintas de las de Overview), seguido de `P2-H2` (Sessions se hace más lenta cada vez que se entra).

## Resultados por capítulo

### Stats (21)

| Caso                  | Veredicto         | Lo visto                                                                                                                                                                                                                                                                                                                                           |
| --------------------- | ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `STA-20`              | OK                | 2026 frente a 2025: «320h 21m less than 2025» (1,416h 14m − 1,095h 53m ✓), «7 more than 2025» (69 y 62 ✓), «€51.98 more than 2025» (1,595.54 − 1,543.56 ✓), «€0.37 more per hour»; 2024 frente a 2023: «171h 24m less», «48 fewer», «€27.00 more». Los de gasto y €/h más caros, en rojo.                                                          |
| `STA-22`              | OK                | «More years» lista 2026, 2025, 2024, 2023, 2022, 2021, 2019, 2018, 2017 y 2015. Elegido 2021, la fila pasa a `2026 2025 2024 2023 2021` y Overview se recalcula (1,721h 48m, 56, 23, €1,888.45).                                                                                                                                                   |
| `STA-25`              | OK parcial        | Con OTRO-PC elegido, la etiqueta añade «· OTRO-PC» y las horas son solo las suyas (2021: `0m`, porque OTRO-PC solo jugó en 2023 y 2024). Las dos líneas de «not tied to a device» salen; no se comparó el texto literal.                                                                                                                           |
| `STA-33`              | **FALLA `P2-H5`** | «Spent in 2021 €1,888.45»: la base tiene 1,875.46 en EUR y 12.99 USD; 2022 €1,885.46 = 1,820.47 + $64.99; 2024 €1,388.61 = 1,322.62 + $65.99. Se suma el dólar como euro. Además el Journey y los recaps no cuentan el gasto como Overview (`P2-H14`).                                                                                             |
| `STA-34`              | **FALLA `P2-H5`** | El Journey rotula la compra de 2024 como «Bought LumenSpire · $65.99 · 21 Jun» y Overview la mete en «€1,388.61».                                                                                                                                                                                                                                  |
| `STA-71`              | ROCE `P2-H12`     | Con OTRO-PC elegido, «not tied to a device» sale **dos veces** en la misma pantalla.                                                                                                                                                                                                                                                               |
| `STA-73`              | OK parcial        | El capítulo «Your machines, your habits» está en **Overview › When you played** (no en You): `91 %` AP-PLAYTEST-2, `7 %` OTRO-PC, `2 %` BOLSILLO, con la mediana de cada uno (1h 9m, 1h 10m, 1h 19m) y «See its sessions». 4805 / 8114h cuadra con la base (7,397h 24m ⇒ 91,2 %). No hay un PC con 9 sesiones para ver el texto de «needs 1 more». |
| `STA-95`              | OK parcial        | «Perfect games · 2 at 100%»: Perfect Pewter (50/50) y Twin Cartridge (20/20). No hay páginas de 8 con 2.                                                                                                                                                                                                                                           |
| `STA-121`             | OK                | Compare abre con 2025 contra 2026 (penúltimo contra último). «Side by side»: horas 1,416h → 1,096h, juegos 62 → 69, acabados 26 → 27, mediana 1h 9m → 1h 9m: coinciden con Overview.                                                                                                                                                               |
| `STA-124`             | OK (y `P2-H7`)    | «Of the 13 numbers you can compare, 8 went up and 4 went down» (8 + 4 ≤ 13 ✓). «Cost per hour €0.91 → €1.23» **no** coincide con el €1.09 y €1.46 de Overview para los mismos años (`P2-H7`). «What changed most» dice «n = 12» y «Side by side» «n = 13».                                                                                         |
| `STA-126`             | OK                | «Controller time 42 % → 50 %» sale con ~400 sesiones de mando el último año.                                                                                                                                                                                                                                                                       |
| `STA-175`             | OK (TV)           | La página 2019 del Journey de TV dice «1 day played» (singular). `TVM-98`: igual.                                                                                                                                                                                                                                                                  |
| _Sin ejecutar con P2_ | —                 | `STA-26`, `62`, `122`, `123` (no se probó el selector de Compare ni el cambio de pestaña), `STA-93`/`94` («Almost there» no aparece: ningún juego con logros a medias supera el umbral), el resto pide P3.                                                                                                                                         |

**Lectura de Overview con años** (capturas `m2-p2-stats-overview`, `m2-p2-screens-max`): se lee bien. La cabecera enorme (`9,715h 24m` con la barra de medido y a mano), las cuatro cifras y los titulares caben a 1920×1032 y a 1000×731 sin barra horizontal. Los titulares «Your longest sitting was 9h 1m of <título de 300 caracteres>, 8× your usual session» en 2025 se vuelven un muro de texto de seis líneas (`P2-H8`). **Dos titulares cuentan «finales» donde la tarjeta cuenta juegos** (`P2-H1`).

### Sessions (20)

| Caso                  | Veredicto         | Lo visto                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------- | ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `SES-51`              | OK                | El chip ofrece «All devices», «AP-PLAYTEST-2 (this PC)», «OTRO-PC» y «BOLSILLO»; la URL gana `?device=<id>`. OTRO-PC: `Sessions 344`, `Played 537h 7m`, `Games 69`, racha `9 d`, `Days lit 269`; BOLSILLO: `130`, `187h 29m`, `28`, `4 d`, `105`. Coinciden con el generador.                                                                                                            |
| `SES-71`              | OK                | Con la rueda hasta el final del Diary salen los tramos uno tras otro («Loading older days…» y más días); a la carga número 72 dice «That is all, 5279 sessions.» (cuadra con las 5279 medidas asignadas; las 11 pendientes no cuentan). 155 794 nodos del DOM al final, 573 000 px de alto, 69 s en total.                                                                               |
| `SES-72`              | OK                | Los tramos se piden solos al acercarse al final, sin pulsar nada.                                                                                                                                                                                                                                                                                                                        |
| `SES-99`              | **FALLA `P2-H6`** | All time: `Played 9,126h 1m`, `Sessions 5279`, `Games 352`, `Longest sitting 9h 1m`, `Best run 31 d`, `Days lit 1625`. Las sesiones medidas suman 8,114h 1m, no 9,126h 1m (la diferencia, 1,012h, son horas a mano con fecha); los juegos con sesión son 332, no 352; el Journey dice `372 games played` con las mismas `9,126h 1m`. Los días con luz que sale de las sesiones son 1620. |
| `SES-113`             | **FALLA `P2-H3`** | Con «AP-PLAYTEST-2 (this PC)»: `Sessions 4805` y `Played 7,389h 24m` (la base: 4816 y 7,397h 24m) y **desaparece la bandeja «Pending sessions»**, aunque las 11 pendientes son de este PC (`deviceId` = este equipo).                                                                                                                                                                    |
| `SES-142`             | OK                | Se llega a las 5279 sesiones; los meses lejanos se pintan «Look closer» (141 enlaces). El total cuadra.                                                                                                                                                                                                                                                                                  |
| `SES-40`, `60`, `109` | sin ejecutar      | No se llegó a ellos.                                                                                                                                                                                                                                                                                                                                                                     |

**Lectura de Sessions con años**: el edificio por años (chips «Today, December, November, October, 2026 … 2015») y el Diary con 5279 sesiones se leen; lo que cansa es la **bandeja «Pending sessions»**: con 11 filas (una por emulador y año) ocupa los primeros ~600 px y deja el marcador y el edificio por debajo del primer pantallazo a 1920×1032 y la bandeja casi entera a 1000×731 (`P2-H11`). **Cada vez que se entra en Sessions se carga un tramo más del Diary y no se suelta** (`P2-H2`, el más serio de esta pasada).

### Home (15)

| Caso      | Veredicto     | Lo visto                                                                                                                                                                                                                                                                                                                                                                                                                              |
| --------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HOM-06`  | ROCE `P2-H9`  | 66 juegos «on the go» (70 Playing; los 4 que faltan son los 4 Playing endless, algunos sin jugar desde hace seis años: no salen en ninguna parte de Home, `P2-I1`). A 1920×1032: delante Gale Fall 64, tres lomos y «+62». Todos se alcanzan desde «+62» (63 líneas), pero la lista se sale de la ventana por arriba (cabecera «Also in your hands» cortada) y por abajo. Sin barra horizontal. A 1000×731: delante el juego y «+65». |
| `HOM-54`  | ROCE `P2-H10` | Con siete lanzamientos de aquí a 90 días (+6, +20, +34, +59, +60, +61, +90) salen cuatro pedidos, los más cercanos, y el rótulo dice «On order · 4 on their way, the next in 6 days». La regla se cumple; el rótulo cuenta lo que se ve, no lo que viene. Por el mismo tope no se pudo mirar +60, +61 ni +90 (`HOM-117`, `118`).                                                                                                      |
| `HOM-131` | N/A con P2    | «Finished in 2026» tiene 27 lomos y cabe sin desplazar (no hace falta scroll horizontal; la página tampoco lo tiene).                                                                                                                                                                                                                                                                                                                 |
| `HOM-159` | N/A con P2    | P2 tiene 10 años con terminados (2015 a 2026), no 16. «In towers» los pone todos con la etiqueta de año completa y sin cortes.                                                                                                                                                                                                                                                                                                        |
| `HOM-170` | OK            | Gale Road (Dropped, 456h 45m) no sale en ninguna de las tres distancias.                                                                                                                                                                                                                                                                                                                                                              |
| `HOM-179` | OK            | Con 171 cajas, pasar el ratón por la balda en cuatro barridos (361 fotogramas): mediana 16 ms, p95 17 ms, máximo 32 ms; ninguno de más de 50 ms.                                                                                                                                                                                                                                                                                      |

**Cómo se lee Home llena** (capturas `m2-p2-home-max`, `home-max2`, `min-screens`):

- _Tonight_ a 1920×1032 cabe entera sin barra y es la que mejor aguanta: la caja grande (Gale Fall 64, 28h 18m más allá de los créditos), el papel con las notas, tres lomos y «+62», el cielo, la balda «Finished in 2026 · 27 games, 344 hours» con cinco lomos y las dos cartuchos, el camino de pedidos con cuatro farolas y la pila de ocho. No se pisa nada importante; es **densa en el centro y vacía a los lados** (a la izquierda de «room for the 29 days left in 2026»). Sin carátulas, los lomos y cajas son rectángulos oscuros casi iguales: se distinguen por el título, no por la imagen.
- _En «The pile»_ ocho fijados, tres con tiempo: los nombres a la derecha se salen un poco por el borde de abajo («VesperHollow: Second Tide 3h 18m» queda justo bajo «The pile…»). La regla de horas «10 h» queda a medias.
- _On the shelves · all 171_ (la estantería con todo lo terminado): **muy bien** como idea y a la escala (10 h de ancho): cuatro baldas de 2015 a 2026, los años con una etiqueta vertical, lomos de 24 px a cajas de más de 150 px, las cajas grises de los emulados y la línea dorada de los 100 %. A 1920×1032 ocupa más que la pantalla (barra a la derecha y «Light it again» abajo). **Lo que se pisa**: los dos títulos de 300 caracteres se salen de su caja y se apilan encima de la balda de arriba («BrambleCartographer… CopperLullaby Juniper Keep Willow Frontier…» ilegible, `P2-H8`).
- _In towers_: **lo que mejor se lee con años**: once torres, las alturas dicen cuántas horas («2022 es la más alta, 807 h y 40 plantas», «Nothing went up in 2016 and 2020»), el pie con «40 boxes · 807 h» y la escala «this tall is 20 hours». Hay que desplazar para ver los años (las torres altas empujan los rótulos al fondo).
- _A 1000×731_: Tonight enseña solo el aviso, el juego grande y «+65»; las baldas, desplazando. «Add game» pasa a «+». La nota del papel y la lista de lomos se cortan por el ancho.
- _Lo que está apretado_: «+62» (lista de 63 líneas en una columna estrecha), el papel de notas (se corta en mitad de palabra: «Probar la build d», `P2-H13`) y el pie «Played today» (se ve el rótulo y ninguna cifra; Evergreen Orbit se jugó hoy 40 min).
- _Lo que cuesta encontrar_: un juego concreto de los 66 en las manos (hay que abrir «+62» y recorrer 63 líneas: no hay filtro); los 4 Playing endless que ya no salen.

### Plan (19)

| Caso      | Veredicto  | Lo visto                                                                                                                                                                                                                                                                   |
| --------- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PLN-16`  | OK parcial | «across 60 games on your Plan · 23 without an estimate»: la base tiene 60, 23 sin HLTB entre los no endless y 1 endless (con HLTB). No se probó un endless sin HLTB. «Up next 8 / Ready 41 / Not out yet 13» suman 62 (`P2-H10`).                                          |
| `PLN-139` | OK parcial | Plan con 60: baja hasta el fondo (7144 px); 203 fotogramas, p95 17 ms, máximo 162 ms (2 de más de 100 ms, a la mitad del recorrido). No se comprobó fila a fila que ninguna quede en blanco. «555 hours ahead» arriba. `PLN-138` (volver con «Back to Plan») sin ejecutar. |

### Biblioteca (14), Armazón (11)

| Caso            | Veredicto         | Lo visto                                                                                                                                                                                                                            |
| --------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BIB-12`        | OK                | «420 games»; primer contenido a 69 ms, `3748` nodos; se baja hasta 13 491 px con 445 fotogramas, p95 17 ms.                                                                                                                         |
| `BIB-21`        | OK                | Playing 70 → +On Hold 108 → +Resting 126 → +Beaten 282 → +Dropped 352 → +Unplayed 420: unión dentro del grupo.                                                                                                                      |
| `BIB-23`        | OK                | Cada estado muestra su cuenta de la base (38, 18, 70, 68).                                                                                                                                                                          |
| `BIB-24`        | OK parcial        | «Endless» 28 (la misma cuenta que TV); «Emulated» 26. No se miraron los Dropped endless uno a uno ni `BIB-25`.                                                                                                                      |
| `BIB-26` a `28` | OK parcial        | «Untouched» 48; «Under 5h» 183; «5–20h» 89; «Over 20h» 100; «2020s» 199; «2010s» 151; «2000s» 26; «'90s & older» 9. Faltan 35 sin año de salida. No hay juegos de exactamente 5,0 h, 20,0 h ni de 1999/2000 que ejerciten el borde. |
| `ARM-02`        | **FALLA `P2-H4`** | Arranque con 420 juegos: 12,3 s (primer arranque tras matar la app), 5,2 s y 1,5 s (siguientes); tras reiniciar Windows, 7,1 s. El tope del splash es 12 s (`CONTENT_GATE_MAX_MS`): el primero lo supera.                           |

### Modo TV (26)

| Caso     | Veredicto         | Lo visto                                                                                                                                                                                                                                                                                                  |
| -------- | ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TVM-15` | OK; ROCE `P2-H16` | Arranque en frío con `--bigpicture` y P2, el conductor mirando cada 100 ms: desde la primera muestra con el DOM (a ~0,4 s) Home de TV ya trae a Evergreen Orbit y el resto; **nunca** «Your shelves are waiting». Antes, durante ~0,15–0,5 s, se ve el escritorio (`#/home` o `#/games`) y «Big Picture». |
| `TVM-16` | OK parcial        | Con el clic en «Library» a los 20 ms del enganche: el clic cae en el escritorio (todavía no es TV); en TV no salió «Nothing here» en ningún fotograma.                                                                                                                                                    |
| `TVM-17` | OK parcial        | Igual con «Journey»: a los 0,98 s `#/tv/journey` ya con «The Book of Your Games»; ningún «Your journey starts here».                                                                                                                                                                                      |
| `TVM-40` | OK parcial        | Home de TV: «Playing · games in progress **12**» (hay 70 Playing; el 12 es lo que cabe), «Recently played 12». Rótulo ambiguo. No se contaron las cuatro estanterías ni la placa.                                                                                                                         |
| `TVM-70` | OK                | `↓` con repetición de teclado real (83 pulsaciones en 4 s, cada 33 ms) en Library de TV con 420 juegos: la página recibió las 83 (ninguna perdida) y el foco llegó a la última fila (70 filas).                                                                                                           |
| `TVM-96` | OK                | `E` ×3 → «Page 4 of 86»; `AvPág` → 14 (2025), 26 (2024), 38 (2023), 51 (2022), 63 (2021), 74 (2019), 77 (2018), 81 (2017), 85 (2015); `RePág` vuelve. Diez años.                                                                                                                                          |
| `TVM-98` | OK                | 2019: «1 day played».                                                                                                                                                                                                                                                                                     |

Además: **las páginas de año del Journey de TV no cuadran con Overview** (`P2-H15`): 2025 dice `1,538h 30m` (Overview: `1,416h 14m`), 2024 `1,036h 44m` (`1,354h 18m`), 2022 `2,041h 47m` (`1,568h`), 2021 `1,248h 1m` (`1,721h 48m`), y su «Most played · Gale Road 456h 45m» de 2025 es la cifra de toda la vida del juego (en 2025 fueron 262h 15m). Coinciden 2023, 2019, 2018, 2017 y 2015.

### Talk e IA (22), Datos (28), Resistencia (29), Transversales (31)

| Caso     | Veredicto      | Lo visto                                                                                                                                                                                                                                                                                                 |
| -------- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TLK-09` | OK             | Con P2 recién cargada y la clave real, la app escribió **3** recaps solos (2026-09, 2026-10, 2026-11) en 10,4 s; ninguno de los seis años anteriores. Coincide con la regla de 92 días.                                                                                                                  |
| `TLK-39` | OK             | «Do I have RookFrontier?» (el juego número 300 por orden alfabético): «Yes, RookFrontier is in your library and marked finished, with 6h 40m played. You last played it on 2026-02-09.» La base: Beaten, 6h 40m, 5 sesiones. Tarjeta «Games it looked at» con «Beaten, 6h 40m. Last played 9 Feb.». 7 s. |
| `TLK-42` | OK             | «List my whole Plan…»: contestó «You have 60 games in your Plan:» y nombró los 60 (siguió buscando «further down the Plan»). 17 s.                                                                                                                                                                       |
| `DAT-94` | OK             | 3 llamadas automáticas, todas de recaps (modelo `claude-sonnet-5-5`), al arrancar; ninguna otra sola.                                                                                                                                                                                                    |
| `DAT-96` | OK             | Con la base generada con `--equipo-de`, las sesiones de AP-PLAYTEST-2 se pueden editar y borrar (iconos a la vista) y ninguna sale como «Playing on …».                                                                                                                                                  |
| `RES-06` | BLOQ (parcial) | Con una base de 4,7 MB la copia se hace en milésimas. Matando la app a 0,7 y 1,5 s no hay copia ni fichero a medias; a 2,5 y 2,8 s hay una copia **entera** (4 964 352 B, `integrity_check ok`, 480 juegos). Ningún corte cayó dentro de la copia. Sigue sin poderse provocar una copia a medias.        |
| `TRA-02` | ROCE `P2-H8`   | Con los dos títulos de 300 caracteres de P2 (no el barrido entero de P3): sin truncar en Library (13 líneas bajo la tarjeta), Ctrl K, Compare (lista de 25 palabras), Stats; se sale de su caja en Home (estantería) y en TV Library (cubre la cabecera).                                                |

### Rendimiento (30)

Comparado con `30-rendimiento.md` (53 juegos, la misma máquina, misma forma de medir: clic en la navegación y segundo fotograma tras el texto propio, siete repeticiones).

| Pantalla                                | Con 53 juegos (`.10`) | Con P2 (`.17`)                                                                                        |
| --------------------------------------- | --------------------- | ----------------------------------------------------------------------------------------------------- |
| Home                                    | 91 ms                 | **93 ms** (peor 132)                                                                                  |
| Library                                 | 90 ms                 | **69 ms** (peor 72); se asienta (DOM quieto) a los ~510 ms                                            |
| Plan                                    | 91 ms                 | **63 ms** (peor 71); se asienta a los ~820 ms                                                         |
| Sessions                                | 90 ms                 | **170 ms la primera, 411 ms la mediana y 683 ms la séptima**; a la entrada 25, 2,8 s (crece, `P2-H2`) |
| Stats › Overview (All time)             | 105 ms                | **113 ms** (peor 150); se asienta a los ~1,17 s                                                       |
| Stats › You                             | —                     | se asienta a los ~760 ms (4052 nodos)                                                                 |
| Stats › Compare                         | —                     | ~60 ms (1366 nodos)                                                                                   |
| Stats › Journey                         | —                     | ~140 ms (16 918 nodos)                                                                                |
| Ficha (Gale Road, 286 sesiones)         | 59 ms                 | **41 ms** mediana (la primera, 191 ms); 935 nodos; se recorre sin huecos (123 fotogramas, p95 17 ms)  |
| TV › Library                            | —                     | 98 ms asentada (3977 nodos)                                                                           |
| TV › Journey / Home                     | —                     | 0,9 s / 0,8 s asentadas (animaciones)                                                                 |
| Ctrl K (por letra)                      | 1 ms                  | 31–75 ms por letra hasta pintarse el segundo fotograma (mediana 40 ms); no se pierde ninguna          |
| Filtro de Library por título            | —                     | 17–28 ms por letra                                                                                    |
| Filtros y orden de Library (30 cambios) | 2 ms                  | primer pintado 23–63 ms; el DOM tarda ~0,5 s en quedar quieto; orden: 35 ms                           |

- **Desplazamiento**: Library (13 491 px) p95 17 ms, un solo fotograma de 156 ms; Plan (7214 px) p95 17 ms, dos de 162 ms; Stats › Overview (6721 px) p95 18 ms, máximo 78 ms; Home p95 31 ms; **Sessions** p50 19 ms, **p95 53 ms y 49 de 433 fotogramas por encima de 50 ms** (máximo 81 ms), 35 287 px de alto con 63 días cargados (`P2-H17`).
- **Arranque con P2** (consola, solo líneas `[startup]`): 12,3 s (tras matar), 5,2 s, 1,5 s; tras reiniciar Windows 7,1 s. «Base 2.0 abierta»: a los 6,4 s en el primero (4 s abriendo), 0,9 s en el tercero.
- **Memoria y nodos**: Sessions es la única pantalla que crece: 8808 nodos al entrar la primera vez tras recargar, 12 533, 16 306, 19 975 en las siguientes, y 31 004 → 115 324 a lo largo de 25 entradas seguidas (`P2-H2`). Las demás vuelven a 321 nodos fuera de ellas.
- **Disco** (`REN-14`): base 4,71 MB + `-wal` 0,17 MB; copias `backups` 4,7 MB (1); `covers` 38,6 MB (300), `screenshots` 37,3 MB (335), `achievements` 28,4 MB (2912), `ludusavi-config` 17 MB, `heroes` 5,7 MB, `Cache` 8 MB: son de la biblioteca anterior de la máquina, no de P2 (los juegos generados no tienen carátula): con P2 no se vio crecer nada. Sin techo visible, igual que en `30-rendimiento.md`.
- Veredicto de los casos: `REN-09` OK (todas por debajo de 300 ms y Stats por debajo de 1 s para el primer contenido; ninguna dice «cargando»); `REN-10` OK; `REN-11` ROCE (Sessions: tirones y crecimiento); `REN-12` OK; `REN-13` OK; `REN-14` OK parcial; `REN-15` OK (con 286 sesiones, no 900; P2 no tiene ninguno con 900); `REN-02` ROCE: 7,1 s tras reiniciar Windows (por encima de los 6 s) y 12,3 s tras matar la app, 1,65 veces la medida con 53 juegos (4,3 s); dentro del «doble».

## IA: llamadas con la clave real

| Tipo        | Qué                                                                                                                          | Llamadas |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------- | -------- |
| Automáticas | Recaps de 2026-09, 2026-10 y 2026-11, al abrir la app sobre P2 (modelo `claude-sonnet-5-5`, 2809 a 3101 caracteres cada uno) | **3**    |
| Directas    | Talk (Opus 5.5 con la clave): `TLK-39` «Do I have RookFrontier?» y `TLK-42` «List my whole Plan.»                            | **2**    |
| No se pulsó | El backfill de Ajustes (habría sido ~90); «Ask your library» de Ctrl K; nada más                                             | 0        |
| **Total**   |                                                                                                                              | **5**    |

**Lo que dicen los recaps frente a la base** (consulta a una copia): todo lo comprobable coincide. Septiembre: 8 finales, «la 20.ª del año» (20 ✓), 100h 15m y 19 juegos ✓, TideFurnace III 28h 27m en 17 sesiones ✓, Willow Garden 22h 47m en 15 ✓, Gale Fall 64 con su sesión más larga de 5h 6m el 13 ✓, los dos abandonos y la pausa ✓. Octubre: 137h 45m, 94 sesiones, 18 juegos, 6 finales ✓, Gale Fall 64 61h 55m en 32 sesiones, pasa de 50 h el 25 ✓, sesiones de 6h 3m (3), 7h 34m (21) y 8h 47m (25) ✓. Noviembre: 195h 20m, 123 sesiones, 7 juegos ✓, Gale Fall 64 107h 26m en 70 sesiones, pasa de 100 h el 8 y llega a la sesión número 100 el 27 ✓, 6 logros ✓, JuniperFall 64 78h 9m en 44 sesiones y abandonado el 27 ✓. **Una cifra se dice con otra definición que la del resto de la app**: «Total spend was €118.98» en septiembre (compras: 48.99 + 69.99) frente a los €136.97 de gasto de septiembre en la base (con 17.99 de gasto dentro del juego), igual que el «spent» del Journey (`P2-H14`). Octubre («three games… €84.97») y noviembre («the one purchase… €24.99») cuentan solo compras y son correctos como compras.

## Casos mal especificados (los que el plan escribió antes de un cambio de regla)

Los de `LEEME.md` siguen valiendo: horas a mano negativas a 0; «Games finished» cuenta juegos (STA-H6); «Games played» con cualquier sesión del año; el día de juego de 06:00 a 06:00. Más, de esta pasada:

- `SES-142` y `SES-71` hablan de «6000 sesiones»: P2 trae 5279 medidas (más 11 pendientes).
- `STA-73` habla de «G1» en el capítulo You: G1 está en Overview › When you played.
- `HOM-159` pide «más de 16 años»: P2 trae 10 años con terminados.
- `REN-15` pide 900 sesiones en un juego: el máximo de P2 es 286.
- `HOM-117` y `HOM-118` no se pueden ver con P2 mientras haya más de cuatro pedidos más cerca (el tope de cuatro de `HOM-54` esconde +60, +61 y +90).
- `STA-62` y `STA-95` hablan de páginas de ocho con «muchos»: P2 tiene 2 juegos al 100 %.

## Estado al terminar

Punto `99-emparejada-v16` aplicado (la `.16` otra vez instalada; los puntos `94-persona-p2-v17` y `99` siguen ahí, ninguno borrado). Nombre del equipo `AP-PLAYTEST-2`. Reloj: tras apagar y encender la sincronización de hora iba 1 h atrasado a los 45 s y a los 75 s coincidía con el anfitrión (12:17:26 y 12:17:27). Reenvío `127.0.0.1:8787 → 172.23.60.145:8787` de vuelta. Settings › Sync: «Up to date · Paired with 127.0.0.1:8787 · last sync just now», con AP-PLAYTEST-2 (this PC), AP-PLAYTEST y Phone. App abierta en Home con el puerto 9222 del conductor. No se cambió nada en Sync.
