import type { WatchTarget } from '../db/v2/queries/sessions';
import { gameFolderOf, isInsideFolder, type FolderExes, type FolderIndex } from './gameFolders';
import {
  HOST_PATH_STYLE,
  isSameExecutable,
  isShortExeName,
  matchCandidates,
  normalizeExePathFor,
  type Candidate,
  type FileIdentity,
  type PathStyle,
  type RunningTarget,
} from './processMatch';
import type { ExecutablePaths, ProcessDetails, ProcessDetailsMap } from './processPaths';

// La forma que consume processMatch.ts: solo la ruta. Aquí y no en
// processPaths.ts para que los tests del watcher puedan doblar ese módulo
// entero sin arrastrar utilidades.
const pathsOf = (details: ProcessDetailsMap): ExecutablePaths =>
  new Map(Array.from(details, ([pid, info]) => [pid, info?.path ?? null]));

// EL BARRIDO ENTERO de un ciclo (watcher.ts, scan): qué objetivos vigilados
// están corriendo ahora. Dos maneras de que un JUEGO esté en marcha:
//
// 1. Su .exe vinculado está vivo (Fases 1, 2 y 2b de siempre, processMatch.ts).
//
// 2. Lo está algo que ese .exe lanzó desde la carpeta del juego (H-003): el
//    .exe vinculado es un lanzador que abre "bin\Juego-Win64.exe" y se cierra
//    a los pocos segundos, a veces antes de que el watcher llegue a verlo. La
//    regla, decidida por el dueño ("opción A, limitada a la carpeta del
//    juego"): cuenta un proceso que
//    (a) corre desde la carpeta del juego (gameFolders.ts), y
//    (b) lo lanzó el .exe vinculado. Como el lanzador suele haberse ido ya,
//        (b) se decide con lo que se puede observar:
//        - su padre es el .exe vinculado (vivo ahora, o un pid que el watcher
//          vio como tal, con su misma hora de nacimiento), o un proceso ya
//          aceptado por esta misma regla (los nietos: la cadena se sigue
//          mientras no salga de la carpeta);
//        - o su padre YA NO ESTÁ: ningún proceso vivo con ese pid, o el que
//          lo tiene nació después que el hijo (el pid se reutilizó). Es el
//          huérfano dentro de la carpeta: el caso del lanzador fugaz.
//        Con el padre VIVO y ajeno no cuenta: un editor abierto desde el
//        Explorador o desde una consola, un desinstalador o un gestor de
//        fallos que lanza otro programa. Y esa decisión se toma UNA vez, la
//        primera vez que se ve el proceso: si el Explorador o la consola se
//        cierran después, el editor no pasa a ser el juego.
//
// Los emuladores no siguen a nadie: se vigila su .exe y nada más.
//
// Para que la Fase 1 siga siendo barata —sin un solo powershell.exe cuando no
// hay nada que mirar— lo que sabe de cada proceso (ruta, padre, nacimiento) se
// guarda mientras ese pid siga en la lista con el mismo nombre: un proceso de
// la carpeta ya juzgado no se vuelve a consultar. Solo el .exe vinculado se
// consulta en cada vuelta, como hasta ahora.
//
// NOMBRES CORTOS 8.3 (H-012). Lanzado por su ruta corta, un programa sale en
// la lista como "LANTER~1.EXE" y no se llama como nada de lo vigilado. Un
// proceso con un nombre así es candidato para TODOS los objetivos (el .exe
// vinculado) y para todas las carpetas (lo que lanzó): se consulta una vez y
// deciden la identidad del fichero y la carpeta, como con cualquier otro. Lo
// decidido se guarda con el resto de lo que se sabe de ese pid, así que uno
// que no es nada nuestro cuesta una consulta en toda su vida, no una por
// ciclo. Con la ruta ilegible no se puede probar nada: no cuenta.
//
// EL RELEVO A MEDIO CICLO (H-013). El .exe vinculado se consulta en cada
// vuelta, y entre la lista y la consulta (medio segundo de PowerShell) un
// lanzador puede abrir el juego y salir: la lista no trae al hijo, la
// consulta ya no encuentra al padre, y ese ciclo daba el juego por cerrado
// para abrir una sesión nueva en el siguiente. Cuando un .exe vinculado que ya
// se había visto desaparece así y el objetivo se queda sin nada que lo
// demuestre, el tracker pide otra lista (takeRelistRequest) y el watcher repite
// el barrido con ella, una sola vez por pid: con la lista nueva el padre ya no
// está y el hijo se juzga con las reglas de siempre.

// LO QUE SE VIO EN LA LISTA Y SE FUE (V9-1). La lista (Fase 1) es barata; la
// consulta de datos (Fase 2) es un PowerShell que en una máquina virtual tarda
// de medio segundo a dos. Un juego que vive dos segundos tras Play sale en la
// lista del vistazo de 1,5 s y, cuando llegan sus datos, ya no existe: sin ruta
// no se puede probar que sea el juego, el fichero ya no está ocupado, y la
// sesión del Play se quedaba abierta hasta la gracia de 120 s. Lo que sí se
// sabe es que un proceso con el nombre del .exe vinculado estaba en la lista y
// que su ruta no se pudo leer. Eso se apunta (`sightings`), y si en una lista
// posterior ese pid ya no está, se avisa (`takeVanished`) con la hora de la
// última lista que lo traía: el watcher cierra con ella la sesión abierta del
// juego que no esté siguiendo. Un proceso del mismo nombre cuya ruta SÍ se lee
// y es de otra carpeta no se apunta: no es el juego.

//
// V10-1: el proceso salió entre la última lista que lo traía y la primera que
// ya no; las dos horas acotan su salida. Cerrar en la primera (la de la
// ausencia) es lo que hace un cierre seguido, y en la otra se quedaba corto
// hasta 1,7 s cuando un vistazo se aplazaba tras una consulta lenta (la sesión
// de un juego de 2,05 s salía de 1 s). Se apuntan las dos.

/** Un proceso con el nombre del .exe vinculado, sin ruta legible, que estaba en la lista y ya no. */
export type VanishedSighting = {
  readonly key: string;
  /** La última lista que lo traía (vivo, seguro). */
  readonly lastListedAtMs: number;
  /** La primera lista que ya no lo traía (para entonces ya había salido). */
  readonly goneAtMs: number;
};

/** Un proceso tal y como lo da la lista del sistema (ps-list). */
export type ListedProcess = { readonly pid: number; readonly name: string; readonly ppid: number };

export type TrackerDeps = {
  readonly readDetails: (pids: readonly number[]) => Promise<ProcessDetailsMap>;
  readonly folderIndex: FolderIndex;
  /** Una identidad de fichero NUEVA por barrido (ver makeFileIdentity). */
  readonly fileIdentity: () => FileIdentity;
  readonly isExecutableBusy: (exePath: string) => boolean;
  /** La ruta larga de una con tramos 8.3 (ver expandShortPath); el resto, tal cual. */
  readonly longPath: (path: string) => string;
  /** How paths compare (processMatch.ts, PathStyle). Default: this PC's. */
  readonly pathStyle?: PathStyle;
  /**
   * 'posix' only: the path of a target as it is on disk. The library may keep
   * it in another case (it used to lower-case every path), and on Linux the
   * folder of a game can only be read, and compared with the path of a
   * process, written exactly as it is. Default: as given.
   */
  readonly diskPath?: (path: string) => string;
  /**
   * Linux only: the pid of Afterplay's main process. Play starts the linked
   * program as its direct child (lib/linuxLaunch.ts), and a script ending in
   * `exec ./Game` may already be the game by the first scan, never seen under
   * the linked name. A process in the game's folder whose parent is Afterplay
   * was started by Play: it counts like a child of the linked program.
   * Undefined (Windows, the tests that do not say) = no such rule.
   */
  readonly ownPid?: number;
};

// La clave del veredicto "este pid de nombre corto ES el .exe vinculado de
// este objetivo" (H-012). Con la ruta dentro: si se vincula otro .exe, se
// vuelve a decidir.
const linkedVerdictKey = (target: WatchTarget): string => `exe|${target.key}|${target.exePath}`;

type Verdict = 'accepted' | 'rejected';

// Lo que se sabe de un proceso: vale mientras su pid siga en la lista con el
// mismo nombre (un pid que muere y renace en menos de un ciclo con el MISMO
// nombre es lo único que lo engañaría, y aun así el nacimiento lo delata en la
// siguiente consulta del .exe vinculado). Los veredictos son por objetivo y
// carpeta, y no cambian en toda la vida del proceso.
type Known = {
  readonly name: string;
  details: ProcessDetails;
  readonly verdicts: Map<string, Verdict>;
};

type FollowScope = {
  readonly target: WatchTarget;
  readonly folder: string;
  /** `clave|carpeta`: los veredictos dejan de valer si cambia la carpeta. */
  readonly verdictKey: string;
  readonly exes: FolderExes;
  readonly candidates: ListedProcess[];
};

export class ProcessTracker {
  private readonly known = new Map<number, Known>();
  // Pids que se vieron como el .exe vinculado de cada objetivo, con su hora de
  // nacimiento: el lanzador puede no contestar en la consulta de este ciclo
  // (murió entre la lista y la consulta) y sus hijos siguen siendo suyos.
  private readonly linkedSeen = new Map<string, Map<number, number | null>>();
  private folderCache: { signature: string; folders: Map<string, string | null> } | null = null;
  // Objetivos cuyo .exe vinculado estaba vivo en el ciclo anterior.
  private linkedRunning = new Set<string>();
  // H-013: pids vinculados por los que ya se pidió otra lista (una vez por
  // pid), y si el último barrido la pide.
  private readonly relisted = new Set<number>();
  private relistWanted = false;
  // V9-1 (ver la cabecera): pids con el nombre del .exe vinculado, sin ruta
  // legible y sin contar como el juego, con la última lista que los trajo.
  private readonly sightings = new Map<
    number,
    { key: string; name: string; lastListedAtMs: number }
  >();
  private vanished: VanishedSighting[] = [];

  private readonly style: PathStyle;

  constructor(private readonly deps: TrackerDeps) {
    this.style = deps.pathStyle ?? HOST_PATH_STYLE;
  }

  // On Linux the targets are compared as they are on disk (TrackerDeps
  // .diskPath): their program and install folder, normalized. On Windows they
  // are used exactly as they come, as always.
  private onDisk(targets: readonly WatchTarget[]): readonly WatchTarget[] {
    if (this.style !== 'posix') return targets;
    const onDisk = (path: string): string =>
      normalizeExePathFor(this.deps.diskPath?.(path) ?? path, 'posix');
    return targets.map((target) => ({
      ...target,
      exePath: onDisk(target.exePath),
      installDirectory: target.installDirectory
        ? onDisk(target.installDirectory)
        : target.installDirectory,
    }));
  }

  // Cuándo nació ESE pid (null = no se sabe). Con el pid, es lo que dice que
  // un proceso que sigue vivo al volver a abrir Afterplay es la misma partida
  // (sessionHandoff.ts): Windows reutiliza los pids, no la pareja.
  private createdAtOf(pid: number): number | null {
    return this.known.get(pid)?.details.createdAtMs ?? null;
  }

  /**
   * ¿Pide el último barrido repetirse con una lista nueva? Un .exe vinculado ya
   * visto desapareció entre la lista y la consulta y su objetivo se quedó sin
   * nada que lo demuestre: lo que haya lanzado al salir no está en esa lista
   * (H-013). Se consume al leerlo.
   */
  takeRelistRequest(): boolean {
    const wanted = this.relistWanted;
    this.relistWanted = false;
    return wanted;
  }

  /**
   * Los procesos apuntados (ver la cabecera, V9-1) que una lista posterior ya
   * no trae: se fueron sin que se pudiera leer su ruta. Se consume al leerlo.
   */
  takeVanished(): VanishedSighting[] {
    const vanished = this.vanished;
    this.vanished = [];
    return vanished;
  }

  async scan(
    watched: readonly WatchTarget[],
    processes: readonly ListedProcess[],
    listedAtMs: number = Date.now(),
  ): Promise<Map<string, RunningTarget>> {
    const targets = this.onDisk(watched);
    this.relistWanted = false;
    const listed = new Map(processes.map((proc) => [proc.pid, proc]));
    this.forgetGone(listed);
    for (const [pid, sighting] of this.sightings) {
      if (listed.get(pid)?.name === sighting.name) {
        sighting.lastListedAtMs = listedAtMs;
        continue;
      }
      this.sightings.delete(pid);
      this.vanished.push({
        key: sighting.key,
        lastListedAtMs: sighting.lastListedAtMs,
        goneAtMs: listedAtMs,
      });
    }
    if (targets.length === 0) {
      this.linkedRunning.clear();
      return new Map();
    }

    // Fase 1a: candidatos por el nombre del .exe vinculado (lowercase).
    const targetsByExeName = new Map<string, WatchTarget[]>();
    for (const target of targets) {
      const list = targetsByExeName.get(target.exeName) ?? [];
      list.push(target);
      targetsByExeName.set(target.exeName, list);
    }
    const linkedCandidates: Candidate[] = [];
    // Los de nombre corto 8.3 que no se llaman como ningún .exe vinculado
    // (H-012): candidatos de todos, ver la cabecera.
    const shortNamed: ListedProcess[] = [];
    for (const proc of processes) {
      const name = proc.name.toLowerCase();
      const matches = targetsByExeName.get(name);
      if (!matches) {
        if (isShortExeName(name)) shortNamed.push(proc);
        continue;
      }
      for (const target of matches) linkedCandidates.push({ pid: proc.pid, target });
    }

    // Fase 1b: candidatos por los .exe de la carpeta de cada juego, solo los
    // que aún no tienen veredicto.
    const scopes = this.followScopes(targets, processes);

    const toQuery = new Set(linkedCandidates.map((candidate) => candidate.pid));
    // Un nombre corto se consulta una vez; lo que se sabe de él se guarda.
    for (const proc of shortNamed) if (!this.known.has(proc.pid)) toQuery.add(proc.pid);
    for (const scope of scopes) {
      for (const proc of scope.candidates) {
        if (this.known.get(proc.pid)?.verdicts.has(scope.verdictKey)) continue;
        if (!this.known.has(proc.pid)) toQuery.add(proc.pid);
        if (listed.has(proc.ppid) && !this.known.has(proc.ppid)) toQuery.add(proc.ppid);
      }
    }
    // Sin nada que consultar no se lanza nada: lo normal es que no haya ningún
    // juego abierto, y la Fase 2 cuesta un proceso de PowerShell. Un nombre
    // corto ya consultado que no es el .exe de nadie tampoco hace trabajar.
    const shortPending = shortNamed.some((proc) =>
      targets.some(
        (target) => this.known.get(proc.pid)?.verdicts.get(linkedVerdictKey(target)) !== 'rejected',
      ),
    );
    if (
      toQuery.size === 0 &&
      !shortPending &&
      scopes.every((scope) => scope.candidates.length === 0)
    ) {
      this.linkedRunning.clear();
      return new Map();
    }

    const details: ProcessDetailsMap =
      toQuery.size > 0 ? await this.deps.readDetails(Array.from(toQuery)) : new Map();
    for (const [pid, info] of details) {
      const proc = listed.get(pid);
      if (!info || !proc) continue;
      this.remember(proc, info);
    }

    // Fase 2 del .exe vinculado: la de siempre, con los de nombre corto que
    // son ese mismo fichero (decididos una vez, con lo guardado).
    const fileIdentity = this.deps.fileIdentity();
    const linkedDetails: ProcessDetailsMap = new Map(details);
    for (const proc of shortNamed) {
      const known = this.known.get(proc.pid);
      if (!known) continue;
      for (const target of targets) {
        const key = linkedVerdictKey(target);
        let verdict = known.verdicts.get(key);
        if (verdict === undefined) {
          const { path } = known.details;
          verdict =
            path !== null && isSameExecutable(path, target.exePath, fileIdentity, this.style)
              ? 'accepted'
              : 'rejected';
          known.verdicts.set(key, verdict);
        }
        if (verdict !== 'accepted') continue;
        linkedCandidates.push({ pid: proc.pid, target });
        linkedDetails.set(proc.pid, known.details);
      }
    }
    const running = matchCandidates(linkedCandidates, pathsOf(linkedDetails), {
      fileIdentity,
      isExecutableBusy: this.deps.isExecutableBusy,
      style: this.style,
    });
    const linkedNow = this.linkedPids(linkedCandidates, linkedDetails, running, fileIdentity);
    for (const [key, pids] of linkedNow) {
      const seen = this.linkedSeen.get(key) ?? new Map<number, number | null>();
      for (const pid of pids) seen.set(pid, linkedDetails.get(pid)?.createdAtMs ?? null);
      this.linkedSeen.set(key, seen);
    }

    // La hora de nacimiento del .exe vinculado (H-008): el más antiguo vivo.
    const withStart = new Map<string, RunningTarget>();
    for (const [key, info] of running) {
      withStart.set(key, {
        ...info,
        startedAtMs: earliest(linkedNow.get(key), this.known),
        processCreatedAtMs: this.createdAtOf(info.pid),
      });
    }

    // El .exe vinculado acaba de aparecer: es justo cuando un lanzador va a
    // abrir otra cosa, así que su carpeta se relee si la lectura es vieja (un
    // .exe nuevo tras una actualización). Solo al aparecer, no en cada vuelta
    // mientras siga vivo: un juego que es su propio .exe no relee su carpeta
    // cada minuto durante toda la partida.
    for (const key of linkedNow.keys()) {
      const folder = this.folderCache?.folders.get(key);
      if (folder && !this.linkedRunning.has(key)) this.deps.folderIndex.touch(folder);
    }
    this.linkedRunning = new Set(linkedNow.keys());

    const otherExePaths = new Set(targets.map((target) => target.exePath));
    for (const scope of scopes) {
      const accepted = this.judgeFollowers(scope, listed, linkedNow, otherExePaths, fileIdentity);
      if (accepted.length === 0) continue;
      const current = withStart.get(scope.target.key);
      const startedAtMs = minDefined(current?.startedAtMs ?? null, earliest(accepted, this.known));
      const pid = current?.pid ?? accepted[0];
      withStart.set(scope.target.key, {
        pid,
        target: scope.target,
        startedAtMs,
        processCreatedAtMs: this.createdAtOf(pid),
      });
    }

    // V9-1: lo que se llama como el .exe vinculado, no cuenta como el juego y
    // no tiene ruta que lo descarte, se apunta con esta lista.
    for (const { pid, target } of linkedCandidates) {
      const path = linkedDetails.get(pid)?.path ?? null;
      const name = listed.get(pid)?.name;
      if (withStart.has(target.key) || path !== null || name === undefined) {
        this.sightings.delete(pid);
        continue;
      }
      this.sightings.set(pid, { key: target.key, name, lastListedAtMs: listedAtMs });
    }

    // El relevo a medio ciclo (H-013, ver la cabecera): un .exe vinculado que
    // ya se había visto estaba en la lista y la consulta no lo encontró, y su
    // objetivo se queda sin nada que lo demuestre.
    for (const { pid, target } of linkedCandidates) {
      if (withStart.has(target.key) || this.relisted.has(pid)) continue;
      if (!details.has(pid) || details.get(pid) !== null) continue;
      if (!this.linkedSeen.get(target.key)?.has(pid)) continue;
      this.relisted.add(pid);
      this.relistWanted = true;
    }
    return withStart;
  }

  // Suelta lo que se sabía de los pids que ya no están (o que ahora son otro
  // programa con el mismo pid).
  private forgetGone(listed: Map<number, ListedProcess>): void {
    for (const [pid, known] of this.known) {
      if (listed.get(pid)?.name !== known.name) this.known.delete(pid);
    }
    for (const seen of this.linkedSeen.values()) {
      for (const pid of seen.keys()) if (!listed.has(pid)) seen.delete(pid);
    }
    for (const pid of this.relisted) if (!listed.has(pid)) this.relisted.delete(pid);
  }

  private remember(proc: ListedProcess, info: ProcessDetails): void {
    const known = this.known.get(proc.pid);
    if (known && known.details.createdAtMs === info.createdAtMs) {
      known.details = info;
      return;
    }
    // Nuevo, o el mismo pid con otro nacimiento: otro proceso, de cero.
    this.known.set(proc.pid, { name: proc.name, details: info, verdicts: new Map() });
  }

  // La carpeta de cada juego y los procesos que se llaman como uno de sus
  // .exe. La carpeta se recalcula solo cuando cambia la lista de objetivos.
  private followScopes(
    targets: readonly WatchTarget[],
    processes: readonly ListedProcess[],
  ): FollowScope[] {
    const signature = targets
      .map((target) => `${target.key}|${target.exePath}|${target.installDirectory ?? ''}`)
      .join('\n');
    if (this.folderCache?.signature !== signature) {
      const gameExePaths = targets
        .filter((target) => target.kind === 'game')
        .map((target) => target.exePath);
      const folders = new Map<string, string | null>();
      for (const target of targets) {
        if (target.kind !== 'game') continue;
        const others = gameExePaths.filter((path) => path !== target.exePath);
        folders.set(
          target.key,
          gameFolderOf(target.exePath, target.installDirectory, others, this.style),
        );
      }
      this.folderCache = { signature, folders };
    }

    const scopes: FollowScope[] = [];
    for (const target of targets) {
      const folder = this.folderCache.folders.get(target.key);
      if (!folder) continue;
      const exes = this.deps.folderIndex.get(folder);
      if (!exes || exes.size === 0) continue;
      // Y los de nombre corto 8.3 (H-012): la carpeta se mira con la ruta larga.
      const candidates = processes.filter((proc) => {
        const name = proc.name.toLowerCase();
        return exes.has(name) || isShortExeName(name);
      });
      scopes.push({
        target,
        folder,
        verdictKey: `${target.key}|${folder}`,
        exes,
        candidates,
      });
    }
    return scopes;
  }

  // Los pids que SON el .exe vinculado de cada objetivo en este ciclo: ruta
  // legible y el mismo fichero, o el que dio por bueno la Fase 2b.
  private linkedPids(
    candidates: readonly Candidate[],
    details: ProcessDetailsMap,
    running: Map<string, RunningTarget>,
    fileIdentity: FileIdentity,
  ): Map<string, number[]> {
    const linked = new Map<string, number[]>();
    const add = (key: string, pid: number): void => {
      const list = linked.get(key) ?? [];
      if (!list.includes(pid)) list.push(pid);
      linked.set(key, list);
    };
    for (const { pid, target } of candidates) {
      const path = details.get(pid)?.path ?? null;
      if (path !== null && isSameExecutable(path, target.exePath, fileIdentity, this.style)) {
        add(target.key, pid);
      }
    }
    for (const [key, info] of running) {
      if ((details.get(info.pid)?.path ?? null) === null) add(key, info.pid);
    }
    return linked;
  }

  // Los procesos de la carpeta de un juego que cuentan como él ahora mismo.
  // Se repite hasta que no cambia nada: el nieto se decide cuando su padre ya
  // está aceptado, en la misma vuelta.
  private judgeFollowers(
    scope: FollowScope,
    listed: Map<number, ListedProcess>,
    linkedNow: Map<string, number[]>,
    otherExePaths: ReadonlySet<string>,
    fileIdentity: FileIdentity,
  ): number[] {
    const { target, verdictKey } = scope;
    const linkedPids = new Set(linkedNow.get(target.key) ?? []);
    const seen = this.linkedSeen.get(target.key);

    const verdictOf = (pid: number): Verdict | undefined =>
      this.known.get(pid)?.verdicts.get(verdictKey);

    // ¿Es `parentPid` el .exe vinculado (vivo ahora, o visto antes con el
    // mismo nacimiento) o algo ya aceptado? La reutilización del pid por un
    // proceso MÁS NUEVO que el hijo ya la descartó judgeOne antes de preguntar.
    const isAcceptedParent = (parentPid: number): boolean => {
      if (linkedPids.has(parentPid)) return true;
      if (verdictOf(parentPid) === 'accepted') return true;
      if (seen?.has(parentPid)) {
        const created = seen.get(parentPid) ?? null;
        const current = this.known.get(parentPid)?.details.createdAtMs ?? null;
        return created === null || current === null || created === current;
      }
      return false;
    };

    let changed = true;
    while (changed) {
      changed = false;
      for (const proc of scope.candidates) {
        if (linkedPids.has(proc.pid) || verdictOf(proc.pid) !== undefined) continue;
        const known = this.known.get(proc.pid);
        if (!known) continue; // sin datos este ciclo: se decide en el siguiente
        const verdict = this.judgeOne(
          proc,
          known,
          scope,
          listed,
          otherExePaths,
          fileIdentity,
          isAcceptedParent,
          verdictOf,
        );
        if (verdict === undefined) continue;
        known.verdicts.set(verdictKey, verdict);
        changed = true;
      }
    }

    return scope.candidates
      .filter((proc) => !linkedPids.has(proc.pid) && verdictOf(proc.pid) === 'accepted')
      .map((proc) => proc.pid);
  }

  private judgeOne(
    proc: ListedProcess,
    known: Known,
    scope: FollowScope,
    listed: Map<number, ListedProcess>,
    otherExePaths: ReadonlySet<string>,
    fileIdentity: FileIdentity,
    isAcceptedParent: (pid: number) => boolean,
    verdictOf: (pid: number) => Verdict | undefined,
  ): Verdict | undefined {
    const { target, folder, exes } = scope;
    const { path, createdAtMs } = known.details;

    // (a) ¿Corre desde la carpeta del juego?
    if (path !== null) {
      // El .exe vinculado con la ruta escrita de otra forma: no es un
      // seguidor, lo cuenta la Fase 2. El de OTRO juego tampoco: es suyo.
      if (isSameExecutable(path, target.exePath, fileIdentity, this.style)) return undefined;
      // Con la ruta larga: la carpeta se compara por texto (H-012).
      const normalized = normalizeExePathFor(this.deps.longPath(path), this.style);
      if (otherExePaths.has(normalized)) return 'rejected';
      if (!isInsideFolder(normalized, folder, this.style)) return 'rejected';
    } else {
      // Ruta ilegible (anti-cheat, elevado): la misma prueba que la Fase 2b,
      // con los ficheros de ese nombre que hay en la carpeta.
      const files = exes.get(proc.name.toLowerCase()) ?? [];
      if (!files.some((file) => this.deps.isExecutableBusy(file))) return 'rejected';
    }

    // (b) ¿Lo lanzó el .exe vinculado?
    // It IS the linked program, after replacing itself with another one: the
    // same pid, born at the same instant, that was seen as the linked program
    // and now has another name (Linux: "start.sh" ending in `exec ./Game`). A
    // Windows process never changes its program, so there this never holds.
    const linkedBirth = this.linkedSeen.get(target.key)?.get(proc.pid) ?? null;
    if (linkedBirth !== null && createdAtMs !== null && linkedBirth === createdAtMs) {
      return 'accepted';
    }
    const parentPid = known.details.parentPid ?? (proc.ppid > 0 ? proc.ppid : null);
    if (parentPid === null || parentPid === proc.pid) return 'accepted';
    // Started by Play (TrackerDeps.ownPid): already inside the folder (a).
    if (this.deps.ownPid !== undefined && parentPid === this.deps.ownPid) return 'accepted';
    const parentListed = listed.get(parentPid);
    // El padre ya no está: huérfano dentro de la carpeta.
    if (!parentListed) return 'accepted';
    const parent = this.known.get(parentPid);
    const parentCreated = parent?.details.createdAtMs ?? null;
    // El pid del padre lo tiene ahora otro proceso, más nuevo que el hijo.
    if (parentCreated !== null && createdAtMs !== null && parentCreated > createdAtMs) {
      return 'accepted';
    }
    if (isAcceptedParent(parentPid)) return 'accepted';
    // El padre es otro proceso de la carpeta que aún no se ha decidido: se
    // espera a él (en esta misma vuelta o en la siguiente).
    if (
      scope.candidates.some((candidate) => candidate.pid === parentPid) &&
      verdictOf(parentPid) === undefined
    ) {
      return undefined;
    }
    // Del padre no se sabe nada este ciclo (la consulta no lo trajo): sin
    // decidir, para no condenar al hijo de un lanzador que no contestó.
    if (!parent) return undefined;
    // Padre vivo y ajeno.
    return 'rejected';
  }
}

const minDefined = (a: number | null, b: number | null): number | null =>
  a === null ? b : b === null ? a : Math.min(a, b);

const earliest = (
  pids: readonly number[] | undefined,
  known: Map<number, Known>,
): number | null => {
  let result: number | null = null;
  for (const pid of pids ?? []) {
    result = minDefined(result, known.get(pid)?.details.createdAtMs ?? null);
  }
  return result;
};
