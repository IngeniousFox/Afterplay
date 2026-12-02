import { z } from 'zod';
import {
  PLAYER_DNA_ATTRIBUTES,
  PLAYER_DNA_ICONS,
  type PlayerDnaPreviousReading,
  type PlayerDnaProfile,
} from '../../shared/playerDna';
import type { PlayerDnaFingerprint } from './summary';

// El formato del fichero de caché del ADN (player-dna.json), puro para
// probarlo sin Electron. La lectura y la escritura viven en cache.ts.
//
//   v1  el perfil (arquetipo, rasgos, dato curioso, cierre).
//   v2  + la ficha de personaje (`profile.sheet`, opcional: un perfil del
//       prompt v1 sigue leyéndose) y la lectura anterior (`previous`), para
//       el «since last reading» al regenerar.
//
// Un fichero v1 se sigue leyendo (sin ficha ni lectura anterior): así el
// perfil de siempre no desaparece al actualizar, solo sale desactualizado.

const FILE_VERSION = 2;

export type PlayerDnaCacheEntry = {
  generatedAt: Date;
  model: string;
  promptVersion: number;
  fingerprint: PlayerDnaFingerprint;
  profile: PlayerDnaProfile;
  previous?: PlayerDnaPreviousReading | null;
};

const factSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.number(),
  unit: z.enum(['hours', 'minutes', 'percent', 'count', 'days', 'money', 'ratio', 'clock', 'year']),
  // P2-H5: the currency of a money fact. Optional: older readings have none (EUR).
  currency: z.string().optional(),
});

const rivalSchema = z.object({
  kind: z.enum(['genre', 'game']),
  name: z.string(),
  coverUrl: z.string().nullable(),
  fact: factSchema,
  secondary: factSchema.nullable(),
  title: z.string(),
  text: z.string(),
});

const sheetSchema = z.object({
  attributes: z.array(
    z.object({
      id: z.enum(PLAYER_DNA_ATTRIBUTES),
      score: z.number().nullable(),
      fact: factSchema.nullable(),
      flavor: z.string(),
    }),
  ),
  level: z.object({
    level: z.number(),
    totalHours: z.number(),
    levelStartHours: z.number(),
    nextLevelHours: z.number(),
  }),
  details: z.object({
    byHour: z.array(z.number()),
    byWeekday: z.array(z.number()),
    sessionBuckets: z.array(z.number()),
    libraryFinishRate: z.number().nullable(),
    libraryDropRate: z.number().nullable(),
    genres: z.array(
      z.object({
        slug: z.string(),
        name: z.string(),
        hours: z.number(),
        share: z.number(),
        games: z.number(),
        finishRate: z.number().nullable(),
        dropRate: z.number().nullable(),
      }),
    ),
    topShares: z.array(z.number()),
    longestStreak: z.number().nullable(),
  }),
  signatureGames: z.array(
    z.object({
      gameId: z.string(),
      title: z.string(),
      coverUrl: z.string().nullable(),
      fact: factSchema,
      caption: z.string(),
    }),
  ),
  nemesis: rivalSchema.nullable(),
  soulmate: rivalSchema.nullable(),
  nextQuest: z
    .object({
      gameId: z.string(),
      title: z.string(),
      coverUrl: z.string().nullable(),
      genres: z.array(z.string()),
      hltbMain: z.number().nullable(),
      text: z.string(),
    })
    .nullable(),
});

const previousSchema = z.object({
  generatedAt: z.string(),
  archetype: z.string(),
  attributes: z
    .array(z.object({ id: z.enum(PLAYER_DNA_ATTRIBUTES), score: z.number().nullable() }))
    .nullable(),
  level: z.number().nullable(),
});

const fileSchema = z.object({
  version: z.union([z.literal(1), z.literal(FILE_VERSION)]),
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
    sheet: sheetSchema.optional(),
  }),
  previous: previousSchema.nullable().optional(),
});

const toDate = (raw: string): Date | null => {
  const date = new Date(raw);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** El contenido del fichero → la entrada, o null si no es válido. Puro. */
export const parsePlayerDnaCache = (raw: string): PlayerDnaCacheEntry | null => {
  try {
    const parsed = fileSchema.safeParse(JSON.parse(raw));
    if (!parsed.success) return null;
    const generatedAt = toDate(parsed.data.generatedAt);
    if (!generatedAt) return null;
    const { model, promptVersion, fingerprint, profile } = parsed.data;
    const rawPrevious = parsed.data.previous ?? null;
    const previousAt = rawPrevious ? toDate(rawPrevious.generatedAt) : null;
    const previous: PlayerDnaPreviousReading | null =
      rawPrevious && previousAt ? { ...rawPrevious, generatedAt: previousAt } : null;
    // Sin `sheet`, la clave no se pone (un perfil v1 queda igual que antes).
    const { sheet, ...base } = profile;
    return {
      generatedAt,
      model,
      promptVersion,
      fingerprint,
      profile: sheet ? { ...base, sheet } : base,
      previous,
    };
  } catch {
    return null;
  }
};

export const serializePlayerDnaCache = (entry: PlayerDnaCacheEntry): string =>
  JSON.stringify(
    {
      version: FILE_VERSION,
      ...entry,
      generatedAt: entry.generatedAt.toISOString(),
      previous: entry.previous
        ? { ...entry.previous, generatedAt: entry.previous.generatedAt.toISOString() }
        : null,
    },
    null,
    2,
  );

/** Lo que se guarda de la lectura actual cuando se escribe una nueva. */
export const toPreviousReading = (entry: PlayerDnaCacheEntry): PlayerDnaPreviousReading => ({
  generatedAt: entry.generatedAt,
  archetype: entry.profile.archetype,
  attributes: entry.profile.sheet?.attributes.map(({ id, score }) => ({ id, score })) ?? null,
  level: entry.profile.sheet?.level.level ?? null,
});
