# Hallazgos de §27 · Sync, dispositivos y móvil

Compilación `2.0.0-playtest.16` · 2026-12-02 · Máquina 1 (`AP-PLAYTEST`) emparejada con el hub de pruebas de `afterplay-dev` · Resultados en [`27-sync.md`](27-sync.md) · Punto de control previo `97-antes-de-emparejar`

**Ojo con la web:** el hub de pruebas sirve una copia de la web y del worker de ayer (árbol `1826b798…`), sin `63790b45` ni la duración única. Lo que aquí se dice de la web se ha mirado contra el código de `HEAD` antes de apuntarlo; lo que ya está arreglado en `HEAD` no se apunta como hallazgo (ver «Montaje» §6 en los resultados).

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                                                                                                                                  |
| -------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `SYN-H1` | G3       | En la web, Sessions suma el día con las sesiones **de la página**: el mismo «Today» vale «2h 39m» en la página 1 y «0h 36m» en la 2.                                     |
| `SYN-H2` | G4       | La pastilla dice «Synced» («Everything on this PC has been sent.») con cambios sin subir; «Syncing» no se ve nunca.                                                      |
| `SYN-H3` | G4       | La lista de Sessions de la web no dice en qué dispositivo se jugó cada sesión.                                                                                           |
| `SYN-H4` | G3       | Un hub en modo desarrollo da códigos de emparejado y la lista de dispositivos a cualquiera de la red, sin sesión.                                                        |
| `SYN-H5` | G2       | Tras un corte del hub con ediciones de por medio, el PC deja de reintentar: sigue «Offline · Afterplay will keep trying» sin intentarlo hasta el siguiente cambio local. |
| `SYN-H6` | G4       | Una dirección que contesta pero no es un hub da «Couldn't reach the hub…» en vez de «That address doesn't look like an Afterplay hub.».                                  |
| `SYN-H7` | G3       | Tras cinco códigos fallidos, el bueno se rechaza con «demasiados intentos fallidos: espera 15 min», en español.                                                          |
| `SYN-H8` | G4       | Sin red, una pantalla de la web que no estaba cargada se queda en «Reading your library» en vez de decir que no hay conexión.                                            |

## SYN-H1 · En la web, el total de un día depende de la página de Sessions

- Tipo y gravedad: Fallo · G3 (una cifra que no cuadra con sus sesiones; no se pierde nada)
- Caso: `SYN-121` (visto en `SYN-14`)
- Compilación: hub de pruebas con la web del árbol `1826b798…`; el cálculo es igual en `HEAD` (`web/src/screens/SessionsScreen.tsx`: `groupHours` suma `group.sessions`, que salen de `groupPageByDate(sessions)`, solo los 20 de la página).
- Pasos: 1. Emparejar un PC con un día de muchas sesiones (aquí, 2 de diciembre: más de 20). 2. Web › Sessions. 3. Mirar el total junto a «Today». 4. «Next» y mirarlo otra vez.
- Esperado: el total del día es el del día entero, en cualquier página (y coincide con el escritorio: «Wed 2 · 2h 33m» en Sessions de A).
- Ocurre: página 1 «Today 2h 39m» (la suma de sus 20 filas); página 2 «Today 0h 36m» (la suma de las suyas). Ninguna dice el total del día ni avisa de que es parcial.
- Evidencia: `m1-syn-14\sessions.txt`, `m1-syn-121\p2.png`, `m1-syn-14-app\sessions.txt`
- Se repite: siempre (con más de 20 sesiones en un día o un día partido entre páginas)
- Sospecha de causa: el total se calcula en el cliente con la página; haría falta el total por día del hub o no enseñarlo partido.
- Estado: abierto

## SYN-H2 · «Synced» y «Everything on this PC has been sent.» con cambios pendientes

- Tipo y gravedad: Roce · G4
- Caso: `SYN-29`
- Compilación: 2.0.0-playtest.16
- Pasos: 1. A emparejada y al día. 2. Veinte ediciones de nota seguidas (una cada 0,8 s). 3. Mirar la pastilla cada medio segundo durante y hasta 6 s después.
- Esperado: mientras hay cambios sin subir o se suben, la pastilla dice «Syncing» (o algo que no sea «todo enviado»).
- Ocurre: «Synced» en las 32 muestras, de las 09:27:45 a las 09:28:07; la subida ocurrió (al final `syncDirty` = 0), pero nunca se vio. El desplegable, con la misma pastilla, afirma «Everything on this PC has been sent.» mientras había veinte cambios esperando la subida (que sale 2 s después del último).
- Evidencia: `m1-syn-29\resultado.json`
- Se repite: 1 de 1 (32 muestras)
- Sospecha de causa: la del plan (`src/main/sync/runtime.ts`, el estado solo se avisa al acabar un ciclo) y que la espera de 2 s tras el último cambio no cuenta como «pendiente».
- Estado: abierto

## SYN-H3 · La lista de Sessions de la web no dice el dispositivo

- Tipo y gravedad: Roce · G4
- Caso: `SYN-121`
- Compilación: web del hub de pruebas; igual en `HEAD` (`web/src/screens/SessionsScreen.tsx` no pinta ningún dispositivo; solo `Settings` y la ficha nombran PCs).
- Pasos: Web › Sessions.
- Esperado: cada sesión dice dónde se jugó (el PC o «Phone» para un cronómetro), como pide el caso.
- Ocurre: cada fila tiene portada, título, «hh:mm to hh:mm» y duración; nada más. Con un solo PC no estorba; con un PC y el cronómetro del móvil, o dos PCs, no se sabe de dónde salió cada sesión.
- Evidencia: `m1-syn-121\p2.aria.txt`
- Se repite: siempre
- Estado: abierto (a repetir con la máquina 2)

## SYN-H4 · El hub en modo desarrollo atiende `/api/v2` a cualquiera de la red

- Tipo y gravedad: Fallo · G3 (solo modo desarrollo; en ese modo, cualquiera en la misma red puede emparejar un PC con la biblioteca y leerla)
- Caso: `SYN-131`
- Compilación: hub de pruebas (`hub/worker/src/access.ts` igual en `HEAD`)
- Pasos: 1. Hub con `wrangler dev --ip 0.0.0.0` y `ENVIRONMENT=development` (el montaje del hub de pruebas). 2. Desde **otra máquina** (el anfitrión, por la dirección de `afterplay-dev` en el conmutador), sin cookies ni cabeceras: `POST /api/v2/devices/enroll-code` y `GET /api/v2/devices`.
- Esperado: 401 fuera de la propia máquina (la especificación, §18.6, pide que el atajo de desarrollo solo valga en local).
- Ocurre: `200 {"code":"<código de prueba>","expiresAt":…}` (un código válido de 10 min) y la lista de dispositivos con nombre, `deviceId` y fechas. El atajo solo mira `ENVIRONMENT` y `DEV_EMAIL`, no de dónde viene la petición.
- Evidencia: respuesta HTTP en el anfitrión (no guardada con el código)
- Se repite: siempre
- Sospecha de causa: `authenticate` (`hub/worker/src/access.ts`) devuelve `DEV_EMAIL` sin comprobar que la petición sea de bucle local.
- Estado: abierto. Nota: con `x-afterplay-admin-token` inventado la respuesta es 401 (sin cuerpo), como predecía `SYN-132`.

## SYN-H5 · Tras un corte con ediciones de por medio, el sync deja de reintentar

- Tipo y gravedad: Fallo · G2 (lo hecho en ese PC no sube ni baja lo de los otros, sin límite de tiempo, mientras la pantalla promete que sigue intentándolo; el rodeo, «Sync now» o editar algo, no se le ocurre a nadie que lea «will keep trying»)
- Casos: `SYN-49`/`SYN-50` (primera vez), repetido a propósito
- Compilación: 2.0.0-playtest.16, máquina 1
- Pasos (la repetición): 1. A al día. 2. Borrar el reenvío (hub inalcanzable) a las 10:33:15. 3. Editar una nota a las 10:33:17 y otra a las 10:33:38 (fallos de ciclo en medio). 4. Devolver el reenvío a las 10:33:39. 5. No tocar nada.
- Esperado: un reintento como mucho 5 min después del último fallo (`scheduler.ts`: espera doble hasta 5 min), y «Synced».
- Ocurre: `local_sync_state.lastErrorAt` se queda en **10:33:34** y no cambia más; a las 10:39:38 (6 min después, el hub alcanzable desde las 10:33:39) sigue «Offline», «Can't reach the hub. Afterplay will keep trying.», «last sync 8 min ago» y la nota con `syncDirty` = 1. La primera vez fue igual: último fallo 10:20:34, sin intentos durante 11 min, hasta que una edición a las 10:31:33 lo destrabó (ciclo correcto 10:31:35). «Sync now» también lo destraba al instante (`m1-syn-h5`).
- Contraste: en `SYN-39` (12 min de corte **sin** editar nada) volvió sola a los 219 s.
- Evidencia: `m1-syn-h5\atascada.png`, `tras-sync-now.png`; sondeos de `local_sync_state`; líneas `[sync]` del registro filtradas dentro de la máquina (la última, «ciclo error: network»).
- Se repite: 2 de 2 con ediciones durante el corte; 0 de 1 sin ediciones.
- Sospecha de causa (sin comprobar): en `src/main/sync/scheduler.ts`, el ciclo periódico y el de reintento pasan por `requestRun(false)`, que **sale sin volver a armar nada** si `now() < backoffUntil`. Si el temporizador dispara aunque sea 1 ms antes de `backoffUntil` según `Date.now()` (los temporizadores y el reloj de pared no van al mismo paso, y menos en una máquina virtual), o si un cambio local consume ese turno, no queda ningún temporizador armado y el planificador se para hasta el siguiente `notifyLocalChange` fuera de la espera, `wake()` o «Sync now».
- Estado: abierto

## SYN-H6 · «Couldn't reach the hub» para una dirección que sí contesta

- Tipo y gravedad: Roce · G4
- Caso: `SYN-22`
- Compilación: 2.0.0-playtest.16
- Pasos: en B sin emparejar, «Hub address» `http://127.0.0.1:8787/otra-ruta`, un código válido, «Pair».
- Esperado: «That address doesn't look like an Afterplay hub.» (`src/shared/sync/status.ts`).
- Ocurre: «Couldn't reach the hub. Check the address and your connection.», el mismo mensaje que con `http://127.0.0.1:9` (nada escuchando). El hub de pruebas contesta a `POST /otra-ruta/sync/v1/enroll` con **405 sin cuerpo** (lo atiende el servidor de la web, no el worker), y la app lo trata como fallo de red. Quien teclee mal la ruta revisará su conexión, que está bien.
- Evidencia: `m2-syn-errores\syn22.png`; respuesta 405 comprobada desde el anfitrión
- Se repite: 1 de 1
- Sospecha de causa: la clasificación del error de emparejado solo reconoce «no parece un hub» con el JSON `not_found` del worker; un 405 o un HTML caen en «red».
- Estado: abierto

## SYN-H7 · El bloqueo por intentos sale en español y sin aviso previo

- Tipo y gravedad: Fallo · G3 (deja 15 min sin poder emparejar ningún PC y no lo dice en el idioma de la app)
- Caso: `SYN-20`
- Compilación: 2.0.0-playtest.16 contra el hub de pruebas (`hub/worker/src/tenantService.ts` igual en `HEAD`)
- Pasos: 1. B sin emparejar. 2. Cinco códigos inventados **con el alfabeto del código** (Crockford, sin I, L, O, U) y el prefijo correcto, seguidos (09:37:11–09:37:23). 3. Un código bueno recién generado.
- Esperado: una frase en inglés que diga que hay que esperar y cuánto; idealmente un aviso al cuarto o quinto fallo.
- Ocurre: los cinco fallos dicen «That code is not valid or has expired. Create a new one in the web app and try again.» (nada avisa del bloqueo que viene) y el bueno: **«demasiados intentos fallidos: espera 15 min»**, el texto crudo del hub, en español.
- Evidencia: `m2-syn-20e\bueno.png`
- Se repite: 1 de 1 (la primera tanda no bloqueó: un emparejado correcto en medio pone el contador a cero, y los códigos con una `U` ni siquiera llegan a contarse porque el router los rechaza por la forma; es lo diseñado)
- Sospecha de causa: el router devuelve `rate_limited` con el mensaje del inquilino y `describePairError` no lo traduce (lo predecía §27.4).
- Estado: abierto

## SYN-H8 · Sin red, la web se queda «Reading your library»

- Tipo y gravedad: Roce · G4
- Caso: `SYN-125`
- Compilación: web del hub de pruebas (árbol `1826b798…`); no se ha mirado si `HEAD` lo cambia
- Pasos: 1. Web abierta en Home. 2. Cortar la red de la máquina (adaptador desactivado). 3. Ir a Library.
- Esperado: «No connection» o «Couldn't reach Afterplay. Check your connection.» (D-24: nada simula funcionar sin red).
- Ocurre: la banda «You're offline» sale bien, pero debajo Library pone «Reading your library» (el estado de carga) durante 63 s, hasta que vuelve la red. No dice que no puede cargar ni ofrece reintentar. Con red y el hub caído la misma pantalla sí dice «Can't reach your library».
- Evidencia: `m1-corte-web\resultado.json` (lecturas w11–w32)
- Se repite: 1 de 1
- Sospecha de causa: las consultas se ponen en pausa mientras el navegador está sin red (comportamiento por defecto de React Query con `networkMode: 'online'`) y la pantalla no distingue «en pausa» de «cargando».
- Estado: abierto

## Casos mal especificados

- **§27.1, «Cómo se monta el hub de pruebas»**: describe un hub en el anfitrión. El montaje real es dentro de `afterplay-dev` (`Start-TestHub`), sin abrir nada en el anfitrión, con el reenvío en cada máquina de pruebas apuntando a `afterplay-dev` y no al anfitrión. «Al acabar la ronda: parar el hub, quitar el reenvío y borrar la carpeta» no se ha hecho: el encargo pide dejarlo todo en marcha.
- **§27.1**: no dice que la copia del hub tiene su propia web compilada y que puede quedarse vieja respecto a la rama (Montaje §6 de los resultados). Hace falta un paso «poner al día la copia del hub» antes de cada pasada de la web.
- **`SYN-12`**: el botón se llama «Generate a code» la primera vez y «Generate a new code» después.
- **`SYN-19`, `SYN-20`**: «códigos inventados» tienen que usar el alfabeto del código (Crockford: sin I, L, O, U); con una `U` el router los rechaza por la forma y **no cuentan** para el bloqueo. Y un emparejado correcto en medio pone el contador a cero.
- **`SYN-30`/`SYN-125`**: «cortar la red» con el banco: desactivar el adaptador con la tarea elevada, con observadores del conductor lanzados antes con `/lanza` (el ayudante no contesta mientras dura). Con el reenvío de puerto en medio, la app tarda más en ver el corte que con un hub de verdad.
- **`SYN-31`, `SYN-39`, `SYN-40`, `SYN-89`, `SYN-108`**: «paro el hub» se hace mejor borrando el reenvío de la máquina que se prueba; parar el hub de `afterplay-dev` corta también a la otra máquina y a la web, y esa máquina la comparten otros.
- **`SYN-42`**: «Quit desde la bandeja antes de 1 s» no se puede hacer con el conductor; la salida real accesible es Big Picture › Start › «Quit Afterplay», a varios pasos de la nota.
- **`SYN-45`**: teclear una clave inventada de SteamGridDB en A **sustituiría la clave real del dueño** en las dos máquinas (las claves viajan). No se ejecutó; haría falta una clave de un servicio que el dueño no use, o hacerlo y que el dueño vuelva a teclear la suya.
- **`SYN-96`**: Home de la web dice «Session running», no «Playing now».
- **`SYN-100`**: la web ya no ofrece «Start timer» cuando el juego está en marcha en otro PC (lo sabe por la sesión abierta), así que el 409 solo se vería con la ficha abierta desde antes de que el PC empiece.
- **`SYN-115`**: ni la web ni el escritorio tienen «Move <título> up/down»; la cola de la web tiene orden fijo y la del escritorio se ordena con «Sort the queue».
- **`SYN-129`**: Edge no deja la ventana por debajo de ~374 px CSS; para 360 px hace falta la emulación de dispositivo (no la tiene el conductor).
