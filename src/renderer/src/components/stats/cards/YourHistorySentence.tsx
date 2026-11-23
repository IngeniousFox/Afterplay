import { templateParts } from './yourHistoryAdapter';

/** Una frase de plantilla `{clave}` con los valores resaltados en fósforo. */
export const TemplateSentence = ({
  template,
  values,
}: {
  template: string;
  values: Readonly<Record<string, string>>;
}): React.JSX.Element => (
  <>
    {templateParts(template, values).map((part, index) =>
      part.emphasis ? <b key={index}>{part.text}</b> : <span key={index}>{part.text}</span>,
    )}
  </>
);
