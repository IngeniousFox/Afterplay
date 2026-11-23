import type {
  DhAchievement,
  DhDatePrecision,
  DhPlanEntry,
  DhPlaythrough,
  DhPurchase,
  DhSession,
  DhStateEvent,
  DhStateType,
} from '../types';

// Datos SINTÉTICOS para los tests de los cálculos D-H. Nada personal.

let next = 1;
const id = (prefix: string): string => `${prefix}${next++}`;

export const at = (iso: string): Date => new Date(iso);

export const ev = (
  type: DhStateType,
  iso: string,
  precision: DhDatePrecision = 'day',
): DhStateEvent => ({ type, occurredAt: at(iso), precision });

export const pt = (overrides: Partial<DhPlaythrough> & { gameId: string }): DhPlaythrough => ({
  id: overrides.id ?? id('p'),
  title: overrides.title ?? `Game ${overrides.gameId}`,
  measuredHours: 0,
  manualHours: 0,
  manualYear: null,
  events: [],
  origin: 'Purchased',
  platform: 'Steam',
  endless: false,
  isEmulated: false,
  ...overrides,
});

export const buy = (
  gameId: string,
  amount: number,
  iso: string,
  overrides: Partial<DhPurchase> = {},
): DhPurchase => ({
  id: id('s'),
  gameId,
  amount,
  occurredAt: at(iso),
  type: 'purchase',
  precision: 'day',
  ...overrides,
});

export const session = (
  gameId: string,
  iso: string,
  minutes: number,
  overrides: Partial<DhSession> = {},
): DhSession => ({
  id: id('x'),
  gameId,
  gameTitle: `Game ${gameId}`,
  startedAt: at(iso),
  durationSec: minutes * 60,
  deviceId: 'desk',
  deviceName: 'Desktop',
  deviceKind: 'desktop',
  measured: true,
  ...overrides,
});

export const ach = (
  gameId: string,
  iso: string,
  overrides: Partial<DhAchievement> = {},
): DhAchievement => ({
  id: id('a'),
  gameId,
  gameTitle: `Game ${gameId}`,
  name: `Feat ${next}`,
  unlockedAt: at(iso),
  dateReliable: true,
  globalPercent: 50,
  sessionId: null,
  ...overrides,
});

export const plan = (gameId: string, overrides: Partial<DhPlanEntry> = {}): DhPlanEntry => ({
  gameId,
  title: `Game ${gameId}`,
  hltbMainHours: 10,
  pinned: false,
  ...overrides,
});
