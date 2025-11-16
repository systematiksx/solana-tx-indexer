CREATE TABLE "balance_changes" (
	"signature" text NOT NULL,
	"address" text NOT NULL,
	"slot" bigint NOT NULL,
	"pre" bigint NOT NULL,
	"post" bigint NOT NULL,
	"delta" bigint NOT NULL,
	CONSTRAINT "balance_changes_signature_address_pk" PRIMARY KEY("signature","address")
);
