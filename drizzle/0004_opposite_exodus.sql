CREATE TABLE "account_signatures" (
	"address" text NOT NULL,
	"signature" text NOT NULL,
	"slot" bigint NOT NULL,
	CONSTRAINT "account_signatures_address_signature_pk" PRIMARY KEY("address","signature")
);
--> statement-breakpoint
CREATE TABLE "signatures" (
	"signature" text PRIMARY KEY NOT NULL,
	"slot" bigint NOT NULL,
	"block_time" timestamp with time zone,
	"failed" boolean DEFAULT false NOT NULL,
	"source" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "checkpoints" ADD COLUMN "oldest_slot" bigint;--> statement-breakpoint
ALTER TABLE "checkpoints" ADD COLUMN "newest_sig" text;--> statement-breakpoint
ALTER TABLE "checkpoints" ADD COLUMN "newest_slot" bigint;--> statement-breakpoint
ALTER TABLE "checkpoints" ADD COLUMN "backfill_done" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX "signatures_status_idx" ON "signatures" USING btree ("status");