ALTER TABLE "transactions" ADD COLUMN "fee_payer" text;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "compute_units" integer;--> statement-breakpoint
ALTER TABLE "transactions" ADD COLUMN "version" text;