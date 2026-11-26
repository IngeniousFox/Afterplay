ALTER TABLE `notebook_calls` ADD `resolvedBy` text;--> statement-breakpoint
ALTER TABLE `notebook_calls` ADD `followedUpAt` integer;--> statement-breakpoint
-- Escrito a mano (AFTERPLAY-2.0.md §8.3, §8.7): las columnas sincronizadas que añade una migración nacen con reloj BOTTOM en las filas que ya existen. Lo exige migration.test.ts.
UPDATE `notebook_calls` SET `syncFields` = json_set(`syncFields`, '$."resolvedBy"', '0000000000000-0000-000000');--> statement-breakpoint
UPDATE `notebook_calls` SET `syncFields` = json_set(`syncFields`, '$."followedUpAt"', '0000000000000-0000-000000');