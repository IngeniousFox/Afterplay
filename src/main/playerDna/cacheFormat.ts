import { z } from 'zod';
import { PLAYER_DNA_ICONS, type PlayerDnaProfile } from '../../shared/playerDna';
import type { PlayerDnaFingerprint } from './summary';

// El formato del fichero de caché del ADN (player-dna.json), puro para
// probarlo sin Electron. La lectura y la escritura viven en cache.ts.

const FILE_VERSION = 1;

export type PlayerDnaCacheEntry = {
  generatedAt: Date;
  model: string;
  promptVersion: number;
  fingerprint: PlayerDnaFingerprint;
  profile: PlayerDnaProfile;
};

const factSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.number(),
  unit: z.enum(['hours', 'minutes', 'percent', 'count', 'days', 'money', 'ratio', 'clock', 'year']),
});

const fileSchema = z.object({
  version: z.literal(FILE_VERSION),
  generatedAt: z.string(),
  model: z.string(),
  promptVersion: z.number(),
  fingerprint: z.object({
    sessionCount: z.number(),
    finishedCount: z.number(),
    droppedCount: z.number(),
  }),
  profile: z.object({
    archetype: z.string(),
    tagline: z.string(),
    traits: z.array(
      z.object({
        title: z.string(),
        body: z.string(),
        icon: z.enum(PLAYER_DNA_ICONS),
        fact: factSchema,
      }),
    ),
    closingLine: z.string(),
    didYouKnow: z.object({ text: z.string(), fact: factSchema }).nullable(),
  }),
});

/** El contenido del fichero → la entrada, o null si no es válido. Puro. */
export const parsePlayerDnaCache = (raw: string): PlayerDnaCacheEntry | null => {
  try {
    const parsed = fileSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    const generatedAt = new Date(parsed.data.generatedAt);
    if (Number.isNaN(generatedAt.getTime())) return null;
    const { model, promptVersion, fingerprint, profile } = parsed.data;
    return { generatedAt, model, promptVersion, fingerprint, profile };
  } catch {
    return null;
  }
};

export const serializePlayerDnaCache = (entry: PlayerDnaCacheEntry): string =>
  JSON.stringify(
    { version: FILE_VERSION, ...entry, generatedAt: entry.generatedAt.toISOString() },
    null,
    2,
  );
