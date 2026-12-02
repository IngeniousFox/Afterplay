import { describeError, redactText } from '../lib/safeLog';

// WHAT THE PERSON READS WHEN A SAVE-BACKUP OPERATION FAILS (PAR-H7).
//
// The errors that reach the Saves tab come from four very different places:
// our own rules ("the game is running"), the save-backup engine, the S3 client
// and Node's sockets. Only the first kind is written for a person. The others
// carry channel names, IP addresses and ports, parser messages or Spanish log
// text, and before this module they were shown raw.
//
// `SavesUserError` marks a message that is already a plain sentence: it goes
// through untouched. Everything else is classified (engine missing, no
// network, credentials turned down, missing bucket) and replaced by a sentence
// that says what happened and what to do. Anything unrecognised gets a generic
// sentence; the real detail stays in the log, where `describeError` puts it.

/** An error whose message is already a sentence for the person. */
export class SavesUserError extends Error {
  constructor(message: string, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'SavesUserError';
  }
}

export const ENGINE_MISSING_MESSAGE =
  "The save-backup engine isn't available in this install — an antivirus may have quarantined it. Restore it from your antivirus quarantine or reinstall Afterplay, then try again.";

export const NETWORK_MESSAGE =
  "Couldn't reach your cloud storage. Check your internet connection and try again.";

// The keys live in Settings → Integrations (Cloud saves), not in Saves.
export const CREDENTIALS_MESSAGE =
  'Your cloud storage turned down the saved credentials. Check them in Settings → Integrations.';

// V19-9: a valid key whose user may not do this (S3 «AccessDenied»: the
// signature was fine, the permission is missing). Retyping the keys would not
// help, so the sentence says what is missing and where it is given.
export const PERMISSION_MESSAGE =
  "Your cloud storage accepted the saved key, but that user isn't allowed to do this in the bucket. Give it read and write access there, or use a key that has it.";

export const BUCKET_MISSING_MESSAGE =
  "The bucket set in Settings → Integrations doesn't exist. Check its name there.";

export const GENERIC_MESSAGE =
  'Something went wrong with the save backup. Try again, and restart Afterplay if it keeps happening.';

const NETWORK_CODES = new Set([
  'ECONNREFUSED',
  'ECONNRESET',
  'ECONNABORTED',
  'ETIMEDOUT',
  'ENOTFOUND',
  'EAI_AGAIN',
  'ENETUNREACH',
  'ENETDOWN',
  'EHOSTUNREACH',
  'EPIPE',
  'ESOCKETTIMEDOUT',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_SOCKET',
]);

const NETWORK_NAMES = new Set([
  'NetworkingError',
  'TimeoutError',
  'RequestTimeout',
  'RequestTimeoutException',
]);

const CREDENTIAL_NAMES = new Set([
  'InvalidAccessKeyId',
  'SignatureDoesNotMatch',
  'Forbidden',
  'Unauthorized',
  'InvalidToken',
  'ExpiredToken',
]);

// V19-9: S3 answers «AccessDenied» only after it checked the signature: the key
// is good, its user lacks the permission. Told apart from the codes above.
const PERMISSION_NAMES = new Set(['AccessDenied', 'AllAccessDisabled', 'AccountProblem']);

const isPermission = (link: ErrorLike): boolean =>
  PERMISSION_NAMES.has(text(link.name)) || PERMISSION_NAMES.has(text(link.code));

type ErrorLike = {
  name?: unknown;
  message?: unknown;
  code?: unknown;
  syscall?: unknown;
  cause?: unknown;
  $metadata?: { httpStatusCode?: unknown };
};

const asErrorLike = (value: unknown): ErrorLike | null =>
  typeof value === 'object' && value !== null ? (value as ErrorLike) : null;

// The error and its causes, outermost first. The S3 SDK wraps the socket error.
const chainOf = (error: unknown): ErrorLike[] => {
  const chain: ErrorLike[] = [];
  let current = asErrorLike(error);
  while (current && chain.length < 5 && !chain.includes(current)) {
    chain.push(current);
    current = asErrorLike(current.cause);
  }
  return chain;
};

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

// "connect EACCES 10.0.0.2:443", "getaddrinfo ENOTFOUND host", "socket hang up".
const NETWORK_TEXT =
  /\b(connect E[A-Z]+|getaddrinfo|socket hang up|network ?error|fetch failed)\b/i;

const isNetwork = (link: ErrorLike): boolean =>
  NETWORK_CODES.has(text(link.code)) ||
  NETWORK_NAMES.has(text(link.name)) ||
  (text(link.code) === 'EACCES' && text(link.syscall) === 'connect') ||
  NETWORK_TEXT.test(text(link.message));

const isCredentials = (link: ErrorLike): boolean => {
  const status = link.$metadata?.httpStatusCode;
  return CREDENTIAL_NAMES.has(text(link.name)) || status === 401 || status === 403;
};

/** The sentence a person reads for a failed save-backup operation. */
export const savesUserMessage = (error: unknown): string => {
  const chain = chainOf(error);
  const outer = chain[0];
  if (error instanceof SavesUserError) return redactText(error.message);
  if (typeof error === 'string') return GENERIC_MESSAGE;
  if (!outer) return GENERIC_MESSAGE;
  if (chain.some((link) => text(link.name) === 'LudusaviUnavailableError')) {
    return ENGINE_MISSING_MESSAGE;
  }
  if (chain.some(isNetwork)) return NETWORK_MESSAGE;
  if (chain.some(isPermission)) return PERMISSION_MESSAGE;
  if (chain.some(isCredentials)) return CREDENTIALS_MESSAGE;
  if (chain.some((link) => text(link.name) === 'NoSuchBucket')) return BUCKET_MISSING_MESSAGE;
  // Errors from other modules that are already written for the person (the
  // install-identity guard, the machine identity file) keep their sentence.
  if (
    text(outer.name) === 'DuplicateIdentityError' ||
    text(outer.name) === 'MachineIdentityError'
  ) {
    return redactText(text(outer.message));
  }
  return GENERIC_MESSAGE;
};

// ── «CHECK NOW» ON THE DESTINATION (CLV-H5) ────────────────────────────────
// The person is looking at the keys they just typed, so each sentence names
// the field to look at.
export const CHECK_NETWORK_MESSAGE =
  "Couldn't reach the server. Check the address (the endpoint or the account ID) and your internet connection.";
export const CHECK_CREDENTIALS_MESSAGE =
  'The server turned down the access key. Check the access key ID and the secret access key.';
export const CHECK_PERMISSION_MESSAGE =
  "The server accepted the access key, but its user isn't allowed to use that bucket. Give it read and write access there.";
export const CHECK_BUCKET_MESSAGE =
  "The server answered, but that bucket doesn't exist there. Check the bucket name.";
export const CHECK_GENERIC_MESSAGE =
  "The server answered with an error Afterplay doesn't recognise. Check the address and the bucket.";

/** The sentence for a failed reachability check of the cloud-save destination. */
export const storageCheckMessage = (error: unknown): string => {
  const chain = chainOf(error);
  if (chain.some(isNetwork)) return CHECK_NETWORK_MESSAGE;
  if (chain.some(isPermission)) return CHECK_PERMISSION_MESSAGE;
  if (chain.some(isCredentials)) return CHECK_CREDENTIALS_MESSAGE;
  if (
    chain.some(
      (link) => text(link.name) === 'NoSuchBucket' || link.$metadata?.httpStatusCode === 404,
    )
  ) {
    return CHECK_BUCKET_MESSAGE;
  }
  return CHECK_GENERIC_MESSAGE;
};

/**
 * Runs a save-backup task and, if it fails, logs the detail and rethrows an
 * error whose message is only the plain sentence.
 */
export const withPlainSavesErrors = async <T>(
  label: string,
  task: () => Promise<T> | T,
): Promise<T> => {
  try {
    return await task();
  } catch (error) {
    const plain = savesUserMessage(error);
    if (!(error instanceof SavesUserError)) console.warn(`[saves] ${label}:`, describeError(error));
    throw new SavesUserError(plain, { cause: error });
  }
};
