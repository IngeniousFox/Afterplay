# Hallazgos de la segunda pasada · sin claves

Compilación `2.0.0-playtest.14` · 2026-12-02 · Resultados en `41-sin-claves.md` · Punto de control `25-app-v14-sin-claves`

Comprobado antes de numerar: ningún `SCK-H*` existía en `HALLAZGOS.md` ni en los demás ficheros de hallazgos. Ya existían `VAC-H1` (el «+» tapado de Library vacía), `VAC-H3`, `VAC-H4` y `VAC-H5` (en `40-biblioteca-vacia-hallazgos.md`), y no se repiten aquí.

## Resumen por gravedad

| Id       | Gravedad | Resumen                                                                                                                       |
| -------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `SCK-H1` | G2       | Sin claves de IGDB no se puede añadir ni planear ningún juego, y el aviso de bienvenida dice que «todo lo demás ya funciona». |
| `SCK-H2` | G4       | Salir del modo TV con F11 sin claves lleva a Settings › Integrations en vez de volver a donde se estaba.                      |
| `SCK-H3` | G4       | Sin claves, Ctrl K dice «Nothing matches» y «Your library is empty» antes de decir que la búsqueda necesita claves.           |

## SCK-H1 · Sin claves de IGDB no se puede añadir ni planear ningún juego

- Tipo y gravedad: Fallo · G2 (por diseño según plan §3.4, pero contradice lo que dice la app)
- Caso: `ALT-137`, `ALT-139`, `REC-01`; bloquea `INS-27`, `INS-36`, `INS-29` (capítulo 10) y seis casos de `sin claves`
- Compilación: 2.0.0-playtest.14 · Punto de control: `25-app-v14-sin-claves` · Persona: perfil nuevo
- Pasos:
  1. Primer arranque sin claves. Leer «Welcome! … Add them below; everything else already works.» y «The app works without any of them; add only the ones you want.»
  2. «Add game», elegir «I have it» y después «I want to play it».
  3. Añadir `C:\Juegos` en Settings › Library y volver a «Add game».
- Esperado: poder añadir a mano un juego (nombre y ejecutable) o elegir uno de los que encontró el escaneo de carpetas, como dice el paso 2 y 3 del onboarding («Search by name, **or pick one the scan already found**»).
- Ocurre: el diálogo solo enseña «Game search needs your IGDB keys…» y «Add to library» / «Add to Plan» quedan apagados, con o sin carpetas vigiladas. No hay forma de crear un solo juego. La app promete que «todo lo demás ya funciona» y que las claves son opcionales (solo IGDB y SteamGridDB, «optional» en Anthropic, Steam y RetroAchievements), pero lo principal (apuntar un juego, medir su tiempo) está detrás de IGDB.
- Evidencia: `m1-ins-addgame\01-add-game.png`, `m1-sck-alta-sin-igdb\01-plan-option.png`, `m1-sck-scan7\add.txt`
- Se repite: siempre
- Sospecha de causa: el formulario de alta se construye sobre un resultado del catálogo; sin catálogo no hay resultado que elegir (no mirado el código).
- Estado: abierto (decisión de diseño: o se permite el alta a mano sin catálogo, o los textos dejan de decir que todo lo demás funciona)

## SCK-H2 · Salir del modo TV sin claves lleva a Settings › Integrations

- Tipo y gravedad: Fallo · G4
- Caso: `ARM-38`
- Compilación: 2.0.0-playtest.14 · Punto de control: `25-app-v14-sin-claves`
- Pasos:
  1. Sin claves de IGDB, abrir Plan (`#/plan`).
  2. F11: entra en el modo TV (`#/tv`). F11 otra vez.
- Esperado: vuelve a Plan.
- Ocurre: vuelve a `#/settings/integrations` (la misma ruta del primer arranque).
- Evidencia: `m1-sck-arm38\` (`en-tv` = `#/tv`, `despues` = `#/settings/integrations`)
- Se repite: 1 de 1
- Sospecha de causa: la redirección a Integrations sin claves se repite en cada montaje de la pantalla (`RootLayout.tsx`, sospecha del plan).
- Estado: abierto

## SCK-H3 · Sin claves, Ctrl K dice «Nothing matches» antes de decir que la búsqueda necesita claves

- Tipo y gravedad: Roce · G4
- Caso: `ARM-136`
- Compilación: 2.0.0-playtest.14 · Punto de control: `25-app-v14-sin-claves`
- Pasos: Ctrl K y escribir un título de juego.
- Esperado: una sola frase que diga que sin las claves de IGDB no hay catálogo, con el enlace.
- Ocurre: la lista dice «Nothing matches “…”.» y «Your library is empty. Add a game, or try a screen such as Plan or Settings.»; solo después, otra fila, «Game search needs your IGDB keys. Add them in Settings → Integrations». «Add a game» manda a un diálogo que tampoco deja añadir (`SCK-H1`). La persona lee tres mensajes que se contradicen.
- Evidencia: `m1-sck-ctrlk\k1.txt`, `k1.png`
- Se repite: siempre
- Estado: abierto

## Casos mal especificados

- `ARM-140` y `TLK-131`: esperan que no aparezca la fila «Ask your library»; sale una línea de ayuda «Ask in plain words with an Anthropic key — Settings → Integrations» (mejor que nada). Los casos deberían decirlo.
- `BIB-54`: el botón sin claves ya se llama «Open Integrations» (con claves, «Review keys»): el caso debería decir con qué estado.
- `INT-09`: dice que el aviso sale al pulsar «Export keys»; en realidad se pide primero la carpeta con el selector nativo y el aviso sale después.
- `INT-12`: espera tres mensajes distintos; un `.txt` vacío y un JSON sin claves dan el mismo («doesn't have any Afterplay keys»); los mensajes llevan el prefijo «Error invoking remote method 'settings:importCredentials': Error:» (texto de Electron visible; el caso no lo menciona).
- `TLK-26`: ya no hay pregunta huérfana en silencio: sale «No answer to this one.».
- `PAR-01`: la columna «What's in the cloud» no sale y el aviso es el esperado; pero «Scan my games» sí funciona y enseña un título de Windows en «not in your library», conviene que el caso lo diga.
