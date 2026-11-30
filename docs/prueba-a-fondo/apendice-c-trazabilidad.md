[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## Apéndice C. Trazabilidad con `AFTERPLAY-2.0.md`

Cómo se corresponde este plan con lo que promete `docs/AFTERPLAY-2.0.md`. «Una máquina» significa que basta la app instalada en la máquina virtual; «hub» que necesita el hub de pruebas de §27.1 (pendiente de PA-03); «fuera» que esta prueba no lo cubre, con el motivo. Para los capítulos distintos de §27 se cita el capítulo y su prefijo: el caso concreto lo fija ese capítulo.

### Tabla 1. Escenarios de aceptación (§17.3)

| Escenario | Qué pide | Dónde lo cubre este plan | Qué necesita |
| --- | --- | --- | --- |
| E-01 | A juega; B recibe la sesión abierta y no la toca; la de A conserva su duración | §27 `SYN-54`, `SYN-137` | Hub + segundo PC |
| E-02 | A juega; B arranca el mismo juego antes del cierre de A: dos sesiones | §27 `SYN-53` | Hub + segundo PC |
| E-03 | A y B crean offline una sesión cada uno, de juegos distintos: existen las dos | §27 `SYN-51` | Hub + segundo PC |
| E-04 | A y B añaden offline el mismo juego del catálogo: una sola fila | §27 `SYN-52` | Hub + segundo PC + claves del catálogo |
| E-05 | A edita las notas; B refresca la carátula, offline: se conservan los dos | §27 `SYN-49` (nota frente a estado; la carátula automática depende del refresco de §23 `INT`) | Hub + segundo PC |
| E-06 | A borra un juego; B, offline, le añade una sesión: queda borrado y nada falla | §27 `SYN-57` | Hub + segundo PC |
| E-07 | A cierra justo tras jugar y se apaga; B ve la sesión cerrada y el backup | §27 `SYN-44` (sesión); §24 `PAR` (backup) | Hub; el backup además S3 |
| E-08 | A muere con una sesión abierta y no vuelve: el hub la cierra a las 24 h | §27 `SYN-135` | Hub **dentro** de la máquina y reloj movido, o 25 h reales; si no, `BLOQ por entorno` |
| E-09 | A, 30 h offline, cerró bien; el hub ya la había cerrado: gana A | §27 `SYN-136` | Como E-08 |
| E-10 | El juego en `C:` en A y en `D:` en B: cada uno detecta el suyo | §27 `SYN-65`; la parte de un solo PC, §16 `SEG` | Hub + segundo PC (la unidad `G:` hace de segunda unidad) |
| E-11 | Dos PCs a primeros de mes: el resumen del mes se genera una vez | §27 `SYN-75` | Fuera: gasta Claude y mueve el reloj en dos PCs. Lo cubre `hub/convergence/__tests__/jobs.test.ts`; solo con permiso del dueño |
| E-12 | Desde el móvil se fija un juego con los PCs apagados: se ve al instante y en cada PC al arrancar | §27 `SYN-72` | Hub (la PWA es el móvil) |
| E-13 | Cronómetro del móvil mientras un PC abre sesión del mismo juego: sin horas dobles | §27 `SYN-98`, `SYN-99`, `SYN-100`, `SYN-101` | Hub |
| E-14 | B con una versión anterior de la app: sincroniza lo que entiende | Fuera | Hace falta una compilación con esquema menor contra el mismo hub. Lo cubre `hub/convergence/__tests__/scenarios.test.ts` |
| E-15 | B por debajo del mínimo admitido: deja de sincronizar y avisa | Fuera | El hub no tiene forma pública de subir el mínimo de esquema. Lo cubren `scenarios.test.ts` y `src/main/sync/__tests__/engine.test.ts` |
| E-16 | A sube una partida; B ve «hay una partida más nueva de A» | §24 `PAR` | Hub + segundo PC + S3 |
| E-17 | A y B juegan desde la misma partida y hacen backup: los dos ven «divergido» | §24 `PAR` | Hub + segundo PC + S3 |
| E-18 | Recuperar el índice desde el bucket con el sync a medias: sin duplicados | §24 `PAR` | Hub + S3 |
| E-19 | A borra una versión de B: no reaparece | §24 `PAR` | Hub + segundo PC + S3 |
| E-20 | La carpeta de datos de A se copia a B: se detecta el id duplicado, no se poda | §24 `PAR`; con hub, §27 `SYN-130` | Una máquina copiada (exportar e importar la máquina); S3 para la poda |
| E-21 | El mismo logro de emulador con fechas distintas en A y B: la más temprana | §17 `EMU` y §23 `INT` | Fuera en la práctica: exige ficheros de logros de emulador de Steam en dos PCs. Lo cubre `hub/convergence/__tests__/achievements.test.ts` |
| E-22 | Un gasto llega por sync con Stats abierta: se actualiza sin reiniciar | §27 `SYN-69`; el aviso de datos cambiados en un solo PC, §21 `STA` | Hub + segundo PC |
| E-23 | El reloj de A adelantado un día: el hub rechaza sus cambios y A lo muestra | §27 `SYN-76` a `SYN-79` | Hub fuera de la máquina + reloj (§4.7) |
| E-24 | Hub vacío; un PC con todos los datos sincroniza: el hub queda completo | §27 `SYN-14`, `SYN-47` | Hub |

### Tabla 2. Lo que no debe pasar nunca

| Invariante (§ de la especificación) | Qué pide | Dónde lo cubre este plan | Qué necesita |
| --- | --- | --- | --- |
| 1 · §10.1, §10.4 | Un PC nunca adopta, late ni cierra una sesión de otro (salvo parar un cronómetro) | §27 `SYN-54`, `SYN-55` | Hub + segundo PC |
| 2 · §10.8, §15.7 | Nunca hay Stop para una sesión de otro PC (excepto cronómetro) | §27 `SYN-137`; cronómetro, `SYN-97` | Hub + segundo PC |
| 3 · §10.5, E-09 | El barrido del hub nunca gana a un cierre real del dueño | §27 `SYN-136` | Hub en la máquina + reloj |
| 4 · §8.2, E-23 | Un PC con el reloj adelantado nunca gana siempre | §27 `SYN-76`, `SYN-81` | Hub + reloj |
| 5 · §8.7 | Un cliente nunca escribe a ciegas en un hub que no entiende su esquema | Fuera (ver E-14, E-15) | Dos versiones de la app |
| 6 · §8.3, §8.6 | Volver a guardar un valor igual nunca gana a una edición real de otro PC | §27 `SYN-50` (indirecto); refresco que no cambia nada, §23 `INT` | Hub + segundo PC |
| 7 · §7.2, E-04 | El mismo juego del catálogo añadido en dos PCs nunca da dos filas | §27 `SYN-52`; en un solo PC, §12 `ALT` | Hub + claves |
| 8 · §7.7, E-06 | Un hijo de un padre borrado nunca aparece vivo; nada falla | §27 `SYN-57`, `SYN-58` | Hub + segundo PC |
| 9 · §12.5, E-19 | Una versión de partida borrada nunca reaparece | §24 `PAR` | Hub + S3 |
| 10 · §12.5, E-18 | Recuperar el índice nunca duplica filas | §24 `PAR` | S3 |
| 11 · §12.6, E-20 | Con id de dispositivo duplicado nunca se poda nada | §24 `PAR`; §27 `SYN-130` | Máquina copiada + S3 |
| 12 · §12.7 | Borrar un juego nunca borra sus copias de partidas | §24 `PAR` | S3 |
| 13 · §11.1, §11.4 | Un juego instalado solo en otro PC nunca se vigila aquí; ninguna ruta llega al móvil | §27 `SYN-64`, `SYN-120`, `SYN-138`; §16 `SEG` | Hub + segundo PC |
| 14 · §14.3 | Con hub, un trabajo de pago nunca corre sin concesión; un resumen nunca se paga dos veces | §27 `SYN-74`; `SYN-75` fuera | Hub; E-11 fuera por gasto |
| 15 · §7.6, §15.10 | Las conversaciones de Talk nunca viajan | §27 `SYN-70`; §22 `TLK` | Hub + segundo PC |
| 16 · §20.6.2 | Las claves de Turso y el token del hub nunca viajan; el token y el código nunca van al registro | §27 `SYN-139`, `SYN-45`; registro: §27.1 «Dónde mirar» | Hub + segundo PC |
| 17 · §9.2, §18.8 | Una persona nunca ve ni revoca los dispositivos de otra | Fuera | El modo desarrollo del hub solo tiene una identidad. Lo cubre `hub/worker/__tests__/router.test.ts` |
| 18 · §13.3, E-13 | Cronómetro y sesión de PC del mismo juego nunca cuentan doble (salvo PC sin red, aceptado) | §27 `SYN-98`, `SYN-99`, `SYN-101` | Hub |
| 19 · §2.1 O4 | Mezclar versiones nunca pierde datos | Fuera (ver E-14) | Dos versiones |
| 20 · §19.1, §19.6.1 | La migración nunca destruye la 1.x; una biblioteca importada nunca se mezcla con un hub con datos | §28 `DAT`; §27 `SYN-141` | Una máquina con una base 1.x de prueba; hub para la segunda parte |
| 21 · §6, §21 | Sin hub o sin red, la app nunca deja de funcionar en local | §27 `SYN-02`, `SYN-03`, `SYN-140`; §29 `RES` | Una máquina |
| 22 · §13.1, D-24 | La PWA nunca simula funcionar sin conexión | §27 `SYN-125` | Hub |
| 23 · §20.1.1 | El perfil de desarrollo nunca habla con remotos de producción; la app empaquetada nunca activa un perfil | §10 `INS` (variable de perfil ignorada en la app instalada); el bloqueo en sí, fuera | Una máquina; el perfil solo existe desde el código |
| 24 · §15.8, §15.10.3 | No hay modo claro; Talk nunca destripa juegos no terminados | §31 `TRA`; §22 `TLK`; PWA, §27 `SYN-127`, `SYN-129` | Una máquina |
| 25 · §9.7 | Que el hub no esté disponible nunca bloquea el uso del PC | §27 `SYN-31`, `SYN-41`, `SYN-140` | Hub |

### Tabla 3. Contradicciones entre la especificación y el código (candidatas a hallazgo)

| Contradicción | Dónde | Grado |
| --- | --- | --- |
| La especificación llama al hub de desarrollo `afterplay-hub-dev` (§19.2, §20.1.1); el real es `afterplay-dev-hub`, y el perfil de desarrollo solo acepta nombres que empiezan por `afterplay-dev` | `hub/worker/wrangler.jsonc`, `src/main/lib/devProfileRules.ts` | SOSPECHA |
| §9.2: los tokens de dispositivo «se listan en Ajustes y se pueden revocar»; en el escritorio no hay lista ni revocar, solo en la PWA | `src/renderer/src/components/layout/SyncSection.tsx` | SOSPECHA |
| §7.4 define `devices.revokedAt` como «dado de baja»; revocar en el hub no lo rellena y el PC revocado sigue listado | `hub/core/hub.ts` (`revokeToken`), `src/main/db/v2/queries/devices/getDevices.ts` | SOSPECHA |
| §15.5 y §15.7: estado de sync en la bandeja y estado «pendiente»; la bandeja no dice nada del sync y la pastilla no tiene «Pending» | `src/main/tray/`, `src/renderer/src/components/shell/SyncLed.tsx` | SOSPECHA |
| §16 y §15.7: Ajustes › Sincronización con dispositivos renombrables, última señal, versión, cambios pendientes y «volver a bajar todo»; nada de eso existe | `src/renderer/src/components/layout/SyncSection.tsx` | SOSPECHA |
| §16: registro a fichero y «Exportar diagnóstico»; el sync solo escribe en la consola | `src/main/sync/appRuntime.ts` | SOSPECHA |
| §18.6: el modo desarrollo del hub debe exigir además que la petición venga de la propia máquina; no lo comprueba | `hub/worker/src/access.ts` | SOSPECHA |
| §13.4: los errores de la PWA distinguen bien cada caso; algunos mensajes del hub llegan en español a una interfaz inglesa | `web/src/api.ts`, `hub/worker/src/web/writes.ts`, `hub/worker/src/web/reads.ts` | SOSPECHA |
| §8.2: el aviso de reloj adelantado se describe en español; la app lo dice en inglés (correcto); en cambio otros fallos del motor salen con su texto español dentro de «Sync failed: …» | `src/shared/sync/status.ts`, `src/main/sync/engine.ts` | SOSPECHA |
| §20.2.1: «el cronómetro sigue sin crear playthroughs»; el código actual crea uno si hace falta | `src/main/db/v2/queries/sessions/timer.ts`, `resolvePlaythrough.ts` | SOSPECHA |
| §20.8.1: el estado de sync «solo se ve en Ajustes»; hoy hay pastilla en la barra superior (la especificación está atrasada) | `src/renderer/src/components/shell/TopBar.tsx` | SOSPECHA |
| §8.5 y §10.6: tope de 5 s al salir; §20.5.1: tope total de 10 s. Conviven los dos (5 s de subida dentro de 10 s) | `src/main/watcher/quitSequence.ts`, `src/main/sync/runtime.ts` | SOSPECHA (de redacción) |
| §12.6 y §15.7: al reinstalar, «este PC ya existía, ¿recuperar su identidad?»; no existe | `docs/AFTERPLAY-2.0.md` §20.7.1 lo da por pendiente | SOSPECHA |
| El comentario de la barra del cronómetro dice que el hub cierra los cronómetros rancios al leer; la lectura no cierra nada | `web/src/components/TimerBar.tsx`, `src/main/db/v2/queries/sessions/timer.ts` | SOSPECHA |
| El comentario del router dice que el bloqueo por intentos usa el código `enroll_code_invalid`; devuelve `rate_limited` | `hub/worker/src/router.ts`, `hub/worker/src/tenantService.ts` | SOSPECHA |
| Texto mínimo en el móvil: 13 px (brief), 12,5 px (PWA) y 12 px (sistema); la PWA usa 12 px | `docs/redesign/concepts/BRIEF-COMUN.md`, `docs/redesign/concepts/b-fosforo/README-tvpwa.md`, `README-sistema.md` | SOSPECHA |
| La maqueta de la PWA pide «Sign in again» en sesión caducada; la PWA solo lo dice con texto | `docs/redesign/concepts/b-fosforo/README-tvpwa.md`, `web/src/components/States.tsx` | SOSPECHA |

### Tabla 4. Lo que queda de la 1.x y una persona podría notar

Según el Apéndice C de la especificación (C.3, C.4) y lo visto en el código.

| Qué | Cómo se notaría desde fuera | Dónde se prueba |
| --- | --- | --- |
| La pantalla de migración (`src/renderer/src/migration/`) | Sale en lugar de la biblioteca si en la carpeta de datos de Afterplay hay una base 1.x sin migrar; pasos Check, Copy, Connect, Upload, Finish | §28 `DAT` |
| La base 1.x y sus copias | Tras migrar siguen en la carpeta de datos de Afterplay sin tocar (la 2.0 no las abre ni las rota) | §28 `DAT` |
| Las claves de Turso guardadas | No se ven en Settings › Integrations, pero se conservan para el corte; no viajan al hub | §25 `AJU`, §27 `SYN-139` |
| El dispositivo `legacy` | En bibliotecas migradas, aparece en la tarjeta «Devices» de Settings › Sync como un dispositivo más; las sesiones migradas no muestran dispositivo | §28 `DAT`, §27 |
| «Date unknown» y «Length unknown» | Eventos y sesiones migrados sin fecha o sin duración reales | §28 `DAT`, §14 `BIB` |
| «Added to Plan» / «Left the Plan» de antes del corte | En el historial y el Journey de juegos que pasaron por el Plan en la 1.x | §28 `DAT`, §19 `PLN` |
| Emparejar con el secreto de alta | Solo en la pantalla de migración: los demás PCs se emparejan sin código mientras el secreto vale (7 días) | §28 `DAT` (con hub) |
| El buzón del móvil y el estado «pendiente» | No deben aparecer en ninguna parte del Plan ni de la PWA (C.4) | §19 `PLN`, §27 `SYN-115` |
| El sync de Turso en el escritorio | Ningún fichero satélite de Turso en la carpeta de datos de Afterplay; ninguna conexión a Turso (C.4) | §28 `DAT`, §10 `INS` |
| La web móvil 1.x y su Worker | No forman parte de esta prueba (L2, infraestructura del dueño) | Fuera |
