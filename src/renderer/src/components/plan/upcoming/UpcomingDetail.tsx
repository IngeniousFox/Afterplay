import { Check, Play, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  UPCOMING_PLATFORMS,
  formatUpcomingDate,
  type UpcomingRelease,
} from '../../../../../shared/upcoming';
import { GameCover } from '../../GameCover';
import { TiltCover, TiltGlare } from '../../fx/TiltCover';
import { buttonSize, primaryButtonClass, secondaryButtonClass } from '../../shell/controls';
import { Tip } from '../../ui/tip';
import {
  detailHeadline,
  platformLabel,
  type Affinity,
  type Headline,
  type Ownership,
} from './upcomingView';

// El panel de la derecha: todo lo que se sabe del lanzamiento elegido, de
// dónde sale cada dato y las dos acciones (añadirlo al Plan y ver el tráiler).

const headlineText = (headline: Headline): { big: string; sub: string | null } => {
  switch (headline.kind) {
    case 'countdown':
      return {
        big:
          headline.days === 0
            ? 'Out today'
            : headline.days === 1
              ? 'Tomorrow'
              : `${headline.days} days`,
        sub: `${formatUpcomingDate(headline.date, 'day')} on ${platformLabel(headline.platform)}`,
      };
    case 'scored':
      return { big: `Scored ${headline.rating}`, sub: `${headline.ratingCount} ratings on IGDB` };
    case 'released':
      return {
        big: 'Released',
        sub: headline.ratingCount > 0 ? `${headline.ratingCount} ratings on IGDB` : null,
      };
    case 'vague':
      return { big: headline.label, sub: null };
  }
};

const sourceLine = (release: UpcomingRelease): string => {
  if (release.steamOnly) return 'From the Steam store only: IGDB did not list it.';
  return release.steamAppId !== null
    ? 'From IGDB, completed with the Steam store.'
    : 'From IGDB. Not on Steam.';
};

export const UpcomingDetail = ({
  release,
  today,
  affinity,
  ownership,
  canAdd,
  onAdd,
  onTrailer,
}: {
  release: UpcomingRelease;
  today: number;
  affinity: Affinity;
  ownership: Ownership;
  /** Por qué no se puede añadir (null si se puede). */
  canAdd: string | null;
  onAdd: () => void;
  onTrailer: () => void;
}): React.JSX.Element => {
  const { big, sub } = headlineText(detailHeadline(release, today));
  const tags = release.steamTags.length > 0 ? release.steamTags : release.genres;
  const hits = new Set(affinity.tagHits);
  const dates = [...release.dates].sort(
    (a, b) => UPCOMING_PLATFORMS.indexOf(a.platform) - UPCOMING_PLATFORMS.indexOf(b.platform),
  );

  return (
    <article aria-label={`${release.title} details`} data-upcoming-detail={release.id}>
      <TiltCover className="w-full max-w-44 rounded-md">
        <span className="relative block aspect-3/4 overflow-hidden rounded-md border border-line-strong bg-raised">
          <GameCover url={release.coverUrl} className="h-full w-full" iconSize={32} />
          <TiltGlare />
        </span>
      </TiltCover>

      <h2 className="mt-3.5 font-display text-[30px] leading-[0.96] font-extrabold text-bone">
        {release.title}
      </h2>
      {(release.developer || release.collection) && (
        <p className="mt-1 text-small text-dust">
          {[release.developer, release.collection ? `${release.collection.name} series` : null]
            .filter(Boolean)
            .join(' · ')}
        </p>
      )}

      <p className="mt-3.5 font-display text-[30px] leading-none font-bold text-phosphor tabular-nums">
        {big}
      </p>
      {sub && <p className="mt-0.5 text-small text-dust tabular-nums">{sub}</p>}

      {tags.length > 0 && (
        <ul aria-label="Tags" className="mt-3 flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <li
              key={tag}
              className={cn(
                'rounded-xs border px-2 py-px text-micro',
                hits.has(tag) ? 'border-phosphor text-phosphor' : 'border-line-strong text-dust',
              )}
            >
              {tag}
            </li>
          ))}
        </ul>
      )}
      {affinity.tagHits.length > 0 && (
        <p className="mt-2.5 text-small text-phosphor">
          Shares {affinity.tagHits.join(', ')} with your most played tags.
        </p>
      )}
      {affinity.saga && release.collection && (
        <p className="mt-1.5 text-small text-phosphor">
          You have a game from the {release.collection.name} series.
        </p>
      )}

      {release.summary && <p className="mt-3 text-body text-bone/88">{release.summary}</p>}

      <dl className="mt-3.5 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3.5 gap-y-1.25 text-body">
        {dates.map((date) => (
          <Fact key={date.platform} label={platformLabel(date.platform)}>
            <span className="tabular-nums">{formatUpcomingDate(date.date, date.precision)}</span>
            {date.port && <span className="ml-1.5 text-micro text-dust">Port</span>}
            {date.platform === 'pc' && date.source === 'steam' && (
              <span className="ml-1.5 text-micro text-dust">Steam date</span>
            )}
          </Fact>
        ))}
        {release.steamWishlistRank !== null && (
          <Fact label="Wishlists">#{release.steamWishlistRank} on Steam</Fact>
        )}
        {release.hype > 0 && <Fact label="Hype">{release.hype} on IGDB</Fact>}
        {release.steamReviews && (
          <Fact label="Steam">
            {release.steamReviews.percentPositive}% positive of{' '}
            {release.steamReviews.count.toLocaleString('en-US')}
          </Fact>
        )}
        <Fact label="Trailer">{release.trailerVideoId ? 'Available' : 'None yet'}</Fact>
        {release.hasDemo && <Fact label="Demo">Playable now on Steam</Fact>}
      </dl>

      <div className="mt-4 flex flex-wrap gap-2">
        {ownership !== null ? (
          <span
            className={cn(
              secondaryButtonClass,
              buttonSize.md,
              'cursor-default border-phosphor bg-transparent text-phosphor hover:border-phosphor hover:bg-transparent active:scale-100',
            )}
          >
            <Check aria-hidden size={15} />
            {ownership === 'plan' ? 'In your Plan' : 'In your library'}
          </span>
        ) : (
          // Deshabilitado no recibe el ratón: el porqué va en un envoltorio.
          <Tip label={canAdd}>
            <span className="inline-flex">
              <button
                type="button"
                onClick={onAdd}
                disabled={canAdd !== null}
                className={cn(primaryButtonClass, buttonSize.md)}
              >
                <Plus aria-hidden size={15} />
                Add to Plan
              </button>
            </span>
          </Tip>
        )}
        {release.trailerVideoId && (
          <button
            type="button"
            onClick={onTrailer}
            className={cn(secondaryButtonClass, buttonSize.md)}
          >
            <Play aria-hidden size={14} />
            Watch trailer
          </button>
        )}
      </div>
      {canAdd !== null && ownership === null && (
        <p className="mt-2 text-micro text-dust">{canAdd}</p>
      )}

      <p className="mt-3.5 text-micro text-dust">{sourceLine(release)}</p>
    </article>
  );
};

const Fact = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}): React.JSX.Element => (
  <>
    <dt className="text-dust">{label}</dt>
    <dd className="m-0 text-bone">{children}</dd>
  </>
);
