ALTER TABLE `planned_meals` ADD `cook_servings` real DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `planned_meals` ADD `details` text;--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `shop_date` text;--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `is_staple` integer DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `shopping_items` ADD `pantry_item_id` text;