ALTER TABLE "signatures" ADD COLUMN "commitment" text DEFAULT 'finalized' NOT NULL;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "commitment" text DEFAULT 'finalized' NOT NULL;