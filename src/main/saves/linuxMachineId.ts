import { createHmac } from 'node:crypto';

// The Linux counterpart of Windows' MachineGuid for the install fingerprint
// (saves/machine.ts, §12.6): /etc/machine-id, or the older D-Bus copy. It
// changes when the system is reinstalled, not when the PC or the account is
// renamed. machine-id(5) asks applications not to use or store the raw value,
// so what comes back is an app-specific hash of it, the way
// sd_id128_get_machine_app_specific() does it.

export const LINUX_MACHINE_ID_FILES = ['/etc/machine-id', '/var/lib/dbus/machine-id'] as const;

const MACHINE_ID = /^[0-9a-f]{32}$/;

// A fixed, Afterplay-only key: the same machine always gives the same value.
const APP_KEY = 'afterplay-install-fingerprint';

/**
 * The fingerprint read from the first machine-id file that holds a valid id,
 * or null (no file, unreadable, empty: systemd leaves it empty or
 * "uninitialized" on a first boot). `readFile` returns the file's text or
 * throws.
 */
export const readLinuxMachineFingerprint = (readFile: (path: string) => string): string | null => {
  for (const path of LINUX_MACHINE_ID_FILES) {
    let text: string;
    try {
      text = readFile(path);
    } catch {
      continue;
    }
    const id = text.trim().toLowerCase();
    if (!MACHINE_ID.test(id)) continue;
    return `machine-id:${createHmac('sha256', APP_KEY).update(id).digest('hex').slice(0, 32)}`;
  }
  return null;
};
