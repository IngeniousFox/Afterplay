CREATE TABLE `local_talk_conversations` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`createdAt` integer NOT NULL,
	`lastActivityAt` integer NOT NULL,
	`gameId` text,
	`engine` text NOT NULL,
	`model` text
);
--> statement-breakpoint
CREATE TABLE `local_talk_messages` (
	`id` text PRIMARY KEY NOT NULL,
	`conversationId` text NOT NULL,
	`position` integer NOT NULL,
	`role` text NOT NULL,
	`text` text NOT NULL,
	`at` integer NOT NULL,
	`toolsUsed` text,
	`notesUsed` text
);
--> statement-breakpoint
CREATE TABLE `notebook_calls` (
	`id` text PRIMARY KEY NOT NULL,
	`syncCreated` text NOT NULL,
	`syncUpdated` text NOT NULL,
	`syncFields` text DEFAULT '{}' NOT NULL,
	`syncDeleted` text,
	`syncDirty` integer DEFAULT false NOT NULL,
	`gameId` text,
	`gameTitle` text NOT NULL,
	`externalId` text,
	`stance` text NOT NULL,
	`statement` text NOT NULL,
	`madeAt` integer NOT NULL,
	`resolution` text DEFAULT 'open' NOT NULL,
	`resolvedAt` integer,
	`resolutionText` text,
	`rewrittenNoteId` text,
	CONSTRAINT `fk_notebook_calls_gameId_games_id_fk` FOREIGN KEY (`gameId`) REFERENCES `games`(`id`),
	CONSTRAINT `fk_notebook_calls_rewrittenNoteId_notebook_notes_id_fk` FOREIGN KEY (`rewrittenNoteId`) REFERENCES `notebook_notes`(`id`)
);
--> statement-breakpoint
CREATE TABLE `notebook_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`syncCreated` text NOT NULL,
	`syncUpdated` text NOT NULL,
	`syncFields` text DEFAULT '{}' NOT NULL,
	`syncDeleted` text,
	`syncDirty` integer DEFAULT false NOT NULL,
	`text` text NOT NULL,
	`section` text NOT NULL,
	`originKind` text NOT NULL,
	`originDetail` text,
	`originAt` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`previousText` text,
	`replacedAt` integer,
	`confirmedAt` integer
);
--> statement-breakpoint
CREATE INDEX `local_talk_conversations_activity_idx` ON `local_talk_conversations` (`lastActivityAt`);--> statement-breakpoint
CREATE INDEX `local_talk_messages_conversation_idx` ON `local_talk_messages` (`conversationId`,`position`);--> statement-breakpoint
CREATE INDEX `notebook_calls_sync_dirty_idx` ON `notebook_calls` (`syncDirty`) WHERE "syncDirty" = 1;--> statement-breakpoint
CREATE INDEX `notebook_calls_game_idx` ON `notebook_calls` (`gameId`);--> statement-breakpoint
CREATE INDEX `notebook_notes_sync_dirty_idx` ON `notebook_notes` (`syncDirty`) WHERE "syncDirty" = 1;