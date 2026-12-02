import type { Azar } from './azar';

// Títulos y notas INVENTADOS (README §6.1 y §2.3): un combinador de palabras
// propio. Ninguno es el nombre de un juego real a propósito; si alguno se
// pareciera, es casualidad del combinador.

const PRIMERA = [
  'Lantern',
  'Hollow',
  'Ember',
  'Saltmarsh',
  'Tide',
  'Brass',
  'Glass',
  'Moth',
  'Cinder',
  'Quill',
  'Hearth',
  'Pinwheel',
  'Orchard',
  'Copper',
  'Velvet',
  'Thistle',
  'Marrow',
  'Gale',
  'Aster',
  'Wren',
  'Juniper',
  'Slate',
  'Harrow',
  'Rook',
  'Fennel',
  'Lumen',
  'Bramble',
  'Cobalt',
  'Driftwood',
  'Ironbark',
  'Kestrel',
  'Larch',
  'Mire',
  'Nettle',
  'Oriel',
  'Pewter',
  'Quarry',
  'Russet',
  'Sable',
  'Tallow',
  'Umber',
  'Vesper',
  'Willow',
] as const;

const SEGUNDA = [
  'Keep',
  'Road',
  'Tales',
  'Watch',
  'Line',
  'Works',
  'Light',
  'Atlas',
  'Fall',
  'Garden',
  'Harbor',
  'Run',
  'Circuit',
  'Frontier',
  'Chronicle',
  'Archive',
  'Sonata',
  'Drift',
  'Tactics',
  'Legacy',
  'Rally',
  'Odyssey',
  'Hollow',
  'Spire',
  'Station',
  'Delve',
  'Cartographer',
  'Lullaby',
  'Gambit',
  'Furnace',
  'Vigil',
  'Orbit',
  'Parade',
  'Relay',
] as const;

const SUFIJO = [
  '',
  '',
  '',
  '',
  '',
  ' II',
  ' III',
  ': Remastered',
  ' Deluxe',
  ': Second Tide',
  ' Zero',
  ': Director’s Cut',
  ' 64',
  ' Origins',
  ' & Friends',
  ': The Long Night',
] as const;

/** Títulos que no son del alfabeto latino básico (acentos, ß/æ, CJK, árabe, cirílico, emoji). */
const RAROS = [
  'Cañón Ñandú',
  'Señales del Pequeño Año',
  'Straßenlicht',
  'Æther Fjørd',
  'Łąka Żar',
  '夜明けの塔',
  '灯台守の物語',
  '星の庭',
  'Северный огонь',
  'Тропа сказок',
  'حكاية البحر',
  'نجمة الرمال',
  'Ἀστήρ καὶ Θάλασσα',
  'Pixel Orchard 🌱',
  'Moon Ferry 🌙',
  'Dragon Ledger 🐉🎲',
  'Ægir’s Lantern',
  'Ünder the Ölm',
  'Çatı Katı',
  'Đêm Trắng',
] as const;

/** Un título inventado; `usados` evita repetirlos (salvo los repetidos a propósito). */
export function tituloInventado(azar: Azar, usados: Set<string>): string {
  for (let intento = 0; intento < 200; intento++) {
    const t = `${azar.elige(PRIMERA)}${azar.si(0.35) ? ' ' : ''}${azar.elige(SEGUNDA)}${azar.elige(SUFIJO)}`;
    if (!usados.has(t)) {
      usados.add(t);
      return t;
    }
  }
  throw new Error('el combinador de títulos se quedó sin combinaciones');
}

export function tituloRaro(azar: Azar, usados: Set<string>): string {
  const libres = RAROS.filter((t) => !usados.has(t));
  const t = libres.length > 0 ? azar.elige(libres) : `${azar.elige(RAROS)} ${usados.size}`;
  usados.add(t);
  return t;
}

/** Alarga un título hasta exactamente `largo` caracteres (sin cortar a mitad de par sustituto). */
export function tituloLargo(base: string, largo: number, azar: Azar): string {
  let t = base;
  while ([...t].length < largo) t += ` ${azar.elige(PRIMERA)} ${azar.elige(SEGUNDA)}`;
  const letras = [...t].slice(0, largo);
  // Que no acabe en espacio: el título se recortaría al guardarlo en la interfaz.
  if (letras[letras.length - 1] === ' ') letras[letras.length - 1] = 'x';
  return letras.join('');
}

const FRASES = [
  'Dejé la partida justo antes del jefe del faro.',
  'Me quedé sin pociones en el segundo piso; volver con más.',
  'Hay un cofre cerrado detrás de la cascada, falta la llave de bronce.',
  'La misión del herrero se queda a medias: hablar con la hija.',
  'Probar la build de escudo la próxima vez.',
  'セーブポイントの前で終了。次はボスから。',
  'Сохранился у старой мельницы.',
  'وصلت إلى الميناء، المهمة التالية في السوق.',
  'Note to self: the bridge puzzle wants the blue lever first 🌉',
  '¡Por fin! El dragón cayó a la tercera 🐉🎉',
] as const;

/** Una nota inventada de `largo` caracteres como mucho (≥ 20). */
export function nota(azar: Azar, largo: number): string {
  let t = azar.elige(FRASES);
  while ([...t].length < largo) t += ` ${azar.elige(FRASES)}`;
  return [...t].slice(0, largo).join('').trimEnd();
}
