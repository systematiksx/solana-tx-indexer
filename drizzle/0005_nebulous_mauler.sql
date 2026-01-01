CREATE TABLE "stake_ops" (
	"signature" text NOT NULL,
	"ix" text NOT NULL,
	"slot" bigint NOT NULL,
	"op" text NOT NULL,
	"stake_account" text NOT NULL,
	"vote_account" text,
	"authority" text,
	"destination" text,
	"lamports" bigint,
	CONSTRAINT "stake_ops_signature_ix_pk" PRIMARY KEY("signature","ix")
);
