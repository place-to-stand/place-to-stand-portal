ALTER TYPE "public"."managed_service_provider" ADD VALUE 'RESEND';--> statement-breakpoint
ALTER TABLE "managed_service_apps" ADD COLUMN "resend_domains" jsonb DEFAULT '[]'::jsonb NOT NULL;