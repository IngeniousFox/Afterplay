// El kit compartido de las tarjetas de Stats. Léase README.md.
export { InsightCard, InsightLine, type HowCalculated, type InsightCardProps } from './InsightCard';
export { CoverStrip, CoverThumb, type CoverItem, type CoverSize } from './CoverStrip';
export * from './chartHover';
export * from './chartHoverMath';
export * from './chartHoverDom';
export { useHoverMarks, type HoverMarks } from './useHoverMarks';
export { DrilldownProvider } from './DrilldownPanel';
export {
  sessionsHref,
  useDrilldown,
  type DrilldownApi,
  type DrilldownItem,
  type DrilldownRequest,
} from './drilldown';
export { HeadlinesProvider } from './headlines';
export { useHeadlineCandidate, useTopHeadlines } from './useHeadlines';
export {
  rarityOfMultiple,
  rarityVsHistory,
  topHeadlines,
  type HeadlineCandidate,
  type HeadlineText,
} from './headlineScore';
export * from './headlineCandidates';
export * from './format';
export * from './phrases';
export * from './sample';
