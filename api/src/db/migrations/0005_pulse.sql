ALTER TABLE `entries` ADD `amount` real;--> statement-breakpoint
ALTER TABLE `entries` ADD `target` real;--> statement-breakpoint
ALTER TABLE `entries` ADD `unit` text;--> statement-breakpoint
ALTER TABLE `habits` ADD `icon` text DEFAULT 'auto' NOT NULL;--> statement-breakpoint
ALTER TABLE `habits` ADD `period` text DEFAULT 'any' NOT NULL;--> statement-breakpoint
ALTER TABLE `habits` ADD `reminder` text;--> statement-breakpoint
ALTER TABLE `habits` ADD `position` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `habits` ADD `vacations` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `habits` ADD `goal` real;--> statement-breakpoint
ALTER TABLE `habits` ADD `unit` text;