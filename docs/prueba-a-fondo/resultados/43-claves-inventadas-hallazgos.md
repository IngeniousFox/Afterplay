# Hallazgos de la pasada de claves inventadas

Compilación `2.0.0-playtest.17` (commit `94b65ead`) · 2026-12-02 · Resultados en `43-claves-inventadas.md` · Punto de control `25-app-v14-sin-claves` con la `.17` encima

Comprobado antes de numerar: ningún `CLV-H*` existía en `HALLAZGOS.md` ni en los demás ficheros de hallazgos. Ya existía `PAR-H7` (prefijo «Error invoking remote method 'saves:…': Error:» en errores de `saves:`); `CLV-H4` es la misma causa en otro canal (`settings:`). No hay ninguna ficha previa sobre «Plexy», sobre el mensaje de IGDB con claves malas ni sobre que un destino S3 salga «Configured» sin probarse.

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                                                                                                                                                         |
| -------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CLV-H1` | G3       | Importar un fichero de claves con un endpoint o un direccionamiento de S3 inválido lo acepta y deja los dos canales de «Saves» lanzando errores, con un aviso que dice que faltan credenciales. |
| `CLV-H2` | G3       | Con claves de IGDB malas, «Add game» dice «check your connection» (el servicio contestó 400) y la app pide el token cuatro veces para dos búsquedas.                                            |
| `CLV-H3` | G4       | El aviso de HTTP en S3 acaba en «Use HTTPS for Plexy.».                                                                                                                                         |
| `CLV-H4` | G4       | Los errores al guardar claves de S3 llevan delante «Error invoking remote method 'settings:setCredentials': Error:».                                                                            |
| `CLV-H5` | G4       | Un destino S3 inexistente sale «Configured», «Ready» y «Saved», sin probar nada ni avisar de que no se ha probado.                                                                              |
| `CLV-H6` | G4       | Si un destino de R2 queda a medias en el formulario, «Save keys» rechaza **todo** (también las otras claves) con un texto que no dice cuáles se perdieron.                                      |
| `CLV-H7` | G4       | Importar un `.env` al arrancar no deja ningún aviso; solo lo deja `afterplay-keys.json`.                                                                                                        |
| `CLV-H8` | G4       | «Export keys» no lleva el modo de direccionamiento de S3 ni qué proveedor está elegido (idea, sin confirmar en otro PC).                                                                        |

## CLV-H1 · Importar un endpoint o un direccionamiento de S3 inválido lo acepta y rompe «Saves»

- Tipo y gravedad: Fallo · G3
- Caso: `PAR-15`, `PAR-16`
- Compilación: 2.0.0-playtest.17 · Punto de control: `25-app-v14-sin-claves` + `.17` · Persona: ninguna
- Pasos:
  1. Con la app cerrada, dejar en `%APPDATA%\Afterplay` un `afterplay-keys.json` con `{"afterplayKeys":1,"keys":{"S3_ADDRESSING_MODE":"Path"}}` y abrir la app. Repetir con `{"keys":{"S3_ENDPOINT":"https://h/x","S3_ADDRESSING_MODE":"path"}}`.
  2. Mirar el aviso, Settings › Integrations › Cloud saves y Settings › Saves, y la consola filtrada por `Error occurred`.
- Esperado: rechazar el valor al importar (como rechaza el formulario el mismo endpoint, `PAR-02`) o al menos no dejar el destino roto; «Saves» no debe lanzar.
- Ocurre: el aviso dice «Imported 1 API key» / «Imported 2 API keys». Luego cada pasada de «Saves» lanza: cuatro veces `Error occurred in handler for 'saves:needsIdentityCheck'` y `'saves:getStatus'` con `Error: S3 addressing must be path or virtual.` (o `The S3 endpoint must be an HTTP(S) server URL without a path or query.`). Settings › Saves dice «Scanning works, but nothing can be uploaded until you add your cloud save credentials in Integrations.» aunque las credenciales están puestas, y el campo de «Endpoint URL» enseña `https://h/x`. Integrations enseña «Path style» para el valor `Path`. No se pudo cerrar una sesión de un juego (no hay juegos sin claves de IGDB, `SCK-H1`), así que no se comprobó la parte de la sospecha `S-SAVES-2` sobre el seguimiento (`sessionHook.ts:41`).
- Evidencia: consola filtrada por prefijo `Error occurred` (clv17l, clv17m) y textos de Settings › Saves; sin clave en ninguna línea.
- Se repite: 2 de 2
- Sospecha de causa: la importación escribe lo que trae el fichero sin pasar por `storageTargetFrom` (`src/main/saves/storageConfig.ts`), que es quien lanza esos errores al construir el destino.
- Estado: abierto

## CLV-H2 · Con claves de IGDB malas «Add game» dice «check your connection» y la app repite la petición

- Tipo y gravedad: Roce · G3
- Caso: `INT-04` (y `REC-21`)
- Compilación: 2.0.0-playtest.17 · Punto de control: `25-app-v14-sin-claves` + `.17` · Persona: ninguna
- Pasos:
  1. Settings › Integrations › IGDB con un id y un secreto inventados; «Save keys».
  2. «Add game» y buscar un título (dos veces, con títulos distintos).
- Esperado: un texto que diga que las claves de IGDB no valen («Couldn't reach IGDB, check your keys»), como pide el caso, o al menos que no mande a revisar la conexión.
- Ocurre: «Couldn’t reach the catalog — check your connection and try again.» Es una petición a Twitch que contesta 400 (la consola dice `AxiosError: Request failed with status code 400`, sin clave). Por dos búsquedas la consola cuenta **cuatro** errores `Error occurred in handler for 'igdb:search'`, es decir, hasta cuatro peticiones de token con las mismas claves malas. Con `api.igdb.com` cerrado la primera vez no se pudo separar qué petición falló; la segunda, con las dos abiertas, dio el mismo texto.
- Evidencia: `m1-clv-int04\int04-adicion.png`; consola filtrada (clv17g).
- Se repite: 2 de 2
- Sospecha de causa: el mismo mensaje sirve para cualquier fallo del catálogo (`toRendererError` en `index.js:1601`); y la búsqueda de «Add game» y la de la paleta (Ctrl K) piden el token cada una, sin guardar que acaba de fallar.
- Estado: abierto

## CLV-H3 · El aviso de HTTP en S3 acaba en «Use HTTPS for Plexy.»

- Tipo y gravedad: Roce · G4
- Caso: `PAR-05`
- Compilación: 2.0.0-playtest.17 · Punto de control: `25-app-v14-sin-claves` + `.17`
- Pasos:
  1. Integrations › Cloud saves › «S3 compatible».
  2. Endpoint `http://s3.invalid` con los demás campos; «Save keys».
- Esperado: «HTTP sends backup data without transport encryption. Use HTTPS.»
- Ocurre: «HTTP sends backup data without transport encryption. Use HTTPS for Plexy.»
- Evidencia: texto leído de la pantalla (la captura se perdió al volver a `99-emparejada-v16`).
- Se repite: 1 de 1
- Sospecha de causa: la sospecha `S-SAVES-14` del plan: un resto de otro producto en el texto.
- Estado: abierto

## CLV-H4 · Los errores al guardar claves de S3 llevan el prefijo del sistema

- Tipo y gravedad: Roce · G4
- Caso: `PAR-02`, `PAR-03`; también «Save keys» con el destino de R2 a medias (`CLV-H6`)
- Compilación: 2.0.0-playtest.17
- Pasos: endpoint `https://s3.invalid/bucket`, `ftp://s3.invalid`, `nada` y `https://user:pw@s3.invalid`; «Save keys».
- Esperado: «Couldn't save — The S3 endpoint must be an HTTP(S) server URL without a path or query.»
- Ocurre: «Couldn't save — Error invoking remote method 'settings:setCredentials': Error: The S3 endpoint must be…», «… Error: Enter a valid S3 endpoint URL.» y «… Error: Complete the new storage credentials before switching.» Es el mismo defecto de `PAR-H7` y de «Import from file» (`INT-12`, ficha del capítulo 41) en otra pantalla.
- Evidencia: texto leído.
- Se repite: siempre
- Estado: abierto (mismo arreglo que `PAR-H7`: quitar el prefijo en el único sitio que lo escribe)

## CLV-H5 · Un destino S3 inexistente sale «Configured» y «Ready» sin probar

- Tipo y gravedad: Roce · G4
- Caso: `PAR-07`
- Compilación: 2.0.0-playtest.17
- Pasos: «S3 compatible» con `https://nohost.invalid` y todos los campos; «Save keys».
- Esperado: probar la conexión o avisar de que no se ha probado (`S-SAVES-3`).
- Ocurre: «Saved — applied immediately, no restart needed.», chip «Configured», y «What each key unlocks» dice «Ready» para «Cloud saves». Ningún aviso de que no se ha probado nada; el error solo llegaría al primer «Back up now» de un juego (`PAR-08`, bloqueado sin juegos).
- Evidencia: texto leído.
- Se repite: 1 de 1
- Estado: abierto (es lo que ya dice §3.4 del plan: ninguna clave se valida al guardarla; para S3 el «Ready» promete más de lo que se sabe)

## CLV-H6 · «Save keys» con un destino de R2 a medias rechaza todo el guardado

- Tipo y gravedad: Roce · G4
- Caso: encontrado preparando `AJU-86` (varias claves en varios grupos)
- Compilación: 2.0.0-playtest.17
- Pasos:
  1. En Cloud saves, escribir «Account ID» y «Bucket» de R2 (sin terminar) estando en «S3 compatible», y pasar a R2.
  2. Escribir claves en IGDB, SteamGridDB, Anthropic, Steam y RetroAchievements.
  3. «Save keys».
- Esperado: guardar lo que está completo y avisar de que el destino de R2 no se guardó, o decir qué campos faltan.
- Ocurre: «Couldn't save — Error invoking remote method 'settings:setCredentials': Error: Complete the new storage credentials before switching.» y **no se guarda nada** (ninguno de los cinco servicios; los chips siguen en «Not set»). El aviso sale debajo del botón; no dice que las demás claves se han perdido, y las cajas conservan lo tecleado. Recargar la pantalla borra los borradores.
- Evidencia: texto leído.
- Se repite: 1 de 1
- Estado: abierto

## CLV-H7 · Importar un `.env` al arrancar no avisa

- Tipo y gravedad: Roce · G4
- Caso: `INT-17`
- Compilación: 2.0.0-playtest.17
- Pasos: sin `credentials.json`, un `.env` con dos claves en la carpeta de datos; abrir la app.
- Esperado: el mismo aviso de 10 s que sale con `afterplay-keys.json` («Imported 2 API keys»).
- Ocurre: la app abre en Integrations, importa las claves (Steam y SteamID quedan), renombra el `.env` a `.env.imported.bak` y no dice nada. La consola sí (`[credentials] importadas …`).
- Evidencia: `m1-clv-int17\01-arranque.png`.
- Se repite: 1 de 1
- Estado: abierto

## CLV-H8 · «Export keys» no lleva el direccionamiento de S3 ni el proveedor elegido

- Tipo y gravedad: Idea · G4
- Caso: `INT-08`, `AJU-100`
- Compilación: 2.0.0-playtest.17
- Observado: el fichero exportado trae `TWITCH_CLIENT_ID`, `TWITCH_CLIENT_SECRET`, `STEAMGRIDDB_API_KEY`, `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET`, `S3_ACCESS_KEY_ID`, `S3_SECRET_ACCESS_KEY`, `ANTHROPIC_API_KEY`, `STEAM_API_KEY`, `STEAM_USER_ID64`, `RA_USERNAME` y `RA_API_KEY`, pero no `S3_ADDRESSING_MODE`. El proveedor elegido («Cloudflare R2» o «S3 compatible») vive en `config.json` (`saveStorageProvider`), no en las claves.
- Sospecha: al llevar las claves a otro PC con S3, el destino quedaría en R2 («Not set») y el direccionamiento en el de serie. Sin comprobar en un segundo PC.
- Estado: abierto (sin confirmar)

## Casos mal especificados

- `PAR-04`: espera que `https://S3.Invalid:9000/` «se guarda como `https://s3.invalid:9000`». Se guarda tal cual; `normalizeEndpoint` lo normaliza al construir el destino, y desde la pantalla no se ve.
- `ARM-67`: dice que el fichero de claves «pasa a `.imported.bak`». Desaparece sin dejar copia (el `.env` sí pasa a `.env.imported.bak`, `INT-17`).
- `INT-14`: la sospecha `S-CRED-3` (el fichero de solo lectura no se puede borrar y se reimporta en cada arranque) no se cumple: se borra y no se reimporta.
- `INT-04`: la sospecha `S-IGDB-2` («llega sin traducir, mensaje de axios») es lo contrario de lo que pasa: llega traducido, a una causa equivocada (`CLV-H2`).
- `TLK-132`, `ARM-153`: piden «Ask your library» con la biblioteca vacía; la paleta no ofrece la fila sin ningún juego.
- `INT-86`: pide borrar `ra-state.json`, que solo existe tras una pasada de RetroAchievements con juegos.
