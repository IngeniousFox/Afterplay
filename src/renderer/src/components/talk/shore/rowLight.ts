import { daysBetween } from '../desk';

// LA LUZ DE CADA CHARLA (Talk, «Other nights»). Cada charla anterior lleva una
// luz pequeña que se apaga con el tiempo: brillante hoy, naranja ayer, rojo
// apagado esta semana y gris antes. La que contesta ahora late; la que acabó
// mientras mirabas otra se queda brillante hasta que la abres. Puro: se prueba
// solo.

export type RowLight = 'pulse' | 'bright' | 'orange' | 'dull' | 'grey';

export function rowLightOf({
  lastActivityAt,
  now,
  answering,
  unread,
}: {
  lastActivityAt: Date;
  now: Date;
  answering: boolean;
  unread: boolean;
}): RowLight {
  if (answering) return 'pulse';
  if (unread) return 'bright';
  const days = daysBetween(lastActivityAt, now);
  if (days <= 0) return 'bright';
  if (days === 1) return 'orange';
  if (days < 7) return 'dull';
  return 'grey';
}
