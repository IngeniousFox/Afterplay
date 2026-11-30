[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §28. Datos: reglas del historial, copias y migración (`DAT`)

### §28.1 Análisis

Para la persona, «los datos» son tres cosas:

1. Que lo que apunta (estados, horas, gastos, el Plan) se guarde y se lea como espera.
2. Que haya una copia de su biblioteca si algo se rompe.
3. Que, si venía de Afterplay 1.x, todo pase a la 2.0 sin perder nada.

Este capítulo prueba las **reglas del historial** que no son de ninguna pantalla en concreto: las que viven en la puerta de escritura y en las consultas, y que se ven igual desde la ficha, Games, Home y Stats. Los formularios y botones de cada pantalla están en sus capítulos (§12 Alta, §14 Games, §19 Plan, §25 Settings); aquí se provocan con ellos y se comprueban en una **copia de la base**.

#### Dónde está la verdad

- **Una sola base por PC**: `Afterplay2.db` en la carpeta de datos de Afterplay (VERIFICADO: `src/main/db/v2/importer/appData.ts`, `LOCAL_DATABASE_FILE`).
- **SQLite en modo WAL**, con `synchronous=FULL` (VERIFICADO: `src/main/db/v2/connection.ts`). Para leerla: se cierra la app, se copia `Afterplay2.db` con su `-wal` si existe, y se lee la copia.
- **Borrar nunca borra.** Pone una lápida (`syncDeleted` con valor) y no se purga nunca (VERIFICADO: `src/main/db/v2/schema.ts`, columnas de sync). En la copia, una fila «borrada» sigue ahí con `syncDeleted IS NOT NULL`.
- **Todas las escrituras pasan por una puerta única** que valida tipos y reglas (VERIFICADO: `src/main/db/v2/store/store.ts`, `store/columns.ts`). Las enumeraciones **no** tienen `CHECK` en SQL.

#### Tablas que se miran en este capítulo

| Tabla | Qué guarda | Columnas que se comprueban |
| --- | --- | --- |
| `games` | Juego | `title`, `addedAt`, `promotedAt`, `endless`, `isEmulated`, `notes`, `syncDeleted` |
| `plan_entries` | Paso por el Plan (id = el del juego) | `plannedAt`, `pinnedAt`, `note`, `syncDeleted` |
| `playthroughs` | Playthrough | `gameId`, `customLabel`, `manualHours`, `rating`, `syncCreated`, `syncDeleted` |
| `state_events` | Historial de estado | `playthroughId`, `type`, `occurredAt`, `datePrecision`, `note`, `syncCreated` |
| `sessions` | Sesión | `playthroughId`, `emulatorId`, `deviceId`, `startedAt`, `endedAt`, `durationSec`, `closedBy`, `startedBy` |
| `spend_events` | Gasto | `gameId`, `playthroughId`, `type`, `amount`, `currency`, `occurredAt` |
| `game_metadata`, `external_checks`, `achievement_catalogs`, `game_curiosities` | Cachés del juego | se **quedan** al borrar el juego |
| `save_backups` | Índice de copias de partidas | se **queda** al borrar el juego |

#### Estados

| En la interfaz | En la base (`state_events.type`) | Cierra la sesión abierta | Acaba el playthrough |
| --- | --- | --- | --- |
| «Playing» | `started` | — | — |
| «Beaten» | `completed` | Sí | Sí |
| «Dropped» | `dropped` | Sí | Sí |
| «On Hold» | `on_hold` | Sí | No |
| «Resting» (solo endless) | `resting` | Sí | No |
| «Unplayed» | ningún evento | — | — |
| «On your Plan» | `plan_entries` viva, no es un evento | — | — |

Fuentes: `src/shared/gameStatus.ts`, `src/shared/playthroughState.ts` (VERIFICADO).

#### Reglas del historial (todas VERIFICADO salvo que se diga)

**Estado y transiciones**
- **El estado de un juego** es el último evento real de **todos** sus playthroughs juntos (`src/shared/domain/library.ts`).
  - A igual instante gana el creado más tarde, por `syncCreated` (`playthroughState.ts`, `latestRealStateEvent`).
- **Transiciones**: no hay máquina de estados. Cualquier tipo vale en cualquier momento. Solo se rechaza `plan_to_play` (`queries/playthroughs/stateEvents.ts`).

**Efectos de añadir un estado** (`stateEvents.ts`)
- Añadir `started` **pausa** a los otros playthroughs activos del juego cuya fecha de `started` sea ≤ la nueva:
  - les pone `on_hold` (o `resting` en un endless) en el mismo instante;
  - con la nota literal `Pausado automáticamente al empezar otro playthrough.` o `Puesto a descansar automáticamente.` (en español);
  - y les cierra sus sesiones abiertas de este PC.
- Un estado que cierra sesión cierra las **sesiones abiertas de este PC** de ese playthrough en la **fecha del evento** (`endedAt = occurredAt`, `closedBy='user'`).
  - Las que empezaron **después** de esa fecha **se quedan abiertas**.
  - Las de otro PC no se tocan.

**Fecha que envía la interfaz** (VERIFICADO: `src/renderer/src/components/library/edit-game/handleSave.ts`)
- Al cambiar el estado en «Edit», si hay fecha en «Finished / left», el evento va a la **medianoche local** de ese día, con precisión `day`.
- Sin fecha, va a «ahora» con precisión `datetime`.
- Consecuencia: marcar «Beaten» con la fecha de hoy y una sesión abierta desde las 20:00 deja la sesión **abierta** (riesgo 1).

**Corregir el historial**
- Editar un evento (fecha, precisión, nota o tipo) o borrarlo **no** pausa hermanos ni cierra sesiones.
- Borrar el `completed` reabre el playthrough (`stateEvents.ts`).

**«¿Es historia?»** (`src/shared/domain/resolvePlaythrough.ts`)
- Al pulsar Play, al detectar el juego o al asignar una sesión de emulador, la app decide en qué playthrough cae la sesión.
- Si no hay ninguno activo, el último terminó (Beaten o Dropped) y la sesión es de un **día local anterior a hoy**, se crea un playthrough que **nace Beaten**: `started` y `completed` en el mismo instante.
- Si es de hoy, el nuevo nace Playing.
- Un endless nunca crea playthrough nuevo.
- Varias sesiones viejas asignadas seguidas caen en el mismo playthrough «cerrado al vuelo».

**Plan ↔ biblioteca** (`queries/games/*`, `queries/common/canMoveToPlan.ts`)
- Planear crea `plan_entries`, sin playthrough.
- Promocionar pone lápida a la entrada, fija `games.promotedAt` y crea (o reutiliza) un playthrough.
- Devolver al Plan resucita la entrada con `plannedAt` nuevo y **conserva** el playthrough vacío. Solo es posible si se cumplen **las siete condiciones** de §28.3.4.

**Borrar** (`registry.ts`, `deleteGame.ts`)
- Lápida al juego y, en cascada, a sus playthroughs, eventos, sesiones (también abiertas y de otros PCs), entrada del Plan, gastos, instalaciones y desbloqueos.
- Se **quedan** las cachés y las copias de partidas.
- Volver a añadir el mismo juego del catálogo lo **resucita** con el mismo id: vuelven notas y arte, pero no su historial.

**Etiquetas**
- «Playthrough N» no se guarda: N es la posición por orden de creación **contando los borrados** (`queries/common/labels.ts`).

**Horas**
- Horas de un juego = horas a mano de sus playthroughs **más** la suma de sus sesiones cerradas (`src/shared/domain/hours.ts`).
- Las horas a mano van al año del último fin del playthrough (`completed`, `dropped` u `on_hold`); si no hay, al de su primer `started`; si no hay ninguno, a **ningún año**.
- En un endless, siempre a ningún año (`playthroughState.ts`, `library.ts`).

**Gastos**
- Moneda fija `EUR` al crear (`queries/common/currency.ts`).
- El popover de gasto rechaza importes ≤ 0 sin avisar (`detail/AddSpendPopover.tsx`).
- El IPC y la puerta aceptan cualquier número finito.

#### Lo que la base no limita (VERIFICADO: `src/shared/ipc/schemas.ts`, `store/columns.ts`)

- Longitud de títulos, notas y etiquetas.
- Signo de horas a mano e importes.
- Fechas pasadas o futuras.
- `igdbId` y `steamGridDbId` sin exigir entero.

La interfaz pone algunos límites propios; cada caso de §28.3.6 dice cuál.

#### Copias de la base

Las copias las hace `VACUUM INTO` (`src/main/db/backupCore.ts`, `dailyBackup.ts`, `manualBackup.ts`, VERIFICADO según el inventario C, parte C).

| Qué | Valor |
| --- | --- |
| Carpeta de las automáticas | `backups` dentro de la carpeta de datos de Afterplay |
| Nombre de una automática | `Afterplay2-AAAA-MM-DD_HH-mm.db`, en **hora local** |
| Cuándo se mira si toca copia | al arrancar y cada hora |
| Cuándo toca | si no hay ninguna automática, o si la última tiene al menos `backupIntervalHours` (por defecto 24, mínimo 1) |
| Cuántas se guardan | `backupCount` (por defecto 5). Con 0, «Turned off»: no hace copias nuevas ni borra las que hay |
| Copia manual | «Back up now» → `Afterplay2-manual-<ISO UTC con guiones>.db` en la carpeta elegida. Sin rotación |
| Copia manual repetida en el mismo milisegundo | error **en español**: «Ya existe una copia con ese nombre — inténtalo de nuevo en un momento.» |
| Restaurar o importar una copia 2.0 | **No existe** en la app. Solo a mano: cerrar la app y sustituir `Afterplay2.db`. Al abrirla, la app aplica las migraciones que falten y arranca el reloj por encima del mayor guardado (`connection.ts`). DEDUCIDO: funciona si la copia es del mismo esquema o anterior. |
| Exportar | No hay exportación de la biblioteca a otro formato. Solo copias de la base y exportar las claves (§25). |

#### Migración 1.x → 2.0 (VERIFICADO según el inventario C, parte C, y el inventario B §10)

**Cuándo salta** (`src/main/migration/cutoverProgress.ts`)

| Situación | Resultado |
| --- | --- |
| No existe `Afterplay.db` 1.x (instalación limpia) | **Nada**: base vacía y la app normal |
| Existe `Afterplay.db` y falta `Afterplay2.db` | Pantalla de migración |
| Existe `cutover-progress.json` sin `completed` | Pantalla de migración |

**Camino solo local** (sin la biblioteca compartida 1.x configurada): `checking` → `importing` → `local-migration` → listo.

**La pantalla de migración**
- Tapa la app entera (`MigrationGate.tsx`).
- Pasos: «Check your PCs», «Copy your library», «Connect sync», «Upload», «Finish».
- Textos por estado: «Getting ready», «Copying your library», «Setting up this PC», «Something went wrong».
- Botón «Try again».
- Pie de error: «Your Afterplay 1 library has not been changed.».

**Qué hace la importación**
1. Copia la 1.x a `backups/Afterplay-before-v2-<ISO>.db`.
2. Escribe el marcador `Afterplay2.db.importing`.
3. Importa **todo o nada**.
4. Si falla, borra la 2.0 y el marcador.

**Qué deja en disco**
- La 1.x intacta.
- Una `Afterplay-before-v2-*.db` **por intento**.
- `cutover-progress.json` con `completed:true` para siempre.
- Con biblioteca compartida, además `Afterplay-remote-*.db`, que no se borra al acabar bien.

**Datos que cambian al migrar**
- Las sesiones abiertas de la 1.x se cierran en su último latido.
- Las sesiones pasan a ser del dispositivo «Afterplay 1.x» (`legacy`).
- `plan_to_play` desaparece: pasa a `plan_entries`.
- El papeleo del alta pasa a precisión `unknown`.

#### Base generada (P2/P3) y cachés

La receta está en §6.6. Lo que la app **regenera** al abrir una base generada sin cachés:
- ficha y portada (`game_metadata`), con red y claves;
- comprobaciones externas (`external_checks`);
- curiosidades, que **gastan** (§2.2);
- recaps del Journey, que **se encolan solos** los de los últimos 92 días y gastan.

Una base generada no debe llevar al lado `Afterplay.db` ni `cutover-progress.json`.

### §28.2 Riesgos

1. **Marcar un estado con fecha cierra mal la sesión abierta.** Con fecha tecleada (medianoche) la sesión queda abierta; con fecha pasada, se recorta y se pierde tiempo (`stateEvents.ts`, `edit-game/handleSave.ts`). G1 si se pierde tiempo.
2. **Corregir el historial deja dos playthroughs activos.** Editar el tipo a `started` o borrar el `completed` no pausa a los hermanos.
3. **«¿Es historia?» con el reloj cerca de la medianoche.** El corte es el día local: una sesión de las 23:59 asignada a las 00:01 nace Beaten.
4. **Devolver al Plan con las siete condiciones.** Una condición mal evaluada esconde historial dentro del Plan.
5. **Borrar un juego con sesión abierta.** El watcher sigue con una sesión que ya tiene lápida. Las cachés y las copias de partidas se quedan.
6. **Lo que la base no limita y la interfaz sí, o no.** Horas negativas, importes negativos, títulos vacíos o larguísimos: cifras negativas en Stats.
7. **No hay restaurar.** Quien necesita su copia no encuentra cómo, y el camino a mano depende de cerrar la app del todo (bandeja).
8. **Copias con nombre en hora local.** En el cambio de hora de otoño puede saltarse una copia. Una manual dentro de `backups` no cuenta.
9. **Migración.** Reintentos que acumulan copias, un corte a mitad, una 1.x con sesiones abiertas.
10. **Base generada.** Que la app no regenere bien las cachés, o que gaste sin que nadie pulse nada.

### §28.3 Casos

#### §28.3.1 Estados y sus efectos

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `DAT-01` | 1 | Z | `40·P1` | Juego con un playthrough en «Playing». En su ficha, «Add playthrough» y lo pongo en «Playing» (sin fecha). | El primero queda en «On Hold» con la nota «Pausado automáticamente al empezar otro playthrough.» y la misma fecha y hora que el nuevo `started`. El juego sigue en «Playing». | Ficha (historial); copia de la base: `state_events` del primero, `type='on_hold'`, `occurredAt` = el del nuevo `started` |
| `DAT-02` | 2 | Z | `50·P3` | Lo mismo en un juego endless (Neverending Fields). | El otro playthrough pasa a «Resting» con la nota «Puesto a descansar automáticamente.». | Ficha; copia: `type='resting'` |
| `DAT-03` | 2 | Z | `40·P1` | Juego con Playthrough 1 «Playing» desde el 1-mar-2026. Añado Playthrough 2 con «Playing» y fecha de inicio 1-ene-2019. | El Playthrough 1 **no** se pausa (su `started` es posterior). La ficha avisa de dos playthroughs en curso y ofrece fusionarlos (`iterations:concurrent`). | Ficha; copia: dos playthroughs con `started` como último evento |
| `DAT-04` | 3 | Z | `40·P1` | Dos `started` con la misma fecha y hora exactas en dos playthroughs (segundo añadido después). | El primero se pausa (corte `<=`). | Copia: `on_hold` en el primero |
| `DAT-05` | 1 | M | `40·P1` | Lanzo Lantern Hollow a las 20:00, juego 30 min y, con el juego abierto, en la ficha cambio el estado a «Beaten» **sin** fecha. | La sesión se cierra en ese instante (unos 1800 s), con `closedBy='user'`. El juego queda «Beaten». | Registro del juego falso; copia: `sessions.endedAt`, `durationSec`, `closedBy` |
| `DAT-06` | 1 | M | `40·P1 + reloj a 20:00` | Lanzo Lantern Hollow a las 20:00. A las 20:30, con el juego abierto, «Edit» › estado «Beaten» y en «Finished / left» elijo la fecha de **hoy**. | **SOSPECHA:** el evento va a las 00:00 de hoy y la sesión, que empezó a las 20:00, **sigue abierta** (`edit-game/handleSave.ts`, `sessionsClose.ts`). Lo correcto: la sesión se cierra al marcar el desenlace, o la interfaz avisa. | Copia: `state_events.occurredAt` (00:00 local), `sessions.endedAt IS NULL` |
| `DAT-07` | 1 | M | `40·P1 + reloj` | Sesión abierta desde anteayer a las 22:00 (reloj movido con el juego abierto). Marco «Beaten» con fecha de **ayer**. | **SOSPECHA:** la sesión se cierra en la medianoche de ayer y las horas posteriores se pierden. Lo correcto: no recortar tiempo medido, o avisar antes. | Registro del juego falso frente a `sessions.durationSec` |
| `DAT-08` | 1 | Z | `40·P1` | Juego en «Playing» sin sesión abierta. Lo pongo «On Hold», luego «Playing» otra vez. | Dos eventos nuevos en el **mismo** playthrough (On Hold es pausa). No se crea playthrough nuevo. | Ficha; copia: `playthroughs` sin fila nueva |
| `DAT-09` | 1 | Z | `40·P1` | Juego «Beaten». Pulso Play en su ficha y lo cierro a los 60 s. | Se crea «Playthrough 2» con `started` a la hora del Play y la sesión cuelga de él. El juego pasa a «Playing». | Ficha; copia: playthrough nuevo, `state_events.started` |
| `DAT-10` | 1 | Z | `50·P3` | Neverending Fields (endless) en «Resting». Pulso Play. | **No** se crea playthrough: se reanuda el único con un `started`. | Copia: un solo playthrough vivo |
| `DAT-11` | 2 | Z | `40·P1` | Pongo «Resting» a un juego **no** endless con una sesión abierta (si la interfaz lo permite). | Si se puede elegir, cierra la sesión (`closesOpenSession` incluye `resting`). Si la interfaz no ofrece «Resting» para un juego normal, se apunta como N/A. | Pantalla; copia |
| `DAT-12` | 2 | Z | `40·P1` | Dos eventos con la misma fecha y hora en el mismo juego: «Playing» y después «Beaten». | El juego queda «Beaten» (gana el creado después). | Ficha; copia: `syncCreated` de los dos |
| `DAT-13` | 2 | Z | `50·P3` | Miro Future Ending (Beaten con fecha 1-ene-2030) en Games ordenado por «Last played». | **SOSPECHA:** sale el primero, porque «Last played» toma el evento de 2030 (`src/shared/lastPlayedAt.ts`). Lo correcto: una fecha futura no adelanta «Last played», o la interfaz no deja teclearla. | Games |
| `DAT-14` | 2 | Z | `40·P1` | En «Edit» intento poner una fecha de fin futura. | Se apunta si el selector lo permite. Si lo permite, el juego queda «Beaten» hoy con fecha futura (ver DAT-13). | Pantalla; copia |

#### §28.3.2 Corregir el historial

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `DAT-15` | 1 | Z | `40·P1` | Juego con Playthrough 1 «Beaten» y Playthrough 2 «Playing». En el historial del 1 borro su «Beaten». | **SOSPECHA:** el 1 vuelve a «Playing» y quedan **dos activos** sin pausa (`stateEvents.ts`, `deleteStateEvent`). Lo correcto: ofrecer la fusión (aviso de dos en curso) o pausar uno. | Ficha (aviso de dos playthroughs en curso); copia |
| `DAT-16` | 1 | Z | `40·P1` | Igual, pero edito el tipo del evento «Beaten» del 1 a «Playing». | **SOSPECHA:** mismo resultado que DAT-15, sin auto-pausa. Lo correcto: lo mismo que DAT-15. | Ficha; copia |
| `DAT-17` | 1 | Z | tras `DAT-15` | Pulso fusionar y dejo el 2. | Sesiones, eventos y gastos del 1 pasan al 2; sus horas a mano se **suman**; el 1 queda con lápida; el total de horas del juego **no cambia**. | Ficha (horas antes y después); copia |
| `DAT-18` | 2 | Z | tras `DAT-17` | Repito la fusión desde otra ventana con el playthrough ya borrado (o la invoco dos veces seguidas). | Toast «One of those playthroughs no longer exists. It may have been deleted on another PC.». | Pantalla |
| `DAT-19` | 1 | Z | `40·P1` | Juego con sesión abierta. Edito la fecha del `started` del playthrough a ayer. | Corregir el pasado **no** cierra ni pausa nada: la sesión sigue abierta. | Copia: `sessions.endedAt IS NULL` |
| `DAT-20` | 2 | Z | `40·P1` | Borro el único evento de un juego. | El juego pasa a «Unplayed»; el playthrough sigue existiendo. | Ficha; Games; copia |
| `DAT-21` | 2 | Z | `40·P1` | Cambio la fecha del «Beaten» de un juego de 2026 a 2024. | Stats 2024 suma ese «Beaten» en «Games finished» y lo quita de 2026. Las horas a mano del playthrough pasan a 2024. | Stats; copia |

#### §28.3.3 «¿Es historia?» y el reloj

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `DAT-22` | 1 | M | `40·P1 + reloj a 23:58` | Juego del emulador ya «Beaten». Con el reloj a las 23:58 juego en EmuFalso 1 min (sesión sin asignar). Asigno la sesión a las 23:59. | Es de hoy: se crea un playthrough nuevo en «Playing». | Pending; ficha; copia: `state_events` del nuevo, solo `started` |
| `DAT-23` | 1 | M | `40·P1 + reloj a 23:58` | Igual, pero espero a las 00:01 para asignar. | La sesión es «de ayer»: el playthrough nuevo **nace Beaten** (`started` y `completed` en el mismo instante, `resolvePlaythrough.ts`). El juego sigue «Beaten». | Copia: dos eventos con el mismo `occurredAt` |
| `DAT-24` | 2 | Z | tras `DAT-23` | Asigno otra sesión pendiente de anteayer al mismo juego. | Cae en el **mismo** playthrough «cerrado al vuelo»; no se crea un tercero. | Copia: sin playthrough nuevo |
| `DAT-25` | 2 | Z | `40·P1` | Juego «Playing» con su `started` el viernes. Asigno una sesión de emulador del martes anterior. | Cae en ese playthrough sin escribir otro `started` (ya tiene uno posterior). | Copia: sin evento nuevo |
| `DAT-26` | 2 | M | `40·P1` | Asigno a un juego **no** marcado como emulado una sesión pendiente. | Error «El juego <id> no está marcado como emulado» (en español, sospecha S12). Nada cambia. | Pantalla; copia |
| `DAT-27` | 3 | M | `40·P1 + reloj al 29-mar-2026 01:59` | Asigno, a las 03:01 (tras el cambio de hora), una sesión que empezó a las 01:50. | Es del mismo día: el playthrough nace «Playing». | Copia |

#### §28.3.4 Plan ↔ biblioteca: las siete condiciones

Base común de DAT-28 a DAT-36: un juego dado de alta en la biblioteca sin estado y sin horas («Unplayed»), sin nada más. Cada caso añade **una** cosa y prueba «Move to Plan» (o el control equivalente de la ficha, §14/§19).

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `DAT-28` | 1 | Z | `40·P1` | Sin añadir nada, lo devuelvo al Plan. | Pasa al Plan. `plan_entries` viva con `plannedAt` = ahora; `games.promotedAt` = null; su playthrough vacío se **conserva**. | Plan; copia |
| `DAT-29` | 1 | Z | `40·P1` | Le añado una compra de 20 € y lo devuelvo. | Se permite (comprar y no jugar es el caso del Plan). | Plan; copia: `spend_events.type='purchase'` |
| `DAT-30` | 1 | Z | `40·P1` | Le añado un gasto dentro del juego (`ingame_spend`), si la interfaz lo distingue, y lo intento. | No se ofrece o falla con «This game has play records or is already on your Plan.». | Ficha |
| `DAT-31` | 1 | Z | `40·P1` | Le pongo 1 h a mano. | No se puede devolver. | Ficha |
| `DAT-32` | 2 | Z | `40·P1` | Le pongo 0 h a mano (escribo «0»). | Sí se puede (0 no cuenta, `canMoveToPlan.ts`). | Ficha |
| `DAT-33` | 1 | Z | `40·P1` | Le pongo una valoración, o marco contenido extra. | No se puede. | Ficha |
| `DAT-34` | 1 | Z | `40·P1` | Le pongo cualquier estado, aunque sea «Playing» sin fecha. | No se puede (cualquier evento bloquea, también el papeleo). | Ficha |
| `DAT-35` | 1 | Z | `40·P1` | Juego con una sesión (la juego 30 s). | No se puede. | Ficha |
| `DAT-36` | 2 | Z | `40·P1` | Juego con dos playthroughs vacíos. | No se puede (como mucho uno). | Ficha |
| `DAT-37` | 2 | Z | `40·P1` | Juego con desbloqueos de logros o con una copia de partida (si P1 tiene alguno). | No se puede. | Ficha |
| `DAT-38` | 1 | Z | `40·P1` | Planeo un juego con la nota «para el verano», lo paso a la biblioteca («Playing») y luego borro su estado y lo devuelvo al Plan. | Vuelve con `plannedAt` nuevo, sin fijar en Up next y **con la nota «para el verano»**. «Added to your Plan» enseña solo el último paso. | Plan; ficha; copia: `plan_entries.note` |
| `DAT-39` | 2 | Z | tras `DAT-38` | Lo vuelvo a pasar a la biblioteca. | Reutiliza el **mismo** playthrough: la ficha sigue diciendo «Playthrough 1», no «Playthrough 2». | Ficha; copia: un playthrough |
| `DAT-40` | 2 | Z | `40·P1` | Promociono un planeado sin fechas como «Beaten». | El `completed` va con precisión `unknown`. El juego no sube en «Last played» y su año no se ve afectado. | Games (orden); Stats; copia: `datePrecision='unknown'` |
| `DAT-41` | 1 | Z | `40·P1` | Promociono el mismo juego dos veces (doble clic o dos ventanas). | La segunda falla o no hace nada; no se duplica el papeleo. | Copia: un `completed` |

#### §28.3.5 Borrar, etiquetas, horas a mano y gastos

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `DAT-42` | 1 | M | `40·P1` | Lanzo Lantern Hollow y, con el juego abierto, borro el juego en Afterplay. Cierro el juego a los 2 min. | El juego desaparece de todas las pantallas y la sesión no aparece en ninguna cifra. No hay errores de consola del watcher. | Pantallas; consola; copia: `games`, `playthroughs` y `sessions` con `syncDeleted`; la sesión sigue con `endedAt IS NULL` |
| `DAT-43` | 1 | A | tras `DAT-42` | Copia de la base: miro `game_metadata`, `external_checks`, `game_curiosities` y `save_backups` de ese juego. | Siguen **sin** lápida (se quedan a propósito, `registry.ts`). | Copia |
| `DAT-44` | 1 | Z | tras `DAT-42` | Lo vuelvo a añadir desde el catálogo. | Mismo id de juego. Vuelve con su portada sin descargarla de nuevo, sin sesiones ni historial, con un playthrough nuevo que se llama «Playthrough 2». | Ficha; copia: `games.id` igual, `syncDeleted` null |
| `DAT-45` | 2 | Z | `40·P1` | Juego con tres playthroughs. Borro el segundo. | Quedan «Playthrough 1» y «Playthrough 3» (no se renumeran). | Ficha |
| `DAT-46` | 2 | Z | `40·P1` | Renombro un playthrough a «Playthrough 2» estando en la posición 2. | Se guarda como automático (`customLabel` null). | Copia: `playthroughs.customLabel` |
| `DAT-47` | 2 | Z | `40·P1` | Lo renombro a «  Mi ronda  ». | Se guarda «Mi ronda», recortado. | Ficha; copia |
| `DAT-48` | 1 | Z | `40·P1` | Juego con una sesión de 1 h. En «Edit» pongo 5 h a mano. | Total del juego: 6 h (a mano **más** medidas, `hours.ts`). | Ficha; Games |
| `DAT-49` | 1 | Z | `40·P1` | Pongo horas a mano a un playthrough sin fechas. | Cuentan en Stats «All time» y en **ningún** año. Sale la nota «<h> of the hand-logged time have no date…» si suman ≥ 1 h. | Stats |
| `DAT-50` | 1 | Z | tras `DAT-49` | Le pongo fecha de fin de 2025. | Esas horas pasan al año 2025. | Stats 2025 |
| `DAT-51` | 2 | Z | `50·P3` | Neverending Fields: 300 h a mano y «Resting» en 2026. Miro Stats 2026. | Las 300 h **no** cuentan en 2026 (endless, `library.ts`). Solo en All time. | Stats |
| `DAT-52` | 1 | Z | `40·P1` | Añado un gasto de 0 € desde el popover de gasto de la ficha. | El botón no hace nada (importe ≤ 0, `AddSpendPopover.tsx`). **SOSPECHA:** sin aviso. Lo correcto: decir por qué no se guarda. | Ficha; copia: ninguna fila nueva |
| `DAT-53` | 1 | Z | `40·P1` | Añado −10 € en el mismo popover (un reembolso). | No se guarda, sin aviso (ver DAT-52). Se apunta como roce: no hay forma de apuntar un reembolso. | Ficha |
| `DAT-54` | 1 | Z | `40·P1` | Añado 0,01 € y 999 999,99 €. | Se guardan tal cual. Total del juego y «Total spent» con dos decimales, sin notación científica y sin cortarse. | Ficha; Stats; copia: `amount` |
| `DAT-55` | 1 | Z | `40·P1` | En «Add game», origen «Purchased», precio «−5». | Se apunta qué pasa. El alta lo acepta (`parseOptionalNumber`, `initialPlaythrough.ts`: se escribe todo importe distinto de 0). **SOSPECHA:** un gasto negativo entra por el alta pero no por el popover. Lo correcto: la misma regla en los dos sitios. | Copia: `spend_events.amount = -5` |
| `DAT-56` | 2 | Z | `40·P1` | Alta con precio «0». | No se crea gasto (0 no se escribe). | Copia |
| `DAT-57` | 1 | Z | `50·P3` | Miro el gasto de Pixel Garden 🌱🎮 (15 en `USD`) en su ficha y en Stats. | **SOSPECHA:** se pinta «€15.00» y se suma a los euros (`format.ts`). Lo correcto: no mezclar monedas. | Ficha; Stats; copia: `currency='USD'` |
| `DAT-58` | 1 | Z | `40·P1` | Borro un playthrough que tiene un gasto asignado. | El gasto se queda en el juego (su `playthroughId` pasa a null); el total del juego no cambia. | Ficha; copia |

#### §28.3.6 Lo que la base no limita

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `DAT-59` | 2 | Z | `40·P1` | En «Edit», cambio el título a 5 000 caracteres (pegados). | La base lo acepta (sin tope). La interfaz no se rompe: el título baja de línea o se acorta con criterio en tarjetas, y entero en la ficha (§2.5). Se apunta si la interfaz pone un límite. | Games; ficha; Home |
| `DAT-60` | 2 | Z | `40·P1` | Cambio el título a «   » (solo espacios) y luego a vacío. | **SOSPECHA:** la base acepta un título vacío (`schemas.ts`, `updateGame.ts`). Lo correcto: la interfaz no deja guardarlo. | Ficha; copia: `games.title` |
| `DAT-61` | 2 | Z | `40·P1` | Título con emoji, árabe y una «e» con acento combinante: «Ñandú 🎮 مرحبا é». | Se guarda y se lee igual, byte a byte. Búsqueda en Ctrl K por «ñandú» lo encuentra. | Ficha; copia |
| `DAT-62` | 2 | A | `40·P1` | Intento guardar una nota con el carácter NUL (pegado desde un fichero). | La escritura se rechaza (`columns.ts`) y la interfaz enseña un error. **SOSPECHA:** el mensaje es técnico y en español. Lo correcto: un mensaje de interfaz. | Pantalla; copia: nota sin cambiar |
| `DAT-63` | 1 | Z | `40·P1` | En «Edit», horas a mano «−10». | **SOSPECHA:** se guarda (`parseOptionalNumber` acepta negativos; la base también). El total del juego baja 10 h. Lo correcto: rechazar negativos. | Ficha; Stats; copia: `manualHours = -10` |
| `DAT-64` | 2 | Z | `40·P1` | Horas a mano «1e3» y «0.0001». | Se apunta qué guarda (1000 y 0,0001). La ficha lo pinta con el formato de duración (§2.5), no como «1e3». | Ficha |
| `DAT-65` | 2 | A | `40·P1` | Desde la consola de la ventana (conductor), llamo a crear un juego con `source.igdbId = 1.5`. | **SOSPECHA:** error sin traducir (`RangeError` de `gameIdForIgdb`). La interfaz normal nunca lo envía; se apunta como robustez del IPC. Lo correcto: `IPC "games:createWithDetails": invalid arguments`. | Consola |
| `DAT-66` | 3 | A | `40·P1` | Desde la consola, `games:update` con una clave inventada (`{ foo: 1 }`). | Error `IPC "games:update": invalid arguments (...)`; nada cambia (`strictObject`). | Consola; copia |

#### §28.3.7 Copias locales y recuperar una copia

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `DAT-67` | 1 | A | `30·P0` | Arranco la app por primera vez y miro la carpeta de datos. | En `backups` aparece una `Afterplay2-AAAA-MM-DD_HH-mm.db` con la hora **local** del arranque, sin `-wal` ni `-shm` de 0 bytes al lado. | Disco |
| `DAT-68` | 1 | A | `40·P1` | Arranco la app 5 veces seguidas en el mismo día. | No se crean copias nuevas (hace menos de 24 h de la última). | Disco |
| `DAT-69` | 1 | A | `40·P1 + reloj` | Muevo el reloj 25 h adelante con la app abierta y espero hasta 1 h (tic horario). | Aparece una copia nueva sin reiniciar la app. | Disco |
| `DAT-70` | 2 | A | `40·P1 + reloj` | Fuerzo 7 copias (viajes de 25 h). | Quedan 5 (por defecto) y se borran las más viejas con sus acompañantes. | Disco |
| `DAT-71` | 2 | Z | `40·P1` | En Settings › Backups, «Automatic backups» = «Turned off». Muevo el reloj 25 h. | No se crea copia nueva y **no** se borran las que había. | Disco |
| `DAT-72` | 2 | A | `40·P1 + reloj al 25-oct-2026 02:30 (primera vez)` | Con «How often» = «Every 6 hours» y la última copia a las 02:30 de la primera pasada, dejo pasar el cambio de hora hasta las 02:30 de la segunda pasada. | **SOSPECHA:** el nombre de copia de la segunda pasada coincide en minuto con el de la primera y se salta (`dailyBackup.ts`). Lo correcto: no se pierde ninguna copia; nombres en UTC. | Disco |
| `DAT-73` | 2 | Z | `40·P1` | «Back up now» y elijo el Escritorio. | «Saved to <ruta>»; fichero `Afterplay2-manual-<ISO UTC>.db`, abrible como SQLite, con las mismas filas que la base viva. | Pantalla; disco; abro la copia en el anfitrión |
| `DAT-74` | 3 | Z | `40·P1` | «Back up now» en `backups` (la misma carpeta de las automáticas). Arranco la app al día siguiente. | La manual no cuenta para la rotación ni hace que toque copia en cada arranque (cicatriz de `dailyBackup.ts`). | Disco |
| `DAT-75` | 2 | Z | `40·P1` | «Back up now» en una carpeta sin permiso de escritura (por ejemplo, la raíz de una unidad protegida). | «Couldn't create the backup: <mensaje>». La app sigue. | Pantalla |
| `DAT-76` | 1 | M | `40·P1` | Hago de persona que perdió datos: busco en la app cómo volver a la copia de ayer. | **SOSPECHA:** no hay «restaurar» en ningún sitio (no existe el canal; `contract.ts`). Lo correcto: un camino visible, aunque sea una explicación con «Open» de la carpeta de datos. Es un hallazgo de tipo idea o roce. | Settings; Ctrl K |
| `DAT-77` | 1 | A | tras `DAT-76` | Restauro a mano: cierro la app desde la bandeja («Quit»), compruebo que no queda ningún proceso, sustituyo `Afterplay2.db` (y borro `-wal` y `-shm`) por la copia de ayer, y arranco. | Arranca con los datos de la copia. Las sesiones de hoy ya no están. No aparece la pantalla de migración. Se hace una copia automática nueva. | Pantallas; disco; procesos |
| `DAT-78` | 1 | A | `40·P1` | Igual que DAT-77, pero con la app **todavía abierta en la bandeja** (sin «Quit»). | Se apunta qué pasa. Lo esperado: Windows no deja sustituir el fichero o la app sobreescribe la copia. Es el riesgo de restaurar a mano. | Disco; pantallas |

#### §28.3.8 Migración desde 1.x

Una base 1.x **sintética** sí es viable: se crean las tablas con las migraciones 1.x del repositorio (`drizzle/`) sobre un fichero vacío y se insertan filas mínimas inventadas. El importador exige las columnas por nombre (`importer/source.ts`), así que la base tiene que salir de esas migraciones y no escribirse a mano. `scripts/gen-e2e-seed.ts` y `e2e/migration-screen.spec.ts` son la referencia del repo (DEDUCIDO). Sin la biblioteca compartida configurada, la migración va por el camino solo local.

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `DAT-79` | 1 | M | `20` | Instalación limpia: abro la app por primera vez. | **No** sale la pantalla de migración. Hay biblioteca vacía y `Afterplay2.db`. No hay `cutover-progress.json` ni `Afterplay.db`. | Pantalla; disco |
| `DAT-80` | 1 | M | `20 + Afterplay.db sintética` | Con la app sin abrir, copio una 1.x sintética mínima (3 juegos, 1 planeado, 4 sesiones, 1 gasto) como `Afterplay.db` en la carpeta de datos. Abro la app. | Pantalla de migración: «Getting ready», «Copying your library», «Setting up this PC», y la app. Juegos, sesiones, gasto y el planeado (en el Plan) están. | Pantalla; disco |
| `DAT-81` | 1 | A | tras `DAT-80` | Miro el disco y la copia de la base. | `Afterplay.db` intacta (misma huella que antes). `backups/Afterplay-before-v2-*.db`. `cutover-progress.json` con `completed:true`. Sesiones con `deviceId='legacy'`. Juego planeado con `plan_entries` viva. | Disco; copia |
| `DAT-82` | 1 | M | tras `DAT-80` | Cierro y abro la app otra vez. | No vuelve a migrar. | Pantalla |
| `DAT-83` | 1 | M | `20 + 1.x con una sesión abierta` | La 1.x sintética tiene una sesión sin fin con último latido a las 18:00. Migro. | La sesión queda cerrada en las 18:00 con su duración. | Copia: `endedAt` y `durationSec` |
| `DAT-84` | 1 | M | `20 + 1.x con un NUL en una nota` | La 1.x tiene una nota con el carácter NUL. Migro. | Error con «Try again» y «Your Afterplay 1 library has not been changed.». La 1.x sigue intacta; no queda `Afterplay2.db`. | Pantalla; disco |
| `DAT-85` | 2 | M | tras `DAT-84` | Pulso «Try again» tres veces. | Cada intento deja otra `Afterplay-before-v2-*.db` (con `-2`, `-3`…). **SOSPECHA:** se acumulan sin límite (`runtime.ts`). Lo correcto: no acumular copias idénticas. | Disco |
| `DAT-86` | 1 | A | `20 + 1.x grande` | Con una 1.x sintética de 400 juegos, mato Afterplay en mitad de «Copying your library». Vuelvo a abrir. | Vuelve a migrar desde el principio (`.importing` encontrado). Acaba bien, sin duplicados. | Disco; copia (recuentos) |
| `DAT-87` | 2 | A | tras `DAT-86` | Miro el disco. | No quedan `Afterplay2.db.importing`, `*.raw` ni `cutover-progress.json.tmp`. | Disco |
| `DAT-88` | 2 | M | `20 + 1.x y cutover-progress.json sin completed` | Dejo un `cutover-progress.json` a medias junto a una 2.0 ya creada. Abro. | Sale la pantalla de migración y continúa desde donde iba (salta lo hecho). | Pantalla |
| `DAT-89` | 2 | M | `20 + 1.x` | Migro sin red. | El camino solo local no necesita red: acaba bien. | Pantalla |
| `DAT-90` | 3 | M | tras `DAT-80` | Recorro la pantalla de migración con Tab. | El foco va al título en cada cambio de estado; «Try again» alcanzable con el teclado. | Pantalla |

#### §28.3.9 Base generada y cachés

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `DAT-91` | 1 | A | `30 + P3` | Con la app cerrada, copio la base P3 generada (§6.6) a la carpeta de datos y arranco. | Arranca sin pantalla de migración ni bienvenida. Games enseña los 29 juegos de la biblioteca de P3 y el Plan, los 6 suyos. | Pantallas |
| `DAT-92` | 1 | Z | tras `DAT-91` | Comparo las cifras de Stats, Games y la ficha con la tabla C de §6.4. | Todas coinciden. Cada diferencia es un hallazgo, salvo las marcadas como «dos definiciones». | Pantallas; §6.4 |
| `DAT-93` | 1 | A | tras `DAT-91`, con red y claves | Espero 10 min con la app abierta. Miro `game_metadata` y `external_checks` en una copia. | La app rellena las cachés de los juegos que lo necesitan, sin errores repetidos ni bucles. **Nota:** los juegos inventados de P3 no existen en el catálogo; lo esperado es que se marquen como respondidos (`empty`) y no se pregunte en cada arranque. | Copia; consola |
| `DAT-94` | 1 | A | tras `DAT-91`, con clave de Claude | Miro si la app ha llamado a Claude sola al cargar la base (curiosidades, recaps). | Se apunta cuántas llamadas y su coste (§2.2). Los recaps de periodos cerrados en los últimos 92 días se encolan solos (es una decisión antigua, PA-08). | Bitácora (coste); consola |
| `DAT-95` | 2 | A | tras `DAT-91` | Cierro, borro `game_curiosities` y `generated_memories` de la base (en una copia, y la devuelvo con la app cerrada) y arranco. | La app no se rompe con las cachés vacías; las regenera solo con acción o por la regla de 92 días. | Pantallas; consola |
| `DAT-96` | 1 | A | `30 + P2` | Copio la base P2 y su `machine-saves.json` con el mismo `deviceId`. Arranco. | Las sesiones son «de este PC»: se pueden borrar y editar; ninguna aparece como «Playing on …». | Sessions; ficha |
| `DAT-97` | 1 | A | `30 + P2 sin machine-saves.json` | Igual, sin `machine-saves.json`. | La app recupera la identidad de la base (`saves/machine.ts`). Mismo resultado que DAT-96. | Sessions |
| `DAT-98` | 1 | A | `30 + P2 con otro machine-saves.json` | Dejo el `machine-saves.json` de la máquina (otro id). | Se apunta qué pasa. Lo esperado según el código: las sesiones son «de otro PC» y aparece el aviso de identidad duplicada si se dan las condiciones (§24). Este caso documenta la trampa del generador. | Sessions; Settings |

### §28.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| Marcar un desenlace con fecha deja la sesión abierta o la recorta | `src/main/db/v2/queries/playthroughs/stateEvents.ts`, `src/renderer/src/components/library/edit-game/handleSave.ts` | `DAT-06`, `DAT-07` |
| Editar o borrar eventos deja dos playthroughs activos | `stateEvents.ts` | `DAT-15`, `DAT-16` |
| «¿Es historia?» depende del día local | `src/shared/domain/resolvePlaythrough.ts` | `DAT-22`, `DAT-23`, `DAT-27` |
| Una fecha futura sube un juego en «Last played» | `src/shared/lastPlayedAt.ts`, `src/shared/domain/library.ts` | `DAT-13` |
| El popover rechaza gastos ≤ 0 sin avisar; el alta acepta negativos | `detail/AddSpendPopover.tsx`, `add-game/types.ts`, `queries/games/initialPlaythrough.ts` | `DAT-52`, `DAT-53`, `DAT-55` |
| Monedas mezcladas pintadas como € | `src/shared/format.ts` | `DAT-57` |
| Título vacío aceptado | `src/shared/ipc/schemas.ts`, `queries/common/updateGame.ts` | `DAT-60` |
| Horas a mano negativas aceptadas | `add-game/types.ts`, `store/columns.ts` | `DAT-63` |
| `igdbId` decimal da un error sin traducir | `src/main/ipc/games.ts`, `queries/games/newGame.ts` | `DAT-65` |
| Mensajes de error en español que llegan a la interfaz (NUL, asignar sesión, copia manual) | `store/columns.ts`, `queries/sessions/edit.ts`, `src/main/db/manualBackup.ts` | `DAT-26`, `DAT-62` |
| Notas de auto-pausa en español en el historial | `stateEvents.ts` | `DAT-01` |
| No hay restaurar copia | `src/shared/ipc/contract.ts` | `DAT-76`, `DAT-77` |
| Copias con nombre en hora local chocan en el cambio de hora | `src/main/db/dailyBackup.ts` | `DAT-72` |
| Reintentos de migración acumulan copias | `src/main/db/v2/runtime.ts` | `DAT-85` |
| Una base generada con otro `deviceId` vuelve ajenas todas las sesiones | `src/main/saves/machine.ts` | `DAT-98` |
