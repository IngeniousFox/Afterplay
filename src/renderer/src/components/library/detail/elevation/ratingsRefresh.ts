import type { RatingsRefreshResult } from '../../../../../../shared/types';

// LO QUE DICE EL ⟳ DE «What people say» al acabar. Puro: se prueba solo.
//
// INT-H3 (v13): cuando Steam contestaba mal (un 429, un 5xx) el % se quedaba
// como estaba y el aviso decía «Ratings updated.», así que un fallo de Steam
// no se veía nunca. Ahora se dice, una vez, en el mismo aviso.

export type RatingsRefreshNotice = { tone: 'success' | 'info' | 'error'; text: string };

const STEAM_FAILED = "Steam didn't answer, so its % is as it was.";

export const ratingsRefreshNotice = (
  refreshed: RatingsRefreshResult | null,
): RatingsRefreshNotice => {
  if (!refreshed) return { tone: 'error', text: "This game isn't in the library anymore." };
  const { ratings: fresh, steam } = refreshed;
  if (fresh === null) {
    if (steam === 'updated')
      return { tone: 'info', text: "Steam reviews updated — IGDB doesn't list this game anymore." };
    if (steam === 'failed')
      return {
        tone: 'error',
        text: "IGDB doesn't list this game anymore and Steam didn't answer, so ratings are as they were.",
      };
    return {
      tone: 'info',
      text: "This game isn't in IGDB's catalog anymore — ratings kept as they were.",
    };
  }
  const igdbEmpty = fresh.ratingCritics === null && fresh.ratingUsers === null;
  if (steam === 'failed') {
    return {
      tone: 'error',
      text: igdbEmpty
        ? `No ratings on IGDB yet. ${STEAM_FAILED}`
        : `Ratings updated from IGDB. ${STEAM_FAILED}`,
    };
  }
  if (igdbEmpty && steam !== 'updated')
    return { tone: 'info', text: 'No ratings for this game yet.' };
  return {
    tone: 'success',
    text: steam === 'updated' ? 'Ratings updated from IGDB and Steam.' : 'Ratings updated.',
  };
};
