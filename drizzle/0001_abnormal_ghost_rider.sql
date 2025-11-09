CREATE TABLE "system_transfers" (
	"signature" text NOT NULL,
	"ix" text NOT NULL,
	"slot" bigint NOT NULL,
	"op" text NOT NULL,
	"source" text NOT NULL,
	"destination" text NOT NULL,
	"lamports" bigint NOT NULL,
	CONSTRAINT "system_transfers_signature_ix_pk" PRIMARY KEY("signature","ix")
);
