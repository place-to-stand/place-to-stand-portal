ALTER TYPE "public"."managed_service_finding_status" ADD VALUE 'NOT_REPRODUCED';--> statement-breakpoint
ALTER TABLE "managed_service_findings" ADD COLUMN "files" text[];--> statement-breakpoint
ALTER TABLE "managed_service_runs" ADD COLUMN "verdicts" jsonb;