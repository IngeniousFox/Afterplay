ALTER TABLE `sessions` ADD `controllerSec` integer;--> statement-breakpoint
-- Escrito a mano (AFTERPLAY-2.0.md §8.3, §8.7): una columna sincronizada que añade una migración nace con reloj BOTTOM en las filas que ya existen. Sin esto heredaría el reloj de creación de cada fila (`syncFields` sin la clave). No toca `syncUpdated` (BOTTOM es el menor reloj) ni `syncDirty`: nada que subir. Lo exige `migration.test.ts`.
UPDATE `sessions` SET `syncFields` = json_set(`syncFields`, '$."controllerSec"', '0000000000000-0000-000000');
