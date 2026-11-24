import { defineConfig } from 'drizzle-kit';

// Configuración de drizzle-kit para el esquema 2.0 (AFTERPLAY-2.0.md §7),
// separada de la de la 1.x (`drizzle.config.ts`), que sigue intacta.
//
// Solo sirve para GENERAR migraciones (`npm run db:v2:generate`), que no
// necesita conectarse a ninguna base: por eso no lleva `dbCredentials` ni
// apunta a ningún fichero real. La base 2.0 la migra la propia app al abrirla.
//
// Ya HAY bases 2.0 instaladas con datos reales: las migraciones de
// `drizzle-v2/` no se borran ni se regeneran nunca. Cada cambio de esquema es
// una migración NUEVA e incremental (`npm run db:v2:generate -- --name <x>`),
// solo aditiva en las tablas sincronizadas (§8.7), y además:
// - si añade una columna a una tabla sincronizada, se le añade A MANO el
//   `UPDATE … json_set("syncFields", '$."<columna>"', BOTTOM)` de las filas
//   existentes (§8.3; ver `20261124113635_controller_sec`). Lo comprueba
//   `src/main/db/v2/__tests__/migration.test.ts`;
// - si toca tablas sincronizadas, sube `APP_SCHEMA_VERSION`
//   (`src/main/db/v2/schemaVersion.ts`), y el hub se despliega ANTES que la app.
export default defineConfig({
  out: './drizzle-v2',
  schema: './src/main/db/v2/schema.ts',
  dialect: 'sqlite',
});
