import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { comprueba, imprime, todoBien } from './comprobar';
import { fijaZona, hoyDe, textoDia } from './fechas';
import {
  MANIFIESTO,
  carpetaPorDefecto,
  commitActual,
  genera,
  leeEquipo,
  type Persona,
} from './generador';
import { P3_CONCURRENTES_PERMITIDOS } from './p3';

// Genera una persona de la prueba a fondo (P2 o P3) y la comprueba.
//
//   npx tsx scripts/playtest/generador/generar.ts p2
//   npx tsx scripts/playtest/generador/generar.ts p3 --hoy 2026-12-10
//   npx tsx scripts/playtest/generador/generar.ts p2 --equipo-de C:\copia\machine-saves.json
//
// Opciones (todas opcionales):
//   --semilla <texto>        por defecto 20261130 (P2) y 20261210 (P3)
//   --hoy <AAAA-MM-DD>       por defecto, hoy
//   --salida <carpeta>       por defecto D:\AfterplayPlaytest\personas\<persona>-<semilla>-<hoy>
//   --equipo <machineId>     el machineId de la máquina de destino (su machine-saves.json)
//   --equipo-de <fichero>    lo mismo, leído de una COPIA de su machine-saves.json
//   --nombre-equipo <nombre> el nombre con el que sale «este PC» (por defecto ESTE-PC)
//   --zona <IANA>            por defecto Europe/Madrid
//   --sin-recientes          P2: corta la actividad antes del mes de «hoy − 92 días» (sin recaps automáticos)
//   --volumen                P3: añade el anexo de volumen (P3V)
//   --sin-oraculo            no ejecuta p3oracle.py

const args = process.argv.slice(2);
const valor = (nombre: string): string | null => {
  const i = args.indexOf(nombre);
  return i === -1 ? null : (args[i + 1] ?? null);
};
const marca = (nombre: string): boolean => args.includes(nombre);

const persona = args[0] as Persona;
if (persona !== 'p2' && persona !== 'p3') {
  console.error(
    'Uso: npx tsx scripts/playtest/generador/generar.ts <p2|p3> [opciones] (ver la cabecera del fichero)',
  );
  process.exit(2);
}
const zona = valor('--zona') ?? 'Europe/Madrid';
fijaZona(zona);
const hoy = hoyDe(valor('--hoy'));
const semilla = valor('--semilla') ?? (persona === 'p2' ? '20261130' : '20261210');
const volumen = persona === 'p3' && marca('--volumen');
const sinRecientes = persona === 'p2' && marca('--sin-recientes');
const nombrePersona = `${persona}${volumen ? 'v' : ''}${sinRecientes ? '-sinrecientes' : ''}`;
const carpeta = valor('--salida') ?? carpetaPorDefecto(nombrePersona, semilla, hoy);

let equipo: { deviceId: string; nombre: string } | null = null;
const desdeFichero = valor('--equipo-de');
if (desdeFichero) equipo = leeEquipo(desdeFichero);
const id = valor('--equipo');
if (id) {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    console.error(`--equipo no es un UUID: ${id}`);
    process.exit(2);
  }
  equipo = { deviceId: id.toLowerCase(), nombre: equipo?.nombre ?? 'ESTE-PC' };
}
const nombre = valor('--nombre-equipo');
if (nombre) equipo = { deviceId: equipo?.deviceId ?? '', nombre };
if (equipo && equipo.deviceId === '') equipo = null;

console.log(
  `Generando ${nombrePersona} (semilla ${semilla}, hoy ${textoDia(hoy)}, ${zona}) en ${carpeta}…`,
);
const r = genera({ persona, semilla, hoy, carpeta, zona, equipo, sinRecientes, volumen });
for (const linea of r.resumen) console.log(`  ${linea}`);
console.log(`  ${r.pasos} escrituras en ${(r.ms / 1000).toFixed(1)} s → ${r.ruta}`);

const t0 = performance.now();
const concurrentes = persona === 'p3' ? P3_CONCURRENTES_PERMITIDOS : [];
const informe = comprueba(r.ruta, {
  persona,
  hoy,
  zona,
  volumen,
  ids: r.ids,
  concurrentes,
  sinOraculo: marca('--sin-oraculo'),
});
console.log(`  comprobado en ${((performance.now() - t0) / 1000).toFixed(1)} s\n`);
console.log(imprime(informe));

writeFileSync(
  join(carpeta, MANIFIESTO),
  `${JSON.stringify(
    {
      persona,
      variante: nombrePersona,
      semilla,
      hoy: textoDia(hoy),
      zona,
      volumen,
      sinRecientes,
      ...commitActual(),
      deviceId: r.deviceId,
      equipoDado: equipo !== null,
      machineSavesJunto: r.maquinaEscrita,
      otrosEquipos: r.otros,
      generacionMs: Math.round(r.ms),
      escrituras: r.pasos,
      recuentos: informe.recuentos,
      invariantes: informe.invariantes,
      cruce: informe.cruce,
      oraculo: informe.oraculo,
      cifras: informe.datos,
      recaps: informe.recaps,
      concurrentes,
      ids: r.ids,
    },
    null,
    2,
  )}\n`,
);
console.log(`\nManifiesto: ${join(carpeta, MANIFIESTO)}`);
if (r.maquinaEscrita) {
  console.log(
    `machine-saves.json para la máquina de destino: ${join(carpeta, 'machine-saves.json')} (id ${r.deviceId}). Ver LEEME.md.`,
  );
}
process.exit(todoBien(informe) ? 0 : 1);
