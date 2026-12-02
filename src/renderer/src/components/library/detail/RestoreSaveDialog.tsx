import {
  ArrowRight,
  Check,
  ChevronDown,
  Folder,
  FolderDown,
  FolderOpen,
  FolderOutput,
  HardDrive,
  HardDriveDownload,
  Home,
  Loader2,
  TriangleAlert,
} from 'lucide-react';
import { dangerButtonClass, primaryButtonClass, secondaryButtonClass } from '../../../lib/styles';
import { cn } from '../../../lib/utils';
import { pressClass } from '../../fx/press';
import { useState } from 'react';
import type { RestoreMode, RestoreResult, SaveBackupRow } from '../../../../../shared/types';
import { useRestoreSave } from '../../../hooks/saves';
import { useTimeFormat } from '../../../hooks/settings';
import { formatByPrecision, formatBytes, pluralize } from '../../../lib/format';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '../../../hooks/queryKeys';
import { ModalShell } from '../../ui/modal-shell';
import { Tip } from '../../ui/tip';
import { AMBER, BLUE } from '../../../lib/colors';
import type { GameId } from '../../../../../shared/entityIds';
import { plainIpcError } from '../../../lib/ipcError';
import { restoreOutcome } from '../../../lib/restoreOutcome';
import { RUNNING_RESTORE_REASON } from './savesText';

type RestoreSaveDialogProps = {
  gameId: GameId;
  gameTitle: string;
  backup: SaveBackupRow;
  // The game is running on this PC (PAR-H8): said at the top, before any
  // button, and the buttons that would write stay off.
  running?: boolean;
  currentTarget: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

// Rojo de las cabeceras destructivas (DeleteGameDialog y compañía).
const RED = '#ff5e57';

// Elegir destino y confirmar una restauración (PARTIDAS-GUARDADAS.md
// §10bis.5). La idea que ordena todo este diálogo: la ruta original es el
// valor por defecto, NO la única opción, y la fricción de cada modo es
// proporcional al daño que puede hacer — y eso se pinta: el único modo
// destructivo se tiñe de ROJO al elegirlo, los otros dos de azul. El color
// del modo elegido es el mismo del botón final, así que la paleta cuenta la
// consecuencia antes que el texto.
const MODES: {
  id: RestoreMode;
  label: string;
  detail: string;
  icon: typeof Home;
  tone: string;
}[] = [
  {
    id: 'in-place',
    label: 'Where it belongs',
    detail: 'Back to the paths the backup came from. Overwrites the save currently on disk.',
    icon: Home,
    tone: RED,
  },
  {
    id: 'custom-path',
    label: 'Another folder on this PC',
    detail:
      'Writes the save into a folder you pick. Offered again next time — it doesn’t become a folder Afterplay backs up.',
    icon: HardDrive,
    tone: BLUE,
  },
  {
    id: 'export',
    label: 'Save a copy to…',
    detail: "Just drop the files in a folder. Doesn't touch the game or the registry.",
    icon: FolderOutput,
    tone: BLUE,
  },
];

export const RestoreSaveDialog = ({
  gameId,
  gameTitle,
  backup,
  running = false,
  currentTarget,
  open,
  onOpenChange,
}: RestoreSaveDialogProps): React.JSX.Element => {
  const { data: timeFormat = '24h' } = useTimeFormat();
  const queryClient = useQueryClient();
  const restore = useRestoreSave();

  const [mode, setMode] = useState<RestoreMode>('in-place');
  // El destino ya elegido para este juego en esta máquina se ofrece de
  // entrada: quien lo configuró una vez no tiene que volver a buscarlo.
  const [target, setTarget] = useState<string | null>(currentTarget);
  const [plan, setPlan] = useState<RestoreResult | null>(null);
  // Lo que la pasada REAL escribió, que no tiene por qué ser lo que el
  // ensayo prometió: entre el preview y el confirm ludusavi puede saltarse
  // ficheros (el juego que se acaba de cerrar todavía los tenía abiertos) o
  // encontrar menos de los previstos. El resultado del confirm se descartaba
  // y el "Done" cantaba el número del PLAN — justo el dato por el que este
  // diálogo tiene dos pasos.
  const [result, setResult] = useState<RestoreResult | null>(null);
  const [done, setDone] = useState(false);
  // Restauración exacta: solo en 'in-place', y SIEMPRE desmarcada al abrir (el
  // diálogo se monta de cero cada vez). Borra lo que la copia no tiene.
  const [exact, setExact] = useState(false);

  const needsTarget = mode !== 'in-place';
  const canRun = !running && (!needsTarget || Boolean(target));

  const reset = (): void => {
    setPlan(null);
    setResult(null);
    setDone(false);
  };

  const handleMode = (next: RestoreMode): void => {
    setMode(next);
    reset();
  };

  const handleExact = (next: boolean): void => {
    setExact(next);
    reset();
  };

  const exactRequest = mode === 'in-place' && exact;

  const handlePickTarget = async (): Promise<void> => {
    const folder = await window.api.dialog.pickFolder();
    if (!folder) return;
    setTarget(folder);
    reset();
  };

  // Dos pasos SIEMPRE: primero el plan (preview, no escribe nada) y solo
  // después la ejecución. El plan que se enseña es el que devuelve ludusavi,
  // con la ruta final real de cada archivo — no una predicción nuestra.
  // Los catch vacíos no tragan el error: restore.isError lo enseña en el
  // diálogo. Solo evitan el unhandled rejection en consola.
  const handlePreview = async (): Promise<void> => {
    const result = await restore
      .mutateAsync({
        gameId,
        backupId: backup.id,
        mode,
        target: target ?? undefined,
        preview: true,
        exact: exactRequest,
      })
      .catch(() => null);
    if (result) setPlan(result);
  };

  const handleConfirm = async (): Promise<void> => {
    const outcome = await restore
      .mutateAsync({
        gameId,
        backupId: backup.id,
        mode,
        target: target ?? undefined,
        preview: false,
        exact: exactRequest,
      })
      .catch(() => null);
    if (!outcome) return;
    setResult(outcome);
    setDone(true);
    // Restaurar cambia lo que hay en disco: el estado local de la sección
    // (y el destino recordado, si el modo lo guarda) ya no valen.
    queryClient.invalidateQueries({ queryKey: queryKeys.saves.all });
  };

  return (
    <ModalShell
      open={open}
      onClose={() => onOpenChange(false)}
      title="Restore save"
      icon={HardDriveDownload}
      color={BLUE}
      widthClass="w-145"
      maxHClass="max-h-[80vh]"
      headerExtra={
        <div className="mt-0.5 text-[12px] text-muted-foreground">
          {gameTitle} · {formatByPrecision(backup.createdAt, 'datetime', timeFormat)} · from{' '}
          {backup.machineName}
        </div>
      }
      footer={
        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className={secondaryButtonClass}
          >
            {done ? 'Close' : 'Cancel'}
          </button>
          {!done &&
            (plan ? (
              <button
                type="button"
                onClick={handleConfirm}
                disabled={restore.isPending || running}
                aria-busy={restore.isPending || undefined}
                className={cn(
                  mode === 'in-place' ? dangerButtonClass : primaryButtonClass,
                  'relative isolate overflow-hidden',
                  pressClass,
                )}
              >
                {/* Mientras escribe en disco, un barrido de luz recorre el
                    botón: «escribiendo». Con reduced motion queda el giro
                    del icono apagado y el texto. */}
                {restore.isPending && (
                  <span
                    aria-hidden
                    className="pointer-events-none absolute inset-0 -z-10 animate-sweep bg-[linear-gradient(100deg,transparent_30%,rgb(255_255_255/0.32)_50%,transparent_70%)] bg-size-[250%_100%] motion-reduce:hidden"
                  />
                )}
                {restore.isPending ? (
                  <Loader2 size={15} className="animate-spin motion-reduce:animate-none" />
                ) : (
                  <HardDriveDownload size={15} />
                )}
                {restore.isPending
                  ? 'Working…'
                  : mode === 'export'
                    ? 'Save the copy'
                    : 'Restore for real'}
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePreview}
                disabled={!canRun || restore.isPending}
                className={cn(secondaryButtonClass, pressClass)}
              >
                {restore.isPending && (
                  <Loader2 size={15} className="animate-spin motion-reduce:animate-none" />
                )}
                Show me what will happen
              </button>
            ))}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {running && !done && (
          <div
            role="alert"
            data-testid="restore-running"
            className="flex items-start gap-1.75 rounded-sm px-3 py-2 text-[12px] leading-relaxed"
            style={{ background: `${AMBER}12`, color: AMBER }}
          >
            <TriangleAlert size={13} className="mt-0.5 flex-none" />
            <span>{RUNNING_RESTORE_REASON}</span>
          </div>
        )}
        <div className="flex flex-col gap-2">
          {MODES.map((option) => {
            const selected = mode === option.id;
            const Icon = option.icon;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleMode(option.id)}
                disabled={done}
                className="flex items-center gap-3 rounded-sm border px-3.25 py-2.75 text-left transition-colors duration-150 disabled:opacity-60"
                style={{
                  borderColor: selected ? `${option.tone}80` : 'var(--input)',
                  background: selected
                    ? `linear-gradient(135deg, ${option.tone}1a, ${option.tone}06 65%, transparent)`
                    : 'rgba(233,228,216,.02)',
                }}
              >
                {/* Chip de icono en vez de radio: el mismo lenguaje que
                    FormSection/SettingsCard. El color ya dice cuál está
                    elegido — y en el destructivo, qué te juegas. */}
                <span
                  className="flex h-8.5 w-8.5 flex-none items-center justify-center rounded-sm transition-colors duration-150"
                  style={{
                    background: selected ? `${option.tone}24` : 'rgba(233,228,216,.04)',
                    border: `1px solid ${selected ? `${option.tone}3d` : 'var(--input)'}`,
                  }}
                >
                  <Icon
                    size={15}
                    style={{ color: selected ? option.tone : 'var(--muted-foreground)' }}
                  />
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className="block text-[13px] font-semibold"
                    style={{ color: selected ? option.tone : 'var(--foreground)' }}
                  >
                    {option.label}
                  </span>
                  <span className="mt-0.5 block text-micro leading-relaxed text-muted-foreground">
                    {option.detail}
                  </span>
                </span>
                {selected && (
                  <Check size={14} className="flex-none" style={{ color: option.tone }} />
                )}
              </button>
            );
          })}
        </div>

        {needsTarget && (
          <div className="flex items-center gap-2.5 rounded-sm border border-border bg-bone/[0.02] px-3.25 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="text-micro font-semibold text-muted-foreground">
                Destination folder
              </div>
              {/* La ruta entera, envolviendo: es a dónde va a escribir. */}
              <div className="font-mono text-micro break-all text-foreground">
                {target ?? 'No folder chosen yet'}
              </div>
            </div>
            <button
              type="button"
              onClick={handlePickTarget}
              disabled={done}
              className="flex flex-none items-center gap-1.5 rounded-sm border border-line-strong bg-raised px-2.75 py-1.75 text-[12px] font-semibold text-foreground hover:border-line-hover hover:bg-raised-hover disabled:opacity-50"
            >
              <FolderOpen size={13} />
              Choose…
            </button>
          </div>
        )}

        {mode === 'in-place' && (
          <label className="flex cursor-pointer items-start gap-2.5 rounded-sm border border-border bg-bone/[0.02] px-3.25 py-2.5 text-[12px] leading-relaxed text-foreground">
            <input
              type="checkbox"
              data-testid="restore-exact"
              checked={exact}
              onChange={(event) => handleExact(event.target.checked)}
              disabled={done}
              className="mt-0.5 flex-none accent-live"
            />
            <span>
              Leave the save folder exactly as in this version (deletes save files it doesn&apos;t
              have)
            </span>
          </label>
        )}

        {backup.locations && backup.locations.length > 1 && (
          <div className="text-micro leading-relaxed" style={{ color: AMBER }}>
            This game saves in {backup.locations.length} different places. They&apos;ll all be
            restored — each one into its own subfolder when you pick a destination, because moving
            only one of them would leave the save half broken.
          </div>
        )}

        {restore.isError && (
          <div
            role="alert"
            className="rounded-sm border border-destructive/30 bg-destructive/8 px-3.25 py-2.5 text-[12px] text-destructive"
          >
            {plainIpcError(restore.error)}
          </div>
        )}

        {plan && !done && <Plan plan={plan} />}

        {done && result && <Outcome result={result} mode={mode} target={target} />}
      </div>
    </ModalShell>
  );
};

// The end of a real restore, from what the main found on disk afterwards
// (restoreOutcome.ts): «Done» only when every file landed and every leftover
// went; otherwise what was and wasn't done, in red or amber. The warnings of
// the run (another PC's backup, the registry…) stay visible here too.
const Outcome = ({
  result,
  mode,
  target,
}: {
  result: RestoreResult;
  mode: RestoreMode;
  target: string | null;
}): React.JSX.Element => {
  const outcome = restoreOutcome(result);
  const tone = outcome.tone === 'done' ? BLUE : outcome.tone === 'partial' ? AMBER : RED;
  return (
    <div className="flex flex-col gap-2.5">
      <div
        data-testid="restore-outcome"
        role={outcome.tone === 'done' ? 'status' : 'alert'}
        className="rounded-sm border px-3.5 py-3 text-[12.5px] leading-relaxed"
        style={{ borderColor: `${tone}55`, background: `${tone}10` }}
      >
        <span
          className="font-semibold"
          style={{ color: outcome.tone === 'done' ? undefined : tone }}
        >
          {outcome.headline}
        </span>
        {mode !== 'in-place' && target && outcome.tone !== 'failed' && (
          <button
            type="button"
            onClick={() => window.api.saves.openPath(target)}
            className="ml-1.5 font-semibold underline underline-offset-2"
            style={{ color: BLUE }}
          >
            Open the folder
          </button>
        )}
        {outcome.details.map((detail) => (
          <p key={detail} className="mt-1.5 [overflow-wrap:anywhere]">
            {detail}
          </p>
        ))}
      </div>
      {result.warnings.map((warning) => (
        <div
          key={warning}
          className="flex items-start gap-1.75 rounded-sm px-3 py-2 text-micro leading-relaxed"
          style={{ background: `${AMBER}12`, color: AMBER }}
        >
          <TriangleAlert size={13} className="mt-0.5 flex-none" />
          <span>{warning}</span>
        </div>
      ))}
    </div>
  );
};

// Tope por carpeta ya desplegada. Existe por los juegos con miles de
// archivos (InZOI son 1.040): la lista está para saber QUÉ se va a escribir,
// no para auditarla archivo por archivo.
const MAX_FILES_PER_GROUP = 40;

const dirOf = (path: string): string => path.slice(0, path.lastIndexOf('/'));
const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1);

type PlanGroup = {
  dir: string;
  // Solo cuando la carpeta cambia de sitio (hay redirect). Si el archivo
  // vuelve a donde estaba, repetir la ruta dos veces no dice nada.
  from: string | null;
  files: { name: string; bytes: number }[];
  bytes: number;
};

// Los archivos de una partida están casi siempre en la misma carpeta y
// comparten un prefijo larguísimo. Listarlos uno a uno con su ruta completa
// era una columna de rutas idénticas truncadas por la mitad, donde lo único
// que distinguía una fila de otra —el nombre del archivo— era justo lo que
// se cortaba. Se agrupa por carpeta: la ruta se dice UNA vez y debajo van
// los nombres, que es lo que de verdad se lee.
const groupPlan = (files: RestoreResult['files']): PlanGroup[] => {
  const groups = new Map<string, PlanGroup>();

  for (const file of files) {
    const dir = dirOf(file.target);
    const sourceDir = file.source ? dirOf(file.source) : null;
    const existing = groups.get(dir);
    if (existing) {
      existing.files.push({ name: nameOf(file.target), bytes: file.bytes });
      existing.bytes += file.bytes;
      // Si dentro de una misma carpeta destino confluyen orígenes distintos,
      // no se puede resumir con uno solo: mejor no enseñar ninguno que
      // enseñar el equivocado.
      if (existing.from && existing.from !== sourceDir) existing.from = null;
      continue;
    }
    groups.set(dir, {
      dir,
      from: sourceDir && sourceDir !== dir ? sourceDir : null,
      files: [{ name: nameOf(file.target), bytes: file.bytes }],
      bytes: file.bytes,
    });
  }

  return [...groups.values()];
};

// La carpeta madre que comparten TODAS las del plan. Es lo que permite
// decirla una sola vez en la cabecera y que cada fila sea solo lo que cambia.
const commonRoot = (dirs: string[]): string => {
  if (dirs.length === 0) return '';
  const lists = dirs.map((dir) => dir.split('/'));
  const [first, ...rest] = lists;
  const shared: string[] = [];
  for (let index = 0; index < first.length; index++) {
    const part = first[index];
    if (!rest.every((list) => list[index]?.toLowerCase() === part.toLowerCase())) break;
    shared.push(part);
  }
  // Una raíz de un solo segmento ("C:") no factoriza nada útil.
  return shared.length > 1 ? shared.join('/') : '';
};

// Una carpeta del plan, plegable. Plegada por defecto cuando hay varias: lo
// que se decide aquí es DÓNDE va a escribir, y para eso mandan las carpetas;
// los nombres de archivo son el detalle que se consulta si hace falta. Con
// una sola carpeta se abre de entrada, porque plegar lo único que hay solo
// añade un clic.
const PlanGroupRow = ({
  group,
  label,
  soloGroup,
}: {
  group: PlanGroup;
  // La ruta RELATIVA a la raíz común de la cabecera — lo único que distingue
  // esta carpeta de las demás, que es justo lo que hay que leer.
  label: string;
  soloGroup: boolean;
}): React.JSX.Element => {
  const [open, setOpen] = useState(soloGroup);
  const visible = group.files.slice(0, MAX_FILES_PER_GROUP);

  return (
    <div className="min-w-0">
      {group.from && (
        <div className="mt-1 mb-0.5 flex min-w-0 items-center gap-1.25 px-2">
          <span className="flex-none text-micro font-semibold text-muted-foreground">From</span>
          <span className="min-w-0 font-mono text-micro break-all text-muted-foreground">
            {group.from}
          </span>
        </div>
      )}

      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="flex w-full min-w-0 items-center gap-2 rounded-sm px-2 py-1.5 text-left transition-colors duration-150 hover:bg-bone/[0.04]"
      >
        <ChevronDown
          size={11}
          className="flex-none text-muted-foreground transition-transform duration-150"
          style={open ? undefined : { transform: 'rotate(-90deg)' }}
        />
        <span
          className="flex h-6 w-6 flex-none items-center justify-center rounded-sm"
          style={{ background: `${BLUE}1a` }}
        >
          {group.from ? (
            <ArrowRight size={12} style={{ color: BLUE }} />
          ) : (
            <Folder size={12} style={{ color: BLUE }} />
          )}
        </span>
        {/* La etiqueta es un nombre corto; el tooltip dice la carpeta real. */}
        <Tip label={group.dir} className="font-mono text-micro break-all" align="start">
          <span className="min-w-0 flex-1 truncate text-[12px] font-semibold text-foreground">
            {label}
          </span>
        </Tip>
        <span className="flex-none text-micro text-muted-foreground tabular-nums">
          {pluralize(group.files.length, 'file')} · {formatBytes(group.bytes)}
        </span>
      </button>

      {open && (
        <div className="mt-0.5 mb-1.5 ml-5 flex flex-col gap-0.5 border-l border-line pt-0.5 pl-4">
          {visible.map((file) => (
            <div key={file.name} className="flex min-w-0 items-center gap-2">
              <span className="min-w-0 flex-1 font-mono text-micro break-all text-muted-foreground">
                {file.name}
              </span>
              <span className="flex-none text-micro text-muted-foreground tabular-nums">
                {formatBytes(file.bytes)}
              </span>
            </div>
          ))}
          {group.files.length > visible.length && (
            <span className="text-micro text-muted-foreground">
              and {group.files.length - visible.length} more in this folder
            </span>
          )}
        </div>
      )}
    </div>
  );
};

// Lo que la restauración exacta BORRARÍA: archivos de la carpeta de partidas que
// la versión elegida no tiene. Mismo tope por lista que los grupos del plan.
const RemovedFiles = ({ files }: { files: string[] }): React.JSX.Element => {
  const visible = files.slice(0, MAX_FILES_PER_GROUP);
  return (
    <div
      className="rounded-sm border px-3 py-2.5"
      style={{ borderColor: `${RED}40`, background: `${RED}0d` }}
    >
      <div className="text-micro font-semibold" style={{ color: RED }}>
        Will be deleted · {pluralize(files.length, 'file')}
      </div>
      <div className="mt-1.5 flex max-h-40 flex-col gap-0.5 overflow-y-auto">
        {visible.map((file) => (
          <span key={file} className="font-mono text-micro break-all text-muted-foreground">
            {file}
          </span>
        ))}
        {files.length > visible.length && (
          <span className="text-micro text-muted-foreground">
            and {files.length - visible.length} more
          </span>
        )}
      </div>
    </div>
  );
};

// El plan real, tal cual lo devuelve ludusavi: cada archivo con su ruta
// final y de dónde sale. Es lo que hace que confirmar sea una decisión
// informada en vez de un acto de fe.
//
// La raíz común de todas las carpetas se dice UNA vez, como cabecera del
// panel, y cada fila muestra solo su tramo propio. Antes, seis filas
// repetían el mismo prefijo kilométrico truncado y lo único que las
// distinguía quedaba cortado por la derecha.
const Plan = ({ plan }: { plan: RestoreResult }): React.JSX.Element => {
  const groups = groupPlan(plan.files);
  const root = commonRoot(groups.map((group) => group.dir));
  const labelOf = (dir: string): string =>
    root ? (dir.toLowerCase() === root.toLowerCase() ? '/' : dir.slice(root.length + 1)) : dir;

  return (
    <div className="flex flex-col gap-2.5">
      {plan.warnings.map((warning) => (
        <div
          key={warning}
          className="flex items-start gap-1.75 rounded-sm px-3 py-2 text-micro leading-relaxed"
          style={{ background: `${AMBER}12`, color: AMBER }}
        >
          <TriangleAlert size={13} className="mt-0.5 flex-none" />
          <span>{warning}</span>
        </div>
      ))}

      {plan.removedFiles.length > 0 && <RemovedFiles files={plan.removedFiles} />}

      {plan.files.length === 0 ? (
        <div className="rounded-sm border border-border bg-bone/[0.02] px-3 py-2.5 text-[12px] text-muted-foreground">
          Nothing to write — this backup matches what&apos;s already on disk.
        </div>
      ) : (
        <div className="overflow-hidden rounded-sm border border-border bg-bone/[0.02]">
          {/* Cabecera: la carpeta madre + los totales, con el mismo lavado de
              color que las cabeceras de card. Es la respuesta a "¿dónde va a
              escribir?" en una sola línea. */}
          <div
            className="flex items-center gap-2.5 border-b px-3 py-2.5"
            style={{
              background: `linear-gradient(120deg, ${BLUE}14, transparent 65%)`,
              borderColor: `${BLUE}1f`,
            }}
          >
            <span
              className="flex h-7 w-7 flex-none items-center justify-center rounded-sm"
              style={{ background: `${BLUE}24`, border: `1px solid ${BLUE}3d` }}
            >
              <FolderDown size={14} style={{ color: BLUE }} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-micro font-semibold" style={{ color: `${BLUE}b3` }}>
                Writes into
              </div>
              {/* dir=rtl + truncate: una ruta se corta por la IZQUIERDA, que
                  es donde está lo que menos distingue — el final es lo que
                  importa. El bdi evita que el rtl reordene los segmentos. */}
              <Tip label={root || undefined} className="font-mono text-micro break-all">
                <div
                  className="truncate font-mono text-micro text-foreground"
                  style={{ direction: 'rtl', textAlign: 'left' }}
                >
                  <bdi>{root || 'Several places on this PC'}</bdi>
                </div>
              </Tip>
            </div>
            <div className="flex-none text-right">
              <div className="text-[12.5px] font-extrabold tabular-nums" style={{ color: BLUE }}>
                {formatBytes(plan.totalBytes)}
              </div>
              <div className="text-micro text-muted-foreground tabular-nums">
                {pluralize(plan.files.length, 'file')}
                {groups.length > 1 && ` · ${groups.length} folders`}
              </div>
            </div>
          </div>

          <div className="flex max-h-56 flex-col gap-0.5 overflow-y-auto px-1.5 py-1.5">
            {groups.map((group) => (
              <PlanGroupRow
                key={group.dir}
                group={group}
                label={labelOf(group.dir)}
                soloGroup={groups.length === 1}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
