import { Fragment } from 'react';
import { heatInline, type HotCursor, type HotInline, type HotPart } from './hotText';
import { parseBlocks, parseInline, type Inline } from './markdown';

// EL TEXTO DEL COMPAÑERO, PINTADO A MANO (fase 3). Solo párrafos, énfasis en
// línea (**negrita**, *cursiva*, `código`) y listas. Nada de HTML del modelo
// (todo acaba en nodos de texto de React), ni imágenes, ni enlaces que se
// puedan pulsar: un enlace se queda en su texto. Los títulos markdown se
// pintan como un párrafo en negrita.
//
// Mientras se escribe, el texto puede llevar las marcas de los tramos
// calientes (hotText.ts): cada tramo sale con luz de farol y se templa.

/** Un tramo aún caliente: nace con luz de farol y se templa solo (CSS). */
const hotClass =
  'motion-safe:animate-[afterplay-shore-cool_1.15s_ease-out_both] motion-reduce:animate-none';

const Parts = ({ parts }: { parts: readonly HotPart[] }): React.JSX.Element => (
  <>
    {parts.map((part, index) =>
      part.hot === null ? (
        <Fragment key={`c${index}`}>{part.text}</Fragment>
      ) : (
        <span key={`h${part.hot}`} data-hot className={hotClass}>
          {part.text}
        </span>
      ),
    )}
  </>
);

const HotPieces = ({ pieces }: { pieces: readonly HotInline[] }): React.JSX.Element => (
  <>
    {pieces.map((piece, index) => {
      switch (piece.kind) {
        case 'strong':
          return (
            <strong key={index} className="font-semibold text-[#fff3dc]">
              <Parts parts={piece.parts} />
            </strong>
          );
        case 'em':
          return (
            <em key={index}>
              <Parts parts={piece.parts} />
            </em>
          );
        case 'code':
          return (
            <code key={index} className="rounded-xs bg-inset px-1 py-px text-[0.93em]">
              <Parts parts={piece.parts} />
            </code>
          );
        default:
          return (
            <Fragment key={index}>
              <Parts parts={piece.parts} />
            </Fragment>
          );
      }
    })}
  </>
);

export const InlineText = ({ pieces }: { pieces: readonly Inline[] }): React.JSX.Element => (
  <HotPieces pieces={heatInline(pieces, { hot: null })} />
);

/** Una frase corta con `código` y énfasis (los avisos de error). */
export const PlainInline = ({ text }: { text: string }): React.JSX.Element => (
  <InlineText pieces={parseInline(text)} />
);

export const AssistantText = ({ text }: { text: string }): React.JSX.Element => {
  // El tramo en curso, de un trozo al siguiente en el orden del documento.
  const cursor: HotCursor = { hot: null };
  const heat = (pieces: readonly Inline[]): HotInline[] => heatInline(pieces, cursor);
  return (
    <div className="flex flex-col gap-3.5 text-[17px] leading-[27px] text-pretty text-bone">
      {parseBlocks(text).map((block, index) => {
        switch (block.kind) {
          case 'heading':
            return (
              <p key={index} className="font-semibold">
                <HotPieces pieces={heat(block.inline)} />
              </p>
            );
          case 'ul':
          case 'ol': {
            const List = block.kind;
            return (
              <List
                key={index}
                className={
                  block.kind === 'ul'
                    ? 'm-0 flex list-disc flex-col gap-1 pl-5 marker:text-phosphor'
                    : 'm-0 flex list-decimal flex-col gap-1 pl-5 marker:text-dust'
                }
              >
                {block.items.map((item, itemIndex) => (
                  <li key={itemIndex}>
                    <HotPieces pieces={heat(item)} />
                  </li>
                ))}
              </List>
            );
          }
          case 'table':
            // Una tabla de verdad (TLK-H13): las celdas bajan de línea, y si
            // aun así no cabe, la tabla se desplaza de lado dentro de su caja.
            return (
              <div key={index} data-answer-table className="max-w-full overflow-x-auto">
                <table className="w-full border-collapse text-[15px] leading-[22px]">
                  <thead>
                    <tr>
                      {block.header.map((cell, cellIndex) => (
                        <th
                          key={cellIndex}
                          scope="col"
                          className="border-b border-line-strong px-3 py-1.5 text-left align-bottom font-semibold text-bone first:pl-0"
                        >
                          <HotPieces pieces={heat(cell)} />
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {block.rows.map((row, rowIndex) => (
                      <tr key={rowIndex}>
                        {row.map((cell, cellIndex) => (
                          <td
                            key={cellIndex}
                            className="border-b border-line px-3 py-1.5 align-top text-soft first:pl-0"
                          >
                            <HotPieces pieces={heat(cell)} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            );
          default:
            return (
              <p key={index} className="m-0">
                {block.lines.map((line, lineIndex) => (
                  <Fragment key={lineIndex}>
                    {lineIndex > 0 && <br />}
                    <HotPieces pieces={heat(line)} />
                  </Fragment>
                ))}
              </p>
            );
        }
      })}
    </div>
  );
};
