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
import { focusRing, textLinkClass } from '../../../shell/controls';
import { Tip } from '../../../ui/tip';
import { SagaSection } from '../SagaSection';
import { ScreenshotsCarousel } from '../ScreenshotsCarousel';
import { SteamAppIdEditor } from '../SteamAppIdEditor';
import { ratingsRefreshNotice } from './ratingsRefresh';
import { mostPeopleTake } from './sentences';

// «WHAT IT IS» Y «WHAT PEOPLE SAY», compartidos por la ficha de un juego que
// tienes y la de uno del Plan. Lo de catálogo en frases de etiqueta y valor
// (hecho por, salió, géneros, cómo lo etiqueta la gente, la serie), el Steam
// App ID que se puede corregir, dónde está instalado, cuánto tarda la gente
// con su botón discreto de volver a preguntar, las capturas y la saga (en
// «About», abajo de la página); lo que opina el mundo en UNA línea compacta
// arriba, junto al botón pequeño de Talk (maqueta C); y sus curiosidades en
// «Things about it».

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
  titled = true,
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
  /**
   * Con su propio título «What it is». Sin él (la sección «About» de la
   * página, que pone el suyo), solo el contenido.
   */
  titled?: boolean;
}): React.JSX.Element => {
  const [editingSteamId, setEditingSteamId] = useState(false);
  const series = game.igdbCollections?.map((c) => c.name) ?? [];
  const take = mostPeopleTake({
    main: game.hltbMain,
    extras: game.hltbMainExtras,
    full: game.hltbCompletionist,
  });
  return (
    <section
      aria-labelledby={titled ? 'what-it-is' : undefined}
      aria-label={titled ? undefined : 'What it is'}
      className={cn('min-w-0', wide && '@container/what')}
    >
      {titled && <SectionTitle id="what-it-is">What it is</SectionTitle>}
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

/** «Things about it»: las curiosidades de este juego, en la parte «About» de la página. */
export const ThingsAboutIt = ({ gameId }: { gameId: string }): React.JSX.Element | null => {
  const { data: curiosities } = useCuriosities();
  const own = (curiosities ?? []).filter((c) => c.gameId === gameId);
  if (own.length === 0) return null;
  return (
    <section aria-labelledby="things-about-it" data-things-about-it className="min-w-0">
      <h3 id="things-about-it" className="mb-2 text-small font-semibold text-dust">
        Things about it
      </h3>
      <ul className="flex max-w-[64ch] flex-col gap-3">
        {own.map((curiosity) => (
          <li
            key={curiosity.text}
            className="border-l border-line-strong pl-3.5 text-[15px] leading-[22px] text-bone/90"
          >
            {curiosity.text}
          </li>
        ))}
      </ul>
    </section>
  );
};

/**
 * «WHAT PEOPLE SAY», EN UNA LÍNEA bajo el titular de la página: las tres
 * cifras (crítica, jugadores, Steam) con lo que las respalda y «Refresh».
 * Las curiosidades van con «About» (`ThingsAboutIt`).
 */
export const WhatPeopleSay = ({
  game,
  children,
}: {
  game: GameDetail;
  /** Lo que va al final de la línea (la entrada a Talk). */
  children?: React.ReactNode;
}): React.JSX.Element => {
  const refresh = useRefreshGameRatings();
  const ratings = resolveRatings(game);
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
    <section
      aria-labelledby="what-people-say"
      data-panel-ratings
      className="flex min-w-0 flex-wrap items-center gap-x-4.5 gap-y-1.5 text-small text-dust"
    >
      <h3 id="what-people-say" className="font-semibold text-dust">
        What people say
      </h3>
      {figures.length > 0 ? (
        <ul className="contents">
          {figures.map((figure) => (
            <li key={figure.key} data-rating-figure className="min-w-0">
              <b className="mr-1.5 font-display text-[20px] leading-none font-extrabold text-bone tabular-nums">
                {figure.value}
              </b>
              {figure.label}
            </li>
          ))}
        </ul>
      ) : (
        <p>Nobody has rated it yet.</p>
      )}
      <Tip label="Re-fetch ratings from IGDB and Steam">
        <button
          type="button"
          aria-label="Refresh ratings"
          disabled={refresh.isPending}
          onClick={() =>
            refresh.mutate(game.id, {
              onSuccess: (refreshed) => {
                const notice = ratingsRefreshNotice(refreshed);
                toast[notice.tone](notice.text);
              },
              onError: () => toast.error("Couldn't refresh — ratings kept as they were."),
            })
          }
          className={cn(
            textLinkClass,
            'inline-flex min-h-8 items-center gap-1.5 disabled:opacity-60',
          )}
        >
          <RefreshCw
            aria-hidden
            size={13}
            className={refresh.isPending ? 'animate-spin motion-reduce:animate-none' : undefined}
          />
          Refresh
        </button>
      </Tip>
      {children}
    </section>
  );
};
