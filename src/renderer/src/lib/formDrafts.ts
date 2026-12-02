// LOS BORRADORES DE LOS DIÁLOGOS (decisión E, ALT-10 y BIB-H4): cerrar «Add
// game» o «Edit game» con Esc, pulsando fuera, con la X o con Cancel ya no se
// lleva lo escrito. Se guarda aquí y se devuelve al volver a abrir el diálogo;
// «Start over» lo tira a la vista, y un guardado que sale bien lo borra.
//
// En memoria y solo durante la sesión de la app, como los borradores por
// charla de Talk: no hay un mecanismo de borradores persistidos que reutilizar,
// y uno en disco sobreviviría a cosas (un juego borrado, otro PC) que no tiene
// por qué saber manejar. Los diálogos se montan solo al abrirse, así que el
// borrador tiene que vivir fuera de ellos: un módulo, no un estado de React.

export type DraftStore<T> = {
  /** El borrador guardado con esa clave, o null. */
  read: (key: string) => T | null;
  /** Guarda (o sustituye) el borrador de esa clave. */
  keep: (key: string, draft: T) => void;
  /** Lo tira: «Start over» o un guardado que salió bien. */
  clear: (key: string) => void;
};

// Una copia, no la referencia: el formulario sigue vivo un instante tras
// cerrarse y no debe poder tocar lo guardado. Si algo no se puede clonar (no
// debería: son textos, números y fechas), se guarda tal cual antes que perderlo.
const copyOf = <T>(value: T): T => {
  try {
    return structuredClone(value);
  } catch {
    return value;
  }
};

export const createDraftStore = <T>(): DraftStore<T> => {
  const drafts = new Map<string, T>();
  return {
    read: (key) => {
      const draft = drafts.get(key);
      return draft === undefined ? null : copyOf(draft);
    },
    keep: (key, draft) => {
      drafts.set(key, copyOf(draft));
    },
    clear: (key) => {
      drafts.delete(key);
    },
  };
};

/**
 * Si «Start over» lleva al lado «Draft kept» (TRA-H4): el diálogo se abrió con
 * el borrador de la vez anterior y ese borrador sigue ahí (hay algo que tirar).
 * Tras «Start over» ya no es el de antes, aunque se vuelva a escribir.
 */
export const showsDraftKept = (openedWithDraft: boolean, hasChanges: boolean): boolean =>
  openedWithDraft && hasChanges;

/**
 * Si lo que hay en el diálogo difiere de cómo se abrió en limpio. Compara por
 * valor (JSON) porque los formularios llevan objetos y listas anidados: un
 * diálogo abierto y cerrado sin tocar no deja borrador.
 */
export const differsFrom = (current: unknown, pristine: unknown): boolean =>
  JSON.stringify(current) !== JSON.stringify(pristine);
