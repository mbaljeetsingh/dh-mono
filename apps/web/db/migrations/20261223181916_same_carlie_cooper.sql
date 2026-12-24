CREATE TABLE `day_index` (
	`date` text PRIMARY KEY NOT NULL,
	`verses` text NOT NULL,
	`line` text NOT NULL,
	`ang` integer NOT NULL,
	`raag` text NOT NULL,
	`writer` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX `day_index_verses` ON `day_index` (`verses`);