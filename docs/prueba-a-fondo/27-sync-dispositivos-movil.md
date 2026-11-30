[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §27. Sync, dispositivos y móvil (`SYN`)

> Ronda R7. **Pendiente de que el dueño apruebe el hub de pruebas (PA-03).** Mientras no esté aprobado, todo caso que diga «+ hub de pruebas» queda `BLOQ` por esa pregunta; los que no lo dicen (sin emparejar, validación de la dirección) se pueden pasar ya.

### §27.1 Análisis

**Qué es para la persona.** Afterplay funciona entero en un solo PC. Si la persona tiene varios PCs o quiere usar el móvil, empareja cada PC con **su** hub (Settings › Sync, dirección y un código que da la web móvil) y desde ese momento biblioteca, sesiones, Plan, notas y claves de servicios se mantienen iguales en todos. La web móvil (PWA) es una ventana al hub: consulta biblioteca, ficha, sesiones y Plan, cambia el Plan y lleva un **cronómetro** para jugar en consola. Sin hub, nada de esto existe y la app se ve como siempre (VERIFICADO: `src/main/sync/runtime.ts`, cabecera y `start`).

#### Cómo se monta el hub de pruebas (DEDUCIDO, sin probar)

Regla firme (§2.1): la app de la máquina nunca se empareja con el hub real del dueño. Solo se usa un hub **levantado en local** con datos inventados.

**No se usan nunca** `npm run hub:dev`, `npm run hub:dev:smoke` ni `npm run dev:pwa:hub`: apuntan por defecto al hub de desarrollo **remoto** del dueño y leen su token de administración (VERIFICADO: `scripts/hub-dev.ts`, `scripts/hub-dev-smoke.ts`, `scripts/devHubAuth.ts`, `web/vite.config.ts`, donde el modo `hub` tiene la dirección remota fija). Tampoco `wrangler deploy` (§2.1, nada se publica).

Pasos, en el anfitrión, con el repositorio:

1. Dependencias de `web/` y `hub/worker/` instaladas. Compilar la PWA en `web/` (`npm run build`): el hub sirve `web/dist` (VERIFICADO: `hub/worker/wrangler.jsonc`, `assets`).
2. Un fichero de variables **nuevo, solo de pruebas**, fuera de git (el repositorio ignora `.dev.vars` y `.dev.vars.*`). No reutilizar ningún fichero de variables del dueño. Variables (sin valores aquí):
   | Variable | Qué poner | Por qué (VERIFICADO) |
   | --- | --- | --- |
   | `ENVIRONMENT` | `development` | Salta Cloudflare Access en `/api/v2` (`hub/worker/src/access.ts`) |
   | `DEV_EMAIL` | un correo inventado | Identidad de toda petición de la PWA |
   | `ADMIN_EMAIL` | **el mismo** correo inventado | Sin eso el hub contesta 403 y no crea la biblioteca de la persona (`hub/worker/src/directoryStore.ts`, `resolve`) |
   | `HUB_SECRETS_KEY` | 32 caracteres o más, al azar, nuevos | Cifra las claves de servicios que suben los PCs; sin ella el intercambio de claves falla en silencio y la búsqueda de la PWA no funciona (`hub/worker/src/credentialBundle.ts`, `hub/core/secretBox.ts`) |
   | `HUB_ADMIN_TOKEN`, `ACCESS_TEAM_DOMAIN`, `ACCESS_AUD` | no ponerlas | No hacen falta en modo desarrollo |
3. En `hub/worker`: `npx wrangler dev --ip 0.0.0.0 --port 8787 --persist-to <carpeta nueva y vacía bajo D:\AfterplayPlaytest\>`. La carpeta nueva evita heredar estado de ensayos anteriores (la especificación cuenta un ensayo con un hub local sembrado con datos reales, `docs/AFTERPLAY-2.0.md` §20.10.1). Comprobar con `npx wrangler dev --help` cómo se indica el fichero de variables en la versión instalada.
4. Cortafuegos del anfitrión: abrir el puerto 8787 solo para el conmutador de Hyper-V.
5. **Dentro de la máquina**, con la tarea elevada (§4.5): `netsh interface portproxy add v4tov4 listenaddress=127.0.0.1 listenport=8787 connectaddress=<IP del anfitrión en el conmutador> connectport=8787`. Hace falta porque **la app solo acepta `http://` contra `localhost`, `127.0.0.1` o `[::1]`**; cualquier otra dirección exige `https://` (VERIFICADO: `src/shared/sync/hubUrl.ts`). Con el reenvío, la app habla con `http://127.0.0.1:8787` y eso llega al hub del anfitrión. Para quitarlo: `netsh interface portproxy delete v4tov4 listenaddress=127.0.0.1 listenport=8787`.
6. Comprobación: en el navegador de la máquina, `http://127.0.0.1:8787/sync/v1/status?protocolVersion=1&schemaVersion=4` devuelve un JSON con `"error":"unauthorized"` (401). `http://127.0.0.1:8787/` abre la PWA.
7. El código de emparejado se saca de la PWA (Settings › «Generate a code») abierta en `http://127.0.0.1:8787/`: así la «Address» que enseña es la que la app acepta.

Al acabar la ronda: parar el hub, quitar el reenvío, y borrar la carpeta de persistencia **y** el fichero de variables. Si el dueño tecleó claves reales en la máquina, el hub las guarda cifradas en esa carpeta (VERIFICADO: los PCs suben sus claves al hub, `src/main/sync/appRuntime.ts`); por eso se borra.

Alternativa: el hub **dentro** de la máquina (Node viene en el kit, §5.6; habría que llevar `hub/worker` con sus dependencias y `web/dist`). Ventaja: sin reenvío, y mover el reloj de la máquina mueve también el del hub, lo que permite probar el cierre a las 24 h (E-08, E-09) y el cronómetro rancio. Inconveniente: entonces no se puede probar «reloj adelantado» (hub y PC se mueven juntos), y cortar la red de la máquina no corta el hub (va por el bucle local). Se elige por caso; los casos dicen cuál necesitan.

#### Qué hace de segundo dispositivo

| Opción | Qué permite | Qué limita |
| --- | --- | --- |
| **La PWA** en un navegador de la máquina (Edge, manejado por el conductor con tamaño de móvil, 390×844) | Ser el dispositivo `web` (`Phone`): Plan, cronómetro, revocar, códigos | No es un PC: no tiene sesiones propias salvo el cronómetro, ni ediciones sin red, ni Settings de escritorio |
| **Segunda cuenta de Windows** en la misma máquina (`jugador2`), con la app instalada para ella | Un segundo PC barato: otra carpeta de datos, otro `machineId` | Requiere crear una cuenta (permiso). DEDUCIDO: el seguimiento lista procesos de toda la máquina; un juego falso lanzado en una cuenta podría verlo la app de la otra si comparten ruta vinculada (usar juegos distintos por cuenta). La huella de instalación de partidas usa la de la máquina (`MachineGuid`, spec §20.7.1): puede salir el aviso de identidad duplicada. Cortar la red corta a las dos |
| **Segunda máquina virtual**, creada desde la imagen de Windows **antes** de abrir nunca Afterplay | Un PC independiente de verdad: red y reloj propios | 8 GB más de RAM. **Nunca** clonar una máquina en la que ya se abrió la app: comparten `machineId` y al emparejar la segunda se revoca la primera (ver `SYN-130`) |
| Perfil de desarrollo en el anfitrión | — | **Prohibido**: en el PC del dueño la app solo se arranca con `npm run dev:v2` (§2.1), y no es la app empaquetada |

En los casos, **A** es la app de la máquina principal (cuenta `jugador`) y **B** el segundo PC (cuenta `jugador2` o segunda máquina).

#### Lo que hace la app

**Emparejar** (Settings › Sync). La tarjeta sin emparejar dice «Not paired.» y «Keep your library, sessions and Plan in step across your PCs and your phone through your own Afterplay hub. The app works the same without it.»; «Pair this PC…» despliega «Hub address» (placeholder «https://your-hub.example»), «Pairing code» (placeholder «Code from the web app»), «Pair» y «Cancel» (VERIFICADO: `src/renderer/src/components/layout/SyncSection.tsx`). La dirección se valida al escribir (VERIFICADO: `src/shared/sync/hubUrl.ts`):

| Entrada | Mensaje |
| --- | --- |
| vacía | (sin mensaje; «Pair» apagado) |
| no es una dirección | «That is not a valid address. Use the form https://your-hub.example.» |
| `http://` fuera de loopback | «The hub address must start with https:// (http is only allowed for localhost).» |
| otro protocolo | «The hub address must start with https://.» |
| usuario o contraseña en la dirección | «The hub address must not contain a user name or password.» |

Errores al emparejar (VERIFICADO: `src/shared/sync/status.ts`, `describePairError`; `src/main/sync/runtime.ts`): código inválido, usado o caducado «That code is not valid or has expired. Create a new one in the web app and try again.»; sin red «Couldn't reach the hub. Check the address and your connection.»; no es un hub «That address doesn't look like an Afterplay hub.»; versión vieja «This version of Afterplay is too old for that hub. Update Afterplay first.»; petición rechazada «The hub did not accept the request. Check the address and the code.»; biblioteca importada de la 1.x contra un hub con datos «This library was imported from Afterplay 1.x on this PC and the hub already has data, so pairing would mix two unrelated libraries. Pair with an empty hub instead.»; cualquier otro código, el mensaje crudo del hub (en español, ver `SYN-109`).

Reglas del hub al emparejar (VERIFICADO: `hub/core/hub.ts`, `hub/worker/src/tenantService.ts`, `hub/worker/src/enrollCode.ts`): código `<6 de la biblioteca>-<5>-<5>`, un solo uso, caduca a los **10 min**; tolera minúsculas, espacios, guiones y O/I/L por 0/1/1. **5 fallos en 10 min bloquean 15 min** el emparejado de esa biblioteca, también con el código correcto. Volver a emparejar el mismo PC revoca su token anterior.

**Ciclo de sync** (VERIFICADO: `src/main/sync/scheduler.ts`, `runtime.ts`, `src/main/lifecycle/power.ts`, `src/main/sync/networkWatch.ts`, `src/main/watcher/quitSequence.ts`):

| Disparador | Valor |
| --- | --- |
| Arranque | primer ciclo; la app no lo espera más de 10 s |
| Cambio local | subida 2 s después del último cambio |
| Periódico | cada 60 s tras un ciclo correcto |
| Fallo que se reintenta | espera 5 s, 10 s, 20 s… hasta 5 min |
| Desbloquear la pantalla, volver de suspensión, volver la red | ciclo inmediato; la red se mira cada 10 s |
| «Sync now» | ciclo inmediato; levanta una pausa |
| Antes de crear una partida (Play o el seguimiento) | ciclo rápido de 3 s como mucho; sin red no espera |
| Salir de la app | subida final de 5 s como mucho, dentro de un tope total de 10 s (cerrar sesiones, copias de partidas 4 s, subida) |

Qué viaja: juegos, metadatos, instalaciones por PC, emuladores, Plan, partidas, estados, sesiones, gastos, logros, índice de copias de partidas, curiosidades, resúmenes, radar, notas y pronósticos del cuaderno de Talk; además, por otro canal, las claves de servicios salvo las de Turso (VERIFICADO: `src/main/db/v2/registry.ts`, `src/shared/sync/credentialsBundle.ts`). Qué no viaja: las conversaciones de Talk, el interruptor de Talk, `config.json`, las cachés, el estado de partidas de este PC, el token del hub.

Fusión por columna: gana la escritura con reloj mayor; borrar es una columna más (`syncDeleted`). El hub rechaza filas con reloj más de **10 min** por delante de su hora (VERIFICADO: `src/shared/sync/merge.ts`, `src/shared/sync/clock.ts`, `hub/core/hub.ts`).

**Estados que ve la persona** (VERIFICADO: `src/renderer/src/components/shell/SyncLed.tsx`, `SyncSection.tsx`, `src/shared/sync/status.ts`). La pastilla de la barra superior solo existe emparejado. Su desplegable trae título, frase, «Last synced» (`just now`, `N min ago`, `N h ago`, `yesterday`, `N days ago`, `never`), «Hub» con el host, «Sync now» y «Open sync settings».

| Situación | Pastilla | Título | Frase |
| --- | --- | --- | --- |
| Al día | «Synced» (cian) | «Up to date» | «Everything on this PC has been sent.» |
| Ciclo en marcha | «Syncing» | «Syncing» | «Sending and receiving changes now.» |
| Sin red o hub caído | «Offline» (gris) | «Offline» | «Can't reach the hub. Afterplay will keep trying.» |
| Cupo del hub | «Retrying» | «Sync will retry» | «The hub is over its storage or request quota. Afterplay will keep trying.» |
| Hub más viejo que la app | «Retrying» | «Sync will retry» | «The hub has not been updated for this version of Afterplay yet.» |
| Otro fallo que se reintenta | «Retrying» | «Sync will retry» | «Sync failed: <mensaje>. Afterplay will try again.» |
| Reloj adelantado | «Sync error» (rojo) | «Sync stopped» | «This PC's clock is ahead of the real time. Fix the date and time in Windows and Afterplay will sync again.» |
| App vieja | «Sync error» | «Sync stopped» | «Update Afterplay to keep syncing.» |
| Revocado | «Sync error» | «Sync stopped» | «This PC is no longer authorized. Unpair it and pair it again with a new code.» |
| Fallo interno | «Sync error» | «Sync stopped» | «Restart Afterplay to keep syncing.» |

En Settings › Sync, el mismo titular, «Paired with <host> · last sync <hace>» (o «syncing…»), «Unpair», «Sync now» y la tarjeta «Devices» («Every device that writes to this library. Add or remove devices from the web app.», con «This PC» destacado). La tarjeta no permite renombrar, no da última señal ni versión, ni lista cambios pendientes.

**Desemparejar**: «Unpair» → «This PC will stop syncing and forget the hub. Your data stays here. To cut off its access for good, also remove this device from the web app.» → «Unpair this PC» / «Cancel». No avisa al hub.

**Sesiones de otro dispositivo** (VERIFICADO: `src/shared/liveSession.ts`, `src/renderer/src/components/sessions/RemoteLive.tsx`): «Playing on <PC>», sin Stop salvo que sea un cronómetro; con más de 3 min sin señal, «No signal for <tiempo>». El seguimiento nunca adopta, late ni cierra una sesión ajena. Dos playthroughs en curso del mismo juego: aviso «Two playthroughs are in progress» y diálogo «Merge playthroughs» (VERIFICADO: `src/renderer/src/components/library/detail/ConcurrentPlaythroughsNotice.tsx`).

**El hub** cierra cada hora las sesiones abiertas que llevan **24 h** sin señal, en su última señal, con `closedBy = janitor`, de forma que un cierre real del dueño hecho antes sin red le gana (VERIFICADO: `hub/core/hub.ts`, `sweepAbandonedSessions`; `hub/worker/src/do/tenantHub.ts`).

**La PWA** (VERIFICADO: `web/src/`). Pestañas Home, Library, Plan, Sessions; Settings por el engranaje de Home. Peticiones con tope de 15 s; sin conexión no funciona (no hay modo sin red); banda «You're offline».

| Pantalla | Acciones |
| --- | --- |
| Home | «Tonight», fecha, «Playing now» con «Session running», resumen, 6 sesiones recientes, «Your library» |
| Library | «Search your library», filtros de estado |
| Plan | «Search your Plan», flechas «Move <título> up/down», «Pin <título> to Up next», «Unpin <título>», «Add a game to your Plan» (búsqueda en el catálogo por el hub) |
| Ficha | cifras, partida, duración, notas, logros, historial, «Installed on», «Start timer» |
| Sessions | paginada de 20 en 20 |
| Settings | «Add device» (código, QR, «Expires in», «Single use», «Copy code», «Address»), «Devices» con «Revoke», «Invite a person» (solo anfitrión) |

**El cronómetro** (VERIFICADO: `src/main/db/v2/queries/sessions/timer.ts`, `hub/worker/src/web/writes.ts`, `web/src/components/TimerBar.tsx`, `web/src/components/detail/TimerButton.tsx`, `src/shared/timerFreshness.ts`): uno solo vivo a la vez; no arranca si el juego tuvo señal en otro dispositivo en los últimos **10 min** («That game is being played on <PC>.»); otro cronómetro vivo: «A timer is already running (<título>).» o «A timer is already running for this game.». Late cada 60 s con la pestaña delante, al volver y al irse al fondo. Rancio a las **24 h** sin latido. Cualquier PC puede pararlo. Mientras un cronómetro vivo lleva un juego, el PC no abre su propia sesión de ese juego (VERIFICADO: `src/main/db/v2/queries/sessions/start.ts`).

**Dónde mirar**:
- Copia de la base de la app: `local_sync_state` (`pullCursor`, `lastPushAt`, `lastPullAt`, `lastErrorCode`, `lastError`, `hubId`, `shortDeviceId`, `blockedMinSchema`), columna `syncDirty` de cualquier tabla (1 = pendiente de subir), `sessions` (`deviceId`, `startedBy`, `closedBy`, `endedAt`, `lastSeenAt`), `devices`.
- Copia de la base del hub: los SQLite de los objetos duraderos dentro de la carpeta de persistencia (DEDUCIDO), con el hub parado.
- La PWA (Settings › «Devices» con «Last seen»).
- El registro de la app: los mensajes de sync salen por consola con prefijo `[sync]` y **no se escriben en fichero** (VERIFICADO: `src/main/sync/appRuntime.ts`); se ven solo si §16 resuelve dónde acaba la consola de la app empaquetada.

### §27.2 Riesgos

1. **Horas dobles entre el cronómetro del móvil y el PC**: el PC solo se entera del cronómetro al bajar (hasta 60 s, más con red caída) y el hub solo ve la señal del PC si este sube; con el sync en espera (hasta 5 min) la regla de 10 min puede no bastar.
2. **Máquinas clonadas o carpetas copiadas**: dos instalaciones con el mismo `machineId` se revocan el token en silencio al emparejar.
3. **Conflictos en el mismo campo**: gana la última escritura sin avisar; un reloj atrasado pierde siempre.
4. **Borrar frente a editar**: lo editado en un PC sobre un juego borrado en otro desaparece sin aviso.
5. **Mensajes en español** en una interfaz inglesa cuando el hub contesta algo que la app no traduce.
6. **Estado invisible**: «Syncing» casi nunca llega a la pantalla, no hay recuento de pendientes ni registro en fichero; un fallo de claves es mudo.
7. **Revocar**: el PC revocado no sabe por qué, y sigue en la lista de dispositivos de los demás PCs.
8. **La dirección del hub**: solo loopback por http; cualquier dirección de red local se rechaza.
9. **Caché de lecturas del hub**: lo que depende del paso del tiempo (en vivo, rancio, «hoy») puede quedarse viejo mientras nadie escriba.
10. **Bloqueo por intentos**: unos pocos códigos mal tecleados dejan 15 min sin poder emparejar ningún PC.

### §27.3 Casos

#### §27.3.1 Sin emparejar y validación (no necesitan hub)

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SYN-01` | 1 | M | 30·P0 | Abro la app sin emparejar. Miro la barra superior. Voy a Settings › Sync. | No hay pastilla de sync en la barra. La tarjeta dice «Not paired.» y la frase «Keep your library, sessions and Plan in step across your PCs and your phone through your own Afterplay hub. The app works the same without it.» | Pantalla |
| `SYN-02` | 1 | A | 40·P1 | Sin emparejar, con la app abierta 5 min, juego a Lantern Hollow 60 s y edito una nota. Miro las conexiones de la app. | Ninguna conexión al puerto 8787 ni a ningún hub. La app no intenta sincronizar (`runtime.ts`, `start`) | Procesos y conexiones (ayudante, `netstat`) |
| `SYN-03` | 1 | M | 40·P1 + sin red | Sin emparejar y sin red, uso la app 10 min: añado una nota, juego 60 s a Lantern Hollow, cambio un estado. | Todo funciona; ningún aviso de sync ni de red en ninguna pantalla | Pantalla; copia de la base (`sessions`) |
| `SYN-04` | 3 | M | 30·P0 | En Settings › Sync miro el bloque antes de pulsar nada. Pulso «Pair this PC…». | Antes de pulsar no hay campos de texto. Tras pulsar salen «Hub address» y «Pairing code», vacíos y sin mensaje rojo | Pantalla |
| `SYN-05` | 2 | M | 30·P0 | En «Hub address» escribo `http://192.168.1.50:8787`. | Mensaje «The hub address must start with https:// (http is only allowed for localhost).» y «Pair» apagado | Pantalla |
| `SYN-06` | 2 | M | 30·P0 | Escribo `esto no es una dirección`. | «That is not a valid address. Use the form https://your-hub.example.» | Pantalla |
| `SYN-07` | 3 | M | 30·P0 | Escribo `ftp://hub.example`. | «The hub address must start with https://.» | Pantalla |
| `SYN-08` | 2 | M | 30·P0 | Escribo `https://usuario:clave@hub.example`. | «The hub address must not contain a user name or password.» | Pantalla |
| `SYN-09` | 2 | M | 30·P0 | Escribo `http://localhost:8787`, luego `http://127.0.0.1:8787`, luego `https://hub.example`. Dejo el código vacío. | Ningún mensaje en los tres. «Pair» sigue apagado mientras el código esté vacío | Pantalla |
| `SYN-10` | 3 | M | 30·P0 | Escribo una dirección válida y un código, pulso «Cancel» y vuelvo a pulsar «Pair this PC…». | El formulario se pliega y se vuelve a abrir sin emparejar nada; no aparece pastilla | Pantalla |

#### §27.3.2 Montaje y emparejado

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SYN-11` | 1 | A | 40·P1 + hub de pruebas | Con el hub y el reenvío montados (§27.1), abro en el navegador de la máquina `http://127.0.0.1:8787/sync/v1/status?protocolVersion=1&schemaVersion=4`. | Respuesta 401 con JSON `{"error":"unauthorized","message":"token no válido"}` | Navegador o `curl` (ayudante) |
| `SYN-12` | 1 | Z | 40·P1 + hub de pruebas | Abro `http://127.0.0.1:8787/` en el navegador de la máquina a 390×844. Engranaje de Home › «Generate a code». | Sale un código con forma `xxxxxx-XXXXX-XXXXX`, «Expires in 10:00» bajando, «Single use», un QR y «Address» `http://127.0.0.1:8787` | PWA |
| `SYN-13` | 1 | M | 40·P1 + hub de pruebas | En la app: «Pair this PC…», «Hub address» `http://127.0.0.1:8787`, el código de `SYN-12`, «Pair». | En menos de 10 s: titular «Up to date», «Paired with 127.0.0.1:8787 · last sync just now», pastilla «Synced», tarjeta «Devices» con este PC y «This PC» | Pantalla; copia de la base (`local_sync_state.hubId` no nulo, `shortDeviceId` de 6 caracteres) |
| `SYN-14` | 1 | Z | tras `SYN-13` | En la PWA recargo Library y Sessions. Comparo con Games y Sessions de la app. | El número de juegos de la biblioteca y el de sesiones coinciden con los de la app (E-24: el hub queda completo) | PWA, app y copia de la base (`syncDirty` = 0 en todas las tablas) |
| `SYN-15` | 2 | Z | tras `SYN-13` | En la PWA, Settings › «Devices». | El PC aparece con su nombre de Windows y «Added <fecha>, hasn't synced yet» o «Last seen today» | PWA |
| `SYN-16` | 1 | M | 40·P1 + hub de pruebas | Genero un código, emparejo A con él. Desemparejo A y vuelvo a intentar con el mismo código. | «That code is not valid or has expired. Create a new one in the web app and try again.» No queda emparejado | Pantalla |
| `SYN-17` | 2 | M | 40·P1 + hub de pruebas | Genero un código y espero 11 min antes de usarlo. | La PWA enseña «This code has expired. Generate a new one.». La app da el mismo mensaje que `SYN-16` | PWA y app |
| `SYN-18` | 3 | M | 40·P1 + hub de pruebas | Tecleo un código válido en minúsculas, con espacios en lugar de guiones y con `O` en vez de `0`. | Se empareja (`hub/worker/src/enrollCode.ts` tolera esas variantes) | Pantalla |
| `SYN-19` | 2 | M | 40·P1 + hub de pruebas | Tecleo un código inventado con el prefijo correcto de 6 caracteres. | Mensaje de `SYN-16` | Pantalla |
| `SYN-20` | 2 | M | 40·P1 + hub de pruebas | Tecleo 5 códigos inventados con el prefijo correcto en menos de 10 min. Genero uno bueno y lo uso. | El bueno también se rechaza durante 15 min. **SOSPECHA:** el mensaje sale en español («demasiados intentos fallidos: espera N min», `hub/worker/src/tenantService.ts`); lo correcto es una frase en inglés que diga cuánto esperar. A los 15 min el código nuevo empareja | Pantalla |
| `SYN-21` | 2 | M | 40·P1 + hub de pruebas | «Hub address» `http://127.0.0.1:9` y un código válido. «Pair». | «Couldn't reach the hub. Check the address and your connection.» | Pantalla |
| `SYN-22` | 2 | M | 40·P1 + hub de pruebas | «Hub address» `http://127.0.0.1:8787/otra-ruta` y un código válido. | «That address doesn't look like an Afterplay hub.» (el hub contesta «ruta desconocida») | Pantalla |
| `SYN-23` | 2 | M | 40·P1 + hub de pruebas | Con dirección y código válidos, doble clic rápido en «Pair». | Un solo emparejado: en la PWA, «Devices» lista una sola vez este PC; el botón dice «Pairing…» mientras dura | Pantalla y PWA |
| `SYN-24` | 3 | Z | tras `SYN-12` | Pulso «Copy code» y pego en un campo de texto. | Se pega el código exacto | Pantalla |
| `SYN-25` | 3 | A | tras `SYN-12` | Capturo el QR y lo leo en el anfitrión con un lector de QR. | Dos líneas: la dirección y el código | Captura |
| `SYN-26` | 2 | Z | 40·P1 + hub de pruebas | Abro la PWA en el navegador del anfitrión por la dirección de red (`http://<IP del anfitrión>:8787/`). Genero un código. Tecleo en la app la «Address» que enseña. | **SOSPECHA:** la PWA enseña una dirección que la app rechaza («The hub address must start with https://…»). Lo correcto: la dirección enseñada sirve para emparejar, o la pantalla avisa | PWA y app |

#### §27.3.3 Estados de la pastilla y Ajustes

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SYN-27` | 2 | M | tras `SYN-13` | Pulso la pastilla «Synced». | Desplegable con «Up to date», «Everything on this PC has been sent.», «Last synced», «Hub» `127.0.0.1:8787`, «Sync now» y «Open sync settings» | Pantalla |
| `SYN-28` | 3 | M | tras `SYN-13` | En el desplegable pulso «Open sync settings». | Se cierra y abre Settings › Sync | Pantalla |
| `SYN-29` | 2 | M | tras `SYN-13` | Hago 20 ediciones seguidas (notas de varios juegos) y miro la pastilla durante 30 s. | **SOSPECHA:** «Syncing» casi nunca aparece porque el estado solo se avisa al acabar un ciclo (`src/main/sync/runtime.ts`, `onResult`). Lo correcto: «Syncing» mientras sube y «Sync now» apagado | Pantalla (captura cada segundo) |
| `SYN-30` | 1 | M | tras `SYN-13` + sin red | Corto la red de la máquina (§4.8) y edito una nota. Espero 90 s. | Pastilla «Offline» gris; desplegable «Offline» y «Can't reach the hub. Afterplay will keep trying.»; en Settings el titular «Offline». La nota queda pendiente (`syncDirty` = 1) | Pantalla; copia de la base |
| `SYN-31` | 2 | M | tras `SYN-13` | Paro el hub en el anfitrión (la red sigue). Edito una nota. Espero 90 s. | El mismo «Offline» que en `SYN-30` (hub caído y sin red se ven igual) | Pantalla |
| `SYN-32` | 3 | M | tras `SYN-30` | Con la red cortada, dejo pasar 3 min y abro el desplegable. | «Last synced» dice `3 min ago` (o 2–4); no `just now` | Pantalla |
| `SYN-33` | 3 | M | tras `SYN-13` + reducir movimiento | Activo «Mostrar animaciones» desactivado en Windows. Miro la pastilla y el LED de Settings › Sync. | El punto está quieto, sin el anillo que late | Pantalla |
| `SYN-34` | 3 | M | tras `SYN-30` | Al pasar a «Offline», miro la pastilla. | Un único corte de color (Glitch) al entrar, sin repetirse en bucle | Pantalla (vídeo corto) |

#### §27.3.4 Ciclo y tiempos

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SYN-35` | 1 | Z | tras `SYN-13` | Cambio la nota de un juego en la app. A los 5 s recargo su ficha en la PWA. | La PWA enseña la nota nueva (subida 2 s después del cambio, `scheduler.ts`) | PWA |
| `SYN-36` | 1 | M | tras `SYN-13` | En la PWA fijo un juego del Plan con «Pin <título> to Up next». No toco la app. | En 60 s o menos la app lo enseña fijado en Plan, sin recargar nada | Pantalla de la app |
| `SYN-37` | 2 | M | tras `SYN-13` | Bloqueo la pantalla de la máquina (Win+L). Fijo otro juego en la PWA. Desbloqueo. | En 10 s o menos tras desbloquear, la app lo enseña fijado | Pantalla |
| `SYN-38` | 2 | M | tras `SYN-13` + sin red | Corto la red. Cambio una nota en la app. Devuelvo la red. | En 15 s o menos la pastilla vuelve a «Synced» y la PWA enseña la nota (red vuelta cada 10 s) | Pantalla y PWA |
| `SYN-39` | 2 | M | tras `SYN-13` | Paro el hub 12 min. Lo vuelvo a arrancar. No toco la app. | La app vuelve a «Synced» sola en 5 min o menos tras arrancar el hub (espera máxima 5 min) | Pantalla con hora |
| `SYN-40` | 2 | M | tras `SYN-39` | Repito con el hub parado 12 min y, al arrancarlo, pulso «Sync now». | «Synced» en menos de 5 s | Pantalla |
| `SYN-41` | 1 | M | tras `SYN-13` | Paro el hub. Cierro la app con «Quit» y la vuelvo a abrir. | La ventana sale en menos de 5 s; el arranque no espera más de 10 s al hub; pastilla «Offline» | Pantalla con hora |
| `SYN-42` | 1 | M | tras `SYN-13` | Cambio una nota y, antes de 1 s, «Quit» desde la bandeja. Miro la ficha en la PWA. | La PWA tiene la nota (subida final al salir, `runtime.ts`, `flushOnQuit`) | PWA |
| `SYN-43` | 1 | M | tras `SYN-13` | Paro el hub. Cambio una nota y «Quit». Cronometro cuánto tarda en desaparecer el proceso. Arranco el hub y abro la app. | El proceso termina en 10 s o menos. Al abrir de nuevo la nota sube en el primer ciclo y la PWA la enseña | Procesos con hora; PWA |
| `SYN-44` | 1 | M | tras `SYN-13` | Lanzo Lantern Hollow y a los 60 s «Quit» desde la bandeja con el juego en marcha. Miro Sessions en la PWA. | La sesión llega cerrada a la hora de salir (±5 s), con su duración | PWA; registro del juego falso |
| `SYN-45` | 2 | A | 40·P1 + B + hub de pruebas | En A tecleo una clave inventada de SteamGridDB en Settings › Integrations y la guardo. En B espero 10 min o reinicio la app. | B tiene esa clave en su Settings › Integrations (las claves viajan, `appRuntime.ts`) | Pantalla de B |
| `SYN-46` | 2 | M | 40·P1 + hub de pruebas sin `HUB_SECRETS_KEY` | Monto el hub sin esa variable. Emparejo A, que tiene claves del catálogo. En la PWA abro «Add a game to your Plan» y busco. | **SOSPECHA:** la PWA dice «Open Afterplay on your PC once to enable search.» aunque el PC esté abierto, y la app no avisa de nada. Lo correcto: la app o la PWA dicen que el hub no guarda claves | PWA y app |

#### §27.3.5 Dos PCs: convergencia y conflictos

Parte de: A y B emparejados con el mismo hub, P1 en A y B recién emparejado.

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SYN-47` | 1 | M | 40·P1 + B vacío + hub de pruebas | Emparejo B (sin datos) con un código nuevo. Espero a «Synced». | B tiene los mismos juegos, sesiones y Plan que A; la tarjeta «Devices» de B lista A y B | Pantallas; copias de las dos bases (recuento por tabla) |
| `SYN-48` | 2 | M | tras `SYN-47` | Miro «Devices» en A. | Lista A (con «This PC») y B en 60 s o menos | Pantalla |
| `SYN-49` | 1 | M | tras `SYN-47` + sin red en los dos | Sin red en A y B: en A cambio la nota de un juego; en B cambio su estado a acabado. Devuelvo la red. | En los dos PCs el juego tiene la nota de A y el estado de B (E-05) | Pantallas |
| `SYN-50` | 1 | M | tras `SYN-47` + sin red en los dos | Sin red: en A cambio la nota de un juego a «nota A»; un minuto después en B la cambio a «nota B». Devuelvo la red. | Los dos acaban con «nota B» (gana la escritura más tardía). Se apunta que no hay aviso del conflicto | Pantallas |
| `SYN-51` | 1 | M | tras `SYN-47` + sin red en los dos | Sin red: en A juego 60 s a Lantern Hollow; en B juego 60 s a Tidewatch. Devuelvo la red. | Las dos sesiones existen en los dos PCs, cada una en su juego y con su dispositivo (E-03) | Pantallas; copia de la base (`sessions.deviceId`) |
| `SYN-52` | 1 | M | tras `SYN-47` + sin red en los dos + claves | Sin red no se busca en el catálogo: con red cortada solo al hub (regla por dirección, §4.8), añado en A y en B el mismo juego del catálogo. Devuelvo el acceso al hub. | Una sola fila de ese juego en los dos; las partidas de ambos cuelgan de ella (E-04) | Pantallas; copias de la base (`games` por título) |
| `SYN-53` | 1 | M | tras `SYN-47` | A y B con red. Vinculo el mismo juego falso en los dos y lo lanzo a la vez en A y en B; lo cierro a los 120 s en los dos. | Dos sesiones, una por PC, cada una de 115–130 s; el total del juego suma las dos (E-02, D-15) | Pantallas; registros de los juegos falsos |
| `SYN-54` | 1 | M | tras `SYN-47` | En A lanzo Lantern Hollow. En B espero 3 min mirando su ficha y Home. | B enseña «Playing on <A>» sin botón Stop. B no cierra la sesión. Al cerrar el juego en A a los 5 min, la sesión dura 5 min ±10 s (E-01) | Pantalla de B; copia de la base de A |
| `SYN-55` | 2 | M | tras `SYN-54` | Con el juego en marcha en A, corto la red de A. Espero 5 min mirando B. | B enseña «No signal for <N> min» a partir de los 3 min; la sesión sigue abierta, nadie la cierra | Pantalla de B |
| `SYN-56` | 1 | M | tras `SYN-55` | Cierro el juego en A sin red, espero 2 min y devuelvo la red. | B recibe la sesión cerrada con la hora de A; duración igual al registro del juego falso ±10 s | Pantalla de B; registro del juego |
| `SYN-57` | 1 | M | tras `SYN-47` + sin red en B | Sin red en B: en A borro un juego. En B juego 60 s a ese juego. Devuelvo la red. | El juego queda borrado en los dos; la sesión de B no aparece en ninguna pantalla; ningún error ni aviso de fallo (E-06) | Pantallas; copia de la base de B |
| `SYN-58` | 1 | M | tras `SYN-47` + sin red en B | Sin red en B: en A borro un juego. Después, en B, cambio su nota. Devuelvo la red. | El juego sigue borrado en los dos (la lápida es una columna que solo escribió A; `merge.ts`). Se apunta que la nota de B se pierde sin aviso | Pantallas |
| `SYN-59` | 2 | M | tras `SYN-47` + sin red en A | Sin red en A: en B cambio la nota de un juego. Después, en A, borro ese juego. Devuelvo la red. | El juego queda borrado en los dos | Pantallas |
| `SYN-60` | 2 | M | tras `SYN-58` + claves | En B vuelvo a añadir el mismo juego del catálogo. | Vuelve con sus notas anteriores; sus partidas y sesiones siguen borradas (spec §8.3, §20.3.1). Llega igual a A | Pantallas de A y B |
| `SYN-61` | 1 | M | tras `SYN-47` + sin red en los dos | Un juego sin partida en curso. Sin red, lo empiezo a jugar en A y en B (60 s cada uno). Devuelvo la red. Abro su ficha. | Aviso «Two playthroughs are in progress» con su acción; «Merge playthroughs» deja una sola partida con las dos sesiones | Pantalla; copia de la base (`playthroughs`) |
| `SYN-62` | 1 | M | tras `SYN-47` | Con red: en A empiezo a jugar un juego sin partida en curso y lo cierro. 10 s después lo juego en B. | Una sola partida en curso (el sync rápido antes de crear, 3 s, trae la de A) | Pantalla; copia de la base |
| `SYN-63` | 2 | Z | tras `SYN-47` | En A reordeno el Plan (subo el tercero al primero). A la vez en la PWA fijo otro juego. | En 60 s los tres (A, B, PWA) enseñan el mismo orden de «Up next» | Pantallas |
| `SYN-64` | 1 | M | tras `SYN-47` | Vinculo Lantern Hollow en A. Miro su ficha en B. | B enseña «Installed on» con el nombre de A; en B no se puede lanzar con Play sin vincularlo allí (spec §11.4) | Pantalla de B |
| `SYN-65` | 1 | M | tras `SYN-64` | En B vinculo la copia de Glasswork en `G:` y en A la de `C:`. Lanzo en cada PC la suya. Cambio la ruta en B. | Cada PC detecta la suya; cambiar la de B no toca la de A (E-10) | Pantallas; copias de la base (`game_installs`) |
| `SYN-66` | 2 | M | tras `SYN-53` | En B escribo una nota en una sesión que se jugó en A. | La nota llega a A (la nota de una sesión la puede escribir cualquiera, spec §7.4) | Pantalla de A |
| `SYN-67` | 2 | M | tras `SYN-54` | En B intento borrar la sesión abierta de A. | No se puede: el botón dice «A session in progress cannot be deleted» o no aparece. La sesión sigue abierta | Pantalla de B |
| `SYN-68` | 2 | M | tras `SYN-53` | En B borro una sesión cerrada de A. | Se borra en los dos (spec §7.4: otros pueden borrar si está cerrada) | Pantallas |
| `SYN-69` | 1 | M | tras `SYN-47` | En B dejo Stats abierto. En A añado un gasto de 30 € a un juego. | En 60 s el total de Stats de B cambia sin recargar (E-22) | Pantalla de B |
| `SYN-70` | 2 | M | tras `SYN-47` | En A, con Talk encendido y alguna conversación ya hecha en §22, escribo una nota a mano en el cuaderno («Write a note yourself»). Abro Talk en B. | La nota del cuaderno llega a B. Ninguna conversación de A aparece en B (spec §7.6) | Pantallas; copia de la base de B (`notebook_notes`, `local_talk_conversations` vacía) |
| `SYN-71` | 3 | M | tras `SYN-47` | En A apago Talk y cambio las plataformas de Upcoming. | B no cambia ninguna de las dos cosas (son de cada PC) | Pantalla de B |
| `SYN-72` | 2 | M | tras `SYN-47` | Con la PWA y A cerrada: en la PWA fijo un juego. Abro A. | Se ve fijado en la PWA al instante y en A tras su primer ciclo (E-12) | PWA y app |
| `SYN-73` | 2 | M | tras `SYN-47` + claves | En la PWA añado al Plan un juego del catálogo que no tengo. Miro A. | A lo recibe sin portada ni duración y en menos de 2 min lo completa (concesión `enrich`, `src/main/bootstrap/startup.ts`) | Pantalla de A; copia de la base (`game_metadata`) |
| `SYN-74` | 2 | M | tras `SYN-47` + red cortada solo al hub | Con el hub inalcanzable (la red general sigue), en A pido las curiosidades de un juego que no las tiene. | No sale ninguna llamada a Claude ni gasto: con hub emparejado y sin respuesta, un trabajo de pago no corre (`src/main/sync/jobClaims.ts`). Se apunta qué dice la pantalla; si no dice nada, es un roce | Registro del gasto de la cuenta de Claude; pantalla |
| `SYN-75` | 2 | M | tras `SYN-47` | E-11: A y B encendidos al cambiar de mes, con una clave de Claude. | **BLOQ por gasto y reloj**: el resumen del mes se generaría una vez. Lo cubre `hub/convergence/__tests__/jobs.test.ts`; solo con permiso del dueño | — |

#### §27.3.6 Reloj adelantado y atrasado

Estos casos mueven el reloj de la máquina (§4.7). El hub, en el anfitrión, sigue en hora; por eso funcionan con el hub fuera de la máquina. Al ser http local, no fallan certificados.

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SYN-76` | 1 | M | tras `SYN-13` + reloj +1 día | Adelanto el reloj de A un día. Cambio una nota. Espero 90 s. | Pastilla «Sync error» roja; título «Sync stopped»; frase «This PC's clock is ahead of the real time. Fix the date and time in Windows and Afterplay will sync again.» La nota no llega a la PWA (E-23) | Pantalla; PWA; copia de la base (`lastErrorCode = clock_ahead`) |
| `SYN-77` | 1 | M | tras `SYN-76` | Con el reloj aún adelantado, fijo un juego en la PWA. | A lo recibe en 5 min o menos: bajar no depende del reloj (`engine.ts`, `pushPhase`) | Pantalla de A |
| `SYN-78` | 1 | M | tras `SYN-76` | Devuelvo el reloj a la hora real. No toco nada. | La pastilla vuelve a «Synced» en 5 min o menos y la nota llega a la PWA. **SOSPECHA:** puede tardar hasta 5 min por la espera acumulada; lo correcto sería recuperarse en el siguiente ciclo | Pantalla con hora; PWA |
| `SYN-79` | 2 | M | tras `SYN-76` | Igual, pero al devolver la hora pulso «Sync now». | «Synced» en menos de 10 s y la nota en la PWA | Pantalla; PWA |
| `SYN-80` | 2 | M | tras `SYN-13` + reloj +5 min | Adelanto el reloj 5 min y cambio una nota. | Ningún aviso; la nota sube (tolerancia de 10 min) | Pantalla; PWA |
| `SYN-81` | 2 | M | tras `SYN-13` + reloj +11 min | Adelanto el reloj 11 min y cambio una nota. | El mismo aviso que `SYN-76` (más de 10 min) | Pantalla |
| `SYN-82` | 2 | M | tras `SYN-47` + reloj de A −1 h + sin red en A | Atraso el reloj de A una hora y le corto la red. En B (en hora) cambio la nota de un juego a «nota B». Después, en A, la cambio a «nota A». Devuelvo la red. | Los dos acaban con «nota B»: la edición de A pierde aunque fue posterior (limitación aceptada, spec §8.2). Se apunta | Pantallas |
| `SYN-83` | 2 | M | tras `SYN-76` | Con el reloj adelantado un día, juego 60 s a Lantern Hollow. Devuelvo la hora. | La sesión sube tras recuperarse; sus fechas son las de la hora adelantada (lo que vio el PC); se apunta cómo queda en Sessions | Pantalla; copia de la base |

#### §27.3.7 Revocar y desemparejar

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SYN-84` | 1 | Z | tras `SYN-13` | En la PWA, Settings › «Devices» › «Revoke» en A. | Sale «Revoke <A>? It will stop syncing and will need a new code to come back.» con «Cancel» y «Revoke device» | PWA |
| `SYN-85` | 3 | Z | tras `SYN-84` | Pulso «Cancel». | Se cierra la confirmación; A sigue en la lista | PWA |
| `SYN-86` | 1 | M | tras `SYN-84` | Pulso «Revoke device». Miro A durante 90 s. | A desaparece de la lista de la PWA. En 60 s o menos A enseña «Sync error» y «This PC is no longer authorized. Unpair it and pair it again with a new code.» | PWA y app |
| `SYN-87` | 2 | M | tras `SYN-86` | En A pulso «Sync now». | Sigue el mismo error en menos de 5 s. **SOSPECHA:** nada dice que se revocó desde la web; lo correcto es que la frase lo diga o lo sugiera | Pantalla |
| `SYN-88` | 1 | M | tras `SYN-86` | En A, revocado, cambio una nota. «Unpair» › «Unpair this PC». Emparejo con un código nuevo. | La nota llega a la PWA tras emparejar (el primer ciclo sube todo); no se pierde nada de lo hecho revocado | PWA; copia de la base |
| `SYN-89` | 2 | Z | tras `SYN-84` | Paro el hub y pulso «Revoke device». | «Couldn't revoke it. Try again.» y A sigue en la lista | PWA |
| `SYN-90` | 1 | M | tras `SYN-13` | En A: «Unpair». | Sale el texto «This PC will stop syncing and forget the hub. Your data stays here. To cut off its access for good, also remove this device from the web app.» y «Unpair this PC» / «Cancel» | Pantalla |
| `SYN-91` | 1 | M | tras `SYN-90` | Pulso «Unpair this PC». | Desaparece la pastilla; Settings dice «Not paired.»; los juegos, sesiones y Plan siguen iguales en número | Pantalla; copia de la base |
| `SYN-92` | 2 | Z | tras `SYN-91` | Miro «Devices» en la PWA. | A sigue en la lista como activo (desemparejar no avisa al hub, `runtime.ts`, `unpair`) | PWA |
| `SYN-93` | 2 | M | tras `SYN-91` | Emparejo A otra vez con un código nuevo. Miro «Devices» en la PWA. | A aparece una sola vez (el token viejo queda revocado al volver a emparejar el mismo PC, `hub/core/hub.ts`) | PWA |
| `SYN-94` | 2 | M | tras `SYN-47` y `SYN-86` | Revoco A desde la PWA. Miro «Devices» en B al cabo de 5 min. | **SOSPECHA:** A sigue en la tarjeta «Devices» de B para siempre (nadie escribe `devices.revokedAt`). Lo correcto: A desaparece o sale como dado de baja | Pantalla de B |

#### §27.3.8 Cronómetro del móvil frente al PC

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SYN-95` | 1 | Z | tras `SYN-13` | En la PWA abro la ficha de Tidewatch (no planeado, sin sesión). «Start timer». | Hoja «Start a session» con el juego, «For consoles and anything Afterplay can't see running. Counts as a normal session.» y «Start timer» | PWA |
| `SYN-96` | 1 | Z | tras `SYN-95` | Pulso «Start timer». | La hoja se cierra; abajo aparece la barra con el título, «Running» y el tiempo subiendo cada segundo; Home enseña «Playing now» | PWA |
| `SYN-97` | 1 | M | tras `SYN-96` | Miro A durante 90 s. | En 60 s o menos A enseña «Playing on Phone» con Stop disponible (un cronómetro lo para cualquiera) | Pantalla de A |
| `SYN-98` | 1 | M | tras `SYN-97` | Con el cronómetro de Tidewatch vivo y ya visto en A, lanzo Tidewatch en A y lo cierro a los 120 s. | A no abre sesión propia: no hay fila de `sessions` de A para ese juego en esos 120 s; el tiempo lo lleva el cronómetro (`start.ts`) | Copia de la base (`sessions.deviceId`) |
| `SYN-99` | 1 | M | tras `SYN-13` | Arranco el cronómetro de Tidewatch en la PWA y en menos de 30 s lanzo Tidewatch en A. Cierro los dos a los 5 min. | Se apunta lo que pasa. **SOSPECHA:** dos sesiones abiertas a la vez (horas dobles), porque A aún no bajó el cronómetro. Lo correcto: una sola sesión de 5 min | Copia de la base; Stats |
| `SYN-100` | 1 | Z | tras `SYN-13` | En A juego a Lantern Hollow. A los 2 min, en la PWA, «Start timer» en Lantern Hollow. | 409: «That game is being played on <A>.» y el botón pasa a «Try again» (`writes.ts`) | PWA |
| `SYN-101` | 1 | M | tras `SYN-13` + red cortada solo al hub | En A juego a Lantern Hollow con el hub cortado 12 min. En la PWA «Start timer» en Lantern Hollow. | **SOSPECHA:** el cronómetro arranca (la última señal de A en el hub tiene más de 10 min) y luego cuentan las dos. Lo correcto: no contar horas dobles, o avisar | PWA; copia de la base al devolver el acceso |
| `SYN-102` | 2 | Z | tras `SYN-96` | Con el cronómetro de Tidewatch vivo, voy a la ficha de Saltmarsh Tales. | No hay botón «Start timer» (`TimerButton.tsx`) | PWA |
| `SYN-103` | 2 | Z | 40·P1 + hub de pruebas | Abro en la PWA la ficha de un juego que está en el Plan. | **SOSPECHA:** no hay «Start timer» para un juego planeado (`web/src/screens/GameDetailScreen.tsx`). Se apunta si eso impide cronometrar algo que se empieza en consola | PWA |
| `SYN-104` | 2 | Z | tras `SYN-13` | Abro la PWA en dos pestañas. En la segunda dejo abierta la ficha de Saltmarsh Tales con «Start timer» a la vista. En la primera arranco el cronómetro de Tidewatch. En la segunda pulso «Start timer» › «Start timer». | 409: «A timer is already running (Tidewatch).» | PWA |
| `SYN-105` | 1 | Z | tras `SYN-96` | A los 10 min pulso parar («Stop the timer»). | La barra desaparece con un destello; Sessions tiene una sesión de 10 min ±60 s; el juego suma esas horas | PWA; Sessions de A |
| `SYN-106` | 2 | M | tras `SYN-97` | Paro el cronómetro desde A con Stop. | La sesión queda cerrada; la barra de la PWA desaparece en 60 s o menos, o al volver a la pestaña | PWA y A |
| `SYN-107` | 2 | Z | tras `SYN-96` | Abro la PWA en dos pestañas. Paro en la primera y luego en la segunda. | La segunda dice «That timer had already stopped, so there was nothing left to stop.» o para sin cambiar la duración | PWA; Sessions |
| `SYN-108` | 2 | Z | tras `SYN-96` | Paro el hub y pulso parar. | «Couldn't stop the timer, it's still counting here. Try again.»; la barra sigue contando; la X lo descarta | PWA |
| `SYN-109` | 2 | Z | tras `SYN-96` | Recargo la página de la PWA. | La barra vuelve con la misma hora de inicio (el tiempo no se reinicia) | PWA |
| `SYN-110` | 3 | M | tras `SYN-97` | Minimizo el navegador de la PWA 10 min sin parar el cronómetro. Miro A. | Se apunta si A enseña «No signal for <N> min» para el cronómetro (el latido se para en segundo plano); eso confundiría a quien juega en consola | Pantalla de A |
| `SYN-111` | 2 | Z | tras `SYN-110` | Vuelvo a la pestaña de la PWA. | Late al volver: `lastSeenAt` se pone en la hora de volver; A deja de enseñar «No signal» en 60 s | Copia de la base del hub o de A (`sessions.lastSeenAt`) |
| `SYN-112` | 1 | M | hub en la máquina + reloj +25 h | Con el hub dentro de la máquina (§27.1): arranco el cronómetro y adelanto el reloj 25 h sin latir. Recargo la PWA. Lanzo el juego en A. | La barra ya no está (rancio a las 24 h, `timerFreshness.ts`); A abre su propia sesión del juego; el cronómetro queda cerrado en su último latido, no a las 25 h. **BLOQ por entorno** si el hub está fuera de la máquina | PWA; copia de la base (`sessions.endedAt`, `closedBy`) |

#### §27.3.9 La PWA pantalla por pantalla

En el navegador de la máquina, `http://127.0.0.1:8787/`, a 390×844, con A emparejado y P1.

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SYN-113` | 1 | Z | tras `SYN-14` | Abro Home. | «Tonight», la fecha de hoy, el engranaje «Settings», 6 sesiones recientes iguales a las 6 últimas de A | PWA y app |
| `SYN-114` | 1 | Z | tras `SYN-14` | Library: escribo tres letras de Lantern Hollow en «Search your library». Pruebo cada filtro de estado. | Aparece; cada filtro deja el mismo número de juegos que A con ese estado | PWA y app |
| `SYN-115` | 1 | Z | tras `SYN-14` | Plan: comparo el orden de «Up next» y la cola con A. Muevo uno con «Move <título> down». | Mismo orden que A; tras mover, A tiene el orden nuevo en 60 s o menos | PWA y app |
| `SYN-116` | 2 | Z | tras `SYN-14` | Plan: «Unpin <título>» en el primero de «Up next». | Sale de «Up next» en la PWA al momento y en A en 60 s | PWA y app |
| `SYN-117` | 2 | Z | tras `SYN-14` + claves | «Add a game to your Plan»: escribo una letra; luego un nombre del catálogo. | Con una letra: «Type at least two letters.». Con el nombre: resultados con año; lo que ya tengo sale como «In your library» o «Already planned» | PWA |
| `SYN-118` | 2 | Z | tras `SYN-117` | Añado un resultado nuevo. | «Added to your Plan»; aparece en el Plan de la PWA al momento | PWA |
| `SYN-119` | 2 | Z | tras `SYN-117` | Busco un juego que ya está en mi biblioteca y miro su fila. | La fila sale atenuada con «In your library» y sin botón de añadir | PWA |
| `SYN-120` | 1 | Z | tras `SYN-14` | Abro la ficha de Lantern Hollow (vinculado en A). | Horas, sesiones e historial iguales a A; «Installed on» con el nombre de A; ninguna ruta de disco en la pantalla (spec §11.4, F-31) | PWA; texto visible |
| `SYN-121` | 2 | Z | tras `SYN-14` | Sessions: paso a la página 2. | 20 por página; el total coincide con el de A; cada sesión dice su dispositivo | PWA y app |
| `SYN-122` | 2 | Z | tras `SYN-14` | Abro `http://127.0.0.1:8787/game/no-existe`. | Pantalla «That game isn't here» con su explicación en inglés | PWA |
| `SYN-123` | 2 | Z | tras `SYN-14` | Settings de la PWA. | Ve «Add device», «Devices» e «Invite a person» (en modo desarrollo es el anfitrión) | PWA |
| `SYN-124` | 2 | Z | tras `SYN-123` | «Invite a person» con `no-es-un-correo` y luego con un correo inventado válido. | Primero «That doesn't look like a valid email address.» (o el campo no deja enviar); después «<correo> can now sign in and get their own space.» | PWA |
| `SYN-125` | 1 | Z | tras `SYN-14` + sin red | Corto toda la red de la máquina con la PWA abierta. Cambio de pestaña. | Banda «You're offline»; pantallas con «No connection» o «Couldn't reach Afterplay. Check your connection.»; nada simula funcionar sin red (D-24) | PWA |
| `SYN-126` | 2 | Z | tras `SYN-125` | Devuelvo la red. | La banda desaparece y la pantalla se recarga sola | PWA |
| `SYN-127` | 3 | Z | tras `SYN-14` + reducir movimiento | Con «reducir movimiento» del sistema, abro Home y arranco y paro un cronómetro. | Sin desplazamientos; solo fundidos | PWA (vídeo) |
| `SYN-128` | 3 | Z | tras `SYN-14` | Con la PWA abierta, recompilo `web/dist` en el anfitrión y navego a Plan. | La página se recarga sola, sin la pantalla «Something broke» (`web/src/App.tsx`) | PWA |
| `SYN-129` | 3 | Z | tras `SYN-14` | Recorro todas las pantallas a 360 px de ancho. | Sin desplazamiento horizontal; ningún texto informativo cortado; texto de 12 px o más | PWA (capturas) |

#### §27.3.10 Sospechas e invariantes

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `SYN-130` | 1 | M | 40·P1 + hub de pruebas + segunda máquina clonada | Emparejo A. Exporto la máquina y la importo como copia (misma carpeta de datos de Afterplay). Emparejo la copia con un código nuevo. Miro A. | **SOSPECHA:** A pasa a «This PC is no longer authorized…» porque las dos tienen el mismo `machineId` y el hub revoca el token anterior (`hub/core/hub.ts`, `enroll`). Lo correcto: el hub o la app detectan el duplicado y lo dicen (spec §12.6) | Pantalla de A; PWA «Devices» |
| `SYN-131` | 2 | A | 40·P1 + hub de pruebas | Desde el anfitrión, por la dirección de red y sin ninguna sesión, hago `POST /api/v2/devices/enroll-code`. | **SOSPECHA:** contesta un código válido: el modo desarrollo no exige que la petición venga de la propia máquina (`hub/worker/src/access.ts`; spec §18.6 lo pide). Lo correcto: 401 fuera de localhost | Respuesta HTTP |
| `SYN-132` | 3 | A | 40·P1 + hub de pruebas | `POST /api/v2/devices/enroll-code` desde la máquina con una cabecera `x-afterplay-admin-token` inventada. | 401 aunque el modo desarrollo esté activo (la cabecera se mira antes, `hub/worker/src/adminToken.ts`). Se apunta | Respuesta HTTP |
| `SYN-133` | 2 | Z | tras `SYN-96` + hub en la máquina + reloj +25 h | Tras `SYN-112`, abro la ficha y Home de la PWA sin escribir nada más. | **SOSPECHA:** Home y la ficha pueden seguir enseñando el juego «en marcha» porque las lecturas del hub se guardan hasta que cambie algo (`hub/worker/src/web/reads.ts`, `cachedRead`). Lo correcto: deja de salir en marcha. **BLOQ por entorno** con el hub fuera | PWA |
| `SYN-134` | 3 | Z | hub en la máquina + reloj | Con la PWA, miro el resumen de la semana en Home a las 23:58; adelanto a las 00:05 sin escribir nada; recargo. | **SOSPECHA:** el resumen no cambia de día porque la caché solo cambia por año (`reads.ts`). Lo correcto: refleja el día nuevo. **BLOQ por entorno** con el hub fuera | PWA |
| `SYN-135` | 1 | M | hub en la máquina + reloj +25 h | E-08: con el hub en la máquina, juego en A a Lantern Hollow, mato Afterplay con el juego en marcha y no la vuelvo a abrir. Adelanto el reloj 25 h y espero a la alarma del hub (hasta 1 h). | La sesión queda cerrada en su última señal con `closedBy = janitor`. **BLOQ por entorno** con el hub fuera (o 25 h reales con el hub vivo) | Copia de la base del hub (`sessions`) |
| `SYN-136` | 1 | M | tras `SYN-135` | E-09: antes de que pase el barrido, A cerró la sesión sin red; tras el barrido le devuelvo la red. | Gana el cierre de A (`closedBy` = owner, su hora) | Copia de la base del hub y de A |
| `SYN-137` | 1 | M | tras `SYN-47` | Invariante: con A jugando, en B no hay ningún botón Stop para esa sesión en la ficha, Home, Sessions ni la barra inferior. | Ningún Stop en B (spec §10.1, §15.7) | Pantalla de B |
| `SYN-138` | 1 | A | tras `SYN-47` | Invariante: tras 10 min de sync, busco en la copia de la base de B rutas de A. | Ninguna fila de `game_installs` de B con `deviceId` de A editada por B; las rutas de A solo en filas de A | Copia de la base de B |
| `SYN-139` | 1 | M | tras `SYN-47` | Invariante: revoco A en la PWA. Miro B durante 2 min y cambio una nota en B. | B sigue «Synced» y su nota llega a la PWA: cada PC tiene su propio token y el de A no viaja (spec §20.6.2, `src/shared/sync/credentialsBundle.ts`) | Pantalla de B; PWA |
| `SYN-140` | 1 | M | 40·P1 + hub de pruebas + sin red | Invariante: con A emparejado, corto la red 30 min y uso la app como de costumbre (jugar, añadir, notas). | Todo funciona; solo la pastilla dice «Offline»; al volver la red todo sube | Pantalla; PWA |
| `SYN-141` | 2 | M | 40·P1 | Invariante (spec §19.6.1): en una biblioteca importada de la 1.x que nunca sincronizó (preparada por §28), emparejo con el hub que ya tiene los datos de A. | «This library was imported from Afterplay 1.x on this PC and the hub already has data, so pairing would mix two unrelated libraries. Pair with an empty hub instead.» y no se empareja | Pantalla |

### §27.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| La «Address» que enseña la PWA puede ser una dirección que la app rechaza (otro puerto sin `/sync`, o IP de red por http) | `web/src/screens/SettingsScreen.tsx`, `web/vite.config.ts`, `src/shared/sync/hubUrl.ts` | `SYN-26` |
| «Syncing» casi nunca se ve: el estado solo se avisa al acabar el ciclo | `src/main/sync/runtime.ts` (`onResult`), `src/renderer/src/hooks/sync.ts` | `SYN-29` |
| Mensajes del hub en español en la interfaz inglesa (bloqueo por intentos y fallos no traducidos) | `src/shared/sync/status.ts`, `hub/worker/src/tenantService.ts`, `src/main/sync/engine.ts` | `SYN-20` |
| El comentario del 429 dice un código y el hub devuelve otro (`rate_limited`), que la app no traduce | `hub/worker/src/router.ts`, `hub/worker/src/tenantService.ts` | `SYN-20` |
| Un PC revocado sigue en «Devices» de los demás PCs | `src/main/db/v2/queries/devices/getDevices.ts`, `hub/core/hub.ts` (`revokeToken`) | `SYN-94` |
| Dos instalaciones con el mismo `machineId` se revocan en silencio | `hub/core/hub.ts` (`enroll`), `src/main/saves/machine.ts` | `SYN-130` |
| Lecturas de la PWA guardadas hasta que cambie algo: «en marcha» y «hoy» se quedan viejos | `hub/worker/src/web/reads.ts`, `hub/worker/src/web/readCache.ts` | `SYN-133`, `SYN-134` |
| El comentario de la barra del cronómetro dice que el hub cierra los rancios al leer; no lo hace | `web/src/components/TimerBar.tsx`, `src/main/db/v2/queries/sessions/timer.ts` | `SYN-112` |
| El modo desarrollo del hub no comprueba que la petición venga de la propia máquina | `hub/worker/src/access.ts` | `SYN-131` |
| Sin `HUB_SECRETS_KEY`, las claves no se guardan y nadie lo dice | `src/main/sync/runtime.ts` (`syncCredentials`), `hub/worker/src/credentialBundle.ts` | `SYN-46` |
| Tras corregir un reloj adelantado puede tardar hasta 5 min en recuperarse | `src/main/sync/scheduler.ts`, `src/main/sync/engine.ts` | `SYN-78` |
| Bloqueo de 15 min por biblioteca tras 5 fallos, también con el código bueno | `hub/worker/src/tenantService.ts` | `SYN-20` |
| Horas dobles si el PC no ha bajado aún el cronómetro | `src/main/db/v2/queries/sessions/start.ts`, `timer.ts` | `SYN-99` |
| Horas dobles si la señal del PC en el hub tiene más de 10 min aunque siga jugando | `src/main/db/v2/queries/sessions/timer.ts` (`LIVE_ELSEWHERE_MS`), `src/main/sync/scheduler.ts` | `SYN-101` |
| Sin «Start timer» para juegos del Plan | `web/src/screens/GameDetailScreen.tsx` | `SYN-103` |
| Tras «Sync now» con el PC revocado, nada dice que se revocó desde la web | `src/shared/sync/status.ts`, `src/main/sync/scheduler.ts` | `SYN-87` |
| Una cabecera de administración en un hub local sin token da 401 aunque el modo desarrollo esté activo | `hub/worker/src/adminToken.ts`, `hub/worker/src/index.ts` | `SYN-132` |
| El cronómetro deja de latir en segundo plano y el PC puede decir «No signal» de quien juega en consola | `web/src/components/TimerBar.tsx`, `src/shared/liveSession.ts` | `SYN-110` |

Quedan **sin caso**, por no poder provocarlos desde fuera: filas entrantes con una columna obligatoria vacía que se saltan (`src/main/sync/engine.ts`), los fallos `hub_changed` y `bad_cursor`, «Sync stopped» por app vieja o por `restart_required` (harían falta un hub con mínimo de esquema subido o una base manipulada), E-14 y E-15 (dos versiones de esquema a la vez), y el aislamiento entre dos personas (el modo desarrollo solo tiene una).
