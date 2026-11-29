import { Hash, HardDrive, Pencil, RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import type { GameDetail } from '../../../../../../shared/types';
import { useCuriosities } from '../../../../hooks/curiosities';
import { useRefreshGameRatings } from '../../../../hooks/external';
import { formatBytes, formatCount } from '../../../../lib/format';
import { resolveRatings } from '../../../../lib/ratings';
import { formatRelease } from '../../../../lib/releaseDate';
import { focusRing } from '../../../shell/controls';
import { Tip } from '../../../ui/tip';
import { SagaSection } from '../SagaSection';
import { ScreenshotsCarousel } from '../ScreenshotsCarousel';
import { SteamAppIdEditor } from '../SteamAppIdEditor';
import { mostPeopleTake } from './sentences';

// «WHAT IT IS» Y «WHAT PEOPLE SAY», compartidos por la ficha de un juego que
// tienes y la de uno del Plan. Lo de catálogo en frases de etiqueta y valor
// (hecho por, salió, géneros, cómo lo etiqueta la gente, la serie), el Steam
// App ID que se puede corregir, dónde está instalado, cuánto tarda la gente
// con su botón discreto de volver a preguntar, las capturas y la saga; y lo
// que opina el mundo en tres cifras grandes, con sus curiosidades.

export const SectionTitle = ({
  children,
  id,
  className,
}: {
  children: React.ReactNode;
  id?: string;
  className?: string;
}): React.JSX.Element => (
  <h2
    id={id}
    className={cn(
      'mb-2 font-display text-title leading-[1.05] font-bold tracking-[0.3px] text-bone',
      className,
    )}
  >
    {children}
  </h2>
);

const quietIconButton = cn(
  'inline-flex size-9 flex-none items-center justify-center rounded-sm text-dust transition-colors duration-150 hover:bg-bone/[0.07] hover:text-bone disabled:cursor-default disabled:hover:bg-transparent',
  focusRing,
);

const Row = ({
  label,
  children,
}: {
  label: string;
  children: React.ReactNode;
}): React.JSX.Element => (
  <div className="contents">
    <dt className="pt-0.5 text-small text-dust">{label}</dt>
    <dd className="m-0 min-w-0 text-[14.5px] leading-5 text-bone [overflow-wrap:anywhere]">
      {children}
    </dd>
  </div>
);

export const WhatItIs = ({
  game,
  owned,
  hideTimes = false,
  hideRelease = false,
  withSaga = true,
  wide = false,
}: {
  game: GameDetail;
  owned: boolean;
  /** La página ya enseña lo que tarda la gente (la calle del Plan): que no salga dos veces. */
  hideTimes?: boolean;
  /** La página ya dice cuándo salió (el panel del Plan). */
  hideRelease?: boolean;
  /** La saga, debajo; la ficha del Plan la lleva aparte, a todo el ancho. */
  withSaga?: boolean;
  /**
   * En una columna que puede ser ancha (el centro del Plan): cuando lo es (por
   * su propio ancho), la sinopsis a la izquierda y los hechos a su derecha, y
   * las capturas debajo, a todo lo ancho.
   */
  wide?: boolean;
}): React.JSX.Element => {
  const [editingSteamId, setEditingSteamId] = useState(false);
  const series = game.igdbCollections?.map((c) => c.name) ?? [];
  const take = mostPeopleTake({
    main: game.hltbMain,
    extras: game.hltbMainExtras,
    full: game.hltbCompletionist,
  });
  return (
    <section aria-labelledby="what-it-is" className={cn('min-w-0', wide && '@container/what')}>
      <SectionTitle id="what-it-is">What it is</SectionTitle>
      <div
        data-what-it-is-body
        className={cn(
          wide &&
            '@min-[820px]/what:grid @min-[820px]/what:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] @min-[820px]/what:items-start @min-[820px]/what:gap-x-10',
        )}
      >
        {game.summary && (
          <p className="max-w-[70ch] text-lead leading-[25px] text-bone/90">{game.summary}</p>
        )}
        <dl
          className={cn(
            'mt-5 grid grid-cols-[minmax(0,128px)_minmax(0,1fr)] items-baseline gap-x-4 gap-y-2',
            wide && '@min-[820px]/what:mt-1',
          )}
        >
          {game.developer && <Row label="Made by">{game.developer}</Row>}
          {game.publisher && game.publisher !== game.developer && (
            <Row label="Published by">{game.publisher}</Row>
          )}
          {!hideRelease && formatRelease(game) && <Row label="Released">{formatRelease(game)}</Row>}
          {game.genres && game.genres.length > 0 && (
            <Row label="Genres">{game.genres.join(', ')}</Row>
          )}
          {game.steamTags && game.steamTags.length > 0 && (
            <Row label="People tag it">{game.steamTags.map((tag) => tag.name).join(', ')}</Row>
          )}
          {series.length > 0 && (
            <Row label="Part of">
              {series.length === 1 ? `the ${series[0]} series` : series.join(', ')}
            </Row>
          )}
          {game.officialPlatforms && game.officialPlatforms.length > 0 && (
            <Row label="Out on">{game.officialPlatforms.join(', ')}</Row>
          )}
          {!game.endless && !hideTimes && (
            <Row label="How long people take">{take ?? 'Nobody has timed it yet'}</Row>
          )}
          <Row label="Steam App ID">
            <button
              type="button"
              onClick={() => setEditingSteamId(true)}
              aria-label="Edit Steam App ID"
              className={cn(
                '-my-2 inline-flex min-h-9 items-center gap-2 rounded-sm px-2 -ml-2 text-left transition-colors duration-150 hover:bg-bone/[0.06]',
                focusRing,
              )}
            >
              <Hash size={13} className="flex-none text-dust" />
              <span className="tabular-nums">{game.steamAppId ?? 'Not set'}</span>
              <Pencil size={12} className="flex-none text-dust" />
            </button>
          </Row>
          {owned && game.installDirectory && (
            <Row label="Installed at">
              <span className="font-mono text-small">{game.installDirectory}</span>
              {game.installSizeBytes !== null && (
                <span className="ml-2 inline-flex items-center gap-1 text-small text-dust tabular-nums">
                  <HardDrive size={11} aria-hidden />
                  {formatBytes(game.installSizeBytes)}
                </span>
              )}
            </Row>
          )}
        </dl>
      </div>
      {game.igdbId !== null && (
        <div className="mt-9">
          <ScreenshotsCarousel igdbId={game.igdbId} />
        </div>
      )}
      {withSaga && (
        <div className="mt-9 empty:hidden">
          <SagaSection game={game} />
        </div>
      )}
      {editingSteamId && <SteamAppIdEditor game={game} onClose={() => setEditingSteamId(false)} />}
    </section>
  );
};

const Figure = ({
  value,
  label,
  small,
}: {
  value: string;
  label: string;
  small: boolean;
}): React.JSX.Element => (
  <li
    data-rating-figure
    className={cn(
      'flex min-w-0 flex-col text-dust',
      small ? 'text-micro leading-4' : 'max-w-[180px] text-[13.5px] leading-[18px]',
    )}
  >
    <b
      className={cn(
        'font-display leading-none font-extrabold text-bone tabular-nums',
        small ? 'mb-1 text-[30px]' : 'text-[48px]',
      )}
    >
      {value}
    </b>
    {label}
  </li>
);

export const WhatPeopleSay = ({
  game,
  inPanel = false,
}: {
  game: GameDetail;
  /** En el panel de trabajo del Overview: compacta, las cifras lado a lado. */
  inPanel?: boolean;
}): React.JSX.Element => {
  const refresh = useRefreshGameRatings();
  const ratings = resolveRatings(game);
  const { data: curiosities } = useCuriosities();
  const own = (curiosities ?? []).filter((c) => c.gameId === game.id);
  const figures: { key: string; value: string; label: string }[] = [];
  if (ratings.critics !== null)
    figures.push({
      key: 'critics',
      value: String(ratings.critics),
      label: `critics, from ${formatCount(ratings.criticsCount)} ${ratings.criticsCount === 1 ? 'review' : 'reviews'}`,
    });
  if (ratings.players !== null)
    figures.push({
      key: 'players',
      value: String(ratings.players),
      label: `players, from ${formatCount(ratings.playersCount)} ${ratings.playersCount === 1 ? 'rating' : 'ratings'}`,
    });
  if (ratings.steam !== null)
    figures.push({
      key: 'steam',
      value: `${ratings.steam}%`,
      label: `positive on Steam, of ${ratings.steamCount.toLocaleString('en-GB')}`,
    });

  return (
    <section aria-labelledby="what-people-say" className="min-w-0">
      <div className={cn('flex items-center gap-1', inPanel && 'mb-2 justify-between')}>
        {inPanel ? (
          <h3 id="what-people-say" className="text-[13.5px] font-semibold text-bone">
            What people say
          </h3>
        ) : (
          <SectionTitle id="what-people-say" className="mb-0">
            What people say
          </SectionTitle>
        )}
        <Tip label="Re-fetch ratings from IGDB and Steam">
          <button
            type="button"
            aria-label="Refresh ratings"
            disabled={refresh.isPending}
            onClick={() =>
              refresh.mutate(game.id, {
                onSuccess: (refreshed) => {
                  if (!refreshed) {
                    toast.error("This game isn't in the library anymore.");
                    return;
                  }
                  const { ratings: fresh, steam } = refreshed;
                  if (fresh === null) {
                    toast.info(
                      steam === 'updated'
                        ? "Steam reviews updated — IGDB doesn't list this game anymore."
                        : "This game isn't in IGDB's catalog anymore — ratings kept as they were.",
                    );
                    return;
                  }
                  if (
                    fresh.ratingCritics === null &&
                    fresh.ratingUsers === null &&
                    steam !== 'updated'
                  ) {
                    toast.info('No ratings for this game yet.');
                    return;
                  }
                  toast.success(
                    steam === 'updated'
                      ? 'Ratings updated from IGDB and Steam.'
                      : 'Ratings updated.',
                  );
                },
                onError: () => toast.error("Couldn't refresh — ratings kept as they were."),
              })
            }
            className={quietIconButton}
          >
            <RefreshCw
              size={13}
              className={refresh.isPending ? 'animate-spin motion-reduce:animate-none' : undefined}
            />
          </button>
        </Tip>
      </div>
      {figures.length > 0 ? (
        <ul
          className={cn(
            inPanel
              ? 'grid grid-cols-[repeat(auto-fit,minmax(88px,1fr))] gap-x-4 gap-y-3'
              : 'mt-2 flex flex-wrap gap-x-10 gap-y-4',
          )}
        >
          {figures.map((figure) => (
            <Figure key={figure.key} value={figure.value} label={figure.label} small={inPanel} />
          ))}
        </ul>
      ) : (
        <p className={cn('mt-1 text-dust', inPanel ? 'text-small' : 'text-body')}>
          Nobody has rated it yet.
        </p>
      )}
      {own.length > 0 && (
        <>
          {inPanel ? (
            <h4 className="mt-4 mb-2 text-small font-semibold text-dust">Things about it</h4>
          ) : (
            <SectionTitle className="mt-8">Things about it</SectionTitle>
          )}
          <ul className="flex max-w-[64ch] flex-col gap-3">
            {own.map((curiosity) => (
              <li
                key={curiosity.text}
                className={cn(
                  'border-l border-line-strong pl-3.5 text-bone/90',
                  inPanel ? 'text-[14px] leading-5' : 'text-[15px] leading-[22px]',
                )}
              >
                {curiosity.text}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
};
