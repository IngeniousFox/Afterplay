import { ArrowDown, ArrowUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import {
  PLAYER_DNA_ATTRIBUTE_NAMES,
  formatPlayerDnaValue,
  type PlayerDnaAttribute,
  type PlayerDnaAttributeId,
} from '../../../../../shared/playerDna';
import { chartGroup, GlowText, growX, spinIn, Ticker, useInView } from '../../fx';

// LOS ATRIBUTOS: hexágono radar y seis barras segmentadas, como la ficha de un
// luchador. Las puntuaciones las calcula el main sin IA (attributes.ts, con la
// fórmula de cada una); al lado va la cifra real de la que salen y, si la IA
// la escribió y cuadró, una línea de «flavor text».
//
// Entrada: el polígono se despliega desde el centro y las barras se rellenan
// al entrar en vista (chart.ts), con la cifra en Ticker. Reduced motion: todo
// entero desde el principio.

const SIZE = { width: 380, height: 270 };
const CENTER = { x: 190, y: 136 };
const RADIUS = 92;

const vertex = (index: number, ratio: number): [number, number] => {
  const angle = ((index * 60 - 90) * Math.PI) / 180;
  return [CENTER.x + Math.cos(angle) * RADIUS * ratio, CENTER.y + Math.sin(angle) * RADIUS * ratio];
};

const points = (ratios: readonly number[]): string =>
  ratios.map((ratio, index) => vertex(index, ratio).join(',')).join(' ');

const Radar = ({ attributes }: { attributes: PlayerDnaAttribute[] }): React.JSX.Element => {
  const ratios = attributes.map((attribute) => Math.max(0.04, (attribute.score ?? 0) / 100));
  return (
    <svg
      viewBox={`0 0 ${SIZE.width} ${SIZE.height}`}
      className="mx-auto block w-full max-w-[420px] min-w-[340px] overflow-visible"
      role="img"
      aria-label={`Attribute radar: ${attributes
        .map(
          (attribute) =>
            `${PLAYER_DNA_ATTRIBUTE_NAMES[attribute.id]} ${attribute.score ?? 'no data'}`,
        )
        .join(', ')}`}
    >
      {[0.25, 0.5, 0.75, 1].map((ring) => (
        <polygon
          key={ring}
          points={points(Array.from({ length: 6 }, () => ring))}
          className={cn('fill-none', ring === 1 ? 'stroke-line-strong' : 'stroke-line')}
          strokeWidth={1}
        />
      ))}
      {attributes.map((attribute, index) => {
        const [x, y] = vertex(index, 1);
        return (
          <line
            key={attribute.id}
            x1={CENTER.x}
            y1={CENTER.y}
            x2={x}
            y2={y}
            className="stroke-line"
            strokeWidth={1}
          />
        );
      })}
      <g className={spinIn}>
        {/* Un círculo invisible centra la caja de la animación en el radar. */}
        <circle cx={CENTER.x} cy={CENTER.y} r={RADIUS} className="fill-none stroke-none" />
        <polygon
          points={points(ratios)}
          className="fill-phosphor/20 stroke-phosphor [filter:drop-shadow(0_0_6px_rgb(255_179_71/0.55))]"
          strokeWidth={2}
          strokeLinejoin="round"
        />
        {ratios.map((ratio, index) => {
          const [x, y] = vertex(index, ratio);
          return (
            <circle
              key={attributes[index].id}
              cx={x}
              cy={y}
              r={3.5}
              className={attributes[index].score === null ? 'fill-dust' : 'fill-phosphor'}
            />
          );
        })}
      </g>
      {attributes.map((attribute, index) => {
        const [x, y] = vertex(index, 1.13);
        const anchor = index === 0 || index === 3 ? 'middle' : index < 3 ? 'start' : 'end';
        const dy = index === 0 ? -4 : index === 3 ? 14 : 5;
        return (
          <text
            key={attribute.id}
            x={x}
            y={y + dy}
            textAnchor={anchor}
            className="fill-bone font-display text-[14px] font-bold tracking-wide uppercase"
          >
            {PLAYER_DNA_ATTRIBUTE_NAMES[attribute.id]}
            <tspan className="fill-phosphor" dx={5}>
              {attribute.score ?? '–'}
            </tspan>
          </text>
        );
      })}
    </svg>
  );
};

const AttributeRow = ({
  attribute,
  delta,
  index,
}: {
  attribute: PlayerDnaAttribute;
  delta: number | null;
  index: number;
}): React.JSX.Element => {
  const score = attribute.score;
  return (
    <li className="afterplay-player-dna-attribute min-w-0" data-attribute={attribute.id}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-display text-[19px] leading-none font-bold tracking-wide text-bone uppercase">
          {PLAYER_DNA_ATTRIBUTE_NAMES[attribute.id]}
        </span>
        <span className="flex items-baseline gap-2">
          {delta !== null && delta !== 0 && (
            <span
              className={cn(
                'flex items-center gap-0.5 text-small font-semibold tabular-nums',
                delta > 0 ? 'text-success' : 'text-tube',
              )}
              aria-label={`${delta > 0 ? 'Up' : 'Down'} ${Math.abs(delta)} since last reading`}
            >
              {delta > 0 ? <ArrowUp size={13} aria-hidden /> : <ArrowDown size={13} aria-hidden />}
              {Math.abs(delta)}
            </span>
          )}
          {score === null ? (
            <span className="font-display text-[26px] leading-none font-bold text-dust/60">??</span>
          ) : (
            <GlowText className="font-display text-[26px] leading-none font-bold text-phosphor tabular-nums">
              <Ticker value={score} duration={900} />
            </GlowText>
          )}
        </span>
      </div>
      {/* La barra: 20 segmentos, como una barra de vida. */}
      <div className="relative mt-2 h-3 overflow-hidden rounded-[3px] bg-raised">
        {score !== null && (
          <span
            className={cn(
              'absolute inset-y-0 left-0 bg-[linear-gradient(90deg,rgb(255_179_71/0.65),var(--color-phosphor))] shadow-[0_0_10px_rgb(255_179_71/0.55)]',
              growX,
            )}
            style={{ width: `${Math.max(2, score)}%`, animationDelay: `${index * 70}ms` }}
          />
        )}
        <span
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[repeating-linear-gradient(90deg,transparent_0,transparent_calc(5%-2px),var(--color-cabinet)_calc(5%-2px),var(--color-cabinet)_5%)]"
        />
      </div>
      <p className="mt-1.5 text-small text-dust">
        {attribute.fact ? (
          <>
            <span className="font-semibold text-bone tabular-nums">
              {formatPlayerDnaValue(
                attribute.fact.unit,
                attribute.fact.value,
                attribute.fact.currency,
              )}
            </span>{' '}
            {attribute.fact.label}
          </>
        ) : (
          'Not enough history yet'
        )}
      </p>
      {attribute.flavor && (
        <p className="mt-0.5 text-small text-bone/85 italic">{attribute.flavor}</p>
      )}
    </li>
  );
};

export const AttributesPanel = ({
  attributes,
  previous,
}: {
  attributes: PlayerDnaAttribute[];
  /** Las puntuaciones de la lectura anterior, para las flechas. */
  previous: Map<PlayerDnaAttributeId, number | null> | null;
}): React.JSX.Element => {
  const { observe, inView } = useInView();
  return (
    <section
      ref={observe}
      data-inview={inView || undefined}
      aria-label="Attributes"
      className={cn(
        chartGroup,
        'afterplay-player-dna-attributes @container relative flex min-w-0 flex-col rounded-md border border-line bg-cabinet/70 p-5',
      )}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h4 className="font-display text-[24px] leading-none font-bold text-bone">Attributes</h4>
        <span className="text-small text-dust">Computed from your history, 0 to 100</span>
      </div>
      <div className="mt-4 grid flex-1 content-center items-center gap-x-8 gap-y-5 @[60rem]:grid-cols-[minmax(340px,420px)_minmax(0,1fr)]">
        <Radar attributes={attributes} />
        <ol className="grid min-w-0 gap-x-8 gap-y-4 @[36rem]:grid-cols-2">
          {attributes.map((attribute, index) => {
            const before = previous?.get(attribute.id);
            const delta =
              before !== undefined && before !== null && attribute.score !== null
                ? attribute.score - before
                : null;
            return (
              <AttributeRow key={attribute.id} attribute={attribute} delta={delta} index={index} />
            );
          })}
        </ol>
      </div>
    </section>
  );
};
