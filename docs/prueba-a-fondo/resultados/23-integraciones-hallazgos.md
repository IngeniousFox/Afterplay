# Hallazgos del capítulo 23 · Catálogo, imágenes y logros

Compilación `2.0.0-playtest.10` · 2026-12-01 · Resultados en `23-integraciones.md` (pasada parcial).

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                                                              |
| -------- | -------- | ---------------------------------------------------------------------------------------------------- |
| `INT-H3` | G3       | Con la tienda de Steam inalcanzable, Upcoming dice que la tienda «is limiting requests».             |
| `INT-H1` | G4       | La tarjeta de Anthropic no dice que su clave también alimenta Talk, «Ask your library» y Player DNA. |
| `INT-H2` | G4       | Upcoming enseña las fechas como «Dec 1, 2026» y «Tuesday, Dec 1», no «1 Dec 2026».                   |
| `INT-H4` | G4       | Tras un fallo de red, el panel de logros dice a la vez «33 games synced of 40» y «39 games failed».  |
| `INT-H5` | G4       | El aviso de Upcoming sin red repite «Showing what…» dos veces.                                       |

Ya conocido y que sigue en esta compilación: `AJU-H5` (la imagen que falta en el disco no se vuelve a bajar hasta «Redownload»; reproducido en `INT-44`). No se vuelve a abrir aquí.

## INT-H3 · Un fallo de conexión con la tienda de Steam se cuenta como límite de peticiones

- Tipo y gravedad: Fallo · G3
- Caso: `INT-93` (el texto que debía salir era el de `INT-93`; salió el de `INT-92`)
- Pasos: 1. Cortar en el cortafuegos la salida hacia la tienda de Steam (la conexión se rechaza al instante), con IGDB accesible. 2. Plan › Upcoming › «Refresh».
- Esperado: «Couldn't reach the Steam store. Steam dates, tags and wishlist ranks may be out of date.»
- Ocurre: «The last refresh failed: The Steam store is limiting requests. Wishlist ranks may be out of date until the next load. Showing what was saved 2 h ago.» Es el aviso de un 429; aquí no había ninguno. La persona esperaría un rato en vez de mirar su conexión.
- Evidencia: `m2-int-93`
- Se repite: una vez
- Estado: abierto

## INT-H1 · La tarjeta de Anthropic no dice todo lo que desbloquea

- Tipo y gravedad: Roce · G4
- Caso: `INT-19`
- Pasos: Settings › Integrations, leer la tarjeta «Anthropic» y la fila de «What each key unlocks».
- Esperado: que nombren Talk, «Ask your library» y Player DNA, que son lo principal que usa esa clave.
- Ocurre: «Game trivia · optional» y «Game trivia and monthly stories». Quien no ponga la clave por no querer trivia se quedará sin Talk sin saberlo.
- Evidencia: `m2-aju2-83`
- Estado: abierto

## INT-H2 · Upcoming usa otro formato de fecha

- Tipo y gravedad: Roce · G4
- Caso: `INT-89`
- Pasos: Plan › Upcoming; mirar los encabezados de día y el panel de detalle de un juego.
- Esperado: un solo formato de fecha, «17 Apr 2024» (regla de diseño).
- Ocurre: encabezados «Tuesday, Dec 1» y «Wednesday, Dec 2» y, en el panel, «Dec 1, 2026». La cola de Plan y las fichas usan «8 Dec 2026» y «15 Oct 2019».
- Evidencia: `m2-int-100`, `m2-int-89`
- Se repite: siempre
- Estado: abierto

## INT-H4 · El panel de logros se contradice tras un fallo

- Tipo y gravedad: Roce · G4
- Caso: `INT-66`
- Pasos: 1. Cortar toda la red de `Afterplay.exe`. 2. Settings › Achievements & stories › «Sync now» y esperar a que acabe. 3. Mirar el resumen.
- Esperado: cifras que cuadren (si 39 fallan, no pueden haberse sincronizado 33 de 40).
- Ocurre: «39 games failed to sync — retry just those…», «Retry 39» y, debajo, «games synced of 40: 33», «achievements unlocked 190». Con red, «Retry 39» lo arregla en 19 s.
- Evidencia: `m2-int-66`
- Estado: abierto

## INT-H5 · El aviso de Upcoming sin red repite la frase

- Tipo y gravedad: Roce · G4
- Caso: `INT-91`
- Pasos: sin red, Plan › Upcoming › «Refresh».
- Ocurre: «The last refresh failed: Couldn't reach IGDB or the Steam store. Showing what loaded last time. Showing what was saved 2 h ago.» Dos frases que dicen lo mismo.
- Evidencia: `m2-int-91`
- Estado: abierto

## Cosas vistas de paso (sin caso propio)

- `Could not reach HowLongToBeat.` (Refresh times) y `Couldn't reach IGDB or HowLongToBeat — data kept as it was.` (Refresh everything) usan dos grafías en pantallas hermanas (`INT-53`). G4.
- En Add game, el respaldo de la tienda de Steam enseña «Steam · {número}» junto a cada nombre: es el número de la tienda, no dice nada a la persona (`INT-26`). G4.

## Casos mal especificados

- `INT-32` espera que el respaldo de la tienda de Steam salga cuando IGDB falla; en la app sale cuando IGDB **no encuentra** el título, y cuando IGDB falla sale el error de catálogo de `INT-30`.
- `INT-33` espera un texto en español; ya no lo hay: el aviso está en inglés.
- `INT-53` espera el error crudo de la tienda; sale un texto claro.
- `INT-63` espera que cada arranque vuelva a encolar todos los juegos con appid; el registro dice que solo se encolan los que no tienen catálogo.
- `INT-100` espera el aviso inmediato al pulsar «Add to Plan» en Upcoming; antes pasa por el diálogo «Add game» relleno.
- `INT-28`, `INT-31` y `INT-40` suponen que se puede cortar un servicio o dejar una petición colgada; con un cortafuegos por dirección Windows rechaza al instante y las direcciones de HowLongToBeat cambian (hace falta cortar por nombre, por ejemplo con el archivo `hosts` o un proxy).
- Los 21 casos de claves (`INT-01` a `22`) asumen una máquina sin claves o con claves de prueba; con las claves reales del dueño puestas no se pueden ejecutar.
