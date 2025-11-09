CREATE TABLE "token_transfers" (
	"signature" text NOT NULL,
	"ix" text NOT NULL,
	"slot" bigint NOT NULL,
	"op" text NOT NULL,
	"mint" text,
	"source" text,
	"destination" text,
	"authority" text,
	"amount" numeric(20, 0) NOT NULL,
	"decimals" integer,
	CONSTRAINT "token_transfers_signature_ix_pk" PRIMARY KEY("signature","ix")
);
