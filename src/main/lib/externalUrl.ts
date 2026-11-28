// QUÉ ENLACES SE LE DAN AL SISTEMA, sin nada de Electron dentro.
//
// Un enlace que abre otra ventana acaba en shell.openExternal, y el sistema
// abre lo que le den: file:, javascript:, ms-msdt:, steam:… Los enlaces de
// "From the web" de Talk vienen de resultados de búsqueda, así que solo pasan
// páginas web (http: y https:) y sin credenciales en la URL.

export const isOpenableExternally = (url: string): boolean => {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  return parsed.username === '' && parsed.password === '';
};

// El esquema para el log, nunca la URL entera (puede llevar datos).
export const schemeOf = (url: string): string => {
  try {
    return new URL(url).protocol;
  } catch {
    return '(no válida)';
  }
};
