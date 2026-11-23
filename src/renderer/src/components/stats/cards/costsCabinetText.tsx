import { Fragment } from 'react';
import type { DhSentence } from '../../../../../shared/domain/insights/dh/core';

// Una frase de plantilla de los cálculos D-H (`DhSentence`: plantilla con
// huecos `{clave}` y sus valores ya formateados) como JSX, con las cifras en
// `<b>` para que InsightCard las resalte en fósforo. El texto es EXACTAMENTE
// `sentence.text`; solo cambia el marcado. `plain` deja sin resaltar los
// huecos que no son cifras (un título largo, por ejemplo).
export const SentenceText = ({
  sentence,
  plain = [],
}: {
  sentence: DhSentence;
  plain?: readonly string[];
}): React.JSX.Element => {
  const parts = sentence.template.split(/(\{\w+\})/g);
  return (
    <>
      {parts.map((part, index) => {
        const key = /^\{(\w+)\}$/.exec(part)?.[1];
        if (!key || sentence.values[key] === undefined)
          return <Fragment key={index}>{part}</Fragment>;
        const value = sentence.values[key];
        return plain.includes(key) ? (
          <Fragment key={index}>{value}</Fragment>
        ) : (
          <b key={index}>{value}</b>
        );
      })}
    </>
  );
};
