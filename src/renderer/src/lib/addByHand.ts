import type { SelectedGame } from '../../../shared/types';

// ADDING A GAME BY HAND (decision of 2026-12-02), its words and its shape.
// Apart from lib/addGame (start-up bundle): only «Add game» and the game page
// notice use these, and both load on demand.

/** The first way in «Add game» without the IGDB keys (the other is the scan). */
export const BY_HAND_TAB = 'Add by hand';

/** The one door, the one word: what «Find it in the catalog» is called everywhere. */
export const FIND_IN_CATALOG = 'Find it in the catalog';

/** The one line of what «by hand» means, with and without the keys. */
export const byHandLine = (igdbReady: boolean): string =>
  igdbReady
    ? `It is added with its title only, without a cover or catalog details. Later, «${FIND_IN_CATALOG}» on its page can fill them in.`
    : `Without your IGDB keys the catalog can’t be searched, so the game is added with its title only. Its cover and catalog details come once the keys are added, from «${FIND_IN_CATALOG}» on its page.`;

/** A selection made by hand: the title, nothing from any catalog. */
export const selectedByHand = (title: string): SelectedGame => ({
  source: { byHand: title.trim() },
  title: title.trim(),
  coverUrl: null,
  releaseYear: null,
  platforms: [],
  genres: [],
  summary: null,
});
