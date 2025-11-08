CREATE TABLE "checkpoints" (
	"address" text PRIMARY KEY NOT NULL,
	"oldest_sig" text,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "transactions" (
	"signature" text PRIMARY KEY NOT NULL,
	"slot" bigint NOT NULL,
	"block_time" timestamp with time zone,
	"fee" integer NOT NULL,
	"err" jsonb,
	"raw" jsonb NOT NULL,
	"indexed_at" timestamp with time zone DEFAULT now() NOT NULL
);
