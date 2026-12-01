import type { IgdbSearchResult } from '../igdb/types';
import type { GameId } from '../../shared/entityIds';

// Contrato del escaneo de carpetas (modo "Scan your folders" de Add Game).
// Aparte de folders.ts para que shared/types.ts lo reexporte sin arrastrar
// el módulo que toca el disco.

// Una subcarpeta de primer nivel de una de las raíces elegidas: el candidato
// a juego, tal cual está en disco y ANTES de buscarlo en IGDB.
export type ScannedFolder = {
  // Nombre de la carpeta = el título con el que se busca.
  folderName: string;
  path: string;
  // Nombre de la raíz de la que salió, para agrupar cuando se escanean
  // varias ("Videojuegos", "SteamLibrary"…).
  root: string;
  sizeBytes: number;
  // El .exe más probable, buscado EN PROFUNDIDAD (executable.ts). null si no
  // hay ninguno defendible — mejor no proponer que proponer un instalador.
  executablePath: string | null;
  // TODOS los candidatos plausibles, en orden (el primero es executablePath).
  // Se mandan enteros para que la UI deje CORREGIR la apuesta: decir "best
  // guess of 2" sin enseñar cuál es el otro no ayuda a nadie.
  executableCandidates: string[];
};

// Una carpeta ya cruzada con IGDB, lista para que el usuario elija.
export type ScanCandidate = ScannedFolder & {
  // Los mejores resultados de IGDB para ese nombre, el primero es el
  // propuesto. Vacío = no se encontró nada (o falló la búsqueda) o nada se
  // parece lo bastante a la carpeta para proponerlo (ESC-H4, ver `suggestions`).
  matches: IgdbSearchResult[];
  // Lo que devolvió el catálogo cuando ningún resultado se parecía lo bastante
  // a la carpeta para proponerlo (ESC-H4): la pantalla dice «No match found» y
  // los ofrece como «Did you mean…». Ausente o vacío si no hay nada que ofrecer.
  suggestions?: IgdbSearchResult[];
  // El juego ya está en la biblioteca: se marca y no se puede volver a
  // añadir, pero se sigue enseñando para que no parezca que el escaneo se lo
  // ha dejado.
  alreadyInLibrary: boolean;
  // Este PC ya tiene ESTA carpeta como instalación del juego (§11.2): o la
  // acaba de crear este mismo escaneo (el juego estaba en la biblioteca,
  // añadido desde otro PC, y no tenía instalación aquí) o la creó uno
  // anterior. La pantalla dice "Linked on this PC".
  linkedOnThisPc: boolean;
  // Id del juego de Plan to Play que es ESTA carpeta, o null. Distinto de
  // alreadyInLibrary a propósito, porque el final es otro: un planeado que
  // acabas de instalar no es un juego "ya añadido" que estorbe, es justo el
  // que querías pasar a la biblioteca — y el escaneo acaba de encontrarle la
  // carpeta y el .exe, que es lo que hay que rellenar para hacerlo.
  plannedGameId: GameId | null;
  // Está en disco pero todavía no se ha mirado por dentro ni buscado en el
  // catálogo (ESC-H2): sin tamaño, sin .exe y sin matches TODAVÍA, no porque no
  // los tenga. El vigilante llega a ella en segundo plano.
  pending: boolean;
};

// Lo que ve la pantalla de escaneo. Ya no es solo la lista: como el
// resultado se guarda entre cierres y se refresca solo en segundo plano,
// hace falta decir DE CUÁNDO es lo que se está enseñando.
export type ScanReport = {
  candidates: ScanCandidate[];
  // Los juegos a los que ESTE escaneo acaba de crear la instalación de este PC
  // (§11.2). La interfaz refresca la biblioteca cuando no viene vacío.
  linkedGameIds: GameId[];
  // Sus títulos, para decir QUÉ se ha vinculado (ESC-H3): antes la fila nueva
  // de game_installs se escribía sin que la pantalla lo contara.
  linkedTitles: string[];
  // ISO del escaneo más reciente de estas carpetas, o null si no hay nada
  // guardado todavía (primer arranque, o no se ha señalado ninguna carpeta).
  scannedAt: string | null;
  // Las raíces que no se pudieron leer en el último listado (un disco
  // desenchufado, una carpeta borrada): lo que se sabía de ellas se conserva,
  // pero hay que decir que no se han mirado (ESC-H6).
  unreadableRoots: string[];
};
