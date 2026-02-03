DROP INDEX "signatures_status_idx";--> statement-breakpoint
CREATE INDEX "signatures_queue_idx" ON "signatures" USING btree ("status","source","slot");