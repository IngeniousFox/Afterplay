import type { SteamAppIdLookup } from '../../../../../shared/types';

// V19-5: what the Steam App ID editor says once the id is saved and the Steam
// store has been asked about it. The id is saved in every case; the sentence
// says what is known about it, never «saved» alone when the lookup failed.
export const steamAppIdSavedWords = (
  appId: number,
  lookup: SteamAppIdLookup,
): { tone: 'success' | 'warning'; message: string } => {
  switch (lookup) {
    case 'found':
      return { tone: 'success', message: 'Steam App ID saved' };
    case 'not_found':
      return {
        tone: 'warning',
        message: `Steam App ID saved, but the Steam store has no page for ${appId}. Check the number.`,
      };
    case 'unreachable':
      return {
        tone: 'warning',
        message:
          'Steam App ID saved, but Afterplay couldn’t reach Steam to look it up. It will try again on the next refresh.',
      };
  }
};
