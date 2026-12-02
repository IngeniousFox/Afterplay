import {
  Check,
  ChevronDown,
  Eye,
  EyeOff,
  FolderOpen,
  HardDriveDownload,
  PlugZap,
  Save,
  Upload,
} from 'lucide-react';
import { Select } from '@base-ui/react/select';
import { useEffect, useRef, useState } from 'react';
import type {
  CredentialsValues,
  SaveStorageProvider,
  StorageCheck,
  StorageMigrationProgress,
} from '../../../../shared/types';
import { useCredentials, useSaveStorageProvider, useSyncFailure } from '../../hooks/settings';
import {
  useExportCredentials,
  useImportCredentials,
  useSetCredentials,
} from '../../hooks/credentialsEdit';
import {
  useCheckKey,
  useCheckStorage,
  useKeyHealth,
  useStorageCheck,
} from '../../hooks/storageCheck';
import {
  isCheckableKey,
  KEY_SERVICES,
  keyStateWords,
  type KeyService,
  type KeyState,
} from '../../../../shared/keyHealth';
import { plainIpcError } from '../../lib/ipcError';
import { fieldLabelClass, textInputClass } from '../library/add-game/styles';
import { expandClass, floatingPanelClass } from '../../lib/styles';
import { cn } from '../../lib/utils';
import { Tip } from '../ui/tip';
import {
  buttonSize,
  focusRingInset,
  iconButtonClass,
  primaryButtonClass,
  secondaryButtonClass,
  textLinkClass,
} from '../shell/controls';
import { Link } from 'react-router-dom';
import { settingsPath } from './SettingsSections';
import { SegmentedControl } from '../ui/segmented-control';
import { SettingsCard, SettingsNotice, StatusLine } from './SettingsCard';

type CredentialsSectionProps = {
  // Primer arranque sin credenciales de IGDB: el grupo de IGDB nace
  // desplegado (RootLayout decide cuándo, vía la navegación a Integrations).
  spotlight: boolean;
};

type FieldKey = keyof CredentialsValues;

// Las claves se agrupan POR SERVICIO, no en una lista plana: cada servicio
// necesita un número distinto de claves (IGDB 2, SGDB 1, Turso 2...) y con
// todas sueltas la sección se convertía en un muro de inputs que crece cada
// vez que se integra algo nuevo. Agrupadas, un servicio nuevo cuesta UNA
// fila plegada, no N campos a la vista.
//
// El nombre del servicio va en la cabecera del grupo, así que las etiquetas
// de dentro no lo repiten ("API key", no "SteamGridDB API key").
type ServiceId = 'igdb' | 'sgdb' | 'turso' | 'storage' | 'anthropic' | 'steam' | 'ra';

type CredentialField = { key: FieldKey; label: string };

const R2_FIELDS: CredentialField[] = [
  { key: 'r2AccountId', label: 'Account ID' },
  { key: 'r2Bucket', label: 'Bucket' },
  { key: 'r2AccessKeyId', label: 'Access key ID' },
  { key: 'r2SecretAccessKey', label: 'Secret access key' },
];

const S3_FIELDS: CredentialField[] = [
  { key: 's3Endpoint', label: 'Endpoint URL' },
  { key: 's3Region', label: 'Region' },
  { key: 's3Bucket', label: 'Bucket' },
  { key: 's3AccessKeyId', label: 'Access key ID' },
  { key: 's3SecretAccessKey', label: 'Secret access key' },
  { key: 's3AddressingMode', label: 'Addressing' },
];

const S3_ADDRESSING_OPTIONS = [
  { value: 'path', label: 'Path style' },
  { value: 'virtual', label: 'Virtual host style' },
];

const storageReady = (creds: CredentialsValues, provider: SaveStorageProvider): boolean =>
  provider === 'cloudflare'
    ? Boolean(creds.r2AccountId && creds.r2Bucket && creds.r2AccessKeyId && creds.r2SecretAccessKey)
    : Boolean(
        creds.s3Endpoint &&
        creds.s3Region &&
        creds.s3Bucket &&
        creds.s3AccessKeyId &&
        creds.s3SecretAccessKey,
      );

type Service = {
  id: ServiceId;
  label: string;
  detail: string;
  // REC-21: the page where the key is made, by its name on that site (text,
  // no link), and which field is which.
  where: string;
  fieldsHint: string;
  fields: CredentialField[];
  // Un servicio solo está listo con TODAS sus claves — IGDB y Turso necesitan
  // las dos suyas, media configuración no sirve de nada.
  isReady: (creds: CredentialsValues, provider: SaveStorageProvider) => boolean;
  // Hidden services are not drawn, but their keys stay in the draft (see
  // FIELD_KEYS) so Save keys writes them back untouched instead of wiping them.
  hidden?: boolean;
};

const SERVICES: Service[] = [
  {
    id: 'igdb',
    label: 'IGDB',
    detail: 'Game search, covers & metadata',
    where:
      'the Twitch developer console (dev.twitch.tv/console) → Applications → Register your application',
    fieldsHint:
      'IGDB uses Twitch accounts. The client ID is shown on your application’s page; the client secret appears when you press New Secret there.',
    fields: [
      { key: 'twitchClientId', label: 'Twitch client ID' },
      { key: 'twitchClientSecret', label: 'Twitch client secret' },
    ],
    isReady: (creds) => Boolean(creds.twitchClientId && creds.twitchClientSecret),
  },
  {
    id: 'sgdb',
    label: 'SteamGridDB',
    detail: 'Covers & heroes',
    where:
      'SteamGridDB → your profile → Preferences → API (steamgriddb.com/profile/preferences/api)',
    fieldsHint: 'One key: the API key shown on that page once you are signed in.',
    fields: [{ key: 'steamGridDbApiKey', label: 'API key' }],
    isReady: (creds) => Boolean(creds.steamGridDbApiKey),
  },
  {
    id: 'storage',
    label: 'Cloud saves',
    detail: 'Cloudflare R2 · optional',
    where: 'the Cloudflare dashboard (dash.cloudflare.com) → R2 → Manage API tokens',
    fieldsHint:
      'The account ID is on the R2 overview page; the bucket is one you create there; the access key ID and secret access key are shown once, when you create an API token with read and write access to that bucket.',
    // Ambos juegos de campos viven en el borrador para que alternar el
    // selector no borre credenciales del destino que no está a la vista.
    fields: [...R2_FIELDS, ...S3_FIELDS],
    isReady: storageReady,
  },
  {
    id: 'anthropic',
    label: 'Anthropic',
    // Everything that reads ANTHROPIC_API_KEY in the main (INT-H1): Talk
    // (companion/talkApp), Ask your library (askLibrary/interpret), player DNA
    // (playerDna/generate), trivia (curiosities) and the monthly and yearly
    // stories (memories).
    detail: 'Talk, Ask your library, player DNA, trivia · optional',
    where: 'the Anthropic Console (console.anthropic.com) → API keys → Create key',
    fieldsHint: 'One key, starting with sk-ant-. It is shown only once, when you create it.',
    fields: [{ key: 'anthropicApiKey', label: 'API key' }],
    isReady: (creds) => Boolean(creds.anthropicApiKey),
  },
  {
    id: 'steam',
    label: 'Steam',
    detail: 'Achievements · optional',
    where: 'Steam’s Web API key page (steamcommunity.com/dev/apikey)',
    fieldsHint:
      'The API key is the one that page gives you. The SteamID64 is the 17-digit number of your Steam profile, shown in your account details.',
    // El SteamID64 es opcional dentro del opcional: la key sola ya trae el
    // catálogo de logros de cualquier juego; el ID solo hace falta para leer
    // TUS desbloqueos de juegos de tu cuenta (y exige perfil con "detalles
    // de juego" en público). isReady con la key basta.
    fields: [
      { key: 'steamApiKey', label: 'API key' },
      { key: 'steamUserId64', label: 'SteamID64 (for your unlocks)' },
    ],
    isReady: (creds) => Boolean(creds.steamApiKey),
  },
  {
    id: 'ra',
    label: 'RetroAchievements',
    detail: 'Retro console achievements · optional',
    where: 'RetroAchievements → Settings → Keys (retroachievements.org/settings)',
    fieldsHint:
      'The username is your RetroAchievements name; the Web API key is in the Keys section of that page.',
    // Los dos o nada: la key autentica la API, pero sin usuario no se sabe
    // DE QUIÉN leer los desbloqueos — media configuración no trae nada.
    fields: [
      { key: 'raUsername', label: 'Username' },
      { key: 'raApiKey', label: 'Web API key' },
    ],
    isReady: (creds) => Boolean(creds.raUsername && creds.raApiKey),
  },
  {
    id: 'turso',
    // La base de la 1.x. La 2.0 ya no sincroniza por aquí, pero el corte de
    // la migración (main/migration/legacyCutover.ts) todavía LEE estas dos
    // claves para hablar con la base antigua. No se pintan, pero siguen en el
    // borrador para que guardar no las borre; desaparecen con el resto de
    // Turso (AFTERPLAY-2.0.md, Apéndice C).
    hidden: true,
    label: 'Turso (1.x)',
    detail: 'Old cloud database · only read while moving from 1.x',
    where: 'turso.tech',
    fieldsHint: '',
    fields: [
      { key: 'databaseUrl', label: 'Database URL' },
      { key: 'databaseAuthToken', label: 'Auth token' },
    ],
    isReady: (creds) => Boolean(creds.databaseUrl && creds.databaseAuthToken),
  },
];

// Derivado de SERVICES y no escrito a mano: el borrador, la siembra y el
// guardado deben incluir incluso las claves del destino que está oculto.
// El cast es la contrapartida de Object.fromEntries, que devuelve un índice ancho.
const FIELD_KEYS = SERVICES.flatMap((service) => service.fields.map((field) => field.key));

// Lo que se pinta: todo menos los servicios ocultos.
const VISIBLE_SERVICES = SERVICES.filter((service) => !service.hidden);

const draftFrom = (read: (key: FieldKey) => string): Record<FieldKey, string> =>
  Object.fromEntries(FIELD_KEYS.map((key) => [key, read(key)])) as Record<FieldKey, string>;

const EMPTY_DRAFT = draftFrom(() => '');

const destinationKey = (provider: SaveStorageProvider, values: CredentialsValues): string =>
  provider === 'cloudflare'
    ? JSON.stringify([provider, values.r2AccountId?.trim(), values.r2Bucket?.trim()])
    : JSON.stringify([
        provider,
        values.s3Endpoint?.trim().replace(/\/$/, '').toLowerCase(),
        values.s3Bucket?.trim(),
      ]);

const destinationLabel = (provider: SaveStorageProvider, values: CredentialsValues): string =>
  provider === 'cloudflare'
    ? `Cloudflare R2 · ${values.r2Bucket ?? 'no bucket'}`
    : `S3 · ${values.s3Endpoint ?? 'no server'} · ${values.s3Bucket ?? 'no bucket'}`;

// The services whose key state lives in shared/keyHealth.ts (all but cloud
// saves, which has its own reachability check).
const asKeyService = (id: ServiceId): KeyService | null =>
  (KEY_SERVICES as readonly string[]).includes(id) ? (id as KeyService) : null;

// Los tres botones del traslado son SECUNDARIOS: la acción principal de esta
// sección sigue siendo Save keys (el único primario).
const transferButtonClass = cn(secondaryButtonClass, buttonSize.md);

// Lo que desbloquea cada servicio, para el panel lateral (estados-ajustes-
// integrations.png): la respuesta a "¿necesito esta clave?" sin abrir nada.
const UNLOCKS: Record<ServiceId, string> = {
  igdb: 'Searching the catalog to add games, with their covers, summaries, ratings and release dates. Without it games are added by hand, with their title only',
  sgdb: 'Covers and heroes',
  storage: 'Save backups in your own bucket',
  anthropic:
    'Talk, Ask your library, your player DNA, game trivia, and the monthly and yearly stories',
  steam: 'Achievements and Steam reviews',
  ra: 'Achievements on retro games',
  turso: 'Moving your library over from Afterplay 1.x',
};

// Credenciales de APIs externas, editables sin .env (main/config/credentials
// las guarda cifradas en userData). Sección Integrations de Ajustes: un
// acordeón de servicios (uno abierto a la vez) y, al lado, qué desbloquea
// cada uno y cómo llevarse las claves a otro PC.
export const CredentialsSection = ({ spotlight }: CredentialsSectionProps): React.JSX.Element => {
  const { data: creds } = useCredentials();
  const { data: savedProvider } = useSaveStorageProvider();
  const { data: syncFailure } = useSyncFailure();
  const setCredentials = useSetCredentials();
  const exportCredentials = useExportCredentials();
  const importCredentials = useImportCredentials();
  const { data: storageCheck } = useStorageCheck();
  const checkStorage = useCheckStorage();
  const { data: keyHealth } = useKeyHealth();
  const checkKey = useCheckKey();
  // CLV-H6: why the cloud-save keys were not saved by the last «Save keys»
  // (every other key was). Shown next to the Cloud saves group.
  const [storageProblem, setStorageProblem] = useState<string | null>(null);

  // Acordeón: un servicio abierto a la vez. Rellenar claves es una tarea de
  // uno en uno, y así la sección no crece a lo alto. Si Ajustes se abrió por
  // faltar IGDB (primer arranque), ese grupo ya viene desplegado.
  const [openService, setOpenService] = useState<ServiceId | null>(spotlight ? 'igdb' : null);
  const [showValues, setShowValues] = useState(false);
  const [draft, setDraft] = useState<Record<FieldKey, string>>(EMPTY_DRAFT);
  const [selectedProvider, setSelectedProvider] = useState<SaveStorageProvider>('cloudflare');
  const [seededProvider, setSeededProvider] = useState(false);
  if (savedProvider && !seededProvider) {
    setSeededProvider(true);
    setSelectedProvider(savedProvider);
  }
  // Los valores guardados llegan async — se siembran en el borrador UNA vez
  // (ajustar-estado-durante-render, como EditNotesModal). Tras guardar, la
  // mutation fija la query con lo normalizado y el borrador ya coincide.
  const [seeded, setSeeded] = useState(false);
  if (creds && !seeded) {
    setSeeded(true);
    setDraft(draftFrom((key) => creds[key] ?? ''));
  }
  const [savedFlash, setSavedFlash] = useState(false);
  const [migrationProgress, setMigrationProgress] = useState<StorageMigrationProgress | null>(null);
  const [pendingStorageChange, setPendingStorageChange] = useState<{
    values: CredentialsValues;
    provider: SaveStorageProvider;
    from: string;
    to: string;
  } | null>(null);
  const migrationPromptRef = useRef<HTMLDivElement>(null);
  useEffect(() => window.api.settings.onStorageMigrationProgress(setMigrationProgress), []);
  useEffect(() => {
    if (pendingStorageChange && !setCredentials.isPending)
      migrationPromptRef.current?.scrollIntoView({ block: 'nearest' });
  }, [pendingStorageChange, setCredentials.isPending]);
  // El resultado del traslado (exportar/importar), en su propia línea: son
  // dos gestos que terminan FUERA de la app —un fichero escrito, un fichero
  // leído— y sin decirlo no se ve absolutamente nada. El error se muestra
  // aquí igual que el acierto en vez de dejarlo en la mutation: los dos
  // botones comparten la misma línea de respuesta.
  const [transferFlash, setTransferFlash] = useState<{ text: string; ok: boolean } | null>(null);
  const transferBusy = exportCredentials.isPending || importCredentials.isPending;

  const saveValues = async (
    values: CredentialsValues,
    provider: SaveStorageProvider,
  ): Promise<void> => {
    setSavedFlash(false);
    setMigrationProgress(null);
    setStorageProblem(null);
    try {
      const result = await setCredentials.mutateAsync({ values, provider });
      setPendingStorageChange(null);
      setSavedFlash(true);
      if (result.storageProblem !== null) {
        // The other keys are saved; the destination stays as it was, and its
        // group opens on the reason. The draft keeps what was typed.
        setStorageProblem(result.storageProblem);
        setOpenService('storage');
      }
    } catch {
      // La mutation pinta el error debajo. El proveedor anterior sigue activo.
    }
  };

  const handleSave = async (): Promise<void> => {
    const values = Object.fromEntries(
      FIELD_KEYS.map((key) => [key, draft[key] || null]),
    ) as CredentialsValues;
    const oldProvider = savedProvider ?? 'cloudflare';
    if (
      creds &&
      storageReady(creds, oldProvider) &&
      storageReady(values, selectedProvider) &&
      destinationKey(oldProvider, creds) !== destinationKey(selectedProvider, values)
    ) {
      setPendingStorageChange({
        values,
        provider: selectedProvider,
        from: destinationLabel(oldProvider, creds),
        to: destinationLabel(selectedProvider, values),
      });
      return;
    }
    await saveValues(values, selectedProvider);
  };

  const handleExport = async (): Promise<void> => {
    setTransferFlash(null);
    const directory = await window.api.dialog.pickFolder();
    if (!directory) return;
    try {
      const path = await exportCredentials.mutateAsync(directory);
      setTransferFlash({ text: `Saved to ${path}`, ok: true });
    } catch (error) {
      setTransferFlash({ text: plainIpcError(error), ok: false });
    }
  };

  const handleImport = async (): Promise<void> => {
    setTransferFlash(null);
    const filePath = await window.api.dialog.pickFile();
    if (!filePath) return;
    try {
      const result = await importCredentials.mutateAsync(filePath);
      // El borrador de arriba seguiría enseñando lo de antes: se resiembra
      // con lo importado, que es lo que ya está guardado de verdad. Y el
      // "Saved" del guardado se apaga, que ya no habla de esto.
      setDraft(draftFrom((key) => result.values[key] ?? ''));
      setSavedFlash(false);
      setStorageProblem(null);
      // The provider may have come in the file too (CLV-H8): reseed the switch.
      setSelectedProvider(await window.api.settings.getSaveStorageProvider());
      // CLV-H1: what was left out of the file, and why.
      const skipped = result.skipped
        .map(({ part, reason }) => ` Not imported: ${part}. ${reason}`)
        .join('');
      setTransferFlash({
        text: `Imported ${result.imported} ${result.imported === 1 ? 'key' : 'keys'} — applied immediately.${skipped}`,
        ok: result.skipped.length === 0,
      });
    } catch (error) {
      setTransferFlash({ text: plainIpcError(error), ok: false });
    }
  };

  const provider = savedProvider ?? 'cloudflare';

  return (
    <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
      <SettingsCard
        title="API keys"
        description="Each service unlocks one feature. IGDB is the one that searches the catalog when you add a game (without it, games are added by hand, without covers); every other key is optional. Open a service to add its keys: they save encrypted on this PC and apply right away."
        action={
          <Tip label={showValues ? 'Hide values' : 'Show values'}>
            <button
              type="button"
              onClick={() => setShowValues((current) => !current)}
              aria-label={showValues ? 'Hide values' : 'Show values'}
              aria-pressed={showValues}
              className={iconButtonClass}
            >
              {showValues ? <EyeOff aria-hidden size={16} /> : <Eye aria-hidden size={16} />}
            </button>
          </Tip>
        }
        flush
      >
        {/* Un sync roto se enseña SIEMPRE, arriba del todo. Hoy el main ya no
            lo publica (settings:getSyncFailure responde null desde que el
            sync de Turso salió del escritorio), así que en la práctica no
            aparece; se conserva mientras exista el canal. */}
        {syncFailure && (
          <div className="border-b border-line px-5 py-3.5">
            <SettingsNotice>
              <div className="font-semibold">
                {syncFailure.schemaMismatch
                  ? "Cloud sync is stuck: the remote database doesn't match this one"
                  : syncFailure.walOutOfStep
                    ? 'Cloud sync is stuck: changes from your other devices are not coming in'
                    : 'Cloud sync is failing'}
                {syncFailure.consecutive > 1 && ` · ${syncFailure.consecutive} tries`}
              </div>
              <div className="mt-0.5 font-normal text-dust">
                {syncFailure.schemaMismatch
                  ? 'A table or column is missing on Turso, so nothing new is being uploaded. Retrying will not fix it: the pending migration has to be applied there. Your data is safe locally.'
                  : syncFailure.walOutOfStep
                    ? 'Your changes are still uploading to Turso, but nothing from your other devices can download. Retrying will not fix it: the local copy has to be rebuilt from Turso once.'
                    : 'Your data is safe locally and will upload once the connection recovers.'}
              </div>
              <div className="mt-1 font-mono text-micro font-normal break-all text-dust">
                {syncFailure.message}
              </div>
            </SettingsNotice>
          </div>
        )}

        <ul>
          {VISIBLE_SERVICES.map((service) => {
            const ready = creds ? service.isReady(creds, provider) : false;
            const keyService = asKeyService(service.id);
            const keyState = ready && keyService && keyHealth ? keyHealth[keyService] : null;
            const rejected = keyState === 'rejected';
            const isOpen = openService === service.id;
            const fields =
              service.id === 'storage'
                ? selectedProvider === 'cloudflare'
                  ? R2_FIELDS
                  : S3_FIELDS
                : service.fields;
            return (
              <li
                key={service.id}
                className={cn(
                  'border-t border-line first:border-t-0',
                  isOpen && 'bg-phosphor-tint/40',
                )}
              >
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenService(isOpen ? null : service.id)}
                  className={cn(
                    'flex w-full items-center gap-3 px-5 py-3 text-left transition-colors duration-150 hover:bg-bone/4',
                    focusRingInset,
                  )}
                >
                  <ChevronDown
                    aria-hidden
                    size={15}
                    className={cn(
                      'flex-none text-dust transition-transform duration-150 motion-reduce:transition-none',
                      !isOpen && '-rotate-90',
                    )}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-body font-semibold text-bone">{service.label}</span>
                    <span className="block text-small text-dust">
                      {service.id === 'storage'
                        ? `${provider === 'cloudflare' ? 'Cloudflare R2' : 'S3 compatible'} · backups`
                        : service.detail}
                    </span>
                  </span>
                  <span
                    className={cn(
                      'flex flex-none items-center gap-1.5 text-small font-semibold',
                      rejected ? 'text-live' : ready ? 'text-tube' : 'text-dust',
                    )}
                  >
                    <span
                      aria-hidden
                      className={cn(
                        'size-2 flex-none rounded-full',
                        rejected ? 'bg-live' : ready ? 'bg-tube' : 'border-2 border-dust',
                      )}
                    />
                    {/* «Configured» = saved (CLV-H5); a key the service turned
                        down says so on its own card (V19-7). */}
                    {rejected ? 'Key not accepted' : ready ? 'Configured' : 'Not set'}
                  </span>
                </button>

                {isOpen && (
                  <div className={cn('flex flex-col gap-3.5 px-5 pt-1 pb-5 pl-12', expandClass)}>
                    {service.id === 'storage' && (
                      <SegmentedControl
                        aria-label="Cloud save destination"
                        value={selectedProvider}
                        options={[
                          { value: 'cloudflare', label: 'Cloudflare R2' },
                          { value: 's3', label: 'S3 compatible' },
                        ]}
                        onChange={(next) => {
                          setSelectedProvider(next);
                          setPendingStorageChange(null);
                          setSavedFlash(false);
                        }}
                        className="self-start"
                      />
                    )}
                    {service.id === 'storage' && selectedProvider !== provider && (
                      <p className="text-small text-phosphor">
                        The current destination stays active until saved.
                      </p>
                    )}
                    <div
                      className={
                        service.id === 'storage' || fields.length === 2
                          ? 'grid grid-cols-1 gap-3.5 min-[900px]:grid-cols-2'
                          : 'flex flex-col gap-3.5'
                      }
                    >
                      {fields.map((field) => (
                        <div
                          key={field.key}
                          className={
                            field.key === 's3Endpoint' || field.key === 's3AddressingMode'
                              ? 'min-[900px]:col-span-2'
                              : undefined
                          }
                        >
                          {field.key === 's3AddressingMode' ? (
                            <Select.Root
                              items={S3_ADDRESSING_OPTIONS}
                              value={draft.s3AddressingMode === 'virtual' ? 'virtual' : 'path'}
                              onValueChange={(value) => {
                                if (!value) return;
                                setDraft((current) => ({ ...current, s3AddressingMode: value }));
                                setPendingStorageChange(null);
                                setSavedFlash(false);
                              }}
                            >
                              <Select.Label className={cn(fieldLabelClass, 'block')}>
                                Addressing
                              </Select.Label>
                              <Select.Trigger
                                className={cn(
                                  textInputClass,
                                  'flex items-center justify-between text-left',
                                )}
                              >
                                <Select.Value />
                                <Select.Icon>
                                  <ChevronDown aria-hidden size={15} className="text-dust" />
                                </Select.Icon>
                              </Select.Trigger>
                              <Select.Portal>
                                <Select.Positioner
                                  alignItemWithTrigger={false}
                                  sideOffset={4}
                                  className="isolate z-60"
                                >
                                  <Select.Popup
                                    className={cn(
                                      'w-(--anchor-width) rounded-sm border p-1 outline-hidden',
                                      floatingPanelClass,
                                    )}
                                  >
                                    <Select.List className="flex flex-col gap-0.5">
                                      {S3_ADDRESSING_OPTIONS.map((option) => (
                                        <Select.Item
                                          key={option.value}
                                          value={option.value}
                                          className="flex cursor-default items-center justify-between rounded-xs px-3 py-2 text-small text-bone outline-hidden data-highlighted:bg-bone/7 data-selected:text-phosphor"
                                        >
                                          <Select.ItemText>{option.label}</Select.ItemText>
                                          <Select.ItemIndicator>
                                            <Check
                                              aria-hidden
                                              size={14}
                                              className="text-phosphor"
                                            />
                                          </Select.ItemIndicator>
                                        </Select.Item>
                                      ))}
                                    </Select.List>
                                  </Select.Popup>
                                </Select.Positioner>
                              </Select.Portal>
                            </Select.Root>
                          ) : (
                            <label className="block">
                              <div className={fieldLabelClass}>{field.label}</div>
                              <input
                                type={
                                  showValues ||
                                  field.key === 's3Endpoint' ||
                                  field.key === 's3Region' ||
                                  field.key === 's3Bucket'
                                    ? 'text'
                                    : 'password'
                                }
                                value={draft[field.key]}
                                onChange={(event) => {
                                  setDraft((current) => ({
                                    ...current,
                                    [field.key]: event.target.value,
                                  }));
                                  setPendingStorageChange(null);
                                  setSavedFlash(false);
                                }}
                                autoComplete="off"
                                spellCheck={false}
                                className={cn(textInputClass, 'font-mono')}
                              />
                            </label>
                          )}
                        </div>
                      ))}
                    </div>
                    {service.id === 'storage' && selectedProvider === 's3' && (
                      <p className="text-small text-dust">
                        Path style is recommended for private S3 servers.
                      </p>
                    )}
                    {service.id === 'storage' &&
                      selectedProvider === 's3' &&
                      draft.s3Endpoint.trim().toLowerCase().startsWith('http://') && (
                        <p className="text-small text-phosphor">
                          HTTP sends backup data without transport encryption. Use HTTPS.
                        </p>
                      )}
                    <div className="flex flex-col gap-1 text-small text-dust">
                      <p>
                        Get it at{' '}
                        <span className="text-bone">
                          {service.id === 'storage' && selectedProvider === 's3'
                            ? 'your S3 server’s admin panel'
                            : service.where}
                        </span>
                      </p>
                      <p>
                        {service.id === 'storage' && selectedProvider === 's3'
                          ? 'The endpoint is the server’s address (https://host:port, nothing after it); the region and bucket are the ones set up there; the access key ID and secret access key are a key pair made for Afterplay.'
                          : service.fieldsHint}
                      </p>
                    </div>
                    {service.id === 'storage' && storageProblem && (
                      <StatusLine tone="error">
                        <span data-storage-problem>Not saved — {storageProblem}</span>
                      </StatusLine>
                    )}
                    {keyService && keyState && (
                      <KeyStatus
                        service={keyService}
                        state={keyState}
                        checking={checkKey.isPending && checkKey.variables === keyService}
                        failed={
                          checkKey.isError && checkKey.variables === keyService
                            ? plainIpcError(checkKey.error)
                            : null
                        }
                        onCheck={
                          isCheckableKey(keyService) ? () => checkKey.mutate(keyService) : null
                        }
                      />
                    )}
                    {service.id === 'storage' && ready && selectedProvider === provider && (
                      <StorageReachability
                        check={storageCheck ?? null}
                        checking={checkStorage.isPending}
                        failed={checkStorage.isError ? plainIpcError(checkStorage.error) : null}
                        onCheck={() => checkStorage.mutate()}
                      />
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>

        <div className="flex flex-col gap-3 border-t border-line px-5 py-4">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <button
              type="button"
              onClick={handleSave}
              disabled={setCredentials.isPending}
              className={cn(primaryButtonClass, buttonSize.md)}
            >
              <Save aria-hidden size={15} />
              {setCredentials.isPending
                ? migrationProgress
                  ? 'Migrating…'
                  : 'Saving…'
                : 'Save keys'}
            </button>
            {savedFlash && !setCredentials.isPending && (
              <span className="text-small font-semibold text-tube">
                {storageProblem
                  ? 'Saved every key except Cloud saves — its reason is next to it.'
                  : 'Saved — applied immediately, no restart needed.'}
              </span>
            )}
            {setCredentials.isError && (
              <span className="text-small text-live">
                Couldn&apos;t save — {plainIpcError(setCredentials.error)}
              </span>
            )}
          </div>

          {pendingStorageChange && !setCredentials.isPending && (
            <div ref={migrationPromptRef}>
              <SettingsNotice
                action={
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        void saveValues(pendingStorageChange.values, pendingStorageChange.provider)
                      }
                      className={cn(primaryButtonClass, buttonSize.md)}
                    >
                      Migrate backups and switch
                    </button>
                    <button
                      type="button"
                      onClick={() => setPendingStorageChange(null)}
                      className={cn(secondaryButtonClass, buttonSize.md)}
                    >
                      Cancel
                    </button>
                  </>
                }
              >
                <div className="font-semibold">Move cloud saves to the new destination?</div>
                <div className="mt-1 font-normal text-bone">
                  {pendingStorageChange.from} → {pendingStorageChange.to}
                </div>
                <p className="mt-1.5 font-normal text-dust">
                  Afterplay will copy and verify every object before activating the new destination.
                  The original bucket will remain intact. Close Afterplay on other PCs during the
                  move, then switch each PC before using it again.
                </p>
              </SettingsNotice>
            </div>
          )}
          {setCredentials.isPending && migrationProgress && (
            <div className="text-small text-tube">
              {migrationProgress.phase === 'listing'
                ? 'Checking objects in both buckets…'
                : `${migrationProgress.phase === 'copying' ? 'Copying' : 'Verifying'} ${migrationProgress.completed} of ${migrationProgress.total} objects`}
            </div>
          )}
        </div>
      </SettingsCard>

      <div className="flex min-w-0 flex-col gap-5">
        <SettingsCard title="What each key unlocks" flush>
          <ul>
            {VISIBLE_SERVICES.map((service) => {
              const ready = creds ? service.isReady(creds, provider) : false;
              // CLV-H5, V19-8: saved is not the same as working. A key reads
              // «Working» only once the service accepted it, «Saved, not
              // checked yet» before that; cloud saves once the destination
              // answered a check.
              const keyService = asKeyService(service.id);
              const badge: string | null = !ready
                ? null
                : keyService
                  ? keyStateWords(keyService, keyHealth?.[keyService] ?? 'unchecked').badge
                  : storageCheck?.reachable === true
                    ? 'Working'
                    : storageCheck?.reachable === false
                      ? 'Not reachable'
                      : 'Saved, not checked yet';
              const failing = badge === 'Not reachable' || badge === 'Key not accepted';
              return (
                <li
                  key={service.id}
                  className="flex items-start justify-between gap-3 border-t border-line px-5 py-3 first:border-t-0"
                >
                  <div className="min-w-0">
                    <div className="text-body font-semibold text-bone">{service.label}</div>
                    <div className="text-small text-dust">{UNLOCKS[service.id]}</div>
                  </div>
                  {badge && (
                    <span
                      data-key-badge={service.id}
                      className={cn(
                        'mt-0.5 flex max-w-36 flex-none items-center gap-1.5 text-right text-micro font-semibold',
                        badge === 'Working' ? 'text-tube' : failing ? 'text-live' : 'text-dust',
                      )}
                    >
                      {badge === 'Working' && <Check aria-hidden size={13} />}
                      {badge}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </SettingsCard>

        {/* Llevarse las claves a otro PC: no es parte de rellenar claves, es
            lo que se hace DESPUÉS — y una sola vez por instalación. */}
        <SettingsCard
          title="Moving to another PC?"
          description={
            <>
              Export puts every key above into a single{' '}
              <span className="font-mono text-bone">afterplay-keys.json</span>. On the other one,
              import it here, or just drop it into the app folder and it loads itself on the next
              start. That file is readable, so keep it somewhere safe and delete it when you&apos;re
              done. Your library itself (games, sessions, notes) moves with a backup:{' '}
              <Link to={settingsPath('backups')} data-moving-library-link className={textLinkClass}>
                Moving to another PC, in Backups
              </Link>
              .
            </>
          }
          extra={
            transferFlash && (
              <StatusLine tone={transferFlash.ok ? 'info' : 'error'}>
                <span className="break-all">{transferFlash.text}</span>
              </StatusLine>
            )
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleExport}
              disabled={transferBusy}
              className={transferButtonClass}
            >
              <HardDriveDownload aria-hidden size={15} />
              {exportCredentials.isPending ? 'Exporting…' : 'Export keys'}
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={transferBusy}
              className={transferButtonClass}
            >
              <Upload aria-hidden size={15} />
              {importCredentials.isPending ? 'Importing…' : 'Import from file'}
            </button>
            {/* La ruta de userData no se la sabe nadie de memoria, y sin ella
                el camino automático ("déjalo en la carpeta") no es seguible. */}
            <button
              type="button"
              onClick={() => void window.api.settings.openDataFolder()}
              className={transferButtonClass}
            >
              <FolderOpen aria-hidden size={15} />
              Open app folder
            </button>
          </div>
        </SettingsCard>
      </div>
    </div>
  );
};

// V19-8: what is known about a saved key, on its card: «Saved, not checked
// yet» until a feature (or «Check now», where one free request can try it)
// used it, then «Working» or «didn't accept this key». Anthropic has no
// «Check now»: trying its key would cost money.
const KeyStatus = ({
  service,
  state,
  checking,
  failed,
  onCheck,
}: {
  service: KeyService;
  state: KeyState;
  checking: boolean;
  failed: string | null;
  onCheck: (() => void) | null;
}): React.JSX.Element => {
  const words = keyStateWords(service, state);
  const tone = checking
    ? 'muted'
    : failed !== null || words.tone === 'error'
      ? 'error'
      : words.tone === 'ok'
        ? 'info'
        : 'muted';
  const text = checking
    ? 'Checking the key…'
    : failed !== null
      ? `Couldn’t check it — ${failed}`
      : words.line;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-key-status={service}>
      <StatusLine tone={tone}>
        <span role="status">{text}</span>
      </StatusLine>
      {onCheck && (
        <button
          type="button"
          onClick={onCheck}
          disabled={checking}
          className={cn(secondaryButtonClass, buttonSize.sm, 'mt-1.5')}
        >
          <PlugZap aria-hidden size={14} />
          {state === 'unchecked' && failed === null ? 'Check now' : 'Check again'}
        </button>
      )}
    </div>
  );
};

// CLV-H5: «Configured» on the group means the keys are saved; whether the
// destination answers is this line, «Not checked yet» until the person asks.
// A check is one cheap request (main/saves/r2.ts, checkStorage).
const StorageReachability = ({
  check,
  checking,
  failed,
  onCheck,
}: {
  check: StorageCheck | null;
  checking: boolean;
  failed: string | null;
  onCheck: () => void;
}): React.JSX.Element => {
  const tone = checking
    ? 'muted'
    : failed !== null || check?.reachable === false
      ? 'error'
      : check?.reachable
        ? 'info'
        : 'muted';
  const text = checking
    ? 'Checking the destination…'
    : failed !== null
      ? `Couldn’t check it — ${failed}`
      : check === null
        ? 'Saved, not checked yet: saving keeps the keys, it doesn’t try them.'
        : check.reachable
          ? 'Reachable — the bucket answered with these keys.'
          : `Not reachable — ${check.message}`;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5" data-storage-check>
      <StatusLine tone={tone}>
        <span role="status">{text}</span>
      </StatusLine>
      <button
        type="button"
        onClick={onCheck}
        disabled={checking}
        className={cn(secondaryButtonClass, buttonSize.sm, 'mt-1.5')}
      >
        <PlugZap aria-hidden size={14} />
        {check === null && failed === null ? 'Check now' : 'Check again'}
      </button>
    </div>
  );
};
