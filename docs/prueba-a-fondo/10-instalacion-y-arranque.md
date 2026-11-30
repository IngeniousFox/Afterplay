[← El plan](README.md) · [Bitácora](BITACORA.md) · [Hallazgos](HALLAZGOS.md)

## §10. Instalación, primer arranque y actualización (`INS`)

### §10.1 Análisis

Para la persona: descargar el instalador, abrirlo, ver la app por primera vez, dejarla en la bandeja, que arranque con Windows, que se actualice sola sin perder nada, y poder quitarla.

**El instalador** (`electron-builder.yml`). NSIS de electron-builder con `appId: com.afterplay.app`, `productName: Afterplay`, ejecutable `Afterplay.exe`, acceso directo de escritorio **siempre** (`createDesktopShortcut: always`) y del menú Inicio con el nombre `Afterplay`. No configura `oneClick`, `perMachine` ni `runAfterFinish`, así que valen los valores por defecto de electron-builder (DEDUCIDO): instalación de un clic, sin asistente, por usuario, sin pedir administrador, en una carpeta bajo `%LOCALAPPDATA%\Programs\`, y **abre la app al terminar** si no se instala en silencio. La desinstalación no borra la carpeta de datos (por defecto). Dentro de la instalación: `resources\app.asar`, `resources\app.asar.unpacked\node_modules\ps-list\vendor\fastlist-0.3.0-*.exe` (lo usa el seguimiento), `resources\ludusavi\` (partidas) y `resources\app-update.yml` (lo usa el actualizador).

**La carpeta de datos** es `%APPDATA%\Afterplay` (VERIFICADO: `src/main/bootstrap/preReady.ts`, `app.setName('Afterplay')`). Tras el primer arranque contiene, como mínimo: `Afterplay2.db` (con `-wal` y `-shm`), `machine-saves.json` (y su `.bak`), `backups\Afterplay2-AAAA-MM-DD_HH-mm.db` (la primera copia local se hace en el primer arranque) y lo propio de Chromium. `config.json` se crea con el primer ajuste guardado (también al mover o redimensionar la ventana). `credentials.json` aparece al guardar claves. No hay fichero de registro.

**Fuera de la carpeta de datos** la app solo escribe en el registro de Windows al activar «Start with Windows»: `app.setLoginItemSettings` con el argumento `--hidden` (VERIFICADO: `src/main/ipc/settings.ts`). El nombre del valor en `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` lo decide Electron (DEDUCIDO: el AppUserModelId `com.afterplay.app`). Lee una vez `MachineGuid` del registro con `reg query` (`src/main/saves/machine.ts`).

**El arranque** (VERIFICADO: `src/main/bootstrap/startup.ts`, `src/main/windows/mainWindow.ts`):

| Paso | Qué ve la persona | Regla |
| --- | --- | --- |
| Pantalla de carga | Tarjeta sin marco, centrada, movible, sin botón en la barra de tareas, fondo `#0a0b0a`. | No sale si la app arranca oculta (`--hidden`) salvo con `--bigpicture` (`src/main/splash/splash.ts`). |
| Ventana | Aparece cuando el renderer ha pintado, la base está abierta y la biblioteca tiene contenido; si el contenido no llega, a los **12 s** de lo anterior. La pantalla de carga se cierra en ese instante. | `CONTENT_GATE_MAX_MS`. Tamaño guardado o 1280×768 centrada; mínimo 1000×700. |
| Sin claves de IGDB | Va a Settings › Integrations con el aviso «Welcome! To search games and fetch artwork, Afterplay needs your own API keys. Add them below; everything else already works.» y el grupo de IGDB abierto. Se repite en cada arranque mientras falten. | `RootLayout.tsx`. |
| Biblioteca vacía | Home y Library enseñan «Your library starts here» con tres pasos: «Add your API keys», «Point at your game folders», «Add your first game», y el enlace «Already use Afterplay on another PC? Join with a code». | `LibraryOnboarding.tsx`. |
| Base que no abre | Diálogo nativo título «Afterplay», texto **en español** «No se pudo preparar la base de datos. La app se va a cerrar.» y el motivo; la app se cierra. | `startup.ts` (`openLocalDb`). Casos en §29. |
| Migración 1.x | Solo si hay una `Afterplay.db` de la 1.x en la carpeta de datos. | §28. |

**Instancia única** (`src/main/lifecycle/singleInstance.ts`): una segunda ejecución entrega sus argumentos a la primera y se cierra; la primera se trae delante. Con `--bigpicture`, la primera entra en el modo TV. Si la ventana aún no se ha enseñado (arranque en curso), la petición se aparca y se atiende al enseñarla.

**La X y la bandeja** (`mainWindow.ts`, `src/main/tray/tray.ts`): la X (y Alt+F4) **siempre esconde** la ventana; no hay ajuste para cambiarlo. El icono de la bandeja tiene el menú «Open Afterplay», «Quit»; un clic abre.

**Salir** (`src/main/lifecycle/quit.ts`, `src/main/watcher/quitSequence.ts`): «Quit» de la bandeja o «Quit Afterplay» del modo TV. Cierre ordenado con tope total de **10 s**: cierra las sesiones abiertas a la hora actual, lanza las copias de partidas pendientes (≤ 4 s) y la subida final al hub (≤ 5 s, sin hub no hace nada); luego cierra todo y la base.

**Arranque con Windows**: «Start with Windows» en Settings › General (tarjeta «Startup and time»): «Launch Afterplay minimized to the tray when you log in, so the watcher can catch every session, even ones that start before you open the app yourself.» La app arrancada así no enseña ni la pantalla de carga ni la ventana; si se cerró maximizada, se maximiza al abrirla desde la bandeja.

**El actualizador** (`src/main/updater.ts`): solo en la app instalada. Comprueba GitHub Releases públicas al final del arranque y cada **6 h**; descarga solo; al terminar enseña una vez por ejecución el diálogo «Update <versión> is ready» / «It was downloaded in the background. Restart now to apply it?» con «Restart now» y «Later». «Later» instala en el siguiente cierre real. Un fallo solo deja `[updater] fallo comprobando actualizaciones (reintento luego):` en la consola. DEDUCIDO (documentación de electron-updater): una versión con sufijo de prerelease (`2.0.0-playtest.N`) activa la búsqueda de prereleases y el canal `playtest`, así que buscaría un `playtest.yml` que las releases públicas no tienen; por eso no debería sustituirse, y hay que comprobarlo. El diálogo se puede provocar **sin publicar nada** apuntando `resources\app-update.yml` de la instalación de la máquina a un servidor local del ayudante (proveedor `generic`) que sirva un `playtest.yml` y el instalador de la compilación siguiente (DEDUCIDO; sin montar).

### §10.2 Riesgos

1. **El actualizador sustituye la compilación de pruebas** por una pública, o descarga sin que nadie lo vea.
2. **Apagar o reiniciar Windows con la app en la bandeja**: Electron no emite `before-quit` en ese caso (DEDUCIDO, documentación de Electron); el cierre ordenado no correría y la X que esconde podría retrasar el apagado.
3. **Instalar encima con la app abierta**: el instalador tiene que cerrarla; si la mata, la sesión en curso depende de la reconciliación (§16).
4. **El instalador abre la app al terminar**: el primer arranque ocurre antes de lo que el plan espera (punto de control `20`).
5. **Desinstalar con «Start with Windows» activado** puede dejar una entrada de inicio que apunta a un ejecutable que ya no existe.
6. **Instancia única durante el arranque**: el doble clic impaciente es el caso que más veces se rompió (comentarios de `singleInstance.ts`).
7. **Primer arranque sin claves**: el aviso «Welcome!» se repite en cada arranque.

### §10.3 Casos

#### §10.3.1 Instalar

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INS-01` | 1 | A | `10-banco` | Instalo `Afterplay-2.0.0-playtest.N-setup.exe` en silencio (`/S`) con el ayudante. | Termina con código 0 en menos de 2 min, sin pedir administrador y **sin abrir la app** (no hay proceso `Afterplay.exe` al acabar). No existe todavía la carpeta de datos de Afterplay. Tras esto se crea `20-app-instalada`. | Ayudante: código de salida, procesos, disco |
| `INS-02` | 1 | M | `10-banco` | Doble clic en el instalador como una persona. | No hay asistente ni preguntas (un clic); no sale UAC; al terminar se abre Afterplay (DEDUCIDO). Se apunta exactamente qué ventanas aparecen y cuánto tarda. | Capturas del canal C |
| `INS-03` | 1 | A | `20` | Listo la carpeta de instalación. | Contiene `Afterplay.exe` con versión de fichero `2.0.0-playtest.N`, `resources\app.asar`, `resources\app-update.yml`, `resources\ludusavi\` y `resources\app.asar.unpacked\node_modules\ps-list\vendor\fastlist-0.3.0-x64.exe`. Se apunta la ruta exacta y el tamaño total. | Disco |
| `INS-04` | 2 | A | `20` | Miro los accesos directos. | Uno en el escritorio y uno en el menú Inicio, los dos llamados `Afterplay`, con el icono de la app, que apuntan a `Afterplay.exe`. | Disco; captura del escritorio |
| `INS-05` | 2 | A | `20` | Leo el registro. | Una clave de desinstalación en `HKCU\…\Uninstall\` con `DisplayName=Afterplay` y la versión. **Ninguna** entrada de Afterplay en `HKCU\…\CurrentVersion\Run`. Nada en `HKLM`. | Registro de Windows |
| `INS-06` | 3 | M | `20` | Busco «Afterplay» en Inicio › Aplicaciones instaladas. | Aparece con nombre, versión y editor coherentes, y se puede desinstalar desde ahí. | Captura |

#### §10.3.2 Primer arranque

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INS-07` | 1 | M | `20` | Doble clic en el acceso directo del escritorio. Capturo la pantalla cada 250 ms. | Primero la pantalla de carga (centrada, sin botón en la barra de tareas); luego la ventana, y la pantalla de carga se cierra en ese momento. Nunca una ventana en blanco o negra al lado de la pantalla de carga. Se apunta el tiempo hasta la ventana. | Capturas del canal C |
| `INS-08` | 1 | M | `20` | Sigo el primer arranque sin claves. | La app abre Settings › Integrations con el aviso «Welcome!» y el grupo de IGDB abierto. Sin errores en la consola de la ventana. | Pantalla; conductor (consola) |
| `INS-09` | 2 | M | `20` | Voy a Home. | «Your library starts here» con los tres pasos; el primero («Add your API keys») resaltado. | Pantalla |
| `INS-10` | 3 | M | `20` | Cierro con «Quit» y vuelvo a abrir, sin teclear claves. | El aviso «Welcome!» vuelve a salir (VERIFICADO leyendo el código: la marca vive en memoria). Se apunta como roce si molesta. | Pantalla |
| `INS-11` | 2 | M | `20` | Miro el tamaño y la posición de la ventana. Intento hacerla más pequeña que 1000×700. | 1280×768 centrada. No baja de 1000×700. | Captura; tamaño de ventana |
| `INS-12` | 1 | A | `20` | Tras el primer arranque y «Quit», listo la carpeta de datos de Afterplay. | `Afterplay2.db`, `machine-saves.json` (y `.bak`), `backups\Afterplay2-<fecha local>.db` y las carpetas de Chromium. Ningún `.env`, ningún fichero de registro de la app, ningún `credentials.json`. Se apunta la lista completa con tamaños. | Disco |
| `INS-13` | 2 | A | `20` | Copio la base tras INS-12 y miro la tabla de dispositivos. | Una fila para este PC con el nombre de la máquina y la versión `2.0.0-playtest.N`. | Copia de la base |
| `INS-14` | 1 | M | `20 + sin red` | Primer arranque sin red. | La app arranca igual que en INS-07, sin diálogos de error. Settings › About dice «Afterplay 2.0.0-playtest.N». | Pantalla |
| `INS-15` | 2 | M | `20` | Settings › About › «Data folder» › «Open». | Se abre el Explorador en la carpeta de datos de Afterplay. | Captura |
| `INS-16` | 1 | M | `20` | Instalo de forma interactiva (INS-02) y dejo que la app se abra sola. Compruebo el estado de la carpeta de datos. | Se apunta si el primer arranque ocurre al instalar. Si ocurre, el punto `20-app-instalada` no se puede crear tras una instalación interactiva (ver INS-01). | Disco |

#### §10.3.3 Instancia única

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INS-17` | 1 | M | `30·P0` | Con la ventana a la vista, doble clic otra vez en el acceso directo. | La misma ventana pasa al frente. Un solo árbol de procesos `Afterplay.exe` (el segundo muere en menos de 2 s). | Procesos; captura |
| `INS-18` | 1 | M | `30·P0` | Con la app escondida en la bandeja (X), doble clic en el acceso directo. | La ventana vuelve a aparecer, con foco. | Captura |
| `INS-19` | 1 | M | `30·P0` | Con la app cerrada, doble clic en el acceso directo y, mientras se ve la pantalla de carga, otro doble clic. | Una sola ventana, que aparece con contenido cuando se cierra la pantalla de carga; nunca una ventana vacía junto a la pantalla de carga. [CICATRIZ, `singleInstance.ts`] | Capturas cada 250 ms; procesos |
| `INS-20` | 2 | M | `30·P0` | Con la app en la bandeja, ejecuto `Afterplay.exe --bigpicture`. | La app pasa a pantalla completa **con la interfaz del modo TV**, no la de escritorio. [CICATRIZ, `mainWindow.ts`] | Captura |
| `INS-21` | 2 | M | `30·P0` | Con la app cerrada, `Afterplay.exe --bigpicture`. | Sale la pantalla de carga y la app aparece directamente en pantalla completa con el modo TV, sin un fotograma de ventana normal. | Capturas cada 250 ms |
| `INS-22` | 3 | M | `30·P0` | Con la app cerrada, `Afterplay.exe --bigpicture` y, durante la pantalla de carga, doble clic en el acceso directo normal. | Gana el modo TV. | Captura |

#### §10.3.4 Ventana, bandeja y salir

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INS-23` | 1 | M | `30·P0` | Pulso la X de la ventana. | La ventana desaparece y deja de estar en la barra de tareas. Los procesos siguen vivos. El icono sigue en la bandeja. | Procesos; captura de la bandeja |
| `INS-24` | 2 | M | `30·P0` | Alt+F4 con la ventana enfocada. | Lo mismo que INS-23. | Igual |
| `INS-25` | 1 | M | `30·P0` | Clic en el icono de la bandeja; luego clic derecho. | El clic abre la ventana. El menú tiene «Open Afterplay», un separador y «Quit». | Captura |
| `INS-26` | 1 | M | `30·P0` | «Quit» en la bandeja, sin juegos en marcha. Cuento hasta que no queda ningún proceso. | Todos los procesos de Afterplay (también `powershell.exe` o `fastlist` hijos suyos) desaparecen en ≤ 10 s. El icono de la bandeja desaparece. | Procesos |
| `INS-27` | 1 | M | `40·P1` | Lantern Hollow en marcha 3 min. «Quit» en la bandeja. | La sesión queda cerrada a la hora del Quit (±5 s), `closedBy='owner'`. La app sale en ≤ 10 s. No sale aviso de sesión cerrada. | Copia de la base (`sessions`); procesos |
| `INS-28` | 2 | M | `30·P0` | En el modo TV, «Quit Afterplay» del menú. | Mismo cierre real que INS-26 (no se esconde en la bandeja). | Procesos |
| `INS-29` | 1 | M | `40·P1` | Lantern Hollow en marcha 3 min, app en la bandeja. Inicio › Reiniciar. Al volver, abro Afterplay. | **SOSPECHA:** el cierre ordenado no corre al apagar Windows. Lo correcto: Windows se reinicia sin mensaje de que Afterplay lo impide, y la sesión queda cerrada con ~3 min (por el cierre o por la reconciliación en su último latido). Se apunta qué camino actuó y si apareció la pantalla «Esta aplicación impide…». | Capturas del canal C; copia de la base |
| `INS-30` | 1 | M | `40·P1` | Igual que INS-29 pero cerrando la sesión de Windows. | Igual que INS-29. | Igual |
| `INS-31` | 2 | M | `30·P0` | Muevo la ventana, cambio su tamaño, «Quit» y reabro. Repito maximizada. | Vuelve con el mismo tamaño y posición; maximizada si se cerró maximizada. `config.json` tiene `windowBounds` y `windowMaximized`. | Captura; `config.json` |
| `INS-32` | 2 | M | `30·P0` | Dejo la ventana con solo 100×60 px visibles en una esquina. «Quit» y reabro. Repito dejando 150×100 px visibles. | Con 100×60 vuelve centrada a 1280×768; con 150×100 respeta la posición (`src/main/lib/windowState.ts`: 120×80). | Capturas |
| `INS-33` | 2 | M | `30·P0` | Cambio la resolución de la máquina a 1280×720 con la ventana guardada a la derecha en 1920×1080. Reabro. | La ventana se ve entera o casi, se puede agarrar. Nunca fuera de la pantalla. | Captura |

#### §10.3.5 Arranque con Windows

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INS-34` | 1 | M | `30·P0` | Settings › General › «Start with Windows» encendido. | En `HKCU\…\CurrentVersion\Run` aparece un valor que lanza `Afterplay.exe` con `--hidden`. Se apunta el nombre del valor. | Registro de Windows |
| `INS-35` | 1 | M | `30·P0` | Tras INS-34, reinicio Windows. | Afterplay arranca sola: icono en la bandeja, **sin** pantalla de carga y **sin** ventana. | Capturas del canal C; procesos |
| `INS-36` | 1 | A | `40·P1` | Tras INS-35, sin abrir la ventana, lanzo Lantern Hollow 2 min. | La sesión se apunta igual que con la ventana abierta. | Copia de la base |
| `INS-37` | 2 | M | `30·P0` | Con la ventana maximizada antes del reinicio de INS-35, abro la app desde la bandeja. | Aparece maximizada, sin una ventana blanca previa. | Captura |
| `INS-38` | 2 | M | `30·P0` | Apago «Start with Windows» y reinicio. | La entrada de `Run` desaparece; tras reiniciar la app no arranca. | Registro; procesos |
| `INS-39` | 3 | M | `30·P0` | Tras INS-35, doble clic en el acceso directo. | La ventana aparece (la instancia oculta se trae delante). | Captura |

#### §10.3.6 Actualizar

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INS-40` | 1 | M | `40·P1` | Con la app cerrada, instalo la compilación N+1 encima (doble clic). | Instala sin preguntar; la versión de About es la nueva; los mismos juegos, sesiones, Plan y ajustes; «Start with Windows» sigue como estaba; los accesos directos siguen funcionando. | Pantalla; copia de la base antes y después; registro |
| `INS-41` | 1 | M | `40·P1` | Con la app en la bandeja y Lantern Hollow en marcha 3 min, instalo la N+1 encima. | El instalador cierra la app (o pide cerrarla) sin dejar procesos viejos. Al reabrir, la sesión acaba cerrada con ~3 min o sigue y se adopta; nunca con horas de más. Se apunta cómo se cerró. | Procesos; copia de la base |
| `INS-42` | 2 | M | `40·P1` | Instalo la compilación N−1 encima de la N. | Se apunta lo que pasa. Lo correcto: o se niega, o arranca con los datos intactos. Si la N cambió el esquema, ver `RES-23`. | Pantalla; copia de la base |
| `INS-43` | 1 | M | `30·P0` | Con red, abro la app y la dejo 10 min en la bandeja. Luego «Quit» y reabro. | **SOSPECHA:** nada se descarga ni se instala: sin diálogo de actualización, la versión sigue siendo `2.0.0-playtest.N` tras reabrir, y no hay carpeta de descarga del actualizador con contenido en `%LOCALAPPDATA%`. | Pantalla; disco; registro de la app (`[updater]`) |
| `INS-44` | 2 | M | `30·P0` | Apunto `resources\app-update.yml` a un servidor del ayudante (proveedor `generic`) que sirve la compilación N+1. Abro la app y espero. | En menos de 5 min sale el diálogo «Update 2.0.0-playtest.N+1 is ready» con «Restart now» y «Later». Si no se puede montar el servidor: `BLOQ por entorno`. | Captura |
| `INS-45` | 1 | M | `40·P1` | Tras INS-44, «Restart now» con Lantern Hollow en marcha. | La app se cierra (la sesión queda cerrada a esa hora), se instala la N+1 y vuelve a abrirse. Los datos siguen. | Copia de la base; About |
| `INS-46` | 2 | M | `40·P1` | Tras INS-44, «Later». Sigo usando la app. Luego «Quit». | Al salir se instala la N+1; al reabrir, About dice N+1. | About |
| `INS-47` | 3 | M | `30·P0` | Tras «Later», espero en la bandeja a que el actualizador vuelva a comprobar. | El diálogo no vuelve a salir en esa ejecución. La comprobación periódica es cada 6 h de tiempo real (mover el reloj no la adelanta): si no hay 6 h, `BLOQ`. | Captura |
| `INS-48` | 3 | M | `30·P0 + sin red` | App abierta sin red 10 min. | Ningún diálogo de error por la actualización. | Pantalla; registro de la app |

#### §10.3.7 Desinstalar

| Caso | P | Modo | Parte de | Qué hago | Qué debe pasar | Dónde lo miro |
| --- | --- | --- | --- | --- | --- | --- |
| `INS-49` | 1 | M | `40·P1` | Con la app cerrada, la desinstalo desde Aplicaciones instaladas. | Desaparecen la carpeta de instalación, los dos accesos directos y la clave de desinstalación. La carpeta de datos de Afterplay **se queda** con todo. | Disco; registro |
| `INS-50` | 2 | M | `40·P1` | Con «Start with Windows» encendido, desinstalo y reinicio. | **SOSPECHA:** queda la entrada de `Run` apuntando a un ejecutable que no existe. Lo correcto: el desinstalador la quita. | Registro |
| `INS-51` | 1 | M | `40·P1` | Con la app en la bandeja y un juego en marcha, desinstalo. | El desinstalador cierra la app; no quedan procesos. Se apunta qué le pasa a la sesión abierta (se comprueba en INS-52). | Procesos |
| `INS-52` | 1 | M | `40·P1` | Tras INS-49 o INS-51, vuelvo a instalar y abro. | Vuelven los mismos datos; ninguna sesión abierta fantasma. | Pantalla; copia de la base |

### §10.4 Sospechas de lectura

| Sospecha | Dónde (fichero) | Caso que la comprueba |
| --- | --- | --- |
| El cierre ordenado no corre al apagar o cerrar la sesión de Windows, y la X que esconde podría retrasar el apagado. | `src/main/lifecycle/quit.ts`; `src/main/windows/mainWindow.ts` | `INS-29`, `INS-30` |
| El actualizador podría sustituir la compilación de pruebas por una release pública. | `src/main/updater.ts`; `electron-builder.yml` (`publish`) | `INS-43` |
| El instalador abre la app al terminar (valor por defecto) y estropea el punto «sin abrir nunca». | `electron-builder.yml` (`nsis` sin `runAfterFinish`) | `INS-02`, `INS-16` |
| La desinstalación no quita la entrada de inicio con Windows. | `src/main/ipc/settings.ts`; `electron-builder.yml` | `INS-50` |
| `quitAndInstall` frente al cierre ordenado aplazado: no está claro que la instalación siga. | `updater.ts`; `quit.ts` | `INS-45` |
| El aviso «Welcome!» se repite en cada arranque sin claves. | `RootLayout.tsx` | `INS-10` |
