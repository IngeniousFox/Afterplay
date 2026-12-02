import { AlertTriangle } from 'lucide-react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import {
  humanizeShortcut,
  overlayShortcutProblem,
  SHORTCUT_RECORDING_HINT,
} from '../../../../shared/overlayShortcut';
import {
  useOverlayEnabled,
  useOverlayShortcut,
  useOverlayShortcutStatus,
  useSetOverlayEnabled,
  useSetOverlayShortcut,
} from '../../hooks/settings';
import { buttonSize, secondaryButtonClass } from '../shell/controls';
import { Switch } from '../ui/switch';
import { SettingsCard, SettingsRow } from './SettingsCard';

// Ajustes del overlay in-game (OVERLAY.md §12): toggle maestro (off por
// defecto, §14.13) + atajo configurable con la colisión A LA VISTA — si otro
// programa tiene el atajo, esta pantalla lo dice; fallar en silencio está
// prohibido por diseño (§6.1).

// Del KeyboardEvent al accelerator de Electron, sin juzgarlo: qué combos
// valen lo decide overlayShortcutProblem (shared), que también explica por
// qué no vale uno (AJU-H1). null mientras solo hay modificadores pulsados.
const acceleratorFrom = (event: React.KeyboardEvent): string | null => {
  const key = event.key;
  if (key === 'Control' || key === 'Shift' || key === 'Alt' || key === 'Meta') return null;

  const parts: string[] = [];
  if (event.ctrlKey) parts.push('CommandOrControl');
  if (event.altKey) parts.push('Alt');
  if (event.metaKey) parts.push('Super');
  if (event.shiftKey) parts.push('Shift');

  // Por el código físico, no por el carácter: con Shift, «A» llega como «A» y
  // «1» como «!», y la tecla es la misma.
  const code = event.code;
  if (key === ' ' || code === 'Space') parts.push('Space');
  else if (/^Key[A-Z]$/.test(code)) parts.push(code.slice(3));
  else if (/^Digit[0-9]$/.test(code)) parts.push(code.slice(5));
  else if (/^F([1-9]|1[0-9]|2[0-4])$/.test(key)) parts.push(key);
  else if (/^[a-z]$/i.test(key)) parts.push(key.toUpperCase());
  else if (/^[0-9]$/.test(key)) parts.push(key);
  else parts.push(key);

  return parts.join('+');
};

export const OverlaySection = (): React.JSX.Element => {
  const { data: enabled = false } = useOverlayEnabled();
  const { data: shortcut = '' } = useOverlayShortcut();
  const { data: status = 'inactive' } = useOverlayShortcutStatus();
  const setEnabled = useSetOverlayEnabled();
  const setShortcut = useSetOverlayShortcut();
  const [recording, setRecording] = useState(false);
  // El último combo rechazado y por qué, a la vista hasta que se grabe otro.
  const [refused, setRefused] = useState<{ combo: string; reason: string } | null>(null);

  return (
    <SettingsCard
      title="In-game overlay"
      description="A Steam-style layer over your game: live session timer, achievements at a glance and a quick note. Summon it with the shortcut, or the Guide button on your controller, which games can't see."
      flush
    >
      <SettingsRow
        labelId="settings-overlay-enabled"
        label="Show the overlay in games"
        control={
          <Switch
            checked={enabled}
            onCheckedChange={(next) => setEnabled.mutate(next)}
            aria-labelledby="settings-overlay-enabled"
          />
        }
      />
      {enabled && (
        <SettingsRow
          label="Shortcut"
          description="Works only while a game is running. Click the combo and press a new one with Ctrl, Alt or Win to change it."
          control={
            <button
              type="button"
              onClick={() => setRecording(true)}
              onBlur={() => setRecording(false)}
              aria-describedby={refused ? 'settings-overlay-refused' : undefined}
              onKeyDown={(event) => {
                if (!recording) return;
                event.preventDefault();
                event.stopPropagation();
                if (event.key === 'Escape') {
                  setRecording(false);
                  return;
                }
                const accelerator = acceleratorFrom(event);
                if (!accelerator) return;
                const problem = overlayShortcutProblem(accelerator);
                if (problem) {
                  // Se sigue grabando: el siguiente combo puede ser el bueno.
                  setRefused({ combo: humanizeShortcut(accelerator), reason: problem });
                  return;
                }
                setRefused(null);
                setShortcut.mutate(accelerator);
                setRecording(false);
              }}
              className={cn(
                secondaryButtonClass,
                buttonSize.md,
                'tabular-nums',
                recording &&
                  'border-phosphor bg-phosphor-tint text-phosphor hover:bg-phosphor-tint',
              )}
            >
              {recording ? 'Press a combo…' : humanizeShortcut(shortcut)}
            </button>
          }
        >
          {/* AJU-H7: while recording, what is needed is always on screen, so a
              key that does nothing (a modifier alone, an arrow) is explained
              instead of looking like it never arrived. */}
          {recording && !refused && (
            <div data-shortcut-hint className="mt-1.5 text-small text-dust">
              {SHORTCUT_RECORDING_HINT}
            </div>
          )}
          {refused && (
            <div
              id="settings-overlay-refused"
              role="status"
              data-shortcut-refused
              className="mt-1.5 flex items-start gap-1.5 text-small font-semibold text-phosphor"
            >
              <AlertTriangle aria-hidden size={13} className="mt-0.5 flex-none" />
              <span className="min-w-0">
                {refused.combo} was not saved. {refused.reason}
              </span>
            </div>
          )}
          {status === 'conflict' && (
            <div className="mt-1.5 flex items-center gap-1.5 text-small font-semibold text-phosphor">
              <AlertTriangle aria-hidden size={13} className="flex-none" />
              Shortcut in use by another app. Pick a different combo.
            </div>
          )}
        </SettingsRow>
      )}
    </SettingsCard>
  );
};
