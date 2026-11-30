[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §24. Partidas guardadas (`PAR`)

### §24.1 Análisis

#### Qué es para la persona

- **La sección «Saves»** de la ficha de cada juego dice dónde guarda ese juego sus partidas en este PC. Si la copia en la nube está encendida, sube una versión cada vez que se deja de jugar.
- **Restaurar:** desde ahí se restaura cualquier versión en su sitio, en otra carpeta o como copia suelta.
- **Settings › Saves:** escanea todos los juegos, dice cuánto ocupa la copia local, lee lo que hay en el bucket y recupera lo que el índice no conoce.
- **El destino:** se elige en Settings › Integrations › «Cloud saves». Puede ser Cloudflare R2 o «S3 compatible» con endpoint propio.

**Nada se restaura solo** (D-02). El único automático es el backup al cerrar una sesión.

#### Cómo funciona por dentro

VERIFICADO salvo donde se dice.

- **El motor es Ludusavi 0.31.0**, empaquetado en `resources\ludusavi\ludusavi.exe` (`src/main/saves/binary.ts:16-26`).
  - «Disponible» significa solo que el fichero existe.
  - Corre en una cola única, en serie, con un tiempo máximo de **10 min** por operación (**15 min** el escaneo global) (`src/main/saves/run.ts:52`, `service.ts:35`).
  - La primera operación de cada sesión pide el manifiesto a GitHub. Es la única salida a la red de Ludusavi, y un fallo se tolera (`run.ts:163-176`).
- **Detección:**
  - «Detect automatically» empareja el título con el manifiesto de Ludusavi.
  - **Los juegos inventados del banco no están en ese manifiesto**: para ellos se usa «Choose the folder myself».
  - Las carpetas elegidas a mano se guardan con tokens como `<winAppData>` (`src/main/saves/paths.ts:22-35`); las de fuera del perfil, tal cual.
- **Backup automático:**
  - a los **8 s** de cerrar la sesión (`sessionHook.ts:18`);
  - también al bloquear la pantalla, al salir de la app (como mucho **4 s** de espera, dentro de un cierre total de 10 s, `quitSequence.ts:17,19`) y al asignar una sesión de emulador.
  - Exige que el juego tenga «Cloud backup» en «On» y la detección hecha.
- **Pasos del backup, por juego** (`orchestrator.ts:469-503`):
  1. identidad;
  2. Ludusavi en local (retención de 3 completos y 5 diferenciales);
  3. si no hay ficheros, no sube nada;
  4. sube los zips nuevos;
  5. sube `mapping.yaml` (**en cada backup**);
  6. borra lo caducado;
  7. índice `save_backups`.
  - Primero el bucket y después el índice.
- **Organización del bucket:**
  - `saves/<saveKey>/<deviceId>/mapping.yaml`
  - `saves/<saveKey>/<deviceId>/backup-<fecha>*.zip`
  - `machines/<deviceId>.json`, con el nombre del PC y la carpeta de usuario.
  - `saveKey` es el id de IGDB del juego o, si no tiene, su id.
- **Restaurar** (`RestoreSaveDialog`, `src/main/ipc/saves.ts:345-565`):
  - **Dos pasos siempre:** «Show me what will happen» (preview, sin escribir) y luego «Restore for real» o «Save the copy».
  - **Tres modos:** «Where it belongs», «Another folder on this PC» (se recuerda) y «Save a copy to…».
  - **En su sitio**, antes hace una **copia completa a la nube**, aunque la subida del juego esté apagada.
  - La casilla «Leave the save folder exactly as in this version (deletes save files it doesn't have)» borra los ficheros que sobran. Nunca borra carpetas.
  - **Con el juego en marcha** según el seguimiento, se niega: «The game is running right now. Close it before restoring.» (`ipc/saves.ts:353-355`). En la ficha sale «The game is running — close it before restoring.». La comprobación mira las sesiones abiertas del seguimiento, **no los procesos** (`src/main/saves/runningGames.ts`).
- **Destino de almacenamiento** (`src/main/saves/storageConfig.ts`, `r2.ts`):
  - **R2:** «Account ID», «Bucket», «Access key ID» y «Secret access key».
  - **S3 genérico:**
    - «Endpoint URL»: solo http o https, sin ruta, query ni credenciales; se guarda el origen;
    - «Region», obligatoria y sin validar;
    - «Bucket», «Access key ID» y «Secret access key»;
    - «Addressing»: «Path style» (de serie) o «Virtual host style».
  - Si falta un campo, la función queda apagada.
  - **No hay prueba de conexión:** «Save keys» solo valida el formato, y la tarjeta dice «Configured» aunque el servidor no exista.
  - **Sin timeouts ni reintentos propios** (los del SDK de AWS).
  - Subida en partes de 16 MB, dos a la vez.
- **Cambiar de destino** con backups ya indexados lanza una **migración**:
  - pregunta «Move cloud saves to the new destination?» con «Migrate backups and switch»;
  - copia **todo** el bucket objeto a objeto, comprobando SHA-256, y no borra el origen;
  - aborta si en el destino hay una clave igual con otro contenido;
  - prueba una restauración en preview desde el destino;
  - solo entonces guarda.
- **Identidad de la máquina:** `machine-saves.json` en la carpeta de datos, con su `.bak`.
  - Contiene `machineId`, el nombre del PC, la carpeta de usuario, un `installNonce`, el MachineGuid del registro y un **suelo de poda**.
  - **Si es una copia de otra instalación**, se pausan backups y limpiezas hasta resolverlo («Another installation shares this PC's identity»).
  - **Si está dañado y no hay copia**, sale un diálogo nativo: «This PC's cloud-save identity file is damaged.».
- **Estado en la ficha:** «Not backed up yet», «Changes to back up», «Up to date» o «No save files here». Se calcula sin red.

#### Tiempos y límites

| Qué | Valor | Fichero |
| --- | --- | --- |
| Retraso del backup tras cerrar la sesión | 8 s | `src/main/saves/sessionHook.ts:18` |
| Espera de backups al salir | 4 s (cierre total 10 s) | `src/main/lifecycle/quitSequence.ts:17,19` |
| Tiempo máximo de Ludusavi | 10 min (escaneo 15 min) | `src/main/saves/run.ts:52`, `service.ts:35` |
| Salida máxima de Ludusavi | 64 MB | `run.ts:51` |
| Partes de subida | 16 MB, 2 a la vez | `src/main/saves/r2.ts:182,197-198` |
| Borrado en el bucket | lotes de 1.000 | `r2.ts:334` |
| Retención local | 3 completos y 5 diferenciales | `src/main/saves/config.ts:56-57` |
| Espera de la migración por escrituras en curso | sin tope (cada 50 ms) | `r2.ts:58` |
| MachineGuid | 5 s | `src/main/saves/machine.ts:420` |
| Avisos «Freed …» de «Clean up» | 5 s | |

#### El S3 desechable de la prueba

- **Qué se usa:** un servidor compatible con S3 con endpoint propio. Puede ser MinIO u otro, dentro de la red de la máquina o en el anfitrión.
- **Qué lo teclea el dueño:** el endpoint y las claves, en la visita (§4.9).
- **Qué se prepara aparte** (el bucket lo crea el dueño o quien monte el servidor, nunca con claves reales de otro servicio):
  - un **bucket principal** para la prueba;
  - un **segundo bucket** para la migración;
  - un **usuario de solo lectura**;
  - una **cuota pequeña**, si el servidor la admite.
- **Las claves inventadas** sirven para los casos de validación.
- **Lo que no se puede tocar:** el servidor y sus políticas los cambia quien lo administra, no la app. Si un caso necesita cambiar una política y quien ejecuta no tiene acceso, el caso queda `BLOQ por entorno`.

#### Volver a un punto de control y la identidad

DEDUCIDO de `machine.ts` e `identity.ts`. Volver a un punto de control devuelve la **misma** identidad (`machineId`, `installNonce`) con un estado **anterior**:
- un índice `save_backups` más viejo;
- una carpeta local de copias más vieja;
- un suelo de poda más viejo.

El bucket, en cambio, **no vuelve atrás**: tiene las versiones subidas después del punto de control con ese mismo `deviceId`.

Consecuencias:
1. Afterplay no lo ve como duplicado: el `installNonce` del bucket coincide.
2. El índice local no conoce las versiones nuevas del bucket. La ficha no las ofrece hasta «Read the bucket» y «Recover them».
3. **Riesgo:** el primer backup tras la vuelta reconcilia el prefijo de este PC con un `mapping.yaml` local más viejo. Podría **borrar del bucket** versiones posteriores al punto de control.
   - Es el mismo patrón que la cicatriz de la reinstalación (`machine.ts:45-50`: «el primer backup borraba del bucket todas las versiones antiguas») y que el suelo de poda vino a cubrir.
   - Lo comprueba `PAR-71`.

**Regla de operación:** tras volver a un punto de control, si el caso no prueba justo esto:
- se vacía el bucket de la prueba,
- o se usa otro prefijo o bucket,
- y se apunta en la bitácora.

#### Qué datos del dueño aparecen aquí

- **Settings › Integrations:** las claves y el endpoint del S3 desechable («Show values»).
- **El bucket:**
  - `machines/<id>.json` lleva el nombre del PC y la carpeta de usuario de la máquina (la cuenta `jugador`, no la del dueño);
  - los `mapping.yaml` llevan rutas absolutas.
- **Con datos inventados**, estas capturas pueden salir, salvo las que enseñen las claves o el endpoint.
- **Juegos reales:** si se usa uno del catálogo para la detección automática, su título no entra en git (se describe por su tipo).

### §24.2 Riesgos

1. **Una configuración S3 mala parece buena.** «Configured» sin hablar con el servidor; el fallo llega en el primer backup, con el error crudo del SDK.
2. **Restaurar escribe y borra ficheros de partida.**
   - Los errores por fichero de Ludusavi se ignoran (`service.ts:39-42,318-324`), así que un fichero bloqueado cuenta como hecho.
   - La guarda del juego en marcha solo ve lo que sigue el seguimiento.
3. **Sin tiempos máximos de red:** un endpoint colgado deja «Uploading this save…» o «Migrating…» sin fin, y la barrera de migración bloquea todos los backups.
4. **Migración:** copia el bucket entero; un endpoint mal escrito con backups ya indexados no deja corregirse.
5. **Identidad:**
   - adoptar sin reiniciar sigue subiendo al prefijo viejo;
   - volver a un punto de control puede podar versiones del bucket;
   - copiar la carpeta de datos a otra máquina.
6. **Cierre a mitad de subida:** quedan partes de multipart sin limpiar; el backup al salir solo espera 4 s.
7. **Ludusavi:** bloqueado por un antivirus, sin red para el manifiesto, o con una partida enorme que pase de 10 min.

### §24.3 Casos

Salvo que se diga otra cosa:
- persona P1;
- destino «S3 compatible» con el S3 desechable bien configurado por el dueño;
- Saltmarsh Tales y Tidewatch vinculados a su `.exe`, con la carpeta de partidas elegida a mano y «Cloud backup» en «On».

**Saltmarsh Tales** guarda en `%APPDATA%\Saltmarsh Tales\slot1.sav`; **Tidewatch**, en `saves\` junto al ejecutable. Cada salida limpia del juego falso cambia el contador de la partida (§5.1).

#### §24.3.1 Configurar el destino

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PAR-01` | 1 | M | 20 | Settings › Saves sin destino. | Una sola columna, sin «What's in the cloud»; aviso «Scanning works, but nothing can be uploaded until you add your cloud save credentials in Integrations.» | Pantalla |
| `PAR-02` | 1 | M | 30·P0 | Integrations › «Cloud saves» › «S3 compatible». Con claves inventadas, escribo el endpoint `https://s3.invalid/bucket`. «Save keys». | «Couldn't save — The S3 endpoint must be an HTTP(S) server URL without a path or query.» | Pantalla |
| `PAR-03` | 2 | M | 30·P0 | Endpoint `ftp://s3.invalid`, luego `nada`, luego `https://user:pw@s3.invalid`. | «Enter a valid S3 endpoint URL.» o el de la ruta y la query; ninguno se guarda | Pantalla |
| `PAR-04` | 2 | M | 30·P0 | Endpoint `https://S3.Invalid:9000/` con barra final, claves inventadas. | Se guarda como `https://s3.invalid:9000` | Pantalla tras reabrir |
| `PAR-05` | 2 | M | 30·P0 | Endpoint `http://s3.invalid`. | Aviso «HTTP sends backup data without transport encryption. Use HTTPS for Plexy.». SOSPECHA (S-SAVES-14): «Plexy» parece un resto de otro producto. Lo correcto es «Use HTTPS.» | Pantalla |
| `PAR-06` | 1 | M | 30·P0 | Dejo vacío «Region» con el resto puesto. | «Not set»; la sección Saves sigue sin bucket | Pantalla |
| `PAR-07` | 1 | M | 30·P0 | Endpoint inexistente (`https://nohost.invalid`), claves inventadas, todos los campos llenos. «Save keys». | SOSPECHA (S-SAVES-3): «Configured» sin error. Lo correcto es probar la conexión o avisar de que no se ha probado | Pantalla |
| `PAR-08` | 1 | M | 30·P0 | Tras `PAR-07`, en Saltmarsh Tales, «Back up now». | Error visible con el motivo de red (texto crudo, por ejemplo `getaddrinfo ENOTFOUND …`). SOSPECHA (S-SAVES-18): Ludusavi hace igual la copia local antes de fallar | Pantalla; carpeta `save-backups` |
| `PAR-09` | 1 | M | 30·P0 | Con el S3 real del dueño, «Path style». «Back up now» en Saltmarsh Tales. | «Backed up — 1 new version in the cloud»; en el bucket, `saves/<k>/<deviceId>/backup-….zip`, `mapping.yaml` y `machines/<deviceId>.json` | Pantalla; listado del bucket |
| `PAR-10` | 2 | M | 30·P0 | Cambio a «Virtual host style» con un servidor que no lo admite. «Back up now». | Error visible; nada se migra (cambiar el direccionamiento no es cambiar de destino) | Pantalla |
| `PAR-11` | 2 | M | 30·P0 | Cambio solo la «Secret access key» por una inventada. «Save keys». «Back up now». | No hay pregunta de migración; el backup falla con el error de firma del servidor (`SignatureDoesNotMatch` o parecido). El cliente viejo no se reutiliza | Pantalla |
| `PAR-12` | 2 | M | 30·P0 | Con el usuario de solo lectura. «Back up now». | Error de acceso al subir; el índice no cambia (`save_backups` sin fila nueva) | Pantalla; copia de la base |
| `PAR-13` | 2 | M | 30·P0 | Bucket que no existe en el servidor. «Back up now». | Error visible. SOSPECHA (S-SAVES-11): el 404 del bucket se toma por «manifiesto ausente» y el error final habla de otra cosa. Se apunta el texto | Pantalla |
| `PAR-14` | 2 | M | 30·P0 | Alterno «Cloudflare R2» / «S3 compatible» sin guardar. | «The current destination stays active until saved.»; los campos de cada uno no se borran al alternar | Pantalla |
| `PAR-15` | 1 | A | 30·P0 | App cerrada. Importo un `afterplay-keys.json` inventado con `S3_ADDRESSING_MODE="Path"` (mayúscula). Arranco y cierro una sesión de Saltmarsh Tales. | SOSPECHA (S-SAVES-2): el valor no se valida al importar, y luego lanza dentro del seguimiento (`sessionHook.ts:41`). Lo correcto es rechazarlo al importar; el seguimiento no debe verse afectado | Pantalla; salida de consola; sesión registrada bien |
| `PAR-16` | 2 | A | 30·P0 | Igual con `S3_ENDPOINT="https://h/x"`. | Igual que `PAR-15` | Salida de consola |

#### §24.3.2 Detección y carpetas a mano

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PAR-17` | 1 | M | 40·P1 | Saltmarsh Tales (no está en el manifiesto de Ludusavi): «Detect automatically». | «Nothing matched this title — pick the folder yourself and it'll work the same.» | Pantalla |
| `PAR-18` | 1 | M | 40·P1 | «Choose the folder myself» → `%APPDATA%\Saltmarsh Tales`. | La carpeta sale como «Added by you» (o «Set by you»); el estado pasa a «Not backed up yet» | Pantalla; `games` |
| `PAR-19` | 1 | M | 40·P1 | Tidewatch: elijo `C:\Juegos\Tidewatch\saves`. | Se guarda tal cual (fuera del perfil, sin tokens) | Pantalla |
| `PAR-20` | 2 | M | 40·P1 | «Add a single file» con `slot1.sav`. | Se añade el fichero suelto | Pantalla |
| `PAR-21` | 2 | M | 40·P1 | «Stop backing up this folder» en la única carpeta de un juego emparejado a mano. | El juego queda sin detectar («Afterplay doesn't know where this game keeps its saves yet.») | Pantalla |
| `PAR-22` | 2 | M | 40·P1 | Un juego real del catálogo cuya ruta de partida conoce Ludusavi (descrito por su tipo; se crea a mano su carpeta de partida con un fichero dentro). «Detect automatically». | Lo encuentra como «Found automatically» | Pantalla |
| `PAR-23` | 2 | M | 40·P1 | Tras `PAR-22`, deshago la detección (su acción de «Where it saves on this PC», «Resetting…»). | Vuelve a sin detectar. CICATRIZ: antes un emparejado equivocado no se podía deshacer (`ipc/saves.ts:283-293`) | Pantalla |
| `PAR-24` | 2 | M | 40·P1 | Settings › Saves › «Scan my games». | Unos segundos; «{N} matched», «{N} not in your library», «{N} backing up» | Pantalla |
| `PAR-25` | 2 | M | 40·P1 | En el resultado del escaneo, enciendo «Back up …» de un juego emparejado. | Se enciende con su nombre de Ludusavi (cicatriz `SavesScanSection.tsx:78-81`); al cerrar su sesión, sube | Pantalla; bucket |
| `PAR-26` | 2 | M | 40·P1 | Carpeta con espacios, acentos y eñes (Cañón Ñandú, con una partida inventada dentro). | Se elige, se copia y se restaura sin problemas de ruta | Pantalla; bucket |
| `PAR-27` | 3 | M | 40·P1 | Carpeta en la ruta larga del banco (más de 260 caracteres). | Se copia o da un error claro; la app sigue | Pantalla |

#### §24.3.3 Backup al cerrar la sesión

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PAR-28` | 1 | M | 40·P1 | Lanzo Saltmarsh Tales con `exitAfter=60`. Espero a que se cierre. | En la ficha: «Session closed — backing up shortly», a los 8 s (±5 s del sondeo) «Uploading this save…», y luego «Backed up just now». Una versión nueva en el bucket | Pantalla; registro del juego falso; bucket |
| `PAR-29` | 1 | A | 40·P1 | Tras `PAR-28`, copio la base. | `save_backups` con una fila nueva: `sizeBytes` igual al zip, `contentHash` lleno y `createdAt` unos 8-13 s tras el fin del juego | Copia de la base |
| `PAR-30` | 1 | M | 40·P1 | Cierro una sesión de Saltmarsh Tales con «Cloud backup» en «Off». | No sube nada; la ficha dice «Off — nothing leaves this PC» | Pantalla; bucket sin cambios |
| `PAR-31` | 2 | M | 40·P1 | Saltmarsh Tales con `crashAfter=20`. | El backup sale igual (la sesión cierra) | Bucket |
| `PAR-32` | 2 | M | 40·P1 | Tidewatch lanzado y cerrado; antes de que pasen 8 s, lo lanzo y lo cierro otra vez. | Un solo backup pendiente; no hay dos subidas en paralelo del mismo juego (`sessionHook.ts:36`) | Bucket; base |
| `PAR-33` | 2 | M | 40·P1 | Cierro Saltmarsh Tales sin cambios de partida desde el último backup (`exitAfter` con la partida igual: un juego falso que no escribe). | «Nothing changed since the last backup.» | Pantalla |
| `PAR-34` | 1 | M | 40·P1 | Borro `slot1.sav` y cierro una sesión. | «No save files found where Afterplay is looking — nothing was backed up.» (no se confunde con «Nothing changed», cicatriz `contracts.ts:121-129`) | Pantalla |
| `PAR-35` | 1 | M | 40·P1 | Con Saltmarsh Tales en marcha, bloqueo la pantalla de Windows. | La sesión se cierra y el backup sale a los 8 s | Bucket; salida de consola |
| `PAR-36` | 1 | M | 40·P1 | Con Saltmarsh Tales en marcha, «Quit» desde la bandeja. | El backup sale antes de cerrar (como mucho 4 s de espera). CICATRIZ: se perdía al cerrar (`sessionHook.ts:20-21`) | Bucket |
| `PAR-37` | 2 | M | 40·P1 + S3 lento | Como `PAR-36`, con una partida de 50 MB (`saveFile` apuntando a un fichero grande) y la subida aún en curso al pulsar «Quit». | La app se cierra en 10 s. SOSPECHA (S-SAVES-7): quedan partes de multipart sin limpiar en el servidor. Se apunta qué queda en el bucket y en la lista de subidas a medias | Bucket; procesos |
| `PAR-38` | 1 | M | 40·P1 + sin red | Sin red, cierro una sesión de Saltmarsh Tales. | «Couldn't back up — it'll retry after your next session»; el zip queda en local; con red, la sesión siguiente sube los dos | Pantalla; bucket |
| `PAR-39` | 1 | M | 40·P1 | Partida de 50 MB. Durante «Uploading this save…» corto la red. | Falla y avisa; ni el `mapping.yaml` ni el índice cambian; la sesión siguiente lo sube | Pantalla; base; bucket |
| `PAR-40` | 1 | M | 40·P1 + endpoint colgado | El endpoint S3 apuntado a una IP que no responde. Cierro una sesión. Espero 10 min. | SOSPECHA (S-SAVES-8): sin tiempo máximo, se queda en «Uploading this save…». Lo correcto es fallar en un tiempo razonable. Apunto el tiempo real | Pantalla |
| `PAR-41` | 2 | M | 40·P1 | Bucket lleno o con cuota pequeña (si el servidor la admite). Cierro una sesión con una partida que la supere. | Error visible; nada a medias en el índice | Pantalla; base |
| `PAR-42` | 2 | A | 40·P1 | Con un PowerShell que abre `slot1.sav` en exclusiva sin soltarlo, cierro una sesión. | SOSPECHA (S-SAVES-4): Ludusavi falla con ese fichero y la app lo da por bueno. Lo correcto es avisar de que no se copió | Pantalla; contenido del zip en el bucket |
| `PAR-43` | 2 | A | 40·P1 | Dejo `mapping.yaml` de la copia local de Saltmarsh Tales con YAML roto. «Back up now». | «The local backup index for "…" couldn't be read, so nothing was uploaded or deleted. …»; el bucket no cambia | Pantalla; bucket |
| `PAR-44` | 2 | A | 40·P1 | Sin red al arrancar la app (Ludusavi no puede bajar su manifiesto). «Back up now» con red de nuevo para el S3 pero GitHub bloqueado. | El backup sale igual; el fallo del manifiesto no rompe nada (`run.ts:173-175`) | Pantalla |
| `PAR-45` | 2 | A | 40·P1 | Partida de 2 GB. «Back up now». | Termina o falla con un mensaje en menos de 10 min. SOSPECHA (S-SAVES-21): pasados los 10 min sale solo `ludusavi falló: …` en español. Apunto la memoria del proceso | Pantalla; procesos |
| `PAR-46` | 2 | M | 40·P1 | Renombro `resources\ludusavi\ludusavi.exe` en la carpeta de instalación. Abro la ficha y Settings › Saves. | «The save-backup engine isn't available in this install — an antivirus may have quarantined it. …»; «Scan my games» desactivado; el seguimiento sigue | Pantalla |
| `PAR-47` | 3 | A | 40·P1 | Tras 10 backups de Saltmarsh Tales, miro la copia local y el bucket. | Como mucho 3 completos y 5 diferenciales en local, y lo mismo en el bucket | Disco; bucket |

#### §24.3.4 Restaurar

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PAR-48` | 1 | M | 40·P1 | Con tres versiones (contador 1, 2, 3), en la ficha, «Restore this version…» de la primera, «Where it belongs», «Show me what will happen». | Enseña lo que escribiría, sin tocar el disco (`slot1.sav` sigue con 3) | Pantalla; disco |
| `PAR-49` | 1 | M | 40·P1 | Tras `PAR-48`, «Restore for real». | `slot1.sav` vuelve a 1. Antes se sube una copia de seguridad del estado actual (una versión nueva en el bucket) | Disco; bucket |
| `PAR-50` | 1 | M | 40·P1 | Lanzo Saltmarsh Tales desde Play y, con él en marcha, abro «Restore this version…». | No deja: «The game is running — close it before restoring.»; también la preview y «Save a copy to…» | Pantalla |
| `PAR-51` | 1 | M | 40·P1 | Saltmarsh Tales lanzado **desde el Explorador con una ruta relativa** (patrón 22 del banco, que el seguimiento no detecta). Restaurar. | SOSPECHA (S-SAVES-6): la restauración sigue con el juego abierto. Lo correcto es impedirla, o avisar de que no se sabe | Pantalla; disco |
| `PAR-52` | 2 | M | 40·P1 | Empiezo «Restore for real» y, mientras escribe, lanzo Saltmarsh Tales. | SOSPECHA (S-SAVES-6): nada lo impide. Se apunta lo que queda en `slot1.sav` | Disco |
| `PAR-53` | 1 | M | 40·P1 | Restaurar con «Another folder on this PC» → `C:\Prueba\otra`. | Los ficheros aparecen allí; la carpeta se recuerda la vez siguiente; la original no cambia | Disco |
| `PAR-54` | 2 | M | 40·P1 | «Save a copy to…» → `C:\Prueba\copia`. | Ficheros sueltos; nada se escribe en la partida ni en el registro | Disco |
| `PAR-55` | 1 | M | 40·P1 | Creo `extra.sav` junto a `slot1.sav`. Restauro una versión vieja con la casilla «Leave the save folder exactly as in this version…» marcada. | `extra.sav` desaparece; las carpetas no se borran. La casilla vuelve a estar desmarcada al abrir el diálogo otra vez | Disco |
| `PAR-56` | 2 | M | 40·P1 | Igual que `PAR-55`, con `extra.sav` bloqueado en exclusiva. | Aviso de que no se pudieron borrar los ficheros sobrantes; el resto, restaurado | Pantalla; disco |
| `PAR-57` | 1 | M | 40·P1 | Restaurar en una carpeta con «denegar escritura» para el usuario. | SOSPECHA (S-SAVES-5): podría decir que fue bien. Lo correcto es avisar de que no se escribió | Pantalla; disco |
| `PAR-58` | 2 | M | 40·P1 | Restaurar con «Another folder on this PC» en `C:\`, en `C:\Windows\System32` y en la carpeta de datos de Afterplay. | «You can't restore into the root of a drive.», «You can't restore into Windows system folders.» y «You can't restore into Afterplay's own folder.» | Pantalla |
| `PAR-59` | 2 | M | 40·P1 | Restaurar con «Another folder on this PC» en `G:\Program Files\x` y en una ruta UNC `\\localhost\c$\Prueba`. | SOSPECHA (S-SAVES-12): no se bloquea (solo `c:/program files`). Se apunta | Pantalla |
| `PAR-60` | 1 | M | 40·P1 | Juego desemparejado (`PAR-21`) con versiones en el bucket: «Restore this version…» en su sitio. | Se niega sin tocar nada: «Afterplay doesn't know where this game's save lives any more, so it couldn't take a safety copy first — nothing was restored. …» | Pantalla; disco |
| `PAR-61` | 2 | M | 40·P1 | Borro una versión de la nube («Delete this version from the cloud») y confirmo. | Desaparece del bucket, del índice y de la copia local; no vuelve en el siguiente backup (cicatriz `service.ts:210-216`) | Pantalla; bucket |
| `PAR-62` | 2 | M | 40·P1 + sin red | Sin red: «Restore this version…» y «Show me what will happen». | Error de red; nada escrito | Pantalla; disco |
| `PAR-63` | 2 | A | 40·P1 | Tras varias restauraciones, miro la carpeta `save-restore-tmp` de la carpeta de datos. Reinicio la app. | Vacía al arrancar | Disco |

#### §24.3.5 Copias locales e inventario del bucket

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PAR-64` | 2 | M | 40·P1 | Settings › Saves › «Local copies» › «Clean up». | Sin confirmación (roce). «Freed {X}» durante 5 s; solo se borran copias ya confirmadas en la nube | Pantalla; disco |
| `PAR-65` | 1 | M | 40·P1 | Tras `PAR-64`, cierro una sesión de Saltmarsh Tales. | El bucket **no** pierde las versiones viejas. CICATRIZ: vaciar la carpeta local hacía que el siguiente backup borrara el historial de la nube (`localUsage.ts:183-196`) | Bucket |
| `PAR-66` | 2 | M | 40·P1 | «What's in the cloud» › «Read the bucket». | «{X} in the bucket · {N} files», con «By PC» y «By game» | Pantalla |
| `PAR-67` | 2 | A | 40·P1 | Con la app cerrada, borro filas de `save_backups` de una copia de la base y la vuelvo a poner (vía de §6.5). «Read the bucket» y «Recover them». | «{N} backups recovered …»; vuelven a salir en la ficha | Pantalla; base |
| `PAR-68` | 2 | M | 40·P1 | En «By PC», la papelera de otra máquina (creada en `PAR-77`). | **Borra del bucket sin confirmación** (roce G3); «{N} files deleted from the bucket.» | Pantalla; bucket |
| `PAR-69` | 2 | M | 40·P1 | Borro de la biblioteca un juego con copias y, en «By game», «Delete these copies». | Diálogo «Deletes {N} versions of … from every PC. This can't be undone.» con «Delete them»; tras confirmar, ya no están | Pantalla; bucket |

#### §24.3.6 Identidad de la máquina y puntos de control

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PAR-70` | 1 | A | 30·P0 | Primer backup tras configurar el bucket vacío. | `machines/<deviceId>.json` con el nombre del PC de la máquina; la tarjeta «Check this PC's cloud folder» ofrece «Check the cloud» y dice que es un comienzo limpio | Bucket; pantalla |
| `PAR-71` | 1 | A | 40·P1 | Punto de control con 3 versiones. Hago 3 backups más (versiones 4-6). Vuelvo al punto de control (§4.6). Cierro una sesión de Saltmarsh Tales. | DEDUCIDO y riesgo G1: el primer backup podría borrar del bucket las versiones 4-6. Lo correcto es conservarlas. Se lista el bucket antes y después | Bucket antes y después |
| `PAR-72` | 2 | M | 40·P1 | Tras `PAR-71`, en la ficha. | Las versiones 4-6, si siguen en el bucket, no salen hasta «Read the bucket» y «Recover them». Se apunta | Pantalla |
| `PAR-73` | 1 | A | 40·P1 | Copio la carpeta de datos de Afterplay de la máquina a una segunda instalación (otro usuario de Windows de la misma máquina, o una segunda máquina). Arranco las dos y cierro una sesión en cada una. | En una de las dos sale «Another installation shares this PC's identity» y no sube nada | Pantalla; bucket |
| `PAR-74` | 2 | M | 40·P1 | Tras `PAR-73`, en la copia, «This PC is a different one» › «Restart with a new identity». | La app se reinicia con otro `deviceId`; sus backups van a un prefijo nuevo | Bucket; pantalla |
| `PAR-75` | 2 | M | 40·P1 | En la original, «This PC is the original» › «Yes, this is the original». | Vuelven los backups en este PC | Bucket |
| `PAR-76` | 1 | A | 40·P1 | App cerrada. Corrompo `machine-saves.json` y su `.bak`. Arranco. | Diálogo nativo «This PC's cloud-save identity file is damaged.» con «Keep this PC's identity (recommended)», «Create a new identity» y «Quit» | Pantalla (canal C) |
| `PAR-77` | 2 | A | 40·P1 | Segunda máquina (o segundo usuario) con el mismo bucket y su propia carpeta de datos. Un backup allí. En la primera, «Check the cloud». | «Found in the cloud» con la otra máquina y «That's me»; «None of these, this is a different PC» la deja aparte | Pantalla |
| `PAR-78` | 1 | M | 40·P1 | Tras `PAR-77`, en una instalación nueva, «That's me» con la máquina vieja. Sin reiniciar, «Back up now». | SOSPECHA (S-SAVES-1): sube al prefijo viejo hasta reiniciar. Lo correcto es subir ya al adoptado | Bucket |

#### §24.3.7 Migración de almacenamiento

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `PAR-79` | 1 | M | 40·P1 | Con backups indexados, cambio el «Bucket» al segundo bucket vacío del mismo servidor. «Save keys». | «Move cloud saves to the new destination?» con origen → destino; «Migrate backups and switch» | Pantalla |
| `PAR-80` | 1 | M | 40·P1 | Tras `PAR-79`, «Migrate backups and switch». | «Checking objects in both buckets…», «Copying {n} of {N} objects», «Verifying …»; al acabar, el destino nuevo activo; los dos buckets con los mismos objetos; el origen intacto | Pantalla; los dos buckets |
| `PAR-81` | 1 | M | 40·P1 | Tras `PAR-80`, restauro una versión vieja de Saltmarsh Tales. | Viene del bucket nuevo y funciona | Disco; conexiones |
| `PAR-82` | 1 | M | 40·P1 | Antes de migrar, pongo en el destino un objeto con la misma clave que uno del origen y otro contenido. | «The two buckets contain different data at <key>; nothing was overwritten.»; sigue activo el bucket viejo | Pantalla |
| `PAR-83` | 2 | M | 40·P1 | Durante la copia, otra máquina hace un backup en el origen. | «The source bucket changed during migration. Retry after closing Afterplay on other PCs.»; el viejo sigue activo | Pantalla |
| `PAR-84` | 2 | M | 40·P1 | Durante la copia, cierro una sesión de Saltmarsh Tales. | Su backup espera o falla con «Cloud saves are being migrated; retry the backup later.» y se apunta cuál | Pantalla |
| `PAR-85` | 2 | M | 40·P1 | Durante la copia, corto la red 2 min. | SOSPECHA (S-SAVES-8): podría quedarse en «Migrating…» para siempre. Lo correcto es fallar y dejar el viejo activo | Pantalla |
| `PAR-86` | 1 | M | 40·P1 | Con backups indexados, cambio el endpoint por uno con una errata (`https://s3.invalid`). «Save keys». | La migración falla al leer el destino, y el viejo sigue | Pantalla |
| `PAR-87` | 1 | M | 40·P1 | Con el endpoint **guardado** mal (por ejemplo tras `PAR-15` o un fichero importado) y backups indexados, escribo el endpoint bueno. «Save keys». | SOSPECHA (S-SAVES-9): intenta migrar desde el malo y no deja guardar el bueno. Lo correcto es dejar corregirlo. Se apunta el rodeo (vaciar, guardar y volver a escribir) | Pantalla |
| `PAR-88` | 2 | M | 40·P1 | En el bucket de origen hay un objeto ajeno a Afterplay (un `leeme.txt` en la raíz). Migro. | SOSPECHA (S-SAVES-16): se copia también; si el destino tiene uno distinto, aborta todo. Lo correcto es copiar solo `saves/` y `machines/` | Buckets |
| `PAR-89` | 2 | M | 40·P1 | Antes de migrar, borro en el origen el zip de la versión más reciente de **otra** máquina (el índice la sigue teniendo). Migro. | SOSPECHA (S-SAVES-17): la verificación final falla después de copiarlo todo. Lo correcto es verificar con una versión que exista | Pantalla |
| `PAR-90` | 2 | M | 40·P1 | Cambio de proveedor de «S3 compatible» a «Cloudflare R2» con datos inventados de R2. «Save keys». | Pregunta de migración; al confirmar, falla al conectar y el S3 sigue activo | Pantalla |
| `PAR-91` | 3 | M | 40·P1 | Endpoint guardado `https://S3.Host:9000` y escribo `https://s3.host:9000/`. «Save keys». | SOSPECHA (S-SAVES-15): la pregunta de migración aparece aunque el main no la considere un cambio, o al revés. Lo correcto es que coincidan | Pantalla |

### §24.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| S-SAVES-1: adoptar una identidad sin reiniciar sube al prefijo viejo | `src/main/saves/identity.ts:153-165`, `src/main/db/v2/appDb.ts:37` | `PAR-78` |
| S-SAVES-2: un endpoint o direccionamiento inválido importado hace lanzar al seguimiento | `src/main/saves/storageConfig.ts:67-71`, `sessionHook.ts:41,90` | `PAR-15`, `PAR-16` |
| S-SAVES-3: sin prueba de conexión | `src/main/saves/storageConfig.ts`, `CredentialsSection.tsx:81-90` | `PAR-07` |
| S-SAVES-4: los errores por fichero de Ludusavi se ignoran | `src/main/saves/service.ts:39-42,318-324` | `PAR-42` |
| S-SAVES-5: restaurar en solo lectura no avisa | igual, `orchestrator.ts:728-730` | `PAR-57` |
| S-SAVES-6: la guarda del juego abierto solo ve el seguimiento | `src/main/saves/runningGames.ts` | `PAR-51`, `PAR-52` |
| S-SAVES-7: partes de multipart sin limpiar tras un cierre | `src/main/saves/r2.ts:182-198` | `PAR-37` |
| S-SAVES-8: sin tiempos máximos de red; la barrera de migración sin tope | `r2.ts:58,88-105` | `PAR-40`, `PAR-85` |
| S-SAVES-9: corregir un endpoint mal guardado con backups indexados | `src/main/ipc/settings.ts:177-228` | `PAR-87` |
| S-SAVES-10: `readText` se traga errores en la recuperación | `r2.ts:237-245`, `recovery.ts:201-205` | `PAR-67` repetido sin red a mitad de «Recover them» |
| S-SAVES-11: cualquier 404 es «no existe» | `r2.ts:258` | `PAR-13` |
| S-SAVES-12: destinos prohibidos incompletos | `src/main/saves/paths.ts:172-176` | `PAR-59` |
| S-SAVES-13: mensajes en español en la interfaz | `orchestrator.ts:130,686`, `r2.ts:299,351`, `run.ts:93,146` | `PAR-45`, `PAR-43` |
| S-SAVES-14: «Use HTTPS for Plexy.» | `CredentialsSection.tsx:605` | `PAR-05` |
| S-SAVES-15: el renderer y el main normalizan distinto el endpoint | `CredentialsSection.tsx:204-211`, `storageConfig.ts:35,57` | `PAR-91` |
| S-SAVES-16: la migración copia el bucket entero | `src/main/saves/migrateStorage.ts:16-34` | `PAR-88` |
| S-SAVES-17: la verificación usa la versión más nueva de cualquier PC | `src/main/saves/verifyStorageRestore.ts:22` | `PAR-89` |
| S-SAVES-18: «Back up now» sin nube ejecuta igual Ludusavi | `src/main/ipc/saves.ts`, `r2.ts:132` | `PAR-08` |
| S-SAVES-19: `mapping.yaml` se sube en cada cierre | `orchestrator.ts:239` | `PAR-33` (se mira si cambia la fecha del objeto) |
| S-SAVES-20: el zip cambia entre `stat` y la subida | `r2.ts:187-194` | BLOQ por entorno (hace falta un antivirus que toque el zip en ese instante); se anota |
| S-SAVES-21: el límite de 10 min de Ludusavi, con el mensaje en español | `run.ts:52,93` | `PAR-45` |
| S-SAVES-22: Ludusavi sale a GitHub en cada sesión | `run.ts:163-176` | `PAR-44` |
| Volver a un punto de control puede podar versiones del bucket (DEDUCIDO) | `src/main/saves/machine.ts:45-50`, `identity.ts` | `PAR-71`, `PAR-72` |
| La papelera de otra máquina borra sin confirmación | `CloudInventorySection.tsx` | `PAR-68` |
