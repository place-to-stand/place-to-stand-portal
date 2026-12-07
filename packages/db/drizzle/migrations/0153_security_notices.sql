CREATE TABLE "security_notices" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"claimed_at" timestamp with time zone,
	"sent_at" timestamp with time zone,
	CONSTRAINT "security_notices_kind_check" CHECK ("security_notices"."kind" in ('two_factor_added', 'two_factor_removed', 'two_factor_reset'))
);
--> statement-breakpoint
CREATE INDEX "idx_security_notices_unsent" ON "security_notices" USING btree ("created_at") WHERE (sent_at IS NULL);