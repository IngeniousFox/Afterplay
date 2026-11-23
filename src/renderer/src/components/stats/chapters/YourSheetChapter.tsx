import { PlayerDnaSection } from '../PlayerDnaSection';

// CAPÍTULO 9 (YOU): «YOUR SHEET». Player DNA como cierre de la pestaña You:
// sus hechos deterministas (shared/domain/playerFacts) son los mismos que
// calculan las tarjetas de arriba; la IA solo pone la voz.
//
// PlayerDnaSection trae su propio encabezado («Your player DNA», contrato de
// los e2e), así que este capítulo no usa ChapterSection.
//
// SLOTS: ninguno. Va siempre el último.

export const YourSheetChapter = (): React.JSX.Element => <PlayerDnaSection />;
