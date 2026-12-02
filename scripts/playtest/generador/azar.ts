// El azar DETERMINISTA del generador: misma semilla, misma secuencia.
//
// sfc32 sembrado con un hash de la semilla (texto). Nada de Math.random ni del
// azar del sistema: con la misma semilla sale la misma base (README §6.6.6).

const hashSemilla = (texto: string): number[] => {
  // xmur3: cuatro enteros de 32 bits a partir de un texto.
  let h = 1779033703 ^ texto.length;
  for (let i = 0; i < texto.length; i++) {
    h = Math.imul(h ^ texto.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  const siguiente = (): number => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
  return [siguiente(), siguiente(), siguiente(), siguiente()];
};

export class Azar {
  private a: number;
  private b: number;
  private c: number;
  private d: number;

  constructor(semilla: string) {
    [this.a, this.b, this.c, this.d] = hashSemilla(semilla);
    // Unas vueltas en vacío: los primeros valores de sfc32 se parecen entre semillas cercanas.
    for (let i = 0; i < 15; i++) this.u32();
  }

  /** Entero sin signo de 32 bits. */
  u32(): number {
    this.a >>>= 0;
    this.b >>>= 0;
    this.c >>>= 0;
    this.d >>>= 0;
    let t = (this.a + this.b) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.d = (this.d + 1) | 0;
    t = (t + this.d) | 0;
    this.c = (this.c + t) | 0;
    return t >>> 0;
  }

  /** [0, 1). */
  real(): number {
    return this.u32() / 4294967296;
  }

  /** Entero en [min, max], ambos incluidos. */
  entero(min: number, max: number): number {
    return min + Math.floor(this.real() * (max - min + 1));
  }

  /** Real en [min, max). */
  entre(min: number, max: number): number {
    return min + this.real() * (max - min);
  }

  /** true con probabilidad p. */
  si(p: number): boolean {
    return this.real() < p;
  }

  elige<T>(lista: readonly T[]): T {
    if (lista.length === 0) throw new Error('Azar.elige: lista vacía');
    return lista[Math.floor(this.real() * lista.length)];
  }

  /** Elige con pesos (los pesos no tienen por qué sumar 1). */
  eligePeso<T>(lista: readonly T[], peso: (x: T) => number): T {
    const total = lista.reduce((s, x) => s + Math.max(0, peso(x)), 0);
    if (total <= 0) return this.elige(lista);
    let r = this.real() * total;
    for (const x of lista) {
      r -= Math.max(0, peso(x));
      if (r < 0) return x;
    }
    return lista[lista.length - 1];
  }

  /** Normal estándar (Box-Muller). */
  normal(): number {
    const u = 1 - this.real();
    const v = this.real();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /** Log-normal con esa mediana y esa sigma (del logaritmo). */
  logNormal(mediana: number, sigma: number): number {
    return mediana * Math.exp(sigma * this.normal());
  }

  /** Baraja una copia (Fisher-Yates). */
  baraja<T>(lista: readonly T[]): T[] {
    const copia = [...lista];
    for (let i = copia.length - 1; i > 0; i--) {
      const j = Math.floor(this.real() * (i + 1));
      [copia[i], copia[j]] = [copia[j], copia[i]];
    }
    return copia;
  }

  /** Rellena bytes (para sustituir al azar del sistema mientras se escribe la base). */
  rellena(bytes: Uint8Array): void {
    for (let i = 0; i < bytes.length; i++) bytes[i] = this.u32() & 0xff;
  }

  /** UUID v4 en minúsculas, determinista (ids de dispositivo inventados). */
  uuid(): string {
    const b = new Uint8Array(16);
    this.rellena(b);
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
  }
}
