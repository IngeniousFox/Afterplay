# Comprobación de la `2.0.0-playtest.21` · cierre de la campaña

Fecha: 2026-12-02 · Compilación: `2.0.0-playtest.21` (instalador 159 MB, SHA-256 `1A17E9D8…F317`, igual dentro y fuera) · Máquina: `afterplay-playtest` (`AP-PLAYTEST`) · Evidencia: `D:\AfterplayPlaytest\salida\2026-12-02\m1-v21-*` (más `linea-ins1.txt`, `linea-ins3*.txt` y `linea-ins6.txt`, los muestreos del instalador)

Estado: **hecho**. Los nueve defectos `V19-1` a `V19-9` están arreglados; salieron seis roces nuevos (`V21-1` a `V21-6`, ninguno por encima de G3).

## Método y límites

- Teclas de verdad: todo lo del modo TV (Ctrl K, X, Intro, Esc, Tab, M, F11 y las letras de las frases) lo mandé por el **teclado de Hyper-V** (`TypeKey`, `PressKey`/`ReleaseKey`, `TypeText`), no por el conductor. Las frases iban **palabra a palabra con 200 ms entre palabras** (ritmo de una persona que teclea despacio), con una pausa de 2 s o más antes de cada Intro «deliberado». Dos cosas que Hyper-V no da: la **autorepetición** de una tecla mantenida (la emulé con `keybd_event` repetido desde dentro de la máquina, 51 pulsaciones en 3 s, que es lo que genera un teclado real) y el **ratón** (clics y doble clic en el icono del escritorio: `mouse_event` desde dentro, que sí son eventos reales de Windows).
- El conductor (CDP) lo usé **solo para leer** (texto, capturas) y para manejar Settings en los casos de claves (clics sintéticos de Playwright). Los juegos falsos y la cuenta de procesos, sesiones y `state_events` salen de la copia de solo lectura de la base (`q3.mjs`, la herramienta de consulta del banco) y del `Get-Process` de dentro.
- Los juegos de TV los hice sobre **un juego del banco creado por mí** («V21 Banco», `C:\Juegos\V21Banco\V21Banco.exe`, el juego falso sin `exitAfter`), y al final lo **borré** (con su nombre tecleado en el diálogo): vuelta a 36 juegos, 59 `state_events`, 300 sesiones y «Finished in 2026 · 7 games, 8 hours», lo mismo que antes de empezar.
- Ninguna clave real se tecleó, copió ni enseñó: de las reales solo miré **estados** (texto de la página con los grupos cerrados, sin capturas con valores). En la línea sin claves todas las claves son las **inventadas** de la campaña. Consola del proceso principal: solo líneas filtradas por prefijo (`[askLibrary]`, `[steam]`, `[sgdb]`…) y solo conté o miré las que pasan el filtro. Los `*.log` no se abrieron.
- «Una petición por caso» solo pude **vigilarla desde fuera** donde hay un servidor mío (el S3 falso) o una línea de consola; en el resto, una pulsación = una petición por diseño (se destapaba el `hosts` de esa dirección solo para esa pulsación y se volvía a tapar).

## Estado encontrado tras el reinicio del anfitrión

- `afterplay-playtest` en marcha (32 min de uptime), ayudante contestando (`AP-PLAYTEST`, `jugador`), la app **cerrada**, la **`2.0.0-playtest.20`** instalada, sin «Start with Windows», `hosts` sin líneas, `C:\Playtest` con instaladores viejos.
- **Reloj**: sesgo de −0,07 s con el anfitrión (ya sincronizado); no hizo falta alternar la integración antes de abrir la app.
- **Biblioteca**: la `.20` abrió **sin ningún diálogo de arranque**; Home normal (24 juegos en marcha, «Finished in 2026 · 7 games»).
- **Hub de pruebas**: el proxy `127.0.0.1:8787` seguía apuntando a `172.23.60.145`. Con la tarea elevada lo cambié a `172.19.60.40:8787` y comprobé desde dentro (`curl …/sync/v1/status` → 401).
- **Reintento de sync** (`SYN`): para que fuera una prueba de verdad, volví a apuntar el proxy a un puerto muerto (`127.0.0.1:1`), arranqué la app y Settings › Sync dijo «Offline · Paired with 127.0.0.1:8787 · last sync 1 h ago · Can't reach the hub. Afterplay will keep trying. Next try in under a minute.». Devolví el proxy a `172.19.60.40:8787` a las **18:08:58 Z** y, **sin tocar la app**, a los **10 s** aún decía «Offline» y a los **16 s** «Up to date». Entre 10 y 16 s, muy por debajo del techo de 5 min. **Arreglado.** (`m1-v21-sync0`, `m1-v21-sync1`.)
- App cerrada con `Afterplay.exe --afterplay-quit` (la misma salida ordenada que «Quit» de la bandeja; no hice clic en la bandeja) y creado el punto **`105-emparejada-v20`** (19:09:28 hora del anfitrión).

## Resumen de veredictos

| Id      | Veredicto     | En una línea                                                                                                                                                                                                     |
| ------- | ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `V19-1` | **arreglado** | Con «Start with Windows» y la base ausente, 5 de 5 veces la ventana principal acabó a la vista tras «Use the backup…»; el arranque de Windows sigue en la bandeja y el doble clic la saca.                       |
| `V19-2` | **arreglado** | El hueco sin nada de Afterplay a la vista pasó de 7–23 s a **0,8–0,9 s**; el progreso se queda hasta que la app está al frente; una sola ventana al terminar.                                                    |
| `V19-3` | **arreglado** | Arrancar la app a mano a +0,5 s o +1,0 s: se cierra a los 2,2 s o 1,3 s y la instalación sigue sin esperas; con `/S` la app no se abre.                                                                          |
| `V19-4` | **arreglado** | Iniciales en el lomo de la ficha, en la banda del mes del Journey y en «Recently played» de Ctrl K. (No vi el panelito aparte «Tonight»: ver el apartado.)                                                       |
| `V19-5` | **arreglado** | Los dos avisos de Steam («couldn’t reach Steam», «has no page for…») salen. No miré la línea de consola `[sgdb]` (los registros se pierden con la vuelta al punto de control).                                   |
| `V19-6` | **arreglado** | Una frase de 13 palabras tecleada en TV: 0 arranques y 0 cambios en todos los sitios; Intro mantenida 3 s o tres veces seguidas: 1 proceso, 1 sesión. Queda un roce (`V21-4`).                                   |
| `V19-7` | **arreglado** | El sitio que usa la clave dice «<Servicio> didn't accept your key» + puerta a Integrations en SteamGridDB, Steam, RetroAchievements y (con otra frase) Anthropic. Queda `V21-1` (el «Check now» de SteamGridDB). |
| `V19-8` | **arreglado** | Ninguna clave sale «Ready» sin haberse usado; «Check now» en cinco servicios y no en Anthropic; «Key not accepted» con claves inventadas; guardar una clave nueva lo borra.                                      |
| `V19-9` | **arreglado** | Con el usuario de solo lectura: «Your cloud storage accepted the saved key, but that user isn't allowed to do this in the bucket…».                                                                              |

## 1 · Instalar la `.21` encima de la `.20` (`V19-2`, `V19-3`)

La `.20` abierta (4 procesos, Home a la vista) y el instalador lanzado **como lo lanza una persona** (`explorer.exe <instalador>`). Los tiempos cuentan desde que existe el proceso del instalador (`explorer` tarda de 5 a 22 s en abrirlo). Muestreo cada ~0,25 s (`m19-samp.ps1`, ya conocido) con procesos, primer plano y ventanas visibles.

| Pasada                           | La app desaparece | Primer progreso visible | Hueco sin nada de Afterplay | App nueva (procesos) | App al frente | El progreso se va                                 | Ventanas al final                                  |
| -------------------------------- | ----------------- | ----------------------- | --------------------------- | -------------------- | ------------- | ------------------------------------------------- | -------------------------------------------------- |
| `.20`→`.21`, la primera (`ins1`) | +1,8 s            | +2,3 s                  | **0,8 s**                   | +18,3 s              | +18,6 s       | +19,7 s (la app ya está al frente desde hace 1 s) | una: «Afterplay» (1928×1040), un botón en la barra |
| `.20`→`.21`, la segunda (`ins6`) | +2,0 s            | +2,5 s                  | **0,9 s**                   | +16,4 s              | +17,1 s       | +18,1 s                                           | una: «Afterplay»                                   |

(Las dos tablas de tiempos están en `linea-ins1.txt` y `linea-ins6.txt`; en la primera el instalador existe a +5,98 s y en la segunda a +22,61 s por lo que tarda `explorer`; arriba todo va **desde el instalador**.)

- El progreso («Instalación de Afterplay») **ya no desaparece antes que la app**: se queda hasta que la ventana de Afterplay está encima (1 s de solape) y no hay ningún momento en que no se vea nada durante más de 1 s. Antes eran **7–23 s**. Sin ninguna pregunta; la app se abre **una sola vez** y con el **primer plano** (`fg` = Afterplay desde que sale).
- **Una sola ventana**: tras las tres pasadas interactivas y la final, `EnumWindows` sobre los procesos de Afterplay da **una** ventana con título («Afterplay», visible) y las demás sin título y ocultas (una de 1440×753 oculta). No apareció ninguna «Afterplay · Tonight», ni visible ni con título. La barra de tareas tiene un solo botón (`m1-v21-ins1-final.png`). **Arreglado (`V19-2`).**
- **`V19-3`**, instalador interactivo con la app cerrada y Afterplay lanzado a mano:
  - a **+1,0 s**: la app arranca (1 proceso, luego 6) y el instalador la **cierra a los 1,3 s** (a +2,41 s); sigue la instalación (progreso desde +2,89 s); la app vuelve **una vez** sola al final (+17,8 s). Sin esperas de 21 s ni nada tapando el progreso. (`linea-ins3.txt`)
  - a **+0,5 s**: igual; la app se cierra a los 2,2 s y el instalador abre la suya al final. (`linea-ins3-0.5.txt`)
  - a **+3,0 s**: ya no existe el `.exe` (el instalador lo borra pronto) y Windows contesta «no se puede encontrar el archivo» tras 6,7 s; no arranca nada y la instalación sigue y termina bien. Es lo esperado: no es un defecto de Afterplay. (`linea-ins3-3.0.txt`)
  - **Veredicto `V19-3`: arreglado** (3 pasadas).
- **`/S` con la app abierta** (`.21` sobre `.21`): la app se cierra, el instalador sale con código 0 a los 9,1 s y **no se abre nada** (0 procesos a los 20 s).

## 2 · Modo TV con teclas de verdad (`V19-6`)

Juego: «V21 Banco» (alta a mano, juego falso sin `exitAfter`). Antes de empezar: 0 eventos del juego, 0 sesiones, 0 procesos; 59 `state_events` en total, 300 sesiones. Foco de teclado en la ventana de Afterplay (clic previo con el ratón) y TV con F11. TV Library, ficha y Home son los de `#/tv/…`.

| Paso                                                                                                                                 | Antes → después                                                                            | Visto                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Con «Play» enfocado: Ctrl K, la frase («I want to relax with a calm exquisite game maybe after dinner tonight»), pausa de 2 s, Intro | procesos 0 → 0, sesiones 0 → 0, eventos 59 → 59                                            | El texto fue a **TV Library**: chip de búsqueda con la frase entera, «0 games · Nothing here · No titles match that search». El Intro posterior no hizo nada. `m1-v21-tv-t1-*`                              |
| Con «Play» enfocado, **sin** Ctrl K, la misma frase                                                                                  | 0 → 0 procesos, 0 → 0 sesiones, 59 → 59 eventos                                            | Nada: Play siguió enfocado, sin cambios en la página. `m1-v21-tv-t2-*`                                                                                                                                      |
| Selector de estado (X), «Beaten» enfocado, la frase                                                                                  | eventos 59 → 59                                                                            | El selector siguió abierto en «Beaten», sin cambios. `m1-v21-tv-t3-*`                                                                                                                                       |
| Tras 2 s, **un** Intro                                                                                                               | eventos del juego 0 → 1 (`completed`), totales 59 → 60                                     | **Un** cambio, **un** aviso: «V21 Banco is marked as Beaten.» con «Undo» y confeti.                                                                                                                         |
| X, Intro sobre «Beaten» (marcada «Current»)                                                                                          | eventos 1 → 1, totales 60 → 60                                                             | **No se escribe nada** (ni aviso): el selector se cierra.                                                                                                                                                   |
| Mantener Intro 3 s en «Play» con la tecla de Hyper-V (pulsada 3 s)                                                                   | procesos 0 → 1, sesiones 0 → 1, eventos +1 (`started`, nueva jugada de un juego terminado) | **Un** arranque.                                                                                                                                                                                            |
| Mantener Intro 3 s con autorepetición real (51 pulsaciones)                                                                          | procesos 0 → 1, sesiones 1 → 2, eventos sin cambio                                         | **Un** arranque y una sesión.                                                                                                                                                                               |
| Tres Intro a 1 s en «Play»                                                                                                           | procesos 0 → 1, sesiones 2 → 3 (`startedBy = play`)                                        | Un proceso, una sesión. Ojo: el juego falso se pone delante tras el primero, así que el 2.º y el 3.º Intro fueron a **su** ventana (un juego de verdad hace lo mismo). Por eso repetí dos variantes abajo.  |
| Tres Intro a 0,4 s (el juego aún no se ha puesto delante)                                                                            | procesos 0 → 1, sesiones 3 → 4, eventos sin cambio                                         | Un proceso, una sesión, ningún cambio de estado.                                                                                                                                                            |
| Intro, **clic para devolver el foco a la app** a +0,8 s, Intro, Intro                                                                | procesos 0 → 1, sesiones 4 → 5, eventos 2 → 3 (`completed`)                                | Un proceso y una sesión (el 2.º Play no relanza), **pero** el foco ya estaba en «Set status»: el 2.º Intro abre el selector y el 3.º marca «Beaten» con el juego en marcha. Ver `V21-4`. `m1-v21-tv-t5c-*`  |
| Diálogo «Session ended» (Beaten / Dropped / Continue): la frase                                                                      | eventos sin cambio                                                                         | Nada; Intro lo cierra con «Continue».                                                                                                                                                                       |
| La frase en **TV Home** (hero con «Play» enfocado), **TV Library** y el **menú de Inicio** (Tab)                                     | sesiones totales 305 → 305, eventos 62 → 62, procesos 0 → 0                                | En Home: nada. En Library: el texto va a la búsqueda y no cambia ningún dato. En el menú: se queda abierto sobre «Home», sin ejecutar «Exit Big Picture» ni «Quit Afterplay» (la app sigue con 5 procesos). |

- **La leyenda**: en TV **no hay ningún campo de texto** (`input`/`textarea`/`contenteditable` = 0 en TV Library con búsqueda activa); la búsqueda y Ctrl K son texto virtual sobre el cuerpo. La leyenda de abajo **no cambia** con el texto tecleado: en la ficha «Enter Select · Esc Back · Q·E Section · X Set status · M Start menu»; en Library y Home, «Enter Select · Esc Back» y «Tab»/«M» para el menú de Inicio. Ninguna indica «escribiendo». Como dato: en Library la «M» o la «F» teclean en la búsqueda (no abren el menú: ahí el menú es **Tab**, y la leyenda de Library lo dice).
- **La ráfaga de texto** (1,5 s): un Intro a 1 s de la última letra se tragó (lo noté sin querer: la tarjeta no se abrió y la siguiente frase se sumó a la búsqueda); con 2,2 s sí actúa. Lo esperado.
- **Escritorio**: «Mark as Beaten» dos veces seguidas desde la página del juego (popover «Mark as Beaten» → «Save status»): Beaten→Beaten **no escribe**; Playing→Beaten escribe **un** `completed`; Beaten→Beaten otra vez, **ningún** evento nuevo. «Finished in 2026» de Home: **9 → 10 → 10** (la 2.ª vez no sube). Los 9 y 10 incluyen cada terminación de «V21 Banco» (3 jugadas) y dejan Home en «10 games»: ver `V21-5`. Con el juego borrado, vuelve a «7 games, 8 hours».
- **Veredicto `V19-6`: arreglado.** Evidencia: `m1-v21-tv-*`, `m1-v21-d*`.

## 3 · `V19-1`: la ventana tras «Use the backup…»

«Start with Windows» **encendido** (`HKCU\…\Run\com.afterplay.app = "…\Afterplay.exe" --hidden`), la base apartada (`Afterplay2.db` + sus dos auxiliares) con 3 copias automáticas en `backups`, y el **doble clic real con el ratón** en el icono del escritorio (`mouse_event`). El diálogo salió siempre **con el foco** (primer plano = su propio diálogo): «Afterplay couldn’t find your library. The library file …\Afterplay2.db is missing, but Afterplay has been used on this PC before. Nothing has been changed yet. Your newest automatic backup is from December 2, 2026 at 09:33. … Whatever you choose, anything left of the old file is kept next to it with today’s date, so nothing is deleted.» con «Use the backup from December 2, 2026 at 09:33» (por defecto) / «Start with an empty library» / «Quit».

| Pasada | Tecla | A los 12 s                                                                    |
| ------ | ----- | ----------------------------------------------------------------------------- |
| 1      | Intro | ventana «Afterplay» visible, 1928×1040, al frente (`m1-v21-v191-1-final.png`) |
| 2      | Intro | igual                                                                         |
| 3      | Intro | igual                                                                         |
| 4      | Intro | igual                                                                         |
| 5      | Intro | igual (`m1-v21-v191-5-final.png`: Home con su biblioteca)                     |

**5 de 5**, sin que quedara ninguna en la bandeja (antes 2 de 5). **Arranque de Windows de verdad**: `shutdown /r` con «Start with Windows» encendido y nada preparado: tras 45 s el ayudante volvió, la app arrancó sola a las 19:45:44 con **4 procesos y la ventana oculta** (`vis=False`: en la bandeja, como se pretende), y el **doble clic** en el acceso directo la sacó (visible, al frente, 4 procesos, ninguno nuevo). Reloj tras el reinicio: −0,16 s. **Veredicto `V19-1`: arreglado.** (`m1-v21-v191-*`, `m1-v21-login-*`.)

Nota de método: tras cada pasada la base quedó restaurada de la copia (1 904 640 B), y el sync la puso al día desde el hub (Home volvió a «Finished in 2026 · 10 games»): los datos de la prueba vuelven del hub aunque se restaure un fichero más viejo.

## 4 · `V19-4` y `V19-5` en la línea emparejada

**`V19-4`** (juegos a mano «V21 Banco», «Quimera Escaneo» en la emparejada; «Saltmarsh Tales», «Driftwood», «Mothlight», «Lantern Hollow» en la línea sin claves):

| Sitio                                 | Visto                                                                                                                                                                                                                                 |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lomo junto al título de la ficha      | **«VB»** (emparejada) y **«LH»** (sin claves) sobre el lomo; ya no es un rectángulo vacío (`m1-v21-alta*`, `m1-v21-nk-sgdb0\ficha.png`).                                                                                              |
| Banda del mes en el Journey           | **«ST», «D», «M», «LH»** en las cuatro cajas de diciembre (línea sin claves, donde todos los juegos son a mano) (`m1-v21-nkj0\journey.png`). En la emparejada el juego líder de diciembre tiene portada, así que ahí no se puede ver. |
| Ctrl K › «Recently played»            | **«VB»** (emparejada), **«D», «LH», «M», «ST»** (sin claves) (`m1-v21-ck0\ck.png`, `m1-v21-nkj1\ctrlk.png`).                                                                                                                          |
| Home › «In your hands» / TV / Library | **«D»** en la caja grande, «VB» y «QE» en TV y en Library.                                                                                                                                                                            |

No abrí el panelito pequeño aparte «Tonight» (el de la ventana secundaria): ese sitio de `V19-4` queda **sin comprobar**. **Veredicto: arreglado** en los tres sitios nombrados en el brief.

**`V19-5`** (emparejada, `V21 Banco`, «Edit Steam App ID»; el `hosts` se destapó solo para cada caso y se verificó limpio al final):

- Con **`store.steampowered.com` y `api.steampowered.com` no resolviendo** (`0.0.0.0`) y la app recién arrancada: guardar el id 620 → aviso «**Steam App ID saved, but Afterplay couldn’t reach Steam to look it up. It will try again on the next refresh.**» (`m1-v21-aid4\r1.png`).
- Con solo la tienda tapada, **el aviso fue «Steam App ID saved»** (la búsqueda del id tira de otra dirección de Steam y lo encuentra; se cargaron etiquetas y reseñas): no es un defecto, pero hay que tapar las dos direcciones para ver el aviso de red (la primera vez no lo hice y lo anoté).
- Con la red a su aire y un id sin ficha (99999999): «**Steam App ID saved, but the Steam store has no page for 99999999. Check the number.**» (`m1-v21-aid5`).
- **Veredicto `V19-5`: arreglado.** El id se guardó siempre.

## 5 · Claves: `V19-7`, `V19-8`, `V19-9`

### 5.1 · Línea sin claves (`103-v19b-sin-claves-terminada` + `.21`, claves inventadas, `hosts` tapado)

Reloj: −9571 s al volver; tras apagar y encender la integración quedó a 0,04 s a los 31 s; la app no se abrió hasta entonces. Instalada la `.21` con `/S` (la base se quedó como estaba). La app abrió limpia, sin diálogo.

- **«Saved, not checked yet» (nunca «Ready»)**: nada más arrancar, «What each key unlocks» da **«Saved, not checked yet» en los seis** (IGDB, SteamGridDB, Cloud saves, Anthropic, Steam, RetroAchievements) y las tarjetas dicen «Configured» (ya no «Ready»). Cada grupo abierto dice «Saved, not checked yet: saving keeps the key, it doesn’t try it.» o, en Anthropic, «…it is tried the first time Talk or another feature uses it.» (`m1-v21-nk-integ0`, `m1-v21-nk-integ1`).
- **«Check now»** aparece en IGDB, SteamGridDB, Steam, RetroAchievements y Cloud saves y **no en Anthropic** (`m1-v21-nk-integ1`).
- **«Check now» con las claves inventadas** (una pulsación, la dirección real destapada solo entonces):

| Servicio          | Dirección destapada     | Resultado                                                                                                                                                                                                |
| ----------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| IGDB              | `id.twitch.tv`          | «**Key not accepted**» · «IGDB didn't accept this key. Check it on IGDB's site, then save it again.» + «Check again» (`m1-v21-nk-chk-igdb`)                                                              |
| SteamGridDB       | `www.steamgriddb.com`   | «**Working — SteamGridDB accepted this key.**» con una clave inventada: **falso** (ver `V21-1`) (`m1-v21-nk-chk-SteamGridDB`)                                                                            |
| Steam             | `api.steampowered.com`  | «**Key not accepted**» · «Steam didn't accept this key…» (`m1-v21-nk-chk-Steam`)                                                                                                                         |
| RetroAchievements | `retroachievements.org` | «**Key not accepted**» · «RetroAchievements didn't accept this key. Check it on RetroAchievements's site…» (`m1-v21-nk-chk-RetroAchievements`)                                                           |
| Cloud saves       | el S3 falso local       | modo `sig`: «**Not reachable** — The server turned down the access key. Check the access key ID and the secret access key.» (ver `V21-6`); modo `ok`: «Reachable — the bucket answered with these keys.» |

- **Los sitios que usan la clave** (sin volver a pedir nada al servicio donde ya estaba apuntado el rechazo):
  - **Steam y RetroAchievements**, Settings › Achievements: «Steam didn't accept your key. Check it in Settings → Integrations.» y «RetroAchievements didn't accept your key. Check it in Settings → Integrations.», cada uno con **«Open Integrations»** (que lleva a `#/settings/integrations`). «Sync now» con `api.steampowered.com` tapado mantiene las dos frases (la consola: `[steam] fallo sincronizando logros… KeyRejectedError[steam]`, sin pedir la clave otra vez; la línea de después es una petición sin clave a porcentajes globales, fallida por el `hosts`).
  - **SteamGridDB**, «Change cover / hero» › «Change cover» (una petición real tras destapar la dirección ~11 s): «**SteamGridDB didn't accept your key. Check it in Settings → Integrations.**» + «Open Integrations» (`m1-v21-nk-sgdb2\img.png`). Y Integrations pasa a «Key not accepted» (el «Check now» de antes decía «Working»).
  - **Anthropic**, Ctrl K › «Ask your library» con una frase (una petición real, `api.anthropic.com` destapado una vez; la consola cuenta **una** línea `[askLibrary] request failed (401 … invalid x-api-key)`): «**Anthropic rejected the API key.** / Check the key in Settings → Integrations. / **Open Integrations**» (`m1-v21-nk-ask1`). Tras eso, Integrations pone Anthropic en «Key not accepted». Frase distinta a la de los demás y reenvío en cada pregunta nueva: `V21-2`.
- **Guardar una clave nueva** (una clave de Steam inventada distinta + «Save keys»): «Saved — applied immediately, no restart needed.» y los rechazos vuelven a «Saved, not checked yet»; **pero se borraron los de todos los servicios, no solo el de Steam** (IGDB, SteamGridDB, Anthropic y RetroAchievements también): `V21-3`.
- **`V19-9`** (S3 falso en modo `ro`, ficha de «Saltmarsh Tales» › Saves › «Back up now»): «**Your cloud storage accepted the saved key, but that user isn't allowed to do this in the bucket. Give it read and write access there, or use a key that has it.**» (con modo `sig`, la de siempre: «…turned down the saved credentials. Check them in Settings → Integrations.»). El «Check now» de Cloud saves en modo `ro` dice «Reachable» (lee, no escribe: no puede ver el permiso de escritura). (`m1-v21-nk-ro5`, `m1-v21-nk-ro6`.)
- **Veredictos**: `V19-7` arreglado (los cuatro sitios nombrados), `V19-8` arreglado, `V19-9` arreglado; roces nuevos `V21-1`, `V21-2`, `V21-3`, `V21-6`.

### 5.2 · Línea emparejada con las claves reales (solo estados)

- Tras arrancar la app (la de después del `.21` encima), Integrations dijo «Saved, not checked yet» en **IGDB, SteamGridDB, Cloud saves y Anthropic**; **Steam y RetroAchievements ya decían «Working»** porque la pasada de logros del arranque ya las había usado de verdad. Es coherente (se «prueban» al usarlas), pero no es el «Saved, not checked yet» de los seis que pedía el brief.
- «Check now» **una vez** en IGDB, SteamGridDB, Steam y RetroAchievements: «Working — IGDB accepted this key.», «Working — SteamGridDB accepted this key.», «Working — Steam accepted this key.», «Working — RetroAchievements accepted this key.» (los cuatro «Working» en «What each key unlocks»). **Anthropic se quedó en «Saved, not checked yet»** y no se le mandó nada. (`m1-v21-pk0`, `m1-v21-pk-*`.)

## 6 · Regresiones rápidas

- **F11 desde Plan**: `#/plan` → F11 → `#/tv` → F11 → **`#/plan`** (`m1-v21-r*`). Bien.
- **Play normal desde el escritorio** (ficha de «V21 Banco», clic real en «Play», 40 s, cierre limpio con `CloseMainWindow`): el registro del juego falso dice `start` 18:56:36,698 Z y `stop` 18:57:17,526 Z (40,8 s); la sesión (`startedBy = play`, `closedBy = owner`) va de 18:56:36,347 Z a 18:57:18,027 Z, `durationSec = 42`: inicio −0,35 s (lo pone el botón), fin **+0,5 s**, duración **+1,2 s**. Dentro de la tolerancia. Sigue funcionando.
- **Settings › Sync al final**: «Up to date · Paired with 127.0.0.1:8787 · last sync just now».

## Encontrado al comprobar

### V21-1 · «Check now» de SteamGridDB dice «Working» con una clave que no vale

- Tipo y gravedad: Fallo · G3
- Pasos: línea sin claves (`.21`), clave de SteamGridDB inventada, `www.steamgriddb.com` destapada, Settings › Integrations › SteamGridDB › «Check now».
- Esperado: «Key not accepted» (como IGDB, Steam y RetroAchievements).
- Ocurre: «Working — SteamGridDB accepted this key.» y «Working» en la lista. Después, en «Change cover / hero» › «Change cover», la clave **sí** se rechaza («SteamGridDB didn't accept your key…») y Integrations pasa a «Key not accepted». La comprobación da una garantía falsa: quien la pulsa sale convencido de que la clave vale.
- Evidencia: `m1-v21-nk-chk-SteamGridDB`, `m1-v21-nk-sgdb2`, `m1-v21-nk-sgdb3`.
- Se repite: 1 de 1
- Sospecha de causa (leyendo `src/main/sgdb/api.ts`): `checkSgdbKey` hace `searchGame('portal')` y `sgdbRequest` da por buena **cualquier respuesta que no sea 401/403**; la ruta de búsqueda no rechaza las claves malas (no vi el código de estado, solo el resultado), y las rutas de imágenes sí.
- Estado: abierto

### V21-2 · Una clave de Anthropic ya rechazada sigue mandándose en cada pregunta, y su frase no es la de los demás

- Tipo y gravedad: Roce · G4
- Pasos: Ctrl K › frase › Intro con `api.anthropic.com` destapada (rechazada); Integrations ya dice «Key not accepted»; con la dirección tapada, abrir Ctrl K y preguntar otra vez.
- Esperado: sin petición y con la misma frase que los demás servicios («Anthropic didn't accept your key. Check it in Settings → Integrations.»), como hacen Steam y SteamGridDB (con el rechazo apuntado, ni se pregunta).
- Ocurre: la primera dice «Anthropic rejected the API key. / Check the key in Settings → Integrations.» (otra frase) y la segunda **vuelve a intentar la petición** (`[askLibrary] request failed (no status: Connection error.)`) y dice «Couldn’t reach Anthropic.», sin mencionar que la clave estaba rechazada.
- Evidencia: `m1-v21-nk-ask1`, `m1-v21-nk-ask2`.
- Se repite: 1 de 1
- Estado: abierto

### V21-3 · Guardar una clave nueva borra el rechazo de todos los servicios

- Tipo y gravedad: Roce · G4
- Pasos: con IGDB, SteamGridDB, Steam, RetroAchievements y Anthropic en «Key not accepted», cambiar solo la clave de Steam y «Save keys».
- Esperado: «Saved, not checked yet» solo para Steam; los demás siguen rechazados hasta que se cambien.
- Ocurre: **los cinco** vuelven a «Saved, not checked yet». El siguiente uso de cada uno pide otra vez al servicio (una petición más por servicio) en vez de decir lo que ya se sabía.
- Evidencia: `m1-v21-nk-save2` (`tras.txt`).
- Se repite: 1 de 1
- Estado: abierto

### V21-4 · En TV, tras «Play» el foco pasa a «Set status»: dos Intro más abren el selector y marcan «Beaten»

- Tipo y gravedad: Roce · G4
- Pasos: ficha de un juego en TV, «Play» enfocado; Intro (el juego aún no se ha puesto delante); a +0,8 s, Intro, Intro.
- Esperado: el 2.º y el 3.º Intro no cambian nada (como el guardián de 12 s, que sí evitó un 2.º arranque).
- Ocurre: el botón «Play» se convierte en el cronómetro «Playing 00:00:0x» y el foco queda en «Set status»; el 2.º Intro abre «Set status» con **«Beaten» la primera fila** (aunque el estado actual es «Playing») y el 3.º marca «V21 Banco is marked as Beaten.» (con «Undo» y confeti) **con el juego en marcha**. Un solo proceso y una sola sesión (el guardián funciona), pero el estado cambia sin querer.
- Evidencia: `m1-v21-tv-t5c-b.png`, `m1-v21-tv-t5c-c.png`.
- Se repite: 1 de 1
- Estado: abierto

### V21-5 · Home «Finished in 2026 · N games» cuenta terminaciones, no juegos

- Tipo y gravedad: Roce · G4
- Pasos: terminar «V21 Banco» en tres jugadas (Beaten → Play de nuevo → Beaten → Playing → Beaten) y mirar Home.
- Esperado: «Finished in 2026 · 8 games» (7 + un juego) o que diga «finishes».
- Ocurre: **7 → 9 → 10 «games»** por **un** juego (cada jugada terminada suma uno; el Journey sí dice «finishes»). La línea sin claves, con las cuatro jugadas terminadas de «Saltmarsh Tales» que dejó la `.19`, sigue diciendo «4 games». Ya no se cuentan cuatro Beaten seguidos como cuatro (eso lo arregló la `.21`), pero la palabra «games» sigue sin ser verdad.
- Evidencia: `m1-v21-d-home`, `m1-v21-ck0`, `m1-v21-nkj1`.
- Se repite: siempre
- Estado: abierto

### V21-6 · «Check now» de Cloud saves con una clave rechazada dice «Not reachable»

- Tipo y gravedad: Roce · G4
- Pasos: S3 falso en modo `sig` (firma mala), Cloud saves › «Check now».
- Esperado: «Key not accepted» (lo que dicen los otros servicios con una clave rechazada).
- Ocurre: «Not reachable — The server turned down the access key. Check the access key ID and the secret access key.» y «Not reachable» en la lista: el motivo está bien, el nombre del estado no (el servidor sí se alcanzó).
- Evidencia: `m1-v21-nk-chk-s3c-sig`.
- Se repite: 1 de 1
- Estado: abierto

## Peticiones, puntos de control y estado final

- **Peticiones con claves inventadas a servicios reales** (línea sin claves, `.21`; una por pulsación y sin reintentos): `id.twitch.tv` ×1 («Check now» de IGDB); `www.steamgriddb.com` ×1 («Check now») + 1 pulsación de «Change cover» (las rutas de imágenes pueden ser varias en esa pasada); `api.steampowered.com` ×1 («Check now») y el «Sync now» de Achievements con la dirección **tapada** (sin petición real); `retroachievements.org` ×1 («Check now»); `api.anthropic.com` ×1 con respuesta (401) y un segundo intento con la dirección tapada. El S3 es **solo el falso local**. Ningún servicio real recibió una clave real fuera de la línea emparejada.
- **Línea emparejada** (claves reales, solo estados): «Check now» una vez en IGDB, SteamGridDB, Steam y RetroAchievements; a Anthropic no se le mandó nada. Aparte, el uso normal de la app: una búsqueda en «Add game» (IGDB) y consultas de Steam sin clave (App ID 1245620, 1086940, 1091500, 620, 99999999).
- **Puntos de control**: creado `105-emparejada-v20` (19:09:28). Aplicados `103-v19b-sin-claves-terminada` ×2 y `105-emparejada-v20` ×2. **Nada borrado.** Tras cada vuelta, el reloj de dentro iba atrás (−6609 s, −681 s, −9571 s y ~0 s); se arregló apagando y encendiendo «Sincronización de hora» (42 s, 11 s, 31 s y 5 s) **antes** de abrir la app. Equipo `AP-PLAYTEST` comprobado tras cada arranque.
- **Estado final**: línea `105-emparejada-v20` con la **`2.0.0-playtest.21`** instalada encima (la actualización interactiva con la app abierta, `ins6`), **emparejada y al día** («Up to date · Paired with 127.0.0.1:8787 · last sync just now»), proxy `127.0.0.1:8787 → 172.19.60.40:8787`, app abierta con el puerto del conductor (`9222`), reloj a 0,05 s del anfitrión con la integración de hora activada, `hosts` sin ninguna línea de la prueba, ninguna regla de cortafuegos mía, sin «Start with Windows», sin juegos falsos en marcha, y sin «V21 Banco» (36 juegos, 59 `state_events`, 300 sesiones).
