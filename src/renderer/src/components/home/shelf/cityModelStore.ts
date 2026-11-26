import type { City } from '../../../../../shared/domain/home/city';
import {
  CITY_MODEL_VERSION,
  parseCityModel,
  serializeCityModel,
  type CityModel,
} from '../../../../../shared/domain/home/cityModel';

// DÓNDE SE GUARDA LA CIUDAD (cityModel.ts): en el localStorage del renderer,
// que se lee sin esperar a nada. Así la ciudad de la ventana sale del modelo
// guardado en cuanto se monta, y la consulta de verdad (los hechos de Stats)
// solo confirma o corrige. Es una caché local y desechable: si no se puede
// leer o escribir, la ciudad llega como antes, cuando llega la consulta.
//
// Se lee una vez por sesión y se recuerda lo último escrito: al volver a
// Home no se vuelve a leer ni a validar.

const KEY = 'afterplay-city-model';

let known: { text: string | null; model: CityModel | null } | null = null;

const readText = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};

/** El modelo guardado, o null si no hay o no vale. Nunca lanza. */
export const readCityModel = (): CityModel | null => {
  if (!known) {
    const text = readText();
    known = { text, model: parseCityModel(text) };
  }
  return known.model;
};

/** Guarda el modelo si ha cambiado. Sin sitio o sin permiso, no pasa nada. */
export const writeCityModel = (city: City, startPx: number | null): void => {
  const text = serializeCityModel(city, startPx);
  if (known?.text === text) return;
  try {
    localStorage.setItem(KEY, text);
    known = { text, model: { version: CITY_MODEL_VERSION, startPx, city } };
  } catch {
    // Es una caché: la próxima vez la ciudad espera a la consulta, como siempre.
  }
};
