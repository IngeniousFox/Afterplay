# Afterplay 2.0 — la prueba a fondo: casos bloqueados, sin ejecutar y a medias

Todos los casos del plan que ninguna pasada ha ejecutado del todo: los que los ficheros de `resultados/` anotan como `BLOQ`, como no ejecutados o como «OK parcial» (lo central se vio y una parte quedó sin ver), uno por fila. Es la lista **de cierre** de la campaña: separa lo que no se puede pasar con lo que existe de lo que todavía se podría pasar con esfuerzo, que el dueño decidió no perseguir. El plan está en [`README.md`](README.md); los hallazgos, en [`HALLAZGOS.md`](HALLAZGOS.md); las cuentas y el diario, en [`BITACORA.md`](BITACORA.md).

Esta versión se rehízo el 2026-12-02 por la noche con todos los ficheros de resultados que había entonces. La anterior (la de `3d1a8805`, 783 filas) se hizo con lo anterior a esa mañana; desde entonces han aparecido las dos pasadas del capítulo 27 sobre el hub de pruebas (`27-sync.md`), las pasadas de claves inventadas (`43-claves-inventadas.md`), de varios años con la persona P2 (`44-varios-anos.md`) y de casos límite con P3 (`45-p3.md`), y las confirmaciones de las compilaciones `.17` a `.20` (`v17-confirmaciones-m1.md`, `v18-confirmaciones-m1.md`, `v19-confirmaciones-m1.md`, `v19-confirmaciones-m2.md`, `v20-confirmaciones-m2.md`). `v21-confirmaciones-m1.md` estaba **en curso** al rehacer este fichero y aún no existía en el repositorio: no se ha podido incluir.

Fuentes, todas en `resultados/`: los ficheros de capítulo (`10-instalacion.md` a `32-recorridos.md`, más `16-seguimiento-v5.md`, `11-armazon-v8.md`, `12-alta-v6.md` y `12-alta-v7.md`), las pasadas por estado (`40-biblioteca-vacia.md`, `41-sin-claves.md`, `42-reloj.md`, `43-claves-inventadas.md`, `44-varios-anos.md`, `45-p3.md`) y las confirmaciones `v9` a `v20`. De las confirmaciones, solo `v19-confirmaciones-m1.md` (parte B, claves inventadas) y `v20-confirmaciones-m2.md` (parte B, casos de P3) ejecutan casos del plan por su número; las demás comprueban hallazgos por el suyo (`INS-H3`, `SYN-H5`, `V18-1`, `P2-H4`…) y no cierran ninguno de los de aquí.

## Cómo se lee

- **Estado**: `BLOQ`, «no ejecutado» o «parcial». Cuentan como parciales el «OK parcial», el «OK (en parte)» y los dos «no concluyente» de `27-sync.md` (`SYN-79`, `SYN-94`). Un caso que ya estaba parcial y que una pasada nueva vuelve a dar por bloqueado sigue como parcial (ya se ejecutó en parte).
- **Motivo**: lo que apuntó el último fichero que tocó el caso, recortado a una línea. Cuando viene de una pasada de este cierre, acaba con su número entre paréntesis (`43`, `44`, `45`, `v19`, `v20`). Cuando `45` o `v20` lo dejan bloqueado con una razón de grupo («piden gestos, relojes o datos que P3 no trae»), dice «Sin ver con P3» y conserva el motivo de antes.
- **P** es la prioridad del caso en el plan (el capítulo 32 no la tiene: `—`). **Cap.** es el número del capítulo.
- **Grupo**: cada caso va en una sola parte y en un solo motivo. Es un criterio mío, caso a caso, con lo que dice el fichero de resultados; en la duda, a «Ejecutables» salvo que el fichero diga que no se puede.
- Un caso ejecutado (`OK`, `FALLA` o `ROCE`, aunque deje un hallazgo) sale de la lista. Quedan fuera los `N/A` (los 27 de los ficheros de capítulo; `ARM-130`, `BIB-56` e `INT-02` de `40` y `41`; y los de este cierre: `PAR-04` en `43`, `HOM-131` en `44`, `SES-17`, `SES-60` y `BIB-28` en `45`, `STA-88` y `STA-89` en `v20`).
- No entran 20 casos que un fichero de capítulo ya había ejecutado y que `45` o `v20` vuelven a dar por bloqueados con los datos de P3 (`BIB-64`, `BIB-108`, `BIB-209`, `HOM-19`, `PLN-65`, `PLN-66`, `PLN-82`, `PLN-85`, `SES-10`, `STA-37`, `STA-47`, `STA-49`, `STA-51`, `STA-66`, `STA-85`, `STA-135`, `STA-137`, `STA-160`, `TVM-16`, `TVM-17`): están ejecutados. Tampoco los 13 de umbral de Stats que `v20` cuenta como `N/A` con P3.
- El capítulo 16 lleva su cuenta en la bitácora; aquí solo entran `SEG-81` a `SEG-84`, que `45` y `v20` dejan bloqueados.
- Sin claves, tokens, códigos de emparejado ni datos personales.

## Lo que han cerrado las pasadas posteriores

**Primera tanda** (hasta `3d1a8805`): cuántas filas de la lista de antes (638: 149 `BLOQ`, 345 no ejecutados y 144 parciales) salieron porque una pasada ejecutó el caso o lo dejó en `N/A`. Salieron **70**, y la lista pasó de 638 a 568 filas viejas más 215 de los capítulos nuevos: 783.

| Pasada                                                                           | Casos que salen | De ellos `N/A`         | Por capítulo (prefijo)                                          | Efecto en otras filas viejas                                                                                                   | Casos de capítulos nuevos que cierra                                                                               |
| -------------------------------------------------------------------------------- | --------------- | ---------------------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------ |
| `40-biblioteca-vacia`                                                            | 24              | 1 (`ARM-130`)          | ARM 9, ALT 1, BIB 7, HOM 2, SES 2, STA 3                        | `BIB-52` queda en parcial hasta que `41` lo ejecuta entero                                                                     | 3 (`TVM-42`, `TVM-43`, `TVM-101`); `TRA-20` a parcial                                                              |
| `41-sin-claves`                                                                  | 21              | 2 (`BIB-56`, `INT-02`) | ARM 5, ALT 4, BIB 2, PLN 1, STA 1, INT 4, AJU 4                 | 40 filas de «no ejecutado» pasan a `BLOQ` (`clave de prueba`, `SCK-H1` o hub); `INT-12`, `AJU-103` y `AJU-108` pasan a parcial | 8 (`TLK-25`, `TLK-131`, `PAR-01`, `DAT-79`, `RES-30`, `RES-37`, `REC-01`, `REC-24`); `TLK-04` y `TLK-26` a parcial |
| `42-reloj`                                                                       | 25              | 0                      | HOM 8, PLN 8, SES 1, STA 4, AJU 4                               | 8 pasan a parcial: `ARM-70`, `HOM-116`, `HOM-167`, `PLN-88`, `PLN-89`, `STA-172`, `AJU-134`, `AJU-151`                         | 0 cerrados; `REC-10`, `TLK-01`, `TLK-02` y `TVM-124` a parcial                                                     |
| `v12` a `v16` (confirmaciones)                                                   | 0               | 0                      | —                                                               | Comprueban hallazgos por su número (`H`), no casos del plan                                                                    | 0                                                                                                                  |
| Ficheros de capítulo ampliados después (`23-integraciones.md`, `25-settings.md`) | 0               | 0                      | —                                                               | Sus filas «no ejecutado» coinciden con las de la lista anterior; los cambios son de `41` y `42`                                | 0                                                                                                                  |
| **Total**                                                                        | **70**          | **3**                  | ARM 14, ALT 5, BIB 9, HOM 10, PLN 9, SES 3, STA 8, INT 4, AJU 8 |                                                                                                                                |                                                                                                                    |

`41-sin-claves` ejecutó además `AJU-47`, `AJU-83`, `AJU-118` y `AJU-121`, que el fichero de Settings daba por `N/A`.

**Segunda tanda** (el cierre): de las 783 filas de la lista de `3d1a8805` salen **119** (112 ejecutadas y 7 `N/A`); quedan 664 filas viejas, a las que se suman 35 nuevas (31 del capítulo 27 y 4 del 16): **699**.

| Pasada                                     | Casos que salen | De ellos `N/A`                   | Por capítulo (prefijo)                                                                                 | Efecto en otras filas viejas                                                                                                                                                                      | Casos que entran o que se ejecutan fuera de la lista                                                                                                                      |
| ------------------------------------------ | --------------- | -------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `27-sync`, primera pasada (`.16`)          | 0               | 0                                | —                                                                                                      | `SYN-03` sigue no ejecutado                                                                                                                                                                       | 85 de 141 con resultado (76 OK, 2 FALLA, 4 ROCE, 1 `N/A`, 1 apuntado, 1 no concluyente); quedaban 12 `BLOQ` y 44 sin ejecutar                                             |
| `27-sync`, segunda pasada (`.18`, dos PCs) | 0               | 0                                | —                                                                                                      | —                                                                                                                                                                                                 | 112 de 141 con resultado (106 OK, 1 FALLA, 2 ROCE, 1 apuntado, 2 no concluyentes); entran 31 filas nuevas: 11 `BLOQ`, 17 no ejecutados y 3 parciales (`SYN-03` ya estaba) |
| `43-claves-inventadas` (`.17`)             | 35              | 1 (`PAR-04`)                     | AJU 11, INT 11, PAR 9, ARM 2, TLK 1, REC 1                                                             | `INT-05` y `AJU-100` pasan a parcial; los seis excluidos por el dueño pasan a «no ejecutado»; `INT-18` sigue `BLOQ` con otro motivo; otros 15 quedan `BLOQ` sin juegos y `v19` cierra 12 de ellos | —                                                                                                                                                                         |
| `44-varios-anos` (P2, `.17`)               | 29              | 1 (`HOM-131`)                    | STA 9, SES 6, HOM 5, BIB 3, TVM 2, DAT 2, ARM 1, REN 1                                                 | 6 pasan a parcial: `STA-25`, `STA-73`, `STA-95`, `PLN-139`, `TVM-40`, `RES-06`; `REN-14` sigue parcial con otro motivo                                                                            | Ejecuta `TLK-09`, `TLK-39` y `TLK-42`, que `22-talk.md` daba por `N/A` (pedían P2)                                                                                        |
| `v17` y `v18` (confirmaciones)             | 0               | 0                                | —                                                                                                      | Comprueban hallazgos (`INS-H1` a `INS-H4`, `V15-1`, `V15-3`, `SYN-H2`, `SYN-H5`…), no casos del plan                                                                                              | —                                                                                                                                                                         |
| `45-p3` (P3, `.18`)                        | 39              | 3 (`SES-17`, `SES-60`, `BIB-28`) | SES 11, PLN 8, BIB 7, STA 4, HOM 4, DAT 4, ARM 1                                                       | `TRA-02` pasa a parcial; `STA-26` a `BLOQ`; `SES-40` de `BLOQ` a «no ejecutado»; `PLN-138`, `SES-73`, `SES-75`, `SES-79` y `SES-82` siguen con otro motivo                                        | Ejecuta `DAT-13` (`N/A` en `28-datos.md`); deja «sin ver con P3» 20 casos ya ejecutados antes, que no entran                                                              |
| `v19-confirmaciones-m2` (`.19`)            | 0               | 0                                | —                                                                                                      | Comprueba hallazgos de P2 y P3 (`P2-H*`, `P3-H*`), no casos del plan                                                                                                                              | —                                                                                                                                                                         |
| `v19-confirmaciones-m1` (`.19`)            | 12              | 0                                | PAR 5, INT 4, ARM 1, STA 1, TLK 1                                                                      | `INT-84`, `INT-86` y `TLK-140` siguen `BLOQ` con otro motivo (los dos últimos piden una clave buena)                                                                                              | —                                                                                                                                                                         |
| `v20-confirmaciones-m2` (`.20`)            | 4               | 2 (`STA-88`, `STA-89`)           | STA 3, SES 1                                                                                           | 40 filas pasan a `BLOQ` (casi todas de «no ejecutado», sin ver con P3) y 14 siguen igual con otro motivo                                                                                          | Entran `SEG-81` a `SEG-84` (capítulo 16)                                                                                                                                  |
| `v21-confirmaciones-m1`                    | —               | —                                | —                                                                                                      | En curso; no estaba en el repositorio al rehacer este fichero                                                                                                                                     | —                                                                                                                                                                         |
| **Total**                                  | **119**         | **7**                            | SES 18, STA 17, INT 15, PAR 14, AJU 11, BIB 10, HOM 9, PLN 8, DAT 6, ARM 5, TLK 2, TVM 2, REC 1, REN 1 |                                                                                                                                                                                                   |                                                                                                                                                                           |

## Resumen

Total: **699 filas**: 236 `BLOQ`, 277 no ejecutados y 186 parciales. **No ejecutables aquí: 120. Ejecutables, no ejecutados: 579.** La tabla por parte y motivo está al final.

Por capítulo (`BLOQ` / no ejecutados / parciales): 10 Instalación, 8 / 0 / 2; 11 Armazón, 16 / 18 / 11; 12 Alta, 3 / 2 / 17; 13 Escaneo, 0 / 0 / 7; 14 Biblioteca, 50 / 0 / 24; 15 Home, 10 / 32 / 36; 16 Seguimiento, 4 / 0 / 0; 17 Emuladores, 3 / 1 / 0; 18 Overlay, 5 / 2 / 4; 19 Plan, 12 / 23 / 16; 20 Sessions, 19 / 1 / 14; 21 Stats, 32 / 23 / 4; 22 Talk, 18 / 11 / 12; 23 Integraciones, 7 / 47 / 2; 24 Partidas, 4 / 20 / 0; 25 Ajustes, 4 / 38 / 7; 26 Modo TV, 10 / 5 / 11; 27 Sync, 11 / 18 / 3; 28 Datos, 20 / 35 / 3; 29 Resistencia, 0 / 1 / 3; 30 Rendimiento, 0 / 0 / 2; 31 Transversales, 0 / 0 / 6; 32 Recorridos, 0 / 0 / 2.

## Cierre de la campaña

La prueba a fondo cierra el 2026-12-02 con la compilación `.20`. La lista de «Segunda pasada: en qué orden montar cada estado» de la versión anterior ya no aplica: casi todo lo que pedía montar se montó. Lo que existe al cerrar, y que las filas de abajo dan por sabido:

- **El generador de personas existe** (`scripts/playtest/generador/`: `generar.ts`, `comprobar.ts`, `cargar-persona.ps1`). P2 (420 juegos, años de datos, dos equipos más) y P3 (casos límite) se cargaron en `afterplay-playtest-2` en `44`, `45`, `v19` y `v20`. Lo que queda de datos pide variantes que el generador no trae.
- **Las dos máquinas están emparejadas** con el hub desechable que corre en `afterplay-dev`, con el reenvío de puerto de `27-sync.md`; la web móvil hace de tercer cliente. Siguen prohibidos `hub:dev`, `hub:dev:smoke`, `dev:pwa:hub`, cualquier `wrangler deploy` y tocar el hub compartido.
- **Claves inventadas**: el dueño permitió el 2026-12-02 teclearlas en el punto `25-app-v14-sin-claves`; `43` y `v19` las usaron (con el fichero `hosts` tapando los servicios y un S3 falso). Solo seis casos tocan sus claves reales o lo necesitan a él y quedan fuera por decisión suya.
- **`SCK-H1` está arreglado** (`v19`): sin claves de IGDB se añade un juego a mano, así que los casos que esperaban un juego sin claves ya no tienen ese bloqueo.
- **La base se puede bloquear y truncar** con el método de `29-resistencia.md` (`RES-21`, `RES-25`), y el «Quit» de la bandeja se pulsa con ratón de verdad (`v19`, `v20`).
- **Siguen sin existir**: mando físico, lector de QR, captura de vídeo o de audio, pantalla táctil, segundo monitor, otra resolución, Claude Code con la sesión del dueño, una versión publicada para el actualizador, una forma de provocar un 429, una respuesta mal formada o lenta, y tiempo real seguido de horas.

## No ejecutables aquí

Lo que no se puede pasar con lo que existe: necesita al dueño o sus claves reales, Claude Code con su sesión, una versión publicada, hardware o capturas que el banco no tiene, horas de tiempo real, un gesto que el conductor no puede hacer, un fallo de servicio que no se puede provocar o cambiar el hub compartido. **120 casos**: 51 `BLOQ`, 45 no ejecutados y 24 parciales. Por motivo: El dueño o sus claves reales 9; Claude Code con la sesión del dueño 15; Logros reales de Steam o de emuladores 14; Una versión publicada (actualizador) 4; Un mando físico 3; Un lector de QR 1; Captura de vídeo o de audio 12; Esperas de 10 minutos a 8 horas 16; Gestos que el conductor no puede hacer 23; Fallos de un servicio que no se pueden provocar 9; Pantalla o entorno que la máquina no da 7; Cambiar el hub compartido de afterplay-dev 7.

### El dueño o sus claves reales (9)

Los seis que el dueño dejó fuera el 2026-12-02 (`INT-06`, `INT-07`, `INT-65`, `INT-85`, `STA-117`, `TLK-143`) más tres que solo se pasan con una clave buena o con su cuenta: `INT-86` y `TLK-140` (`v19` lo dice expresamente) y `TLK-136` (saldo agotado). 3 `BLOQ`, 6 no ejecutados y 0 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                                                |
| --------- | ---- | --- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `STA-117` | 21   | 2   | no ejecutado | Quitar la clave real de Anthropic con el Player DNA ya generado. Excluido por el dueño (`43`).                                                        |
| `TLK-136` | 22   | 3   | BLOQ         | El dueño no ha provocado el saldo agotado de su cuenta de Anthropic.                                                                                  |
| `TLK-140` | 22   | 2   | BLOQ         | «Regenerate» pide una ficha de DNA anterior, que solo sale de una lectura buena; pide una clave buena. Visto el error con la clave inventada. (`v19`) |
| `TLK-143` | 22   | 2   | no ejecutado | Borrar la clave real con un perfil ya generado. Excluido por el dueño (`43`).                                                                         |
| `INT-06`  | 23   | 2   | no ejecutado | Pulsar «Show values» con las claves reales a la vista. Excluido por el dueño (`43`).                                                                  |
| `INT-07`  | 23   | 2   | no ejecutado | Mirar con las herramientas de desarrollo si la ventana guarda las claves reales en memoria. Excluido por el dueño (`43`).                             |
| `INT-65`  | 23   | 2   | no ejecutado | El dueño pone su perfil de Steam en privado y se pulsa «Sync now». Excluido por el dueño (`43`).                                                      |
| `INT-85`  | 23   | 1   | no ejecutado | El dueño desbloquea un logro retro real con el emulador vigilado. Excluido por el dueño (`43`).                                                       |
| `INT-86`  | 23   | 2   | BLOQ         | Con una clave inventada no hay pasada buena de RetroAchievements ni `ra-state.json` que borrar; pide una clave buena. (`v19`)                         |

### Claude Code con la sesión del dueño (15)

Piden Claude Code instalado en la máquina y con la sesión del dueño (requisito `PA-06` de `22-talk.md`). 15 `BLOQ`, 0 no ejecutados y 0 parciales.

| Caso      | Cap. | P   | Estado | Motivo                                                                      |
| --------- | ---- | --- | ------ | --------------------------------------------------------------------------- |
| `TLK-113` | 22   | 1   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |
| `TLK-114` | 22   | 1   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |
| `TLK-115` | 22   | 1   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |
| `TLK-116` | 22   | 2   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |
| `TLK-117` | 22   | 2   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |
| `TLK-118` | 22   | 1   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |
| `TLK-119` | 22   | 2   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |
| `TLK-120` | 22   | 2   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |
| `TLK-121` | 22   | 1   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |
| `TLK-122` | 22   | 1   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |
| `TLK-123` | 22   | 2   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |
| `TLK-124` | 22   | 2   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |
| `TLK-125` | 22   | 2   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |
| `TLK-126` | 22   | 2   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |
| `TLK-127` | 22   | 3   | BLOQ   | PA-06: no hay Claude Code instalado ni la sesión del dueño en esta máquina. |

### Logros reales de Steam o de emuladores (14)

Piden desbloquear logros reales en Steam o con un emulador de Steam en la cuenta del dueño; ninguno de esos juegos está en el banco. 0 `BLOQ`, 14 no ejecutados y 0 parciales.

| Caso     | Cap. | P   | Estado       | Motivo                                                                                                                        |
| -------- | ---- | --- | ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `INT-69` | 23   | 1   | no ejecutado | Pide desbloquear un logro real en Steam, jugar un juego con logros, ficheros de emuladores de Steam o la clave de Steam mala. |
| `INT-70` | 23   | 1   | no ejecutado | Ídem INT-69.                                                                                                                  |
| `INT-71` | 23   | 2   | no ejecutado | Ídem INT-69.                                                                                                                  |
| `INT-72` | 23   | 2   | no ejecutado | Ídem INT-69.                                                                                                                  |
| `INT-73` | 23   | 2   | no ejecutado | Ídem INT-69.                                                                                                                  |
| `INT-74` | 23   | 2   | no ejecutado | Ídem INT-69.                                                                                                                  |
| `INT-75` | 23   | 2   | no ejecutado | Ídem INT-69.                                                                                                                  |
| `INT-76` | 23   | 2   | no ejecutado | Ídem INT-69.                                                                                                                  |
| `INT-77` | 23   | 2   | no ejecutado | Ídem INT-69.                                                                                                                  |
| `INT-78` | 23   | 2   | no ejecutado | Ídem INT-69.                                                                                                                  |
| `INT-79` | 23   | 2   | no ejecutado | Ídem INT-69.                                                                                                                  |
| `INT-80` | 23   | 3   | no ejecutado | Ídem INT-69.                                                                                                                  |
| `INT-81` | 23   | 2   | no ejecutado | Ídem INT-69.                                                                                                                  |
| `INT-82` | 23   | 3   | no ejecutado | Ídem INT-69.                                                                                                                  |

### Una versión publicada (actualizador) (4)

El actualizador no encuentra nada que instalar («No published versions on GitHub»). `INS-47` pide además 6 h reales. 4 `BLOQ`, 0 no ejecutados y 0 parciales.

| Caso     | Cap. | P   | Estado | Motivo                                                                                                    |
| -------- | ---- | --- | ------ | --------------------------------------------------------------------------------------------------------- |
| `INS-44` | 10   | 2   | BLOQ   | El actualizador no tiene versiones publicadas que encontrar y no se monta un servidor de actualizaciones. |
| `INS-45` | 10   | 1   | BLOQ   | Depende de `INS-44` (y de un juego).                                                                      |
| `INS-46` | 10   | 2   | BLOQ   | Depende de `INS-44`.                                                                                      |
| `INS-47` | 10   | 3   | BLOQ   | Depende de `INS-44` y de 6 h de tiempo real.                                                              |

### Un mando físico (3)

Solo existe el mando simulado desde la página (`26-tv.md`); no hay entrada de mando real por Windows. 2 `BLOQ`, 0 no ejecutados y 1 parcial.

| Caso      | Cap. | P   | Estado  | Motivo                                                                                                     |
| --------- | ---- | --- | ------- | ---------------------------------------------------------------------------------------------------------- |
| `BIB-170` | 14   | 2   | BLOQ    | Sin mando físico ni sesiones medidas con mando; el juego solo enseña «Mostly on keyboard and mouse: 100%». |
| `OVL-31`  | 18   | 2   | BLOQ    | Sin mando (README §4.10).                                                                                  |
| `TVM-132` | 26   | 2   | parcial | Parcial: con mando simulado, no con un mando real.                                                         |

### Un lector de QR (1)

0 `BLOQ`, 1 no ejecutado y 0 parciales.

| Caso     | Cap. | P   | Estado       | Motivo                                                               |
| -------- | ---- | --- | ------------ | -------------------------------------------------------------------- |
| `SYN-25` | 27   | 3   | no ejecutado | Leer el QR en el anfitrión con un lector; no hay lector en el banco. |

### Captura de vídeo o de audio (12)

Destellos y animaciones de menos de un segundo, y sonido: las capturas de Hyper-V no bajan de 0,5 s y pueden enseñar un fotograma viejo; no hay captura de audio. 2 `BLOQ`, 2 no ejecutados y 8 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                              |
| --------- | ---- | --- | ------------ | --------------------------------------------------------------------------------------------------- |
| `ARM-20`  | 11   | 3   | parcial      | Sin vídeo; las secciones de Settings entre sí no se midieron.                                       |
| `ALT-128` | 12   | 2   | parcial      | No se pudo ver ningún destello.                                                                     |
| `HOM-23`  | 15   | 2   | parcial      | No se vio el cierre animado.                                                                        |
| `HOM-133` | 15   | 2   | parcial      | No se midió el 0,9 s.                                                                               |
| `HOM-137` | 15   | 2   | parcial      | No se vio la duración de las chispas al terminar un juego.                                          |
| `OVL-19`  | 18   | 1   | parcial      | Parcial: las capturas de Hyper-V no bajan de 0,5 s; un fogonazo negro de 100 ms no se habría visto. |
| `TVM-41`  | 26   | 2   | no ejecutado | No se capturó el fundido del fondo.                                                                 |
| `TVM-109` | 26   | 2   | parcial      | Parcial: las chispas ~700 ms después de la primera sesión no se miraron.                            |
| `TVM-113` | 26   | 3   | BLOQ         | No hay captura de audio de la máquina (categoría `mando` no aplica: es de entorno).                 |
| `TVM-114` | 26   | 2   | BLOQ         | Ídem: no se pudo oír el fundido de la música.                                                       |
| `SYN-34`  | 27   | 3   | no ejecutado | Pide vídeo del corte de color; el conductor no lo ve.                                               |
| `TRA-17`  | 31   | 2   | parcial      | Parcial: Hyper-V puede enseñar un fotograma viejo; un destello de menos de 0,3 s se escaparía.      |

### Esperas de 10 minutos a 8 horas (16)

Piden tiempo real seguido: el reloj movido no alarga una sesión (107 min de salto dieron 34 s) ni adelanta los tics de cada hora. 4 `BLOQ`, 10 no ejecutados y 2 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                                          |
| --------- | ---- | --- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `ARM-43`  | 11   | 2   | BLOQ         | Hace falta una sesión de más de 1 h y no se mueve el reloj.                                                                                     |
| `OVL-43`  | 18   | 1   | no ejecutado | Pide 1 h 47 min seguidos de sesión real: mover el reloj no alarga la duración (34 s en 107 min).                                                |
| `TLK-03`  | 22   | 1   | no ejecutado | Necesita reloj y hasta 60 min de espera (visto en parte en `42-reloj`).                                                                         |
| `INT-96`  | 23   | 2   | no ejecutado | Pide refrescos repetidos y esperar horas (límite de peticiones).                                                                                |
| `INT-97`  | 23   | 2   | no ejecutado | Ídem INT-96.                                                                                                                                    |
| `INT-110` | 23   | 2   | no ejecutado | Pide esperar una hora de tics.                                                                                                                  |
| `SYN-40`  | 27   | 2   | no ejecutado | Corte de 12 min; no cupo (el reintento ya se vio con cortes cortos).                                                                            |
| `SYN-101` | 27   | 1   | no ejecutado | Necesita 10–12 min de juego o de pestaña en segundo plano; no cupo.                                                                             |
| `SYN-110` | 27   | 3   | no ejecutado | Necesita 10–12 min de juego o de pestaña en segundo plano; no cupo.                                                                             |
| `SYN-111` | 27   | 2   | no ejecutado | Necesita 10–12 min de juego o de pestaña en segundo plano; no cupo.                                                                             |
| `SYN-140` | 27   | 1   | no ejecutado | Corte de 30 min; no cupo (la recuperación ya se vio con cortes cortos).                                                                         |
| `DAT-07`  | 28   | 1   | BLOQ         | Pide una sesión abierta desde anteayer con el reloj movido: la duración no sale del reloj de pared (107 min de salto dieron 34 s).              |
| `DAT-69`  | 28   | 1   | BLOQ         | El tic de cada hora cuenta tiempo real: mover el reloj no lo adelanta (README §4.7) y esperar una hora seguida no se hizo.                      |
| `DAT-72`  | 28   | 2   | BLOQ         | Pide pasar por el cambio de hora real de octubre con la copia de las 02:30; hace falta que el reloj corra 90 min por la transición. No se hizo. |
| `RES-18`  | 29   | 2   | parcial      | Parcial: versión de 4 min con la pantalla bloqueada; no se hizo la de 8 h.                                                                      |
| `REN-07`  | 30   | 2   | parcial      | Parcial: memoria estable en 1 h (+2,2 %); las 8 h no se hicieron.                                                                               |

### Gestos que el conductor no puede hacer (23)

Pasar el ratón y leer un tooltip, dos pestañas a la vez, acciones de milisegundos o de menos de un segundo, y el foco con el conductor enganchado (está emulado). 7 `BLOQ`, 8 no ejecutados y 8 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                         |
| --------- | ---- | --- | ------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `ARM-50`  | 11   | 3   | parcial      | Con el conductor enganchado la página no se estrangula al minimizarse; no reproduce el caso real.                              |
| `ARM-73`  | 11   | 2   | parcial      | No se probó un clic sin movimiento ni se midieron los 420 ms.                                                                  |
| `ARM-80`  | 11   | 2   | BLOQ         | Con el conductor enganchado el foco de la página está emulado y no se ven los eventos de foco; sin…                            |
| `ESC-25`  | 13   | 2   | parcial      | No se pudo abrir la pantalla de escaneo a los 10 s exactos: la fila estaba ya a los 22 s del arranque.                         |
| `BIB-45`  | 14   | 3   | parcial      | El tooltip «Double-click to reset» sobre la pista no salió en dos intentos.                                                    |
| `BIB-115` | 14   | 2   | parcial      | El tooltip de «Open install folder» deshabilitado no se pudo leer.                                                             |
| `BIB-154` | 14   | 2   | BLOQ         | El ratón sobre el edificio no mostró ninguna tarjeta ni nada medible por el conductor.                                         |
| `BIB-155` | 14   | 2   | BLOQ         | El ratón sobre el edificio no mostró ninguna tarjeta ni nada medible por el conductor.                                         |
| `BIB-156` | 14   | 2   | BLOQ         | El ratón sobre el edificio no mostró ninguna tarjeta ni nada medible por el conductor.                                         |
| `BIB-173` | 14   | 2   | parcial      | En la fila viva «Delete session» está desactivado; tooltip no visto.                                                           |
| `BIB-176` | 14   | 2   | parcial      | Tooltips no leídos.                                                                                                            |
| `HOM-80`  | 15   | 2   | no ejecutado | Banco: pide arrastrar o abrir otra pieza justo tras soltar (milisegundos); el conductor no lo puede cronometrar.               |
| `HOM-141` | 15   | 3   | no ejecutado | Banco: pide pulsar en el primer segundo tras recargar; el conductor tarda más de 1 s en volver a engancharse.                  |
| `PLN-50`  | 19   | 2   | no ejecutado | Banco: soltar y volver a agarrar al instante, con capturas cada 50 ms, no se pudo hacer con el conductor.                      |
| `SES-44`  | 20   | 2   | parcial      | No se vio el tooltip «N sessions».                                                                                             |
| `SES-78`  | 20   | 3   | BLOQ         | En 3 posiciones del Diary no se vio ningún `data-marked` en el edificio; no se pudo distinguir si es un fallo o del conductor. |
| `STA-36`  | 21   | 1   | BLOQ         | Sin ver con P3 (`v20`). Antes: El conductor desplaza la página al pasar el ratón y la ficha no se capturó.                     |
| `STA-173` | 21   | 2   | no ejecutado | La ficha del mapa no se pudo capturar con el conductor.                                                                        |
| `PAR-52`  | 24   | 2   | BLOQ         | «Restore for real» escribe en milisegundos; lanzar el juego dentro de esa ventana no es posible con el conductor.              |
| `AJU-58`  | 25   | 3   | no ejecutado | Pide pasar el ratón por la barra de imágenes y no se localizó el tramo con el conductor.                                       |
| `SYN-42`  | 27   | 1   | no ejecutado | «Quit» antes de 1 s tras una nota; con el conductor la salida está a varios pasos.                                             |
| `SYN-104` | 27   | 2   | no ejecutado | Dos pestañas de la web; el conductor se engancha a la primera.                                                                 |
| `SYN-107` | 27   | 2   | no ejecutado | Dos pestañas de la web; el conductor se engancha a la primera.                                                                 |

### Fallos de un servicio que no se pueden provocar (9)

Un 429 o 529, una respuesta mal formada, lenta o colgada (Windows rechaza al instante lo bloqueado), un disco lleno hasta el error visible o un corte a mitad de una pasada o de una copia. 4 `BLOQ`, 3 no ejecutados y 2 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                                |
| --------- | ---- | --- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `ARM-139` | 11   | 3   | no ejecutado | Ctrl Intro con IGDB lento: añade al Plan.                                                                                             |
| `ARM-155` | 11   | 3   | BLOQ         | No se puede retrasar la respuesta de Claude más de 8 s sin gastar.                                                                    |
| `ARM-156` | 11   | 3   | BLOQ         | No se puede forzar un 429 o 529.                                                                                                      |
| `ARM-159` | 11   | 3   | BLOQ         | No se puede forzar una respuesta mal formada.                                                                                         |
| `INT-31`  | 23   | 2   | BLOQ         | El cortafuegos rechaza al instante; no se puede medir el tope de 10 s por petición.                                                   |
| `INT-68`  | 23   | 2   | no ejecutado | No se forzó un fallo en medio de una pasada que luego se parara.                                                                      |
| `INT-92`  | 23   | 2   | no ejecutado | Pide un 429 de la tienda de Steam que no se puede provocar; `INT-93` lo enseñó con otra causa.                                        |
| `RES-06`  | 29   | 2   | parcial      | Ningún corte cayó dentro de la copia: sigue sin poderse provocar una copia a medias (la base de 4,7 MB se copia en milésimas). (`44`) |
| `RES-12`  | 29   | 1   | parcial      | Parcial: con 0 B libres no se pudo provocar el error visible (la nota cabe en el `-wal`).                                             |

### Pantalla o entorno que la máquina no da (7)

La máquina solo ofrece 1920×1080, una pantalla, sin táctil; la pantalla de bloqueo no enseña la bandeja; «Animation effects» apagado no llega a la ventana (`OVL-30`); no hay un juego a pantalla completa de verdad. 4 `BLOQ`, 0 no ejecutados y 3 parciales.

| Caso     | Cap. | P   | Estado  | Motivo                                                                                                                                                                |
| -------- | ---- | --- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `INS-33` | 10   | 2   | BLOQ    | El adaptador de vídeo de la máquina no admite otro modo que 1920×1080 (`ChangeDisplaySettings` devuelve «modo no válido» con 1280×720, 1280×768 y 1024×768).          |
| `HOM-79` | 15   | 3   | BLOQ    | La máquina no tiene pantalla táctil.                                                                                                                                  |
| `OVL-22` | 18   | 2   | parcial | Parcial: el juego falso con `fullscreen=1` solo pinta 640×360; no se probó sobre un juego a pantalla completa real.                                                   |
| `OVL-30` | 18   | 2   | BLOQ    | Con «Animation effects» de Windows apagado y la app reiniciada, `prefers-reduced-motion` sigue en falso en la ventana principal: no hay modo de ver la entrada corta… |
| `OVL-32` | 18   | 3   | BLOQ    | La máquina tiene una sola pantalla.                                                                                                                                   |
| `OVL-37` | 18   | 2   | parcial | Parcial: el texto del icono durante el bloqueo no se vio (la pantalla de bloqueo no enseña la bandeja).                                                               |
| `TRA-12` | 31   | 2   | parcial | Parcial: la máquina solo ofrece 1920×1080; no se pudo bajar la resolución.                                                                                            |

### Cambiar el hub compartido de `afterplay-dev` (7)

Mover el reloj del hub, montarlo sin `HUB_SECRETS_KEY` o recompilar su web: el hub corre en `afterplay-dev`, que comparten los e2e de otros. 6 `BLOQ`, 1 no ejecutado y 0 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                         |
| --------- | ---- | --- | ------------ | ------------------------------------------------------------------------------ |
| `SYN-46`  | 27   | 2   | BLOQ         | Pide montar el hub sin `HUB_SECRETS_KEY`; el hub de pruebas no se reconfigura. |
| `SYN-112` | 27   | 1   | BLOQ         | Pide mover el reloj del hub, que está en `afterplay-dev` y comparten los e2e.  |
| `SYN-128` | 27   | 3   | no ejecutado | Recompilar la web del hub; no se toca el hub.                                  |
| `SYN-133` | 27   | 2   | BLOQ         | Pide mover el reloj del hub, que está en `afterplay-dev` y comparten los e2e.  |
| `SYN-134` | 27   | 3   | BLOQ         | Pide mover el reloj del hub, que está en `afterplay-dev` y comparten los e2e.  |
| `SYN-135` | 27   | 1   | BLOQ         | Pide mover el reloj del hub, que está en `afterplay-dev` y comparten los e2e.  |
| `SYN-136` | 27   | 1   | BLOQ         | Pide mover el reloj del hub, que está en `afterplay-dev` y comparten los e2e.  |

## Ejecutables, no ejecutados

**El dueño decidió el 2026-12-02 no perseguirlos.** Se podrían pasar con lo que existe y con esfuerzo: casos de P2 y P3 que piden una variante de datos o un gesto, restos de reloj, parciales a los que les falta una observación, casos con claves inventadas que no se llegaron a pasar, montajes de juegos concretos, llamadas a la IA. Quedan aquí como registro de lo que no se probó. **579 casos**: 185 `BLOQ`, 232 no ejecutados y 162 parciales. Por motivo: Datos de P2 o P3: varios años, varios equipos, logros 70; Montar juegos o datos concretos 112; Reloj del sistema y radar de sagas 66; Gesto real, diálogo nativo o «Quit» de la bandeja 47; Llamadas a la IA (gastan) 38; Bloquear o dañar la base, quitar permisos o el disco 29; Claves inventadas y el S3 falso 29; Hub de pruebas y dos dispositivos 20; Cortar la red o un servicio 18; Ajustes y entorno de Windows 25; Lo que prohibía una regla de la pasada 23; Una base 1.x sintética 13; Parcial: falta una observación 44; Parcial: el fichero no dice qué falta 17; No se llegó por tiempo 16; Caso mal planteado o que ya no aplica 12.

### Datos de P2 o P3: varios años, varios equipos, logros (70)

El generador ya existe (`scripts/playtest/generador/`: `generar.ts`, `comprobar.ts`, `cargar-persona.ps1`) y las pasadas `44`, `45`, `v19` y `v20` lo usaron. Lo que queda pide una variante de P2 o P3 que el generador aún no trae (un dato concreto, logros, un segundo playthrough a la vez, más años) o un gesto sobre esos datos. 54 `BLOQ`, 4 no ejecutados y 12 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                                                                      |
| --------- | ---- | --- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ARM-117` | 11   | 2   | BLOQ         | Hacen falta más de 40 juegos con una letra común y uno en el Plan.                                                                                                          |
| `BIB-69`  | 14   | 1   | BLOQ         | Sin ver con P3 (`v20`). Antes: Exige un juego creado ya Beaten sin `started`.                                                                                               |
| `BIB-129` | 14   | 2   | BLOQ         | Exige un dispositivo con el juego instalado solo en otro PC (datos P2); la base de esta máquina tiene un único dispositivo.                                                 |
| `BIB-188` | 14   | 2   | BLOQ         | Solo hay 2 días de luces; no hay un juego con varias temporadas (datos P2).                                                                                                 |
| `BIB-192` | 14   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Exige una sesión con precisión de mes (P3).                                                                                                  |
| `BIB-212` | 14   | 2   | parcial      | Sin ver con P3 (`v20`). Antes: No se puede crear un título con espacios en los bordes (Edit game los recorta).                                                              |
| `BIB-222` | 14   | 1   | BLOQ         | Exige dos playthroughs activos a la vez (P3).                                                                                                                               |
| `BIB-238` | 14   | 2   | BLOQ         | Exige un «Latest achievement» en Home; ningún juego tiene logros desbloqueados.                                                                                             |
| `BIB-239` | 14   | 2   | BLOQ         | Ningún juego con más de 12 logros tiene alguno desbloqueado.                                                                                                                |
| `BIB-240` | 14   | 3   | BLOQ         | Ídem BIB-239.                                                                                                                                                               |
| `HOM-95`  | 15   | 2   | parcial      | Sin ver con P3 (`v20`). Antes: No se comprobó el parpadeo del logro.                                                                                                        |
| `HOM-120` | 15   | 2   | parcial      | Sin ver con P3 (`v20`). Antes: No hay un lomo de 10 h este año.                                                                                                             |
| `HOM-121` | 15   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Montaje: pide terminados de 26 h y 27 h este año.                                                                                            |
| `HOM-122` | 15   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Montaje: pide terminados de 6 h y 6,5 h este año.                                                                                            |
| `HOM-123` | 15   | 2   | parcial      | Sin ver con P3 (`v20`). Antes: No hay una losa de 100 h (240 px).                                                                                                           |
| `HOM-125` | 15   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Montaje: con menos de 5 sesiones de 5 min medidas las cajas caen siempre en semanas, nunca en tardes.                                        |
| `HOM-132` | 15   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Banco: pide una fila de eventos construida a mano (completed y luego started en el mismo playthrough).                                       |
| `HOM-153` | 15   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Banco: pide todos los terminados sin fecha; con terminados fechados el aviso sale de otra forma.                                             |
| `HOM-158` | 15   | 3   | BLOQ         | Sin ver con P3 (`v20`). Antes: Montaje: pide un terminado dos veces, emulado y con todos los logros; se vio solo una caja.                                                  |
| `HOM-159` | 15   | 3   | BLOQ         | Sin ver con P3 (`v20`). Antes: Montaje: pide más de 16 años de terminados.                                                                                                  |
| `SEG-81`  | 16   | 2   | BLOQ         | Requieren hover con el ratón, relojes, zona horaria, el juego falso con cronómetro, una clave de IA (gasta) o variantes de datos que P3 no trae. (`v20`)                    |
| `SEG-82`  | 16   | 2   | BLOQ         | Requieren hover con el ratón, relojes, zona horaria, el juego falso con cronómetro, una clave de IA (gasta) o variantes de datos que P3 no trae. (`v20`)                    |
| `SEG-83`  | 16   | 2   | BLOQ         | Requieren hover con el ratón, relojes, zona horaria, el juego falso con cronómetro, una clave de IA (gasta) o variantes de datos que P3 no trae. (`v20`)                    |
| `SEG-84`  | 16   | 2   | BLOQ         | Requieren hover con el ratón, relojes, zona horaria, el juego falso con cronómetro, una clave de IA (gasta) o variantes de datos que P3 no trae. (`v20`)                    |
| `PLN-63`  | 19   | 3   | BLOQ         | Sin ver con P3 (`v20`). Antes: Necesita dos fijados con el mismo `planPinnedAt` (P3). No se pudo preparar con la interfaz.                                                  |
| `PLN-79`  | 19   | 1   | BLOQ         | Sin ver con P3 (`v20`). Antes: Sin juego de mes: ningún juego del catálogo probado tenía precisión de mes.                                                                  |
| `PLN-83`  | 19   | 2   | parcial      | Sin ver con P3 (`v20`). Antes: No se probó con uno del radar.                                                                                                               |
| `PLN-138` | 19   | 2   | no ejecutado | Volver con «Back to Plan» desde la fila 50; no se llegó en `44` y con P3 no hay filas suficientes. (`45`)                                                                   |
| `PLN-139` | 19   | 2   | parcial      | Plan con 60: baja hasta el fondo (7144 px); 203 fotogramas, p95 17 ms, máximo 162 ms (2 de más de 100 ms, a la mitad del recorrido). (`44`)                                 |
| `SES-30`  | 20   | 2   | BLOQ         | Ninguna sesión de la máquina tiene logros desbloqueados.                                                                                                                    |
| `SES-34`  | 20   | 2   | BLOQ         | Igual que SES-33 (precisión año).                                                                                                                                           |
| `SES-40`  | 20   | 3   | no ejecutado | No se llegó en `44` y P3 no lo ejercita. (`45`)                                                                                                                             |
| `SES-73`  | 20   | 1   | BLOQ         | Sin ver con P3 (`45`). Antes: Exige P3 (borde entre dos tramos del Diary).                                                                                                  |
| `SES-75`  | 20   | 2   | BLOQ         | Sin ver con P3 (`45`). Antes: Sin logros en la máquina no sale «What happened» con logros (los carteles «Finished …» sí salen).                                             |
| `SES-77`  | 20   | 3   | BLOQ         | Sin logros.                                                                                                                                                                 |
| `SES-79`  | 20   | 2   | BLOQ         | Sin ver con P3 (`45`). Antes: No hay una sesión de lunes a las 02:00. El mismo mecanismo se ve en SES-134 y SES-135.                                                        |
| `SES-82`  | 20   | 3   | parcial      | Sin ver con P3 (`45`). Antes: No se pudieron terminar los dos el mismo día ni había logros del mismo nombre.                                                                |
| `STA-25`  | 21   | 2   | parcial      | Con OTRO-PC elegido, la etiqueta añade «· OTRO-PC» y las horas son solo las suyas (2021: `0m`, porque OTRO-PC solo jugó en 2023 y 2024). (`44`)                             |
| `STA-26`  | 21   | 2   | BLOQ         | Sin ver con P2 ni con P3 (`44`, `45`). Antes: hace falta un segundo PC con sesiones.                                                                                        |
| `STA-31`  | 21   | 2   | no ejecutado | Variante de solo dos años con datos: no se puede montar.                                                                                                                    |
| `STA-38`  | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Hace falta un maratón a caballo de dos años y reloj.                                                                                         |
| `STA-44`  | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Variante de 19 sesiones: no se puede montar.                                                                                                 |
| `STA-45`  | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Variante de 20 sesiones: no se puede montar.                                                                                                 |
| `STA-46`  | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Hace falta un jugador de 22:00 a 02:00.                                                                                                      |
| `STA-48`  | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Variante de 50 logros: no hay ninguno.                                                                                                       |
| `STA-58`  | 21   | 3   | BLOQ         | Sin ver con P3 (`v20`). Antes: Hace falta un juego que sale justo a los 5 años de jugarlo.                                                                                  |
| `STA-59`  | 21   | 3   | BLOQ         | Sin ver con P3 (`v20`). Antes: Hace falta un juego jugado antes de su salida.                                                                                               |
| `STA-62`  | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`); en `45` salió a medias («1/2» en «Finished» con 9 finales). Antes: hacen falta muchos terminados.                                                   |
| `STA-67`  | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Neto 0: no hay forma de montarlo.                                                                                                            |
| `STA-69`  | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Hace falta un juego añadido con «completado en 2015».                                                                                        |
| `STA-73`  | 21   | 2   | parcial      | El capítulo «Your machines, your habits» está en Overview › When you played (no en You): `91 %` AP-PLAYTEST-2, `7 %` OTRO-PC, `2 %` BOLSILLO, con la mediana… (`44`)        |
| `STA-84`  | 21   | 3   | BLOQ         | Sin ver con P3 (`v20`). Antes: B2 no se pinta.                                                                                                                              |
| `STA-92`  | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Sin logros no hay vitrina.                                                                                                                   |
| `STA-93`  | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Sin logros no hay «Almost there».                                                                                                            |
| `STA-94`  | 21   | 3   | BLOQ         | Sin ver con P3 (`v20`). Antes: Sin logros no hay «Almost there».                                                                                                            |
| `STA-101` | 21   | 2   | no ejecutado | Hay 16 juegos empezados.                                                                                                                                                    |
| `STA-122` | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: como `STA-121`, Compare con varios años.                                                                                                     |
| `STA-141` | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: No hay un relato v5.                                                                                                                         |
| `STA-154` | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Hace falta un juego de otro año.                                                                                                             |
| `STA-156` | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Hace falta fabricar proporciones de horas nocturnas.                                                                                         |
| `STA-162` | 21   | 3   | BLOQ         | Sin ver con P3 (`v20`). Antes: A6 y F1 no tienen filas sin juego en esta máquina.                                                                                           |
| `TVM-40`  | 26   | 2   | parcial      | Home de TV: «Playing · games in progress 12» (hay 70 Playing; el 12 es lo que cabe), «Recently played 12». Rótulo ambiguo. (`44`)                                           |
| `DAT-02`  | 28   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: No hay endless con estado a mano ni un segundo playthrough activo preparado; «Add manual playthrough» está dentro de «Edit» y no se condujo. |
| `DAT-10`  | 28   | 1   | BLOQ         | Sin ver con P3 (`v20`). Antes: No hay endless con estado a mano ni un segundo playthrough activo preparado; «Add manual playthrough» está dentro de «Edit» y no se condujo. |
| `DAT-93`  | 28   | 1   | BLOQ         | Sin ver con P3 (`v20`). Antes: Bases generadas P2 y P3: el repositorio no trae el generador (`§6.6`).                                                                       |
| `DAT-95`  | 28   | 2   | BLOQ         | Bases generadas P2 y P3: cuando se apuntó, el repositorio no traía el generador (`§6.6`); ya existe y `44` no pasó este caso.                                               |
| `DAT-97`  | 28   | 1   | BLOQ         | Bases generadas P2 y P3: cuando se apuntó, el repositorio no traía el generador (`§6.6`); ya existe y `44` no pasó este caso.                                               |
| `DAT-98`  | 28   | 1   | BLOQ         | Bases generadas P2 y P3: cuando se apuntó, el repositorio no traía el generador (`§6.6`); ya existe y `44` no pasó este caso.                                               |
| `REN-14`  | 30   | 2   | parcial      | Disco con P2: sin techo visible; las carpetas grandes son de la biblioteca anterior, no de P2. (`44`)                                                                       |
| `TRA-02`  | 31   | 1   | parcial      | Los textos con el título de 150 caracteres bajan de línea en Diary, Journey y Stats; no se revisaron las capturas una a una. Sin P3V. (`45`)                                |

### Montar juegos o datos concretos (112)

Desde `v19` se puede añadir un juego a mano sin claves (`SCK-H1` arreglado) y añadir con claves no tiene tope. Cada caso pide su montaje. 25 `BLOQ`, 66 no ejecutados y 21 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                                                                  |
| --------- | ---- | --- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `INS-27`  | 10   | 1   | BLOQ         | Necesita un juego (con sesión); sin claves de IGDB no se puede añadir ninguno (`SCK-H1`).                                                                               |
| `INS-29`  | 10   | 1   | parcial      | Parcial: reinicio de Windows hecho con la app abierta; no se vio la sesión de un juego (sin juego).                                                                     |
| `INS-30`  | 10   | 1   | BLOQ         | Necesita un juego (con sesión); sin claves de IGDB no se puede añadir ninguno (`SCK-H1`).                                                                               |
| `INS-36`  | 10   | 1   | BLOQ         | Necesita un juego (con sesión); sin claves de IGDB no se puede añadir ninguno (`SCK-H1`).                                                                               |
| `INS-51`  | 10   | 1   | parcial      | Parcial: con la app en la bandeja el desinstalador la cierra; no se vio qué pasa con una sesión abierta (sin juego).                                                    |
| `ARM-60`  | 11   | 2   | BLOQ         | No hay ningún juego endless (filtro Endless vacío); marcar uno cambiaría datos del juego.                                                                               |
| `ARM-103` | 11   | 3   | parcial      | Ningún juego coincide con la consulta, así que no se vio que quede detrás de los juegos.                                                                                |
| `ARM-111` | 11   | 1   | BLOQ         | Ningún juego de la biblioteca tiene acentos ni eñe en el título (vienen del catálogo); crearlo exige…                                                                   |
| `ARM-112` | 11   | 2   | parcial      | El título inventado del caso no se pudo crear.                                                                                                                          |
| `ARM-115` | 11   | 3   | BLOQ         | No hay juego con ß ni æ; crearlo exige añadir uno.                                                                                                                      |
| `ARM-128` | 11   | 2   | no ejecutado | Añade un juego al Plan y le pone una nota.                                                                                                                              |
| `ARM-129` | 11   | 2   | no ejecutado | Añade un juego al Plan.                                                                                                                                                 |
| `ARM-131` | 11   | 1   | no ejecutado | Necesita un juego sin igdbId (los 17 lo tienen) y añadir con Ctrl Intro.                                                                                                |
| `ARM-132` | 11   | 2   | BLOQ         | No se pudo elegir un juego de la biblioteca cuyo nombre completo del catálogo difiera del título…                                                                       |
| `ALT-34`  | 12   | 2   | no ejecutado | Hace falta una sesión de emulador pendiente y no hay ningún emulador registrado en la app.                                                                              |
| `ALT-104` | 12   | 2   | parcial      | No se guardó para ver que no hay fecha.                                                                                                                                 |
| `ALT-110` | 12   | 2   | parcial      | Ruta de 299 caracteres en una carpeta creada para esto: se guarda completa sin aviso; no se pudo lanzar desde ella.                                                     |
| `BIB-15`  | 14   | 2   | parcial      | Con 17 juegos no hay scroll que conservar.                                                                                                                              |
| `BIB-17`  | 14   | 3   | BLOQ         | Todos los juegos tienen portada.                                                                                                                                        |
| `BIB-88`  | 14   | 1   | parcial      | El caso esperaba 0 filas; no se pudo comprobar que las sesiones se conservan (el juego no tenía).                                                                       |
| `BIB-92`  | 14   | 2   | parcial      | No se pudo ver el ejecutable pasar a null (no había ninguno; el selector es nativo).                                                                                    |
| `BIB-162` | 14   | 2   | BLOQ         | Ya no queda un juego sin duraciones con «Look it up again» (la víctima tiene datos tras refrescar).                                                                     |
| `BIB-181` | 14   | 2   | parcial      | No sale ninguno de los dos textos del plan («Ratings updated from IGDB and Steam.» / «No ratings for this game yet.»).                                                  |
| `BIB-215` | 14   | 2   | BLOQ         | BLOQ por `SCK-H1` (`41-sin-claves`): sin claves de IGDB no se puede crear el juego, la ficha, el mes o el Plan que pide.                                                |
| `BIB-241` | 14   | 2   | BLOQ         | BLOQ por `SCK-H1` (`41-sin-claves`): sin claves de IGDB no se puede crear el juego, la ficha, el mes o el Plan que pide.                                                |
| `BIB-242` | 14   | 2   | BLOQ         | Ningún juego tiene copias de partidas con cambios sin copiar.                                                                                                           |
| `HOM-04`  | 15   | 2   | no ejecutado | Montaje: pide dejar un solo juego en Playing; hay 8 en tus manos.                                                                                                       |
| `HOM-05`  | 15   | 2   | no ejecutado | Montaje: pide ningún juego en Playing; hay 8 y no se cambiaron sus estados.                                                                                             |
| `HOM-07`  | 15   | 2   | no ejecutado | Montaje: pide un Playing sin carátula en caché y sin red; todos tienen carátula en caché.                                                                               |
| `HOM-08`  | 15   | 3   | parcial      | No se probó la vuelta de carátulas que faltaban (no había ninguna).                                                                                                     |
| `HOM-33`  | 15   | 1   | no ejecutado | Banco: pide un juego del banco vinculado a un juego en Playing; ninguno de los 36 apunta a ese exe.                                                                     |
| `HOM-37`  | 15   | 2   | no ejecutado | Montaje: pide seis endless jugados; solo hay uno.                                                                                                                       |
| `HOM-44`  | 15   | 2   | no ejecutado | Banco: pide un juego salido y fijado sin HLTB; los del Plan tienen HLTB o no han salido.                                                                                |
| `HOM-49`  | 15   | 2   | no ejecutado | Banco: pide un juego del Plan sin fijar salido hace 10 días.                                                                                                            |
| `HOM-50`  | 15   | 1   | no ejecutado | Banco: necesita un paquete en la puerta (sin juegos salidos en los últimos 60 días).                                                                                    |
| `HOM-51`  | 15   | 1   | no ejecutado | Banco: ídem.                                                                                                                                                            |
| `HOM-52`  | 15   | 2   | parcial      | La caja del juego que sale en 2 días no se abrió. No hay uno a 20 días.                                                                                                 |
| `HOM-53`  | 15   | 2   | no ejecutado | Banco: pide 10 juegos salidos en los últimos 60 días.                                                                                                                   |
| `HOM-56`  | 15   | 3   | no ejecutado | Montaje: los tooltips de pedido y de paquete no se recorrieron (no hay paquete).                                                                                        |
| `HOM-58`  | 15   | 2   | no ejecutado | Montaje: no hay una losa tan fina que su nombre vaya aparte a la derecha.                                                                                               |
| `HOM-67`  | 15   | 1   | no ejecutado | Banco: necesita un paquete en la puerta.                                                                                                                                |
| `HOM-68`  | 15   | 1   | no ejecutado | Banco: necesita un paquete en la puerta.                                                                                                                                |
| `HOM-82`  | 15   | 1   | no ejecutado | Banco: necesita un paquete en la puerta.                                                                                                                                |
| `HOM-96`  | 15   | 3   | no ejecutado | Banco: pide una biblioteca con un solo juego sin actividad.                                                                                                             |
| `HOM-113` | 15   | 2   | no ejecutado | Banco: pide un juego del Plan salido hace 59 días; no hay ninguno.                                                                                                      |
| `HOM-124` | 15   | 2   | no ejecutado | Montaje: pide 7 y luego 8 terminados con HLTB y horas.                                                                                                                  |
| `HOM-146` | 15   | 3   | parcial      | No hay uno que salga hoy ni se probó «sin nada en 90 días».                                                                                                             |
| `HOM-161` | 15   | 2   | no ejecutado | Banco: pide nada terminado.                                                                                                                                             |
| `HOM-164` | 15   | 2   | BLOQ         | BLOQ por `SCK-H1` (`41-sin-claves`): sin claves de IGDB no se puede crear el juego, la ficha, el mes o el Plan que pide. Espera además un aviso en Home con biblioteca. |
| `HOM-169` | 15   | 2   | parcial      | No se pudo comprobar «sin perder sesiones» porque el juego no tenía ninguna.                                                                                            |
| `EMU-09`  | 17   | 2   | BLOQ         | La biblioteca ya tiene juegos emulados (uno previo y otro añadido en `EMU-10`) y quitarles la marca cambiaría datos de otras rondas.                                    |
| `OVL-36`  | 18   | 3   | no ejecutado | Pide seis juegos en marcha con títulos de 30 caracteres.                                                                                                                |
| `PLN-99`  | 19   | 2   | BLOQ         | BLOQ por `SCK-H1` (`41-sin-claves`): sin claves de IGDB no se puede crear el juego, la ficha, el mes o el Plan que pide.                                                |
| `PLN-109` | 19   | 2   | no ejecutado | Sin muestra en Stats: el chip «For you» no existe en esta máquina.                                                                                                      |
| `PLN-113` | 19   | 2   | parcial      | No se pudo ver +34: no hay lanzamientos de interés después.                                                                                                             |
| `PLN-119` | 19   | 2   | no ejecutado | No hay en el feed: no se encontró en las semanas visibles ninguna portada de un juego de la biblioteca.                                                                 |
| `PLN-121` | 19   | 3   | no ejecutado | No hay en el feed: no se vio ningún lanzamiento sin IGDB ni Steam.                                                                                                      |
| `SES-35`  | 20   | 1   | BLOQ         | Exige una base sin sesiones medidas.                                                                                                                                    |
| `SES-56`  | 20   | 3   | parcial      | Con un solo piso no se distingue «el de apertura».                                                                                                                      |
| `SES-111` | 20   | 2   | BLOQ         | El emulador falso está borrado de la base; darlo de alta es del capítulo 17.                                                                                            |
| `SES-112` | 20   | 2   | BLOQ         | Igual que SES-111.                                                                                                                                                      |
| `SES-114` | 20   | 1   | BLOQ         | Exige emulador (ver SES-111).                                                                                                                                           |
| `STA-17`  | 21   | 3   | no ejecutado | Variante de 59 min sin fecha: no hay datos para montarla sin tocar juegos.                                                                                              |
| `STA-23`  | 21   | 2   | no ejecutado | Habría que dar de alta un «Beaten» de 2019 en un juego añadido; no se añadieron juegos.                                                                                 |
| `STA-95`  | 21   | 2   | parcial      | «Perfect games · 2 at 100%»: Perfect Pewter (50/50) y Twin Cartridge (20/20). No hay páginas de 8 con 2. (`44`)                                                         |
| `STA-103` | 21   | 2   | no ejecutado | Ningún juego tiene «For you» con frases (todos «Nothing to say about it yet.»).                                                                                         |
| `STA-104` | 21   | 2   | no ejecutado | Como `STA-103`: ningún juego tiene «For you» con frases.                                                                                                                |
| `STA-138` | 21   | 1   | BLOQ         | BLOQ por `SCK-H1` (`41-sin-claves`): sin claves de IGDB no se puede crear el juego, la ficha, el mes o el Plan que pide.                                                |
| `STA-157` | 21   | 2   | no ejecutado | Hace falta una sesión más larga que todas.                                                                                                                              |
| `STA-158` | 21   | 2   | no ejecutado | Ningún juego tiene frases de «For you».                                                                                                                                 |
| `TLK-90`  | 22   | 2   | parcial      | Parcial: no se probó el HEIC (no hay forma de generarlo en la máquina).                                                                                                 |
| `INT-37`  | 23   | 2   | BLOQ         | En la máquina no hay un juego vivo con IGDB y sin id de SteamGridDB (el único estaba borrado).                                                                          |
| `INT-54`  | 23   | 2   | no ejecutado | Pide un juego con tiempos menores de 30 min o sin tiempos; no se preparó.                                                                                               |
| `INT-55`  | 23   | 2   | no ejecutado | Ídem INT-54.                                                                                                                                                            |
| `AJU-39`  | 25   | 1   | parcial      | No se miró que Add game proponga la carpeta y el `.exe` de un juego del banco (los nombres del banco no están en IGDB).                                                 |
| `AJU-64`  | 25   | 2   | no ejecutado | Pide una sesión de emulador pendiente (no se creó para no ensuciar Sessions).                                                                                           |
| `AJU-67`  | 25   | 2   | parcial      | Los dos juegos del banco no salen casados con ludusavi.                                                                                                                 |
| `AJU-69`  | 25   | 2   | no ejecutado | Pide un juego casado con ludusavi (ninguno sale casado: AJU-67).                                                                                                        |
| `AJU-70`  | 25   | 2   | no ejecutado | Ídem AJU-69.                                                                                                                                                            |
| `AJU-72`  | 25   | 2   | no ejecutado | Pide preparar la máquina.                                                                                                                                               |
| `AJU-80`  | 25   | 2   | no ejecutado | Ídem AJU-72.                                                                                                                                                            |
| `AJU-81`  | 25   | 2   | no ejecutado | Ídem AJU-72.                                                                                                                                                            |
| `AJU-82`  | 25   | 2   | no ejecutado | Ídem AJU-72.                                                                                                                                                            |
| `TVM-65`  | 26   | 2   | BLOQ         | Ningún título de la biblioteca lleva acentos (los juegos del banco con acentos tienen otro título); no se añadió uno.                                                   |
| `TVM-90`  | 26   | 2   | BLOQ         | Hace falta un logro oculto con descripción.                                                                                                                             |
| `TVM-91`  | 26   | 2   | BLOQ         | La máquina tiene claves del almacenamiento puestas y no se quitan; con el punto sin claves no se puede crear el juego (`SCK-H1`, `41-sin-claves`).                      |
| `TVM-108` | 26   | 2   | BLOQ         | No hay un juego endless instalable en este PC («Celeste», el endless, no tiene ejecutable).                                                                             |
| `DAT-01`  | 28   | 1   | no ejecutado | No hay endless con estado a mano ni un segundo playthrough activo preparado; «Add manual playthrough» está dentro de «Edit» y no se condujo.                            |
| `DAT-03`  | 28   | 2   | no ejecutado | No hay endless con estado a mano ni un segundo playthrough activo preparado; «Add manual playthrough» está dentro de «Edit» y no se condujo.                            |
| `DAT-04`  | 28   | 3   | no ejecutado | No hay endless con estado a mano ni un segundo playthrough activo preparado; «Add manual playthrough» está dentro de «Edit» y no se condujo.                            |
| `DAT-12`  | 28   | 2   | no ejecutado | No hay endless con estado a mano ni un segundo playthrough activo preparado; «Add manual playthrough» está dentro de «Edit» y no se condujo.                            |
| `DAT-15`  | 28   | 1   | no ejecutado | Piden editar o borrar eventos del historial y fusionar playthroughs.                                                                                                    |
| `DAT-16`  | 28   | 1   | no ejecutado | Piden editar o borrar eventos del historial y fusionar playthroughs.                                                                                                    |
| `DAT-17`  | 28   | 1   | no ejecutado | Piden editar o borrar eventos del historial y fusionar playthroughs.                                                                                                    |
| `DAT-18`  | 28   | 2   | no ejecutado | Piden editar o borrar eventos del historial y fusionar playthroughs.                                                                                                    |
| `DAT-19`  | 28   | 1   | no ejecutado | Piden editar o borrar eventos del historial y fusionar playthroughs.                                                                                                    |
| `DAT-20`  | 28   | 2   | no ejecutado | Piden editar o borrar eventos del historial y fusionar playthroughs.                                                                                                    |
| `DAT-21`  | 28   | 2   | no ejecutado | Piden editar o borrar eventos del historial y fusionar playthroughs.                                                                                                    |
| `DAT-29`  | 28   | 1   | no ejecutado | Plan ↔ biblioteca con un solo factor cada uno: el juego C ya llevaba gastos mezclados y no se pudo aislar. Hace falta un juego nuevo por caso.                          |
| `DAT-33`  | 28   | 1   | no ejecutado | Plan ↔ biblioteca con un solo factor cada uno: el juego C ya llevaba gastos mezclados y no se pudo aislar. Hace falta un juego nuevo por caso.                          |
| `DAT-34`  | 28   | 1   | no ejecutado | Plan ↔ biblioteca con un solo factor cada uno: el juego C ya llevaba gastos mezclados y no se pudo aislar. Hace falta un juego nuevo por caso.                          |
| `DAT-35`  | 28   | 1   | no ejecutado | Plan ↔ biblioteca con un solo factor cada uno: el juego C ya llevaba gastos mezclados y no se pudo aislar. Hace falta un juego nuevo por caso.                          |
| `DAT-36`  | 28   | 2   | no ejecutado | Plan ↔ biblioteca con un solo factor cada uno: el juego C ya llevaba gastos mezclados y no se pudo aislar. Hace falta un juego nuevo por caso.                          |
| `DAT-37`  | 28   | 2   | no ejecutado | Plan ↔ biblioteca con un solo factor cada uno: el juego C ya llevaba gastos mezclados y no se pudo aislar. Hace falta un juego nuevo por caso.                          |
| `DAT-38`  | 28   | 1   | no ejecutado | Plan ↔ biblioteca con un solo factor cada uno: el juego C ya llevaba gastos mezclados y no se pudo aislar. Hace falta un juego nuevo por caso.                          |
| `DAT-40`  | 28   | 2   | no ejecutado | Plan ↔ biblioteca con un solo factor cada uno: el juego C ya llevaba gastos mezclados y no se pudo aislar. Hace falta un juego nuevo por caso.                          |
| `DAT-41`  | 28   | 1   | no ejecutado | Plan ↔ biblioteca con un solo factor cada uno: el juego C ya llevaba gastos mezclados y no se pudo aislar. Hace falta un juego nuevo por caso.                          |
| `DAT-45`  | 28   | 2   | no ejecutado | Piden tres playthroughs, horas sin fecha en Stats, un endless, o borrar un playthrough con gasto.                                                                       |
| `DAT-48`  | 28   | 1   | parcial      | Parcial: no se miró con una sesión de 1 h.                                                                                                                              |
| `DAT-49`  | 28   | 1   | no ejecutado | Piden tres playthroughs, horas sin fecha en Stats, un endless, o borrar un playthrough con gasto.                                                                       |
| `DAT-50`  | 28   | 1   | no ejecutado | Piden tres playthroughs, horas sin fecha en Stats, un endless, o borrar un playthrough con gasto.                                                                       |
| `DAT-58`  | 28   | 1   | no ejecutado | Piden tres playthroughs, horas sin fecha en Stats, un endless, o borrar un playthrough con gasto.                                                                       |

### Reloj del sistema y radar de sagas (66)

El procedimiento de `42-reloj.md` sirve tal cual (sincronización de hora de Hyper-V apagada, `Set-Date`, esperar 70 s, punto de control antes). El radar de sagas corre por semana o por hora, sin botón. 8 `BLOQ`, 45 no ejecutados y 13 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                                                            |
| --------- | ---- | --- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ARM-70`  | 11   | 2   | parcial      | Parcial en `42-reloj`: el cruce 31 dic a 1 ene con la app abierta no generó nada; con reinicio salieron 2 resúmenes; el aviso «ready» no se vio.                  |
| `BIB-175` | 14   | 3   | BLOQ         | Exige mover el reloj (regla de la prueba: no tocar el reloj).                                                                                                     |
| `HOM-10`  | 15   | 2   | parcial      | Todas las sesiones de la máquina son de hoy, no de días distintos.                                                                                                |
| `HOM-18`  | 15   | 2   | no ejecutado | Reloj: pide «dos tardes»; todas las sesiones son de hoy.                                                                                                          |
| `HOM-108` | 15   | 2   | no ejecutado | Reloj.                                                                                                                                                            |
| `HOM-109` | 15   | 2   | no ejecutado | Reloj.                                                                                                                                                            |
| `HOM-110` | 15   | 2   | no ejecutado | Reloj.                                                                                                                                                            |
| `HOM-111` | 15   | 3   | no ejecutado | Reloj.                                                                                                                                                            |
| `HOM-112` | 15   | 3   | no ejecutado | Reloj.                                                                                                                                                            |
| `HOM-114` | 15   | 2   | no ejecutado | Reloj.                                                                                                                                                            |
| `HOM-115` | 15   | 2   | no ejecutado | Reloj.                                                                                                                                                            |
| `HOM-129` | 15   | 2   | no ejecutado | Reloj.                                                                                                                                                            |
| `HOM-145` | 15   | 3   | no ejecutado | Reloj.                                                                                                                                                            |
| `HOM-167` | 15   | 2   | parcial      | Parcial en `42-reloj` (2 mar 2027): el fichero no dice qué quedó sin ver.                                                                                         |
| `EMU-08`  | 17   | 1   | no ejecutado | Necesita mover el reloj del sistema; no se hizo el bloque de reloj por falta de tiempo. Retomar aquí.                                                             |
| `PLN-19`  | 19   | 2   | no ejecutado | Radar vacío: sin descubrimientos del radar no se puede ver que no cuentan en la deuda.                                                                            |
| `PLN-25`  | 19   | 3   | no ejecutado | Radar vacío: hace falta un Plan vacío con descubrimientos del radar.                                                                                              |
| `PLN-80`  | 19   | 1   | BLOQ         | Sin ver con P3 (`v20`). Antes: Reloj.                                                                                                                             |
| `PLN-81`  | 19   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Reloj: el juego con precisión de año (2027) se vio en el horizonte con su chip.                                                    |
| `PLN-84`  | 19   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Radar vacío.                                                                                                                       |
| `PLN-88`  | 19   | 2   | parcial      | Sin ver con P3 (`v20`). Antes: Parcial en `42-reloj` (28 mar 2027, cambio de hora): el fichero no dice qué quedó sin ver.                                         |
| `PLN-89`  | 19   | 2   | parcial      | Sin ver con P3 (`v20`). Antes: Parcial en `42-reloj`: zona horaria a Nueva York y vuelta, 31 oct 2027; lo que queda no se dice.                                   |
| `PLN-90`  | 19   | 2   | no ejecutado | Radar vacío.                                                                                                                                                      |
| `PLN-91`  | 19   | 2   | no ejecutado | Reloj.                                                                                                                                                            |
| `PLN-92`  | 19   | 3   | no ejecutado | Radar vacío: no se vio el aviso.                                                                                                                                  |
| `PLN-93`  | 19   | 2   | no ejecutado | Radar vacío.                                                                                                                                                      |
| `PLN-94`  | 19   | 1   | no ejecutado | Radar vacío.                                                                                                                                                      |
| `PLN-95`  | 19   | 2   | no ejecutado | Radar vacío.                                                                                                                                                      |
| `PLN-96`  | 19   | 2   | no ejecutado | Radar vacío.                                                                                                                                                      |
| `PLN-97`  | 19   | 3   | no ejecutado | Radar vacío.                                                                                                                                                      |
| `PLN-98`  | 19   | 2   | no ejecutado | Radar vacío.                                                                                                                                                      |
| `PLN-104` | 19   | 2   | no ejecutado | Reloj.                                                                                                                                                            |
| `PLN-123` | 19   | 3   | no ejecutado | Reloj.                                                                                                                                                            |
| `PLN-126` | 19   | 2   | no ejecutado | Reloj: los juegos se añadieron hoy («Waiting» dice «Today»).                                                                                                      |
| `SES-14`  | 20   | 1   | BLOQ         | El método del plan (juego abierto y salto de reloj de 04:00 a 05:30) cierra la sesión en el último latido; la variante natural 05:58 a 06:01 está en SES-15.      |
| `SES-136` | 20   | 2   | BLOQ         | El reloj de la ventana tardó ~60 s en seguir al del sistema y los dos intentos cruzaron la medianoche antes de montar la pantalla.                                |
| `STA-100` | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Hace falta fijar fechas de último juego a 90 y 89 días (reloj).                                                                    |
| `STA-166` | 21   | 2   | no ejecutado | Reloj.                                                                                                                                                            |
| `STA-169` | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Reloj.                                                                                                                             |
| `STA-172` | 21   | 2   | parcial      | Sin ver con P3 (`v20`). Antes: Parcial en `42-reloj`: zona horaria a Nueva York y vuelta, 31 oct 2027; lo que queda no se dice.                                   |
| `TLK-01`  | 22   | 1   | parcial      | Parcial en `42-reloj`: con reinicio salieron 2 resúmenes solos; el aviso «Your December story is ready» no se vio.                                                |
| `TLK-02`  | 22   | 1   | parcial      | Parcial en `42-reloj`: con reinicio salieron 2 resúmenes solos; el aviso «Your December story is ready» no se vio.                                                |
| `TLK-04`  | 22   | 1   | parcial      | Parcial: solo unos minutos sin clave de Anthropic y sin mover el reloj.                                                                                           |
| `TLK-96`  | 22   | 3   | no ejecutado | Necesita adelantar el reloj 25 h.                                                                                                                                 |
| `INT-102` | 23   | 1   | no ejecutado | El radar de sagas corre por semana o por hora, sin botón para forzarlo; no se cambió el reloj ni se reinició; `radar_games` está vacío (grupo `INT-102` a `108`). |
| `INT-103` | 23   | 2   | no ejecutado | Ídem INT-102.                                                                                                                                                     |
| `INT-104` | 23   | 2   | no ejecutado | Ídem INT-102.                                                                                                                                                     |
| `INT-105` | 23   | 2   | no ejecutado | Ídem INT-102.                                                                                                                                                     |
| `INT-106` | 23   | 2   | no ejecutado | Ídem INT-102.                                                                                                                                                     |
| `INT-107` | 23   | 2   | no ejecutado | Ídem INT-102.                                                                                                                                                     |
| `INT-108` | 23   | 2   | no ejecutado | Ídem INT-102.                                                                                                                                                     |
| `AJU-134` | 25   | 1   | parcial      | Parcial en `42-reloj`: con la app abierta de 3 dic a 1 ene la copia salió de la pasada horaria real; la sospecha no se confirmó.                                  |
| `AJU-137` | 25   | 2   | no ejecutado | Reloj (como `AJU-133`, ya pasado en `42-reloj`).                                                                                                                  |
| `AJU-149` | 25   | 2   | no ejecutado | Reloj (como `AJU-133`, ya pasado en `42-reloj`).                                                                                                                  |
| `AJU-150` | 25   | 2   | no ejecutado | Reloj (como `AJU-133`, ya pasado en `42-reloj`).                                                                                                                  |
| `AJU-151` | 25   | 2   | parcial      | Parcial en `42-reloj`: zona horaria a Nueva York y vuelta, 31 oct 2027; lo que queda no se dice.                                                                  |
| `AJU-152` | 25   | 2   | no ejecutado | Reloj (como `AJU-133`, ya pasado en `42-reloj`).                                                                                                                  |
| `AJU-153` | 25   | 3   | no ejecutado | Reloj (como `AJU-133`, ya pasado en `42-reloj`).                                                                                                                  |
| `TVM-125` | 26   | 2   | no ejecutado | Sin sesiones en el mes nuevo no hay página de mes en curso que mirar; no se hizo la comparación.                                                                  |
| `TVM-126` | 26   | 2   | parcial      | Parcial: sin sesiones en 2027 no aparece página de 2027.                                                                                                          |
| `DAT-22`  | 28   | 1   | no ejecutado | Piden reloj cerca de la medianoche (o del cambio de hora) y un emulador asignado en caliente; dependen de que `DAT-26`/`OVL-12` pasen antes. No se hicieron.      |
| `DAT-23`  | 28   | 1   | no ejecutado | Piden reloj cerca de la medianoche (o del cambio de hora) y un emulador asignado en caliente; dependen de que `DAT-26`/`OVL-12` pasen antes. No se hicieron.      |
| `DAT-24`  | 28   | 2   | no ejecutado | Piden reloj cerca de la medianoche (o del cambio de hora) y un emulador asignado en caliente; dependen de que `DAT-26`/`OVL-12` pasen antes. No se hicieron.      |
| `DAT-25`  | 28   | 2   | no ejecutado | Piden reloj cerca de la medianoche (o del cambio de hora) y un emulador asignado en caliente; dependen de que `DAT-26`/`OVL-12` pasen antes. No se hicieron.      |
| `DAT-27`  | 28   | 3   | no ejecutado | Piden reloj cerca de la medianoche (o del cambio de hora) y un emulador asignado en caliente; dependen de que `DAT-26`/`OVL-12` pasen antes. No se hicieron.      |
| `REC-10`  | 32   | —   | parcial      | Parcial en `42-reloj` (31 oct 2027, 10 meses sin abrir): el fichero no dice qué quedó sin ver.                                                                    |

### Gesto real, diálogo nativo o «Quit» de la bandeja (47)

Con `SendInput` y `keybd_event` dentro de la máquina, el método del selector nativo (`25-settings.md`, `13-escaneo.md`) y el «Quit» de la bandeja con ratón de verdad que ya usan `v19` y `v20`. 13 `BLOQ`, 9 no ejecutados y 25 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                                      |
| --------- | ---- | --- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `ALT-35`  | 12   | 1   | parcial      | No se vio «IGDB doesn't have it — asking Steam…». Las filas del respaldo no se eligen con ↓ e Intro, solo con el ratón.                     |
| `ALT-50`  | 12   | 1   | parcial      | No se vio «Moving…».                                                                                                                        |
| `ALT-56`  | 12   | 2   | parcial      | No se vio «Loading more from SteamGridDB…».                                                                                                 |
| `ESC-39`  | 13   | 2   | parcial      | Cierre de golpe de la app, no con «Quit» de la bandeja.                                                                                     |
| `ESC-44`  | 13   | 2   | parcial      | Cierre de golpe de la app, no con «Quit» de la bandeja; no se llegó a ver una caché a medias.                                               |
| `BIB-07`  | 14   | 2   | BLOQ         | No se llegó a ejecutar (el conductor rellena el campo con `fill`; Esc real pendiente).                                                      |
| `BIB-57`  | 14   | 2   | BLOQ         | Pide el selector nativo de carpetas («Add a folder»); no se intentó para no cambiar las carpetas de escaneo (`40-biblioteca-vacia`).        |
| `BIB-58`  | 14   | 3   | BLOQ         | Pide el selector nativo de carpetas («Add a folder»); no se intentó para no cambiar las carpetas de escaneo (`40-biblioteca-vacia`).        |
| `BIB-93`  | 14   | 1   | BLOQ         | El selector de «Browse» es un diálogo nativo de ficheros que el conductor no maneja.                                                        |
| `BIB-117` | 14   | 2   | BLOQ         | Exigen el Explorador o `G:`.                                                                                                                |
| `BIB-125` | 14   | 2   | BLOQ         | Selector nativo de ficheros.                                                                                                                |
| `BIB-126` | 14   | 2   | BLOQ         | Selector nativo de ficheros.                                                                                                                |
| `HOM-13`  | 15   | 3   | parcial      | Cierre de golpe en vez de «Quit» de la bandeja (no manejable).                                                                              |
| `HOM-28`  | 15   | 1   | parcial      | No se vio «Launching…».                                                                                                                     |
| `HOM-59`  | 15   | 1   | parcial      | Se vio «Let go here to start it.» en un intento; no se midió el contorno a trazos.                                                          |
| `HOM-66`  | 15   | 1   | parcial      | No se capturó «Let go here to take it off the pile.» durante el arrastre.                                                                   |
| `HOM-70`  | 15   | 2   | parcial      | No se midió que el alféizar no se marque.                                                                                                   |
| `HOM-71`  | 15   | 1   | parcial      | No se capturó «Let go on the shelf: finished.» durante el arrastre.                                                                         |
| `HOM-77`  | 15   | 3   | parcial      | No se capturó «Carry it to a place with a dashed outline.» durante el arrastre.                                                             |
| `HOM-155` | 15   | 2   | parcial      | No se midió el centrado de la pestaña ni los 1,8 s.                                                                                         |
| `HOM-157` | 15   | 2   | parcial      | No se probaron las etiquetas de año con Tab.                                                                                                |
| `HOM-168` | 15   | 3   | parcial      | No se probó que el color vuelva con ratón y foco ni se pidió a una persona que lo leyera.                                                   |
| `PLN-46`  | 19   | 2   | parcial      | El halo no se pudo medir con el conductor.                                                                                                  |
| `PLN-118` | 19   | 1   | parcial      | No se capturó el toast «<título> is on your Plan.».                                                                                         |
| `PLN-124` | 19   | 3   | parcial      | No se localizó con el conductor el carril.                                                                                                  |
| `SES-58`  | 20   | 3   | parcial      | El desplazamiento salió instantáneo incluso sin «reducir movimiento»: no se vio la animación suave.                                         |
| `SES-95`  | 20   | 2   | parcial      | Doble clic rápido en «Delete session»: se borra una sola sesión; el fichero no dice qué parte falta.                                        |
| `SES-117` | 20   | 2   | parcial      | En 65 s la luz mide 3 px (mínimo): no se vio crecer a saltos.                                                                               |
| `STA-63`  | 21   | 3   | BLOQ         | Sin ver con P3 (`v20`). Antes: Con Tab no se pudo comprobar; las portadas de Finished no llevan aria-label.                                 |
| `STA-136` | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Las portadas son botones «Open <juego>» alcanzables; el panel de fechas y rastro no se capturó.              |
| `STA-144` | 21   | 2   | BLOQ         | Diálogo nativo «Save image»: el conductor no lo maneja.                                                                                     |
| `STA-145` | 21   | 2   | BLOQ         | Como `STA-144`: diálogo nativo «Save image».                                                                                                |
| `STA-146` | 21   | 3   | BLOQ         | Como `STA-144`: diálogo nativo «Save image».                                                                                                |
| `STA-147` | 21   | 3   | BLOQ         | Como `STA-144`: diálogo nativo «Save image».                                                                                                |
| `TLK-24`  | 22   | 1   | parcial      | Parcial: la app se cerró a la fuerza, no por «Quit» de la bandeja.                                                                          |
| `TLK-68`  | 22   | 2   | parcial      | Parcial: las dos charlas no fueron simultáneas de verdad (la primera ya había acabado).                                                     |
| `TLK-110` | 22   | 1   | no ejecutado | Pide «Quit» desde la bandeja, que no se manejó (ver Método).                                                                                |
| `INT-50`  | 23   | 2   | no ejecutado | Pide herramientas de desarrollo.                                                                                                            |
| `INT-51`  | 23   | 3   | no ejecutado | Pide herramientas de desarrollo.                                                                                                            |
| `TVM-33`  | 26   | 2   | parcial      | Parcial: con el panel abierto `Inicio` no navega; sin panel no se repitió con las letras bien codificadas.                                  |
| `DAT-62`  | 28   | 2   | no ejecutado | Piden pegar un NUL o llamar al IPC desde la consola de la ventana; no se condujo.                                                           |
| `DAT-65`  | 28   | 2   | no ejecutado | Piden pegar un NUL o llamar al IPC desde la consola de la ventana; no se condujo.                                                           |
| `DAT-66`  | 28   | 3   | no ejecutado | Piden pegar un NUL o llamar al IPC desde la consola de la ventana; no se condujo.                                                           |
| `DAT-73`  | 28   | 2   | no ejecutado | La copia manual con el selector nativo la cubrió `AJU-130` (en `25-settings.md`); `DAT-74` y `75` piden una carpeta sin permiso y otro día. |
| `DAT-74`  | 28   | 3   | no ejecutado | La copia manual con el selector nativo la cubrió `AJU-130` (en `25-settings.md`); `DAT-74` y `75` piden una carpeta sin permiso y otro día. |
| `DAT-75`  | 28   | 2   | no ejecutado | La copia manual con el selector nativo la cubrió `AJU-130` (en `25-settings.md`); `DAT-74` y `75` piden una carpeta sin permiso y otro día. |
| `TRA-04`  | 31   | 1   | parcial      | Parcial: planear, cambiar el estado, escribir una nota y borrar no se completaron solo con teclado.                                         |

### Llamadas a la IA (gastan) (38)

El dueño permite gastar en las pruebas de IA (hasta 100 $ de API real); hay que llevar la cuenta de las llamadas. 7 `BLOQ`, 26 no ejecutados y 5 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                            |
| --------- | ---- | --- | ------------ | ----------------------------------------------------------------------------------------------------------------- |
| `ARM-23`  | 11   | 2   | parcial      | No se encendió Talk (no se pidió gastar): falta ver el otro lado.                                                 |
| `ARM-104` | 11   | 2   | parcial      | No se encendió Talk.                                                                                              |
| `ARM-142` | 11   | 2   | no ejecutado | (gasta) llama a Claude.                                                                                           |
| `ARM-143` | 11   | 2   | no ejecutado | (gasta) llama a Claude.                                                                                           |
| `ARM-144` | 11   | 2   | no ejecutado | (gasta) llama a Claude.                                                                                           |
| `ARM-145` | 11   | 2   | no ejecutado | (gasta) llama a Claude.                                                                                           |
| `ARM-146` | 11   | 2   | no ejecutado | (gasta) llama a Claude.                                                                                           |
| `ARM-147` | 11   | 2   | no ejecutado | Depende de ARM-142 (gasta).                                                                                       |
| `ARM-148` | 11   | 2   | no ejecutado | (gasta) llama a Claude.                                                                                           |
| `ARM-149` | 11   | 2   | no ejecutado | (gasta) llama a Claude.                                                                                           |
| `ARM-150` | 11   | 2   | no ejecutado | (gasta) llama a Claude.                                                                                           |
| `ARM-151` | 11   | 2   | no ejecutado | (gasta) llama a Claude.                                                                                           |
| `ARM-152` | 11   | 3   | no ejecutado | (gasta) llama a Claude.                                                                                           |
| `ARM-157` | 11   | 2   | no ejecutado | (gasta) llama a Claude.                                                                                           |
| `ARM-158` | 11   | 3   | no ejecutado | (gasta) necesita una pregunta real.                                                                               |
| `PLN-40`  | 19   | 2   | no ejecutado | IA: «Ask your library» llama a la IA.                                                                             |
| `PLN-143` | 19   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: IA: hace falta una charla real con predicciones.                                   |
| `PLN-144` | 19   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: IA.                                                                                |
| `PLN-145` | 19   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: IA.                                                                                |
| `STA-111` | 21   | 2   | no ejecutado | Habría que regenerar (segunda llamada).                                                                           |
| `STA-112` | 21   | 2   | no ejecutado | Habría que regenerar después de 9 o 10 sesiones nuevas.                                                           |
| `STA-113` | 21   | 2   | no ejecutado | «Regenerate» es una segunda llamada a la IA; fuera del límite de una por caso.                                    |
| `STA-114` | 21   | 3   | no ejecutado | Necesita regenerar con nivel menor.                                                                               |
| `STA-118` | 21   | 2   | no ejecutado | Habría que generar otra vez.                                                                                      |
| `STA-119` | 21   | 3   | no ejecutado | Habría que generar otra vez.                                                                                      |
| `STA-142` | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: Habría que gastar otra llamada.                                                    |
| `STA-143` | 21   | 1   | no ejecutado | Exige reiniciar con clave y dejar 5 min; no se hizo.                                                              |
| `TLK-10`  | 22   | 1   | parcial      | Parcial: no se editó ninguna sesión; el recap desfasado no se regeneró tras tres reinicios.                       |
| `TLK-11`  | 22   | 1   | parcial      | Parcial: no se jugaron 10 sesiones más ni se acabó un juego a propósito.                                          |
| `TLK-33`  | 22   | 2   | no ejecutado | Pide hasta 64.000 tokens de salida (≈ 1 $ con Sonnet y varios minutos); no se pagó.                               |
| `TLK-50`  | 22   | 2   | BLOQ         | Gasta y pide un juego; sin claves de IGDB no hay búsqueda (`41-sin-claves`).                                      |
| `TLK-54`  | 22   | 2   | no ejecutado | Pide jugar 3 sesiones a un juego con pronóstico y acabarlo (dejaría estado nuevo en Celeste). Pendiente.          |
| `TLK-98`  | 22   | 2   | no ejecutado | Cinco imágenes grandes y tres preguntas: coste elevado sin que enseñe nada nuevo respecto a `TLK-85`. No se pagó. |
| `TLK-138` | 22   | 1   | parcial      | Parcial: ya había una ficha, así que no se vio «Read my player DNA» desde cero.                                   |
| `AJU-126` | 25   | 2   | no ejecutado | Gasta (IA).                                                                                                       |
| `TVM-99`  | 26   | 2   | BLOQ         | Hace falta un recap muy largo escrito por Claude; los de esta máquina son cortos.                                 |
| `SYN-74`  | 27   | 2   | no ejecutado | Pedir curiosidades con el hub cortado llamaría a Claude si el caso falla; la pasada no gasta.                     |
| `SYN-75`  | 27   | 2   | BLOQ         | Bloqueado por el propio plan (gasto y reloj).                                                                     |

### Bloquear o dañar la base, quitar permisos o el disco (29)

`29-resistencia.md` ya bloqueó la base con otro proceso (`RES-25`) y la truncó (`RES-21`); con eso se provocan los fallos de lectura y escritura. Los permisos y el disco `G:` se tocan dentro de la máquina. 23 `BLOQ`, 6 no ejecutados y 0 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                                                            |
| --------- | ---- | --- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ARM-57`  | 11   | 1   | BLOQ         | Hace falta forzar un fallo de escritura de la base.                                                                                                               |
| `ARM-171` | 11   | 3   | BLOQ         | Corromper una imagen de la caché cambiaría datos de la máquina.                                                                                                   |
| `ALT-126` | 12   | 1   | BLOQ         | Con la salida de la app bloqueada, «Add to library» con 3 playthroughs se guardó sin error: no depende de la red; no hay forma de provocar el error de escritura. |
| `ALT-127` | 12   | 1   | BLOQ         | Con la red bloqueada, «Add to Plan» funciona (solo escribe en la base local); no hay forma de provocar el error.                                                  |
| `BIB-13`  | 14   | 2   | BLOQ         | 420 juegos, un solo juego y base dañada: no hay datos ni se puede romper la base.                                                                                 |
| `BIB-14`  | 14   | 2   | BLOQ         | 420 juegos, un solo juego y base dañada: no hay datos ni se puede romper la base.                                                                                 |
| `BIB-83`  | 14   | 2   | BLOQ         | Exigen base bloqueada (§29).                                                                                                                                      |
| `BIB-84`  | 14   | 2   | BLOQ         | Exigen base bloqueada (§29).                                                                                                                                      |
| `BIB-134` | 14   | 2   | BLOQ         | Exigen base bloqueada o segundo dispositivo.                                                                                                                      |
| `BIB-135` | 14   | 2   | BLOQ         | Exigen base bloqueada o segundo dispositivo.                                                                                                                      |
| `BIB-196` | 14   | 2   | BLOQ         | Base bloqueada.                                                                                                                                                   |
| `BIB-208` | 14   | 2   | BLOQ         | Exige bloquear la base (§29).                                                                                                                                     |
| `BIB-213` | 14   | 2   | BLOQ         | Exige bloquear la base (§29).                                                                                                                                     |
| `BIB-220` | 14   | 2   | BLOQ         | Base bloqueada.                                                                                                                                                   |
| `BIB-224` | 14   | 2   | BLOQ         | Base bloqueada.                                                                                                                                                   |
| `HOM-103` | 15   | 2   | BLOQ         | No se puede dejar la base en solo lectura ni provocar un fallo de escritura sin tocar el sistema de ficheros de la app.                                           |
| `EMU-27`  | 17   | 2   | BLOQ         | El modal solo lista juegos emulados y no hay otro camino de interfaz para asignar a un juego no emulado.                                                          |
| `PLN-12`  | 19   | 2   | BLOQ         | No hay forma de que falle la lectura del Plan sin dobles (base bloqueada o dañada, §29).                                                                          |
| `PLN-61`  | 19   | 2   | BLOQ         | Hace falta forzar un fallo de `reorderUpNext` (la red de la app no afecta a escrituras locales).                                                                  |
| `SES-07`  | 20   | 2   | BLOQ         | No hay forma de dañar la tabla `sessions` sin dobles ni tocar la base viva.                                                                                       |
| `SES-91`  | 20   | 2   | BLOQ         | No se puede forzar el fallo del guardado sin dobles.                                                                                                              |
| `SES-98`  | 20   | 3   | BLOQ         | No se puede forzar un error al borrar sin dobles.                                                                                                                 |
| `STA-150` | 21   | 2   | no ejecutado | Exige estropear una copia de la base con la aplicación cerrada.                                                                                                   |
| `INT-94`  | 23   | 2   | no ejecutado | Pide hacer el disco de solo lectura o borrar el fichero.                                                                                                          |
| `INT-95`  | 23   | 2   | no ejecutado | Ídem INT-94.                                                                                                                                                      |
| `AJU-45`  | 25   | 2   | no ejecutado | Pide quitar el permiso de escritura a `config.json` (se toca ese fichero).                                                                                        |
| `AJU-46`  | 25   | 2   | no ejecutado | Pide desconectar `G:` en caliente; no hay forma desde el banco sin reiniciar el disco.                                                                            |
| `AJU-71`  | 25   | 2   | no ejecutado | Pide forzar un fallo del escaneo.                                                                                                                                 |
| `TVM-86`  | 26   | 3   | BLOQ         | No hay forma de hacer fallar el guardado de un estado desde fuera.                                                                                                |

### Claves inventadas y el S3 falso (29)

El dueño permitió el 2026-12-02 claves inventadas en el punto `25-app-v14-sin-claves`; `v19` montó además un S3 falso con modos (`sig`, `ro`, `nobucket`). Falta un segundo bucket o un modo nuevo para algunos. 4 `BLOQ`, 19 no ejecutados y 6 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                                                            |
| --------- | ---- | --- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `INT-05`  | 23   | 1   | parcial      | Vaciar la clave de SteamGridDB y «Save keys»: la tarjeta pasa a «Not set». No se pudo ver que el CoverPicker solo ofrezca portadas de IGDB (no hay juego). (`43`) |
| `INT-12`  | 23   | 2   | parcial      | OK parcial en `41-sin-claves`: no se probó un binario ni un fichero bloqueado como fichero de claves.                                                             |
| `INT-84`  | 23   | 2   | BLOQ         | Con la clave de RetroAchievements inventada, «1 game failed to sync» no se distingue del fallo de Steam del otro juego; repetir con Steam tapado. (`v19`)         |
| `PAR-41`  | 24   | 2   | BLOQ         | Pide un servidor con una cuota pequeña; el del dueño no la tiene. El S3 falso de `v19` no tiene ese modo.                                                         |
| `PAR-70`  | 24   | 1   | BLOQ         | El bucket no estaba vacío (copia de otro PC), así que no se vio el «comienzo limpio».                                                                             |
| `PAR-79`  | 24   | 1   | no ejecutado | Migración: cambian el bucket, el endpoint o el proveedor; exigen un segundo bucket y claves.                                                                      |
| `PAR-80`  | 24   | 1   | no ejecutado | Migración: cambian el bucket, el endpoint o el proveedor; exigen un segundo bucket y claves.                                                                      |
| `PAR-81`  | 24   | 1   | no ejecutado | Migración: cambian el bucket, el endpoint o el proveedor; exigen un segundo bucket y claves.                                                                      |
| `PAR-82`  | 24   | 1   | no ejecutado | Migración: cambian el bucket, el endpoint o el proveedor; exigen un segundo bucket y claves.                                                                      |
| `PAR-83`  | 24   | 2   | no ejecutado | Migración: cambian el bucket, el endpoint o el proveedor; exigen un segundo bucket y claves.                                                                      |
| `PAR-84`  | 24   | 2   | no ejecutado | Migración: cambian el bucket, el endpoint o el proveedor; exigen un segundo bucket y claves.                                                                      |
| `PAR-85`  | 24   | 2   | no ejecutado | Migración: cambian el bucket, el endpoint o el proveedor; exigen un segundo bucket y claves.                                                                      |
| `PAR-86`  | 24   | 1   | no ejecutado | Migración: cambian el bucket, el endpoint o el proveedor; exigen un segundo bucket y claves.                                                                      |
| `PAR-87`  | 24   | 1   | no ejecutado | Migración: cambian el bucket, el endpoint o el proveedor; exigen un segundo bucket y claves.                                                                      |
| `PAR-88`  | 24   | 2   | no ejecutado | Migración: cambian el bucket, el endpoint o el proveedor; exigen un segundo bucket y claves.                                                                      |
| `PAR-89`  | 24   | 2   | no ejecutado | Migración: cambian el bucket, el endpoint o el proveedor; exigen un segundo bucket y claves.                                                                      |
| `PAR-90`  | 24   | 2   | no ejecutado | Migración: cambian el bucket, el endpoint o el proveedor; exigen un segundo bucket y claves.                                                                      |
| `PAR-91`  | 24   | 3   | no ejecutado | Migración: cambian el bucket, el endpoint o el proveedor; exigen un segundo bucket y claves.                                                                      |
| `AJU-93`  | 25   | 2   | no ejecutado | Cambia el proveedor de almacenamiento (toca claves).                                                                                                              |
| `AJU-94`  | 25   | 2   | no ejecutado | Como `AJU-93`: cambia el proveedor de almacenamiento (toca claves).                                                                                               |
| `AJU-95`  | 25   | 3   | no ejecutado | Como `AJU-93`: cambia el proveedor de almacenamiento (toca claves).                                                                                               |
| `AJU-96`  | 25   | 2   | no ejecutado | Como `AJU-93`: cambia el proveedor de almacenamiento (toca claves).                                                                                               |
| `AJU-97`  | 25   | 1   | no ejecutado | Como `AJU-93`: cambia el proveedor de almacenamiento (toca claves).                                                                                               |
| `AJU-98`  | 25   | 2   | no ejecutado | Como `AJU-93`: cambia el proveedor de almacenamiento (toca claves).                                                                                               |
| `AJU-100` | 25   | 2   | parcial      | El fichero exportado está en claro (la tarjeta lo dice). Trae `afterplayKeys`, `exportedAt` y `keys` con las 13 claves. (`43`)                                    |
| `AJU-103` | 25   | 2   | parcial      | OK parcial en `41-sin-claves`: no se probó un binario ni un fichero bloqueado como fichero de claves.                                                             |
| `AJU-108` | 25   | 3   | parcial      | OK parcial en `41-sin-claves`: con todo vacío no se vio mensaje de guardado (puede quedar fuera de la pantalla).                                                  |
| `SYN-45`  | 27   | 2   | BLOQ         | Escribiría una clave inventada encima de la clave real de SteamGridDB del dueño, que viajaría a las dos máquinas.                                                 |
| `REC-22`  | 32   | —   | parcial      | Parcial: se leyó Backups, General e Integrations; no se exportaron las claves.                                                                                    |

### Hub de pruebas y dos dispositivos (20)

Las dos máquinas están emparejadas con el hub de pruebas (`27-sync.md`) y la web móvil hace de tercer cliente. 12 `BLOQ`, 5 no ejecutados y 3 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                                         |
| --------- | ---- | --- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `ARM-51`  | 11   | 2   | BLOQ         | Hace falta un hub de pruebas y un segundo PC (no se empareja).                                                                                 |
| `ARM-164` | 11   | 2   | BLOQ         | Hace falta el hub de pruebas.                                                                                                                  |
| `ARM-165` | 11   | 2   | BLOQ         | Hace falta el hub de pruebas.                                                                                                                  |
| `ARM-166` | 11   | 3   | BLOQ         | Hace falta el hub de pruebas.                                                                                                                  |
| `BIB-136` | 14   | 2   | BLOQ         | Exigen base bloqueada o segundo dispositivo.                                                                                                   |
| `BIB-197` | 14   | 2   | BLOQ         | Segundo dispositivo.                                                                                                                           |
| `EMU-31`  | 17   | 2   | BLOQ         | Sin hub de pruebas: va en §27.                                                                                                                 |
| `SES-115` | 20   | 2   | BLOQ         | Exige sync de prueba (PA-03).                                                                                                                  |
| `SES-120` | 20   | 2   | BLOQ         | Exige sync de prueba (PA-03).                                                                                                                  |
| `INT-22`  | 23   | 2   | BLOQ         | Hub: ninguna máquina de pruebas emparejada (`41-sin-claves`).                                                                                  |
| `INT-59`  | 23   | 2   | no ejecutado | Pide un segundo cliente.                                                                                                                       |
| `AJU-115` | 25   | 2   | no ejecutado | «Pair» con dirección inventada, evitado por la regla de no emparejar.                                                                          |
| `TVM-94`  | 26   | 3   | BLOQ         | Pide sync para quitar el catálogo de logros con la ficha abierta.                                                                              |
| `TVM-131` | 26   | 2   | BLOQ         | Pide un hub de pruebas emparejado (PA-03 sin aprobar).                                                                                         |
| `SYN-38`  | 27   | 2   | parcial      | OK en parte: la vuelta tras el corte de `SYN-30` se vio, pero la nota ya había subido antes del corte; no se vio subir una nota hecha sin red. |
| `SYN-70`  | 27   | 2   | no ejecutado | Talk y su cuaderno por sync; no cupo.                                                                                                          |
| `SYN-71`  | 27   | 3   | no ejecutado | Las plataformas de Upcoming por sync; no cupo.                                                                                                 |
| `SYN-79`  | 27   | 2   | parcial      | No concluyente: encender la sincronización de hora de Hyper-V no corrigió los +11 min; hizo falta `Set-Date`.                                  |
| `SYN-83`  | 27   | 2   | no ejecutado | Dejaría una sesión con fecha de mañana en A, B y el hub para siempre.                                                                          |
| `SYN-94`  | 27   | 2   | parcial      | No concluyente: A se volvió a emparejar a los 2 min con el mismo `deviceId`; haría falta dejar A revocada 5 min.                               |

### Cortar la red o un servicio (18)

Regla de cortafuegos sobre `Afterplay.exe`, línea `0.0.0.0` en `hosts` (la usó `43`) o borrar el reenvío de puerto del hub (`27-sync.md`). Contar conexiones: `Get-NetTCPConnection`, como en `SYN-02`. 6 `BLOQ`, 10 no ejecutados y 2 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                                                  |
| --------- | ---- | --- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ARM-137` | 11   | 2   | parcial      | El fichero no nombra lo que falta. Último dato: con toda la salida de red cortada, filas de catálogo en caché y «Couldn't reach the catalog.» a la vez. |
| `ARM-138` | 11   | 2   | no ejecutado | Ctrl Intro + cortar IGDB: añade al Plan.                                                                                                                |
| `BIB-237` | 14   | 2   | BLOQ         | Todos los juegos con App ID ya tienen sus logros en caché; no hay uno nunca consultado, y sin red no se puede añadir.                                   |
| `BIB-246` | 14   | 3   | BLOQ         | Los datos de saga ya están en caché; no hay juego nuevo que consultar sin red, y sin red no se puede añadir.                                            |
| `BIB-249` | 14   | 3   | BLOQ         | Ídem BIB-246 con las capturas.                                                                                                                          |
| `PLN-106` | 19   | 2   | BLOQ         | La regla de salida solo para las direcciones de IGDB no cortó a la app (IGDB va por una red que cambia de dirección).                                   |
| `STA-115` | 21   | 2   | no ejecutado | Intenta gastar y exige quitar la red.                                                                                                                   |
| `STA-140` | 21   | 2   | no ejecutado | Exige quitar la red.                                                                                                                                    |
| `TLK-05`  | 22   | 1   | no ejecutado | Necesita reloj largo y red cortada.                                                                                                                     |
| `TLK-12`  | 22   | 1   | no ejecutado | No hay medidor de conexiones de la app (la caché DNS sale vacía).                                                                                       |
| `TLK-129` | 22   | 2   | parcial      | Parcial: sin medidor de conexiones; «sin conexión nueva» se deduce solo por el tiempo.                                                                  |
| `INT-28`  | 23   | 1   | BLOQ         | El corte por dirección no tumbó HowLongToBeat: el juego D se añadió con 8 h y 9 h. Hace falta cortar el servicio por nombre.                            |
| `INT-34`  | 23   | 2   | no ejecutado | No se buscó un juego con saga para ver la sección sin red.                                                                                              |
| `INT-43`  | 23   | 2   | no ejecutado | Contar las conexiones simultáneas pide una herramienta de red que no se montó.                                                                          |
| `INT-48`  | 23   | 2   | no ejecutado | Dejaría sin imágenes a la biblioteca si falla la descarga.                                                                                              |
| `INT-49`  | 23   | 2   | no ejecutado | Dejaría sin imágenes a la biblioteca si falla la descarga.                                                                                              |
| `PAR-40`  | 24   | 1   | BLOQ         | Un endpoint colgado (IP que no responde) exige cambiar el destino (claves). Con el cortafuegos el fallo es inmediato (`EACCES`), no un cuelgue.         |
| `SYN-03`  | 27   | 1   | no ejecutado | Pide una máquina sin emparejar y sin red; las dos quedan emparejadas y cortar la red entera se evita (§2.2).                                            |

### Ajustes y entorno de Windows (25)

Reiniciar Windows (`43` ya lo hizo en `AJU-105`), un segundo usuario de Windows, «reducir movimiento», la distribución de teclado o el Narrador. 10 `BLOQ`, 10 no ejecutados y 5 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                        |
| --------- | ---- | --- | ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| `BIB-116` | 14   | 2   | BLOQ         | Exigen el Explorador o `G:`.                                                                                                  |
| `BIB-148` | 14   | 2   | BLOQ         | Base bloqueada o reduced motion real.                                                                                         |
| `BIB-149` | 14   | 3   | BLOQ         | Base bloqueada o reduced motion real.                                                                                         |
| `BIB-152` | 14   | 3   | BLOQ         | Base bloqueada o reduced motion real.                                                                                         |
| `BIB-185` | 14   | 3   | BLOQ         | «Reducir movimiento» solo se puede emular por el conductor y no hay animaciones en marcha.                                    |
| `HOM-160` | 15   | 3   | no ejecutado | Ajuste del sistema: no se cambió «reducir movimiento» de Windows; solo se emuló en la ventana.                                |
| `HOM-172` | 15   | 2   | parcial      | «Reducir movimiento» solo emulado en la ventana; no es el ajuste de Windows.                                                  |
| `HOM-177` | 15   | 3   | parcial      | No se probó con Narrador.                                                                                                     |
| `OVL-02`  | 18   | 1   | parcial      | Parcial: no se miró que otra aplicación reciba la combinación (no hay programa de prueba que la escuche).                     |
| `STA-149` | 21   | 3   | no ejecutado | No se activó «reducir movimiento».                                                                                            |
| `INT-18`  | 23   | 2   | BLOQ         | Pide un segundo usuario de Windows con la app instalada y abierta con él (la instalación es por usuario); no se montó. (`43`) |
| `PAR-73`  | 24   | 1   | no ejecutado | Necesita una segunda instalación o máquina (otro usuario de Windows con copia de la carpeta de datos).                        |
| `PAR-74`  | 24   | 2   | no ejecutado | Necesita una segunda instalación o máquina (otro usuario de Windows con copia de la carpeta de datos).                        |
| `PAR-75`  | 24   | 2   | no ejecutado | Necesita una segunda instalación o máquina (otro usuario de Windows con copia de la carpeta de datos).                        |
| `PAR-77`  | 24   | 2   | no ejecutado | Necesita una segunda instalación o máquina (otro usuario de Windows con copia de la carpeta de datos).                        |
| `PAR-78`  | 24   | 1   | no ejecutado | Necesita una segunda instalación o máquina (otro usuario de Windows con copia de la carpeta de datos).                        |
| `AJU-12`  | 25   | 1   | BLOQ         | Reiniciar Windows no se permite. Sí se vio que al encender el interruptor aparece la entrada del registro.                    |
| `AJU-13`  | 25   | 1   | BLOQ         | Pide reiniciar Windows. Al apagar el interruptor la entrada del registro desaparece (0 entradas).                             |
| `TVM-18`  | 26   | 3   | parcial      | Parcial: la salida de la cortina con reduced motion no se capturó.                                                            |
| `TVM-34`  | 26   | 2   | no ejecutado | No se cambió la distribución de teclado de Windows.                                                                           |
| `TVM-120` | 26   | 3   | parcial      | Parcial: las motas del fondo no se comprobaron con reduced motion.                                                            |
| `SYN-26`  | 27   | 2   | BLOQ         | Pide abrir la web en el navegador del anfitrión; fuera de los límites de la pasada.                                           |
| `SYN-33`  | 27   | 3   | no ejecutado | «Reducir movimiento» de Windows y mirar animaciones; no cupo (P3).                                                            |
| `SYN-127` | 27   | 3   | no ejecutado | «Reducir movimiento» de Windows y mirar animaciones; no cupo (P3).                                                            |
| `SYN-130` | 27   | 1   | BLOQ         | Pide clonar una máquina con la app ya abierta; no se hace.                                                                    |

### Lo que prohibía una regla de la pasada (23)

Tocar `config.json`, volver a un punto de control, pulsar «Clean up» o «Delete…», borrar cachés: se puede en una línea de tiempo desechable. 5 `BLOQ`, 17 no ejecutados y 1 parcial.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                               |
| --------- | ---- | --- | ------------ | -------------------------------------------------------------------------------------------------------------------- |
| `ESC-02`  | 13   | 1   | parcial      | No se leyó el contenido de `config.json` (`scanFolders`) por la regla de no leer ese fichero.                        |
| `BIB-132` | 14   | 1   | BLOQ         | Matar Afterplay a mitad de una sesión lanzada con «Play» fue rechazado por el clasificador de permisos de la sesión. |
| `OVL-17`  | 18   | 3   | BLOQ         | Pide escribir `"NoEsUnAtajo"` en `config.json`, que la regla de la prueba prohíbe tocar.                             |
| `PLN-101` | 19   | 1   | no ejecutado | Caché ya cargada: la máquina ya tiene el calendario cargado; no se borró la caché.                                   |
| `PLN-102` | 19   | 1   | no ejecutado | Caché ya cargada: lo más parecido, «Refresh» con la caché cargada tardó 21,3 s.                                      |
| `PLN-103` | 19   | 2   | no ejecutado | Arranque sin caché.                                                                                                  |
| `STA-64`  | 21   | 2   | BLOQ         | Sin ver con P3 (`v20`). Antes: No se borran juegos en esta pasada.                                                   |
| `INT-47`  | 23   | 2   | no ejecutado | «Clean up» de Images, prohibido en esa tanda.                                                                        |
| `INT-88`  | 23   | 1   | no ejecutado | Pide que no exista `upcoming.json` (ya hay uno de hace horas); borrarlo sería deshacer datos de la máquina.          |
| `PAR-71`  | 24   | 1   | no ejecutado | Exige volver a un punto de control; la ronda lo prohibía.                                                            |
| `PAR-72`  | 24   | 2   | no ejecutado | Exige volver a un punto de control; la ronda lo prohibía.                                                            |
| `AJU-25`  | 25   | 3   | BLOQ         | Pide editar `config.json`, que la regla de la prueba prohíbe tocar.                                                  |
| `AJU-26`  | 25   | 3   | BLOQ         | Igual que AJU-25.                                                                                                    |
| `AJU-56`  | 25   | 3   | no ejecutado | Pide pulsar «Clean up» de Images (prohibido en esa tanda).                                                           |
| `AJU-74`  | 25   | 2   | no ejecutado | «Clean up» de copias locales, deshabilitado: 0 KB.                                                                   |
| `AJU-76`  | 25   | 1   | no ejecutado | Borran del bucket (no se pulsó ningún «Delete…»).                                                                    |
| `AJU-77`  | 25   | 2   | no ejecutado | Ídem AJU-76.                                                                                                         |
| `AJU-78`  | 25   | 2   | no ejecutado | Ídem AJU-76.                                                                                                         |
| `AJU-124` | 25   | 3   | no ejecutado | Pide editar `config.json`.                                                                                           |
| `AJU-144` | 25   | 3   | no ejecutado | Tocan `config.json` o la carpeta de datos.                                                                           |
| `AJU-145` | 25   | 1   | no ejecutado | Ídem AJU-144.                                                                                                        |
| `AJU-146` | 25   | 1   | no ejecutado | Ídem AJU-144.                                                                                                        |
| `AJU-147` | 25   | 1   | no ejecutado | Ídem AJU-144.                                                                                                        |

### Una base 1.x sintética (13)

Hay que construir la base con las migraciones de `drizzle/`; no hay ninguna biblioteca 1.x en las máquinas. 12 `BLOQ`, 1 no ejecutado y 0 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                       |
| --------- | ---- | --- | ------------ | -------------------------------------------------------------------------------------------- |
| `AJU-117` | 25   | 3   | no ejecutado | Pide la pantalla de la migración 1.x.                                                        |
| `SYN-141` | 27   | 2   | BLOQ         | Pide una biblioteca importada de la 1.x preparada por §28; no la hay.                        |
| `DAT-80`  | 28   | 1   | BLOQ         | Migración 1.x: falta una base 1.x sintética (construirla con las migraciones de `drizzle/`). |
| `DAT-81`  | 28   | 1   | BLOQ         | Migración 1.x: falta una base 1.x sintética (construirla con las migraciones de `drizzle/`). |
| `DAT-82`  | 28   | 1   | BLOQ         | Migración 1.x: falta una base 1.x sintética (construirla con las migraciones de `drizzle/`). |
| `DAT-83`  | 28   | 1   | BLOQ         | Migración 1.x: falta una base 1.x sintética (construirla con las migraciones de `drizzle/`). |
| `DAT-84`  | 28   | 1   | BLOQ         | Migración 1.x: falta una base 1.x sintética (construirla con las migraciones de `drizzle/`). |
| `DAT-85`  | 28   | 2   | BLOQ         | Migración 1.x: falta una base 1.x sintética (construirla con las migraciones de `drizzle/`). |
| `DAT-86`  | 28   | 1   | BLOQ         | Migración 1.x: falta una base 1.x sintética (construirla con las migraciones de `drizzle/`). |
| `DAT-87`  | 28   | 2   | BLOQ         | Migración 1.x: falta una base 1.x sintética (construirla con las migraciones de `drizzle/`). |
| `DAT-88`  | 28   | 2   | BLOQ         | Migración 1.x: falta una base 1.x sintética (construirla con las migraciones de `drizzle/`). |
| `DAT-89`  | 28   | 2   | BLOQ         | Migración 1.x: falta una base 1.x sintética (construirla con las migraciones de `drizzle/`). |
| `DAT-90`  | 28   | 3   | BLOQ         | Migración 1.x: falta una base 1.x sintética (construirla con las migraciones de `drizzle/`). |

### Parcial: falta una observación (44)

Lo central se vio; falta lo que dice la fila. Se repiten con la misma máquina y el mismo conductor. 0 `BLOQ`, 0 no ejecutados y 44 parciales.

| Caso      | Cap. | P   | Estado  | Motivo                                                                                                                              |
| --------- | ---- | --- | ------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `ARM-66`  | 11   | 2   | parcial | No se vio el destello de la sesión nueva (la lista no la tenía a la vista).                                                         |
| `ALT-15`  | 12   | 2   | parcial | No se puede contar las consultas del main desde la ventana.                                                                         |
| `ALT-21`  | 12   | 2   | parcial | No se probó el título con dos puntos.                                                                                               |
| `ALT-29`  | 12   | 2   | parcial | No se leyó el texto de la pista.                                                                                                    |
| `ALT-53`  | 12   | 1   | parcial | No se leyó la salida de consola.                                                                                                    |
| `ALT-54`  | 12   | 2   | parcial | No se comparó si es «la primera».                                                                                                   |
| `ALT-55`  | 12   | 2   | parcial | Se eligió la 4.ª candidata de «Choose cover» y se guardó; no se pudo comprobar que sea la elegida.                                  |
| `ALT-58`  | 12   | 3   | parcial | No se pulsó «Back».                                                                                                                 |
| `ALT-60`  | 12   | 2   | parcial | No se guardó un id.                                                                                                                 |
| `ALT-67`  | 12   | 2   | parcial | No se probó el id de SteamGridDB.                                                                                                   |
| `ALT-107` | 12   | 2   | parcial | No se desplegó «All files» ni se probó cancelar.                                                                                    |
| `ALT-124` | 12   | 2   | parcial | No se miró en la ficha.                                                                                                             |
| `ESC-20`  | 13   | 3   | parcial | No se midió por separado lo que tarda esa carpeta.                                                                                  |
| `ESC-27`  | 13   | 3   | parcial | Es una compartición de la propia máquina: no prueba un servidor remoto ni cortes de `fs.watch` de verdad.                           |
| `BIB-103` | 14   | 1   | parcial | No se midió que el scroll suba al cambiar de pestaña.                                                                               |
| `BIB-105` | 14   | 2   | parcial | Los filtros conservados no se miraron.                                                                                              |
| `BIB-106` | 14   | 2   | parcial | Home, Sessions y Stats no se probaron.                                                                                              |
| `BIB-109` | 14   | 3   | parcial | No se distinguió el fondo de anillos del plan.                                                                                      |
| `BIB-183` | 14   | 3   | parcial | No se desplazó para ver el panel (ventana de 1000×700).                                                                             |
| `BIB-199` | 14   | 1   | parcial | No se miró el panel del Overview ni se reinició la app.                                                                             |
| `HOM-22`  | 15   | 2   | parcial | No se probó a mitad de duración ni con menos de 5 juegos en el grupo.                                                               |
| `HOM-63`  | 15   | 1   | parcial | No se probó a 1920 px.                                                                                                              |
| `HOM-86`  | 15   | 2   | parcial | No se probó con un reordenado por arrastre.                                                                                         |
| `HOM-139` | 15   | 2   | parcial | No se probó la torre de un endless.                                                                                                 |
| `HOM-143` | 15   | 3   | parcial | No se pudo medir el primero entre 20 y 55 s porque Home ya llevaba abierta.                                                         |
| `HOM-166` | 15   | 2   | parcial | No se recorrieron todas las cajas.                                                                                                  |
| `PLN-23`  | 19   | 2   | parcial | No se leyó el registro del proceso principal.                                                                                       |
| `PLN-51`  | 19   | 2   | parcial | El agarre se hizo con la fila fuera de pantalla: no se completó el viaje al puesto 1 ni se midió la velocidad según la profundidad. |
| `PLN-53`  | 19   | 2   | parcial | No se releyó el orden.                                                                                                              |
| `PLN-122` | 19   | 2   | parcial | No se comprobó que sea el de más interés.                                                                                           |
| `PLN-135` | 19   | 2   | parcial | No se esperó a ver si cambiaba algún dato.                                                                                          |
| `PLN-136` | 19   | 2   | parcial | No se releyó la imagen de la fila.                                                                                                  |
| `SES-12`  | 20   | 2   | parcial | No se probó exactamente 30 s.                                                                                                       |
| `SES-15`  | 20   | 1   | parcial | No se pudo ver el recorte de la luz en el borde: mide 3 px (mínimo).                                                                |
| `SES-29`  | 20   | 3   | parcial | No se miró con Week.                                                                                                                |
| `SES-31`  | 20   | 2   | parcial | La banderita no se pudo ver: la cartela «Finished» del piso tapa esa luz.                                                           |
| `SES-145` | 20   | 2   | parcial | No se llegó a «Your numbers».                                                                                                       |
| `TVM-59`  | 26   | 1   | parcial | Parcial: el recuento de Endless no se miró en escritorio.                                                                           |
| `TVM-73`  | 26   | 2   | parcial | Parcial: no se vio la lista de sugerencias con carátula ni se eligió una.                                                           |
| `TVM-79`  | 26   | 1   | parcial | Parcial: no se compararon una a una con la ficha de escritorio.                                                                     |
| `DAT-09`  | 28   | 1   | parcial | Parcial: no se miró la etiqueta «Playthrough 2» en pantalla.                                                                        |
| `DAT-67`  | 28   | 1   | parcial | Parcial: no se vio el primer arranque (la máquina ya llevaba un día de uso).                                                        |
| `TRA-20`  | 31   | 3   | parcial | OK parcial en `40` y `41`: pantallas vacías vistas; la puerta «Add game» propia del cuerpo solo la tienen algunas (`VAC-H5`).       |
| `TRA-21`  | 31   | 2   | parcial | Parcial: «License» y «Third-party notices» no se probaron; no hay enlaces http que abrir.                                           |

### Parcial: el fichero no dice qué falta (17)

0 `BLOQ`, 0 no ejecutados y 17 parciales.

| Caso      | Cap. | P   | Estado  | Motivo                                                                                                                    |
| --------- | ---- | --- | ------- | ------------------------------------------------------------------------------------------------------------------------- |
| `ARM-06`  | 11   | 2   | parcial | El fichero no nombra lo que falta. Último dato: la salida del proceso principal trae errores de Steam y del actualizador. |
| `BIB-42`  | 14   | 2   | parcial | Sin parte apuntada. Último dato: las tarjetas miden 118 px y 316 px (el ancho mínimo de columna).                         |
| `BIB-68`  | 14   | 1   | parcial | Sin parte apuntada. Último dato: probado con Dropped → Playing (mismo código).                                            |
| `BIB-86`  | 14   | 2   | parcial | Sin parte apuntada. Último dato: `extraContent=1` en la base; «Copy» no muestra nada nuevo.                               |
| `BIB-104` | 14   | 2   | parcial | Sin parte apuntada. Último dato: «Sessions 90» y «Achievements 0/20»; el 90 coincide con la base.                         |
| `BIB-147` | 14   | 2   | parcial | Sin parte apuntada. Último dato: Esc cierra sin guardar y la nota reabre vacía.                                           |
| `BIB-180` | 14   | 2   | parcial | Sin parte apuntada. Último dato: la lista de campos vistos («Made by», «Released», «Genres»…).                            |
| `BIB-262` | 14   | 3   | parcial | Sin parte apuntada. Último dato: pestaña «Library», cifra «17 games», ruta `#/games`.                                     |
| `HOM-135` | 15   | 2   | parcial | No concluyente: no se pudo ver el estado «saved» del modelo guardado.                                                     |
| `HOM-138` | 15   | 2   | parcial | El fichero no dice qué falta; la ciudad se reasienta en cada pausa de más de 160 ms, no una sola vez.                     |
| `HOM-144` | 15   | 3   | parcial | El fichero no dice qué falta; con la ventana minimizada ~125 s no cambió el cielo.                                        |
| `PLN-18`  | 19   | 2   | parcial | El fichero no dice qué falta; el cambio dura ~140 ms y no ~900 ms (las cifras son de una cifra).                          |
| `PLN-156` | 19   | 2   | parcial | El fichero no dice qué falta; con un doble clic muy rápido se aplicó un solo cambio.                                      |
| `SES-59`  | 20   | 3   | parcial | El fichero no dice qué falta; con varios meses y dos años dio «Today, December, November, October, 2026, 2025».           |
| `SES-96`  | 20   | 1   | parcial | El fichero no dice qué falta; la sesión borrada no era la única de su día.                                                |
| `SES-110` | 20   | 3   | parcial | El fichero no dice qué falta; con una sesión viva el contador de la fila avanza cada segundo y el total cada ~30 s.       |
| `TVM-47`  | 26   | 2   | parcial | Parcial: el fichero no dice qué quedó sin ver.                                                                            |

### No se llegó por tiempo (16)

5 `BLOQ`, 9 no ejecutados y 2 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                                                          |
| --------- | ---- | --- | ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `BIB-16`  | 14   | 2   | BLOQ         | No se llegó (reinicio de la app).                                                                                                                               |
| `BIB-44`  | 14   | 2   | BLOQ         | No se llegó (reinicio de la app).                                                                                                                               |
| `BIB-243` | 14   | 2   | BLOQ         | No se pudo muestrear la lista de procesos desde dentro de la máquina (el guion lanzado con `/lanza` no escribió nada).                                          |
| `OVL-10`  | 18   | 1   | BLOQ         | El juego A emulado no guarda la ruta de `EmuFalso.exe` desde «Edit» (`executablePath` nulo) y Play no lanza nada; no se supo cómo vincularla desde la interfaz. |
| `SES-92`  | 20   | 2   | BLOQ         | Exige el overlay activado (ajuste) con un juego en marcha; no se probó.                                                                                         |
| `TLK-26`  | 22   | 1   | parcial      | Parcial: no se probó reiniciar y reabrir con la pregunta sin respuesta.                                                                                         |
| `TLK-84`  | 22   | 3   | no ejecutado | Sin tiempo.                                                                                                                                                     |
| `TLK-102` | 22   | 1   | parcial      | Parcial: no se probó el borrado con el turno vivo.                                                                                                              |
| `TLK-103` | 22   | 2   | no ejecutado | Las dos charlas que escribieron notas ya están fuera de las 50 de la lista (ver `TLK-99`), así que no se pudieron borrar por el menú.                           |
| `INT-35`  | 23   | 2   | no ejecutado | El campo «Steam App ID» de la ficha no salió del modo edición con Intro; no se localizó el botón de guardar.                                                    |
| `INT-41`  | 23   | 3   | no ejecutado | No se probó la búsqueda de candidatas por nombre y año.                                                                                                         |
| `INT-52`  | 23   | 1   | no ejecutado | No se comparó el tiempo con la web de HowLongToBeat.                                                                                                            |
| `INT-98`  | 23   | 3   | no ejecutado | No se miró.                                                                                                                                                     |
| `TVM-51`  | 26   | 1   | no ejecutado | No se llegó al lanzador lento.                                                                                                                                  |
| `TVM-110` | 26   | 2   | no ejecutado | No se dejó el panel 2 min sin tocar.                                                                                                                            |
| `RES-04`  | 29   | 1   | no ejecutado | El alta con «Add game» necesita buscar en IGDB y elegir una portada; no se dio tiempo a automatizarla con el corte.                                             |

### Caso mal planteado o que ya no aplica (12)

El caso pide algo que la app ya no hace así, o el fichero lo da por cubierto en otro caso; hay que reescribirlo antes de pasarlo. 1 `BLOQ`, 5 no ejecutados y 6 parciales.

| Caso      | Cap. | P   | Estado       | Motivo                                                                                                                                                      |
| --------- | ---- | --- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ALT-33`  | 12   | 1   | BLOQ         | Ctrl K no ofrece juegos solo de Steam (el respaldo existe solo dentro del diálogo), así que no se puede planear desde la paleta un juego sin `igdbId`.      |
| `ALT-117` | 12   | 1   | no ejecutado | No reproducible con el banco: haría falta un juego del catálogo cuyo nombre case con una carpeta sin exe; la única carpeta sin exe no tiene emparejamiento. |
| `ESC-08`  | 13   | 2   | parcial      | El tope de 300 no aplica con 32 carpetas (se vio en ESC-26).                                                                                                |
| `BIB-75`  | 14   | 2   | parcial      | Caso mal especificado (ver los hallazgos).                                                                                                                  |
| `BIB-146` | 14   | 2   | parcial      | Caso inexacto: el juego añadido ya trae un playthrough y su plataforma sigue siendo «Steam», no «Emulated».                                                 |
| `HOM-36`  | 15   | 2   | parcial      | Un endless en Dropped (jugado hoy, no ayer) no sale en ningún sitio de Home; el fichero no dice qué falta.                                                  |
| `HOM-55`  | 15   | 2   | parcial      | Un juego con fecha solo de año, sin fijar, no sale ni en la puerta ni en pedidos; el fichero no dice qué falta.                                             |
| `HOM-116` | 15   | 2   | parcial      | Parcial en `42-reloj`: escrito con la medianoche como frontera; con la regla de las 06:00 nada cambia a las 00:00 (caso mal especificado).                  |
| `STA-40`  | 21   | 3   | no ejecutado | No se puede llevar la ventana a 900 px (mínimo 1 016).                                                                                                      |
| `AJU-57`  | 25   | 2   | no ejecutado | Es «Redownload»; se corrió en `23-integraciones.md` (INT-45 y 46).                                                                                          |
| `AJU-66`  | 25   | 2   | no ejecutado | No aplica: el bucket está configurado, no sale el aviso de falta de claves.                                                                                 |
| `AJU-148` | 25   | 2   | no ejecutado | Pide matar y reabrir otra vez con varios ajustes cambiados; la persistencia ya se vio en otros casos.                                                       |

## Resumen por parte y motivo

| Parte                          | Motivo                                                | BLOQ    | No ejecutado | Parcial | Total   |
| ------------------------------ | ----------------------------------------------------- | ------- | ------------ | ------- | ------- |
| No ejecutables aquí            | El dueño o sus claves reales                          | 3       | 6            | 0       | 9       |
| No ejecutables aquí            | Claude Code con la sesión del dueño                   | 15      | 0            | 0       | 15      |
| No ejecutables aquí            | Logros reales de Steam o de emuladores                | 0       | 14           | 0       | 14      |
| No ejecutables aquí            | Una versión publicada (actualizador)                  | 4       | 0            | 0       | 4       |
| No ejecutables aquí            | Un mando físico                                       | 2       | 0            | 1       | 3       |
| No ejecutables aquí            | Un lector de QR                                       | 0       | 1            | 0       | 1       |
| No ejecutables aquí            | Captura de vídeo o de audio                           | 2       | 2            | 8       | 12      |
| No ejecutables aquí            | Esperas de 10 minutos a 8 horas                       | 4       | 10           | 2       | 16      |
| No ejecutables aquí            | Gestos que el conductor no puede hacer                | 7       | 8            | 8       | 23      |
| No ejecutables aquí            | Fallos de un servicio que no se pueden provocar       | 4       | 3            | 2       | 9       |
| No ejecutables aquí            | Pantalla o entorno que la máquina no da               | 4       | 0            | 3       | 7       |
| No ejecutables aquí            | Cambiar el hub compartido de `afterplay-dev`          | 6       | 1            | 0       | 7       |
| **No ejecutables aquí**        | **Subtotal**                                          | **51**  | **45**       | **24**  | **120** |
| Ejecutables, no ejecutados     | Datos de P2 o P3: varios años, varios equipos, logros | 54      | 4            | 12      | 70      |
| Ejecutables, no ejecutados     | Montar juegos o datos concretos                       | 25      | 66           | 21      | 112     |
| Ejecutables, no ejecutados     | Reloj del sistema y radar de sagas                    | 8       | 45           | 13      | 66      |
| Ejecutables, no ejecutados     | Gesto real, diálogo nativo o «Quit» de la bandeja     | 13      | 9            | 25      | 47      |
| Ejecutables, no ejecutados     | Llamadas a la IA (gastan)                             | 7       | 26           | 5       | 38      |
| Ejecutables, no ejecutados     | Bloquear o dañar la base, quitar permisos o el disco  | 23      | 6            | 0       | 29      |
| Ejecutables, no ejecutados     | Claves inventadas y el S3 falso                       | 4       | 19           | 6       | 29      |
| Ejecutables, no ejecutados     | Hub de pruebas y dos dispositivos                     | 12      | 5            | 3       | 20      |
| Ejecutables, no ejecutados     | Cortar la red o un servicio                           | 6       | 10           | 2       | 18      |
| Ejecutables, no ejecutados     | Ajustes y entorno de Windows                          | 10      | 10           | 5       | 25      |
| Ejecutables, no ejecutados     | Lo que prohibía una regla de la pasada                | 5       | 17           | 1       | 23      |
| Ejecutables, no ejecutados     | Una base 1.x sintética                                | 12      | 1            | 0       | 13      |
| Ejecutables, no ejecutados     | Parcial: falta una observación                        | 0       | 0            | 44      | 44      |
| Ejecutables, no ejecutados     | Parcial: el fichero no dice qué falta                 | 0       | 0            | 17      | 17      |
| Ejecutables, no ejecutados     | No se llegó por tiempo                                | 5       | 9            | 2       | 16      |
| Ejecutables, no ejecutados     | Caso mal planteado o que ya no aplica                 | 1       | 5            | 6       | 12      |
| **Ejecutables, no ejecutados** | **Subtotal**                                          | **185** | **232**      | **162** | **579** |
| **Total**                      |                                                       | **236** | **277**      | **186** | **699** |
