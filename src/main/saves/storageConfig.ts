import type { CredentialsValues, SaveStorageProvider } from '../../shared/types';

export type StorageTarget = {
  provider: SaveStorageProvider;
  endpoint: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
  // No contiene secretos; se compara para detectar cambios de servidor o bucket.
  identity: string;
};

const nonEmpty = (value: string | null | undefined): string => value?.trim() ?? '';

const ADDRESSING_PROBLEM = 'S3 addressing must be “path” or “virtual”.';

const normalizeEndpoint = (raw: string): string => {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error('Enter a valid S3 endpoint URL.');
  }
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    !url.hostname ||
    url.username ||
    url.password ||
    url.pathname !== '/' ||
    url.search ||
    url.hash
  ) {
    throw new Error('The S3 endpoint must be an HTTP(S) server URL without a path or query.');
  }
  return url.origin;
};

export const storageTargetFrom = (
  provider: SaveStorageProvider,
  values: Partial<CredentialsValues>,
): StorageTarget | null => {
  if (provider === 'cloudflare') {
    const accountId = nonEmpty(values.r2AccountId);
    const bucket = nonEmpty(values.r2Bucket);
    const accessKeyId = nonEmpty(values.r2AccessKeyId);
    const secretAccessKey = nonEmpty(values.r2SecretAccessKey);
    if (!accountId || !bucket || !accessKeyId || !secretAccessKey) return null;
    const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;
    return {
      provider,
      endpoint,
      region: 'auto',
      bucket,
      accessKeyId,
      secretAccessKey,
      forcePathStyle: false,
      identity: JSON.stringify([provider, endpoint.toLowerCase(), bucket]),
    };
  }

  const rawEndpoint = nonEmpty(values.s3Endpoint);
  const region = nonEmpty(values.s3Region);
  const bucket = nonEmpty(values.s3Bucket);
  const accessKeyId = nonEmpty(values.s3AccessKeyId);
  const secretAccessKey = nonEmpty(values.s3SecretAccessKey);
  if (!rawEndpoint || !region || !bucket || !accessKeyId || !secretAccessKey) return null;
  const endpoint = normalizeEndpoint(rawEndpoint);
  // «Path» written by hand in a keys file, or synced from an older PC, means
  // path: the case never mattered to anyone but this check (PAR-15).
  const addressing = nonEmpty(values.s3AddressingMode).toLowerCase() || 'path';
  if (addressing !== 'path' && addressing !== 'virtual') {
    throw new Error(ADDRESSING_PROBLEM);
  }
  return {
    provider,
    endpoint,
    region,
    bucket,
    accessKeyId,
    secretAccessKey,
    forcePathStyle: addressing === 'path',
    identity: JSON.stringify([provider, endpoint.toLowerCase(), bucket]),
  };
};

export const storageTargetFromEnv = (provider: SaveStorageProvider): StorageTarget | null =>
  storageTargetFrom(provider, {
    r2AccountId: process.env.R2_ACCOUNT_ID,
    r2Bucket: process.env.R2_BUCKET,
    r2AccessKeyId: process.env.R2_ACCESS_KEY_ID,
    r2SecretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    s3Endpoint: process.env.S3_ENDPOINT,
    s3Region: process.env.S3_REGION,
    s3Bucket: process.env.S3_BUCKET,
    s3AccessKeyId: process.env.S3_ACCESS_KEY_ID,
    s3SecretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
    s3AddressingMode: process.env.S3_ADDRESSING_MODE,
  });

export const destinationChanged = (from: StorageTarget | null, to: StorageTarget | null): boolean =>
  from?.identity !== to?.identity;

// ── ONE VALIDATION FOR THE STORAGE KEYS (CLV-H1, CLV-H6) ────────────────────
//
// The form (settings:setCredentials), «Import from file» and the keys file
// dropped in the data folder all pass the storage block through here before
// anything is written. A block with a problem is not written at all (what was
// saved before stays), the rest of the keys are, and the person is told which
// part was skipped and why. Before this, only the form checked: an imported
// endpoint with a path was saved, and from then on every Saves call threw.

export const STORAGE_KEYS: Record<SaveStorageProvider, readonly (keyof CredentialsValues)[]> = {
  cloudflare: ['r2AccountId', 'r2Bucket', 'r2AccessKeyId', 'r2SecretAccessKey'],
  s3: [
    's3Endpoint',
    's3Region',
    's3Bucket',
    's3AccessKeyId',
    's3SecretAccessKey',
    's3AddressingMode',
  ],
};

export const STORAGE_CREDENTIAL_KEYS: readonly (keyof CredentialsValues)[] = [
  ...STORAGE_KEYS.cloudflare,
  ...STORAGE_KEYS.s3,
];

export const isStorageCredentialKey = (key: keyof CredentialsValues): boolean =>
  STORAGE_CREDENTIAL_KEYS.includes(key);

// The words of the form (CredentialsSection.tsx), so a missing field is named
// the way the person sees it.
const FIELD_LABELS: Partial<Record<keyof CredentialsValues, string>> = {
  r2AccountId: 'Account ID',
  r2Bucket: 'Bucket',
  r2AccessKeyId: 'Access key ID',
  r2SecretAccessKey: 'Secret access key',
  s3Endpoint: 'Endpoint URL',
  s3Region: 'Region',
  s3Bucket: 'Bucket',
  s3AccessKeyId: 'Access key ID',
  s3SecretAccessKey: 'Secret access key',
};

export const PROVIDER_LABELS: Record<SaveStorageProvider, string> = {
  cloudflare: 'Cloudflare R2',
  s3: 'S3 compatible',
};

// A Cloudflare account ID becomes the host name of the endpoint: anything
// else than letters, digits and dashes would point somewhere else.
const R2_ACCOUNT_ID = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

/**
 * What is wrong with the values of one destination, whether or not it is
 * complete: an endpoint that is not a server address, an addressing mode that
 * does not exist, an account ID that is not one. null when nothing is.
 */
export const storageFieldsProblem = (
  provider: SaveStorageProvider,
  values: Partial<CredentialsValues>,
): string | null => {
  if (provider === 'cloudflare') {
    const accountId = nonEmpty(values.r2AccountId);
    if (accountId && !R2_ACCOUNT_ID.test(accountId)) {
      return 'The R2 account ID is the one in your Cloudflare dashboard: only letters, digits and dashes.';
    }
    return null;
  }
  const endpoint = nonEmpty(values.s3Endpoint);
  if (endpoint) {
    try {
      normalizeEndpoint(endpoint);
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  }
  const addressing = nonEmpty(values.s3AddressingMode).toLowerCase();
  if (addressing && addressing !== 'path' && addressing !== 'virtual') return ADDRESSING_PROBLEM;
  return null;
};

/** The fields a destination still needs before it can be used, by their labels. */
export const storageMissingFields = (
  provider: SaveStorageProvider,
  values: Partial<CredentialsValues>,
): string[] =>
  STORAGE_KEYS[provider]
    .filter((key) => FIELD_LABELS[key] !== undefined && !nonEmpty(values[key]))
    .map((key) => FIELD_LABELS[key] as string);

/** «Fill in Access key ID and Secret access key to use Cloudflare R2.» */
export const storageIncompleteProblem = (
  provider: SaveStorageProvider,
  values: Partial<CredentialsValues>,
): string | null => {
  const missing = storageMissingFields(provider, values);
  if (missing.length === 0) return null;
  const list =
    missing.length === 1
      ? missing[0]
      : `${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]}`;
  return `Fill in ${list} to use ${PROVIDER_LABELS[provider]}.`;
};

/**
 * «Save keys» (CLV-H6): whether the cloud-save keys change, the reason they
 * cannot be saved (null if they can), and the keys to save in any case —
 * every other key as typed, the cloud-save keys as they were.
 */
export const planStorageSave = (
  input: CredentialsValues,
  current: CredentialsValues,
  provider: SaveStorageProvider,
  currentProvider: SaveStorageProvider,
): { changed: boolean; problem: string | null; withoutStorage: CredentialsValues } => {
  const same = (a: string | null | undefined, b: string | null | undefined): boolean =>
    (a?.trim() || null) === (b?.trim() || null);
  const changed =
    provider !== currentProvider ||
    STORAGE_CREDENTIAL_KEYS.some((key) => !same(input[key], current[key]));
  const withoutStorage = { ...input };
  for (const key of STORAGE_CREDENTIAL_KEYS) withoutStorage[key] = current[key];
  const problem = changed
    ? (storageFieldsProblem('cloudflare', input) ??
      storageFieldsProblem('s3', input) ??
      (provider !== currentProvider ? storageIncompleteProblem(provider, input) : null))
    : null;
  return { changed, problem, withoutStorage };
};

/**
 * The addressing an S3 destination really uses: what was chosen, in lower
 * case, or path (the default) once there is an endpoint; null without one.
 * The export writes it so another PC restores the same setup (CLV-H8).
 */
export const effectiveAddressingMode = (values: Partial<CredentialsValues>): string | null => {
  const addressing = nonEmpty(values.s3AddressingMode).toLowerCase();
  return addressing || (nonEmpty(values.s3Endpoint) ? 'path' : null);
};

/** A provider name as written in a keys file, or null if it is not one. */
export const parseStorageProvider = (raw: string | undefined): SaveStorageProvider | null => {
  const value = nonEmpty(raw).toLowerCase();
  return value === 'cloudflare' || value === 's3' ? value : null;
};
