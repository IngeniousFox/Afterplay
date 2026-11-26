import { sanitizeTalkSettings, type TalkSettings } from '../../shared/companion';
import { getConfigValue, setConfigValue } from '../config/store';

// El ajuste Talk (§15.10), por PC y sin sincronizar: vive en config.json como
// el resto de preferencias de este PC. Siempre se lee saneado.

export const getTalkSettings = (): TalkSettings => sanitizeTalkSettings(getConfigValue('talk'));

/** Aplica un parche, lo guarda saneado y devuelve el resultado. */
export function setTalkSettings(patch: Partial<TalkSettings>): TalkSettings {
  const next = sanitizeTalkSettings({ ...getTalkSettings(), ...patch });
  setConfigValue('talk', next);
  return next;
}
