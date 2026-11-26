import { Fragment } from 'react';

// EL TEXTO DEL COMPAÑERO, PINTADO A MANO (fase 3). Solo párrafos, énfasis en
// línea (**negrita**, *cursiva*, `código`) y listas. Nada de HTML del modelo
// (todo acaba en nodos de texto de React), ni imágenes, ni enlaces que se
// puedan pulsar: un enlace se queda en su texto. Los títulos markdown se
// pintan como un párrafo en negrita.

import { parseBlocks, parseInline, type Inline } from './markdown';

export const InlineText = ({ pieces }: { pieces: readonly Inline[] }): React.JSX.Element => (
  <>
    {pieces.map((piece, index) => {
      switch (piece.kind) {
        case 'strong':
          return (
            <strong key={index} className="font-semibold text-bone">
              {piece.text}
            </strong>
          );
        case 'em':
          return <em key={index}>{piece.text}</em>;
        case 'code':
          return (
            <code key={index} className="rounded-xs bg-inset px-1 py-px text-[0.93em]">
              {piece.text}
            </code>
          );
        default:
          return <Fragment key={index}>{piece.text}</Fragment>;
      }
    })}
  </>
);

/** Una frase corta con `código` y énfasis (los avisos de error). */
export const PlainInline = ({ text }: { text: string }): React.JSX.Element => (
  <InlineText pieces={parseInline(text)} />
);

export const AssistantText = ({ text }: { text: string }): React.JSX.Element => (
  <div className="flex max-w-[68ch] flex-col gap-3 text-lead text-pretty text-bone">
    {parseBlocks(text).map((block, index) => {
      switch (block.kind) {
        case 'heading':
          return (
            <p key={index} className="font-semibold">
              <InlineText pieces={block.inline} />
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
                  <InlineText pieces={item} />
                </li>
              ))}
            </List>
          );
        }
        default:
          return (
            <p key={index} className="m-0">
              {block.lines.map((line, lineIndex) => (
                <Fragment key={lineIndex}>
                  {lineIndex > 0 && <br />}
                  <InlineText pieces={line} />
                </Fragment>
              ))}
            </p>
          );
      }
    })}
  </div>
);
