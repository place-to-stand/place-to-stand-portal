ALTER TABLE "managed_service_runs" ADD COLUMN "areas" text[];--> statement-breakpoint
ALTER TABLE "managed_service_runs" ADD COLUMN "code_scan" text;--> statement-breakpoint
ALTER TABLE "managed_service_runs" ADD COLUMN "review_started_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "managed_service_runs" ADD COLUMN "review_started_by" uuid;--> statement-breakpoint
ALTER TABLE "managed_service_schedules" ADD COLUMN "code_scan" text DEFAULT 'full' NOT NULL;--> statement-breakpoint
ALTER TABLE "managed_service_runs" ADD CONSTRAINT "managed_service_runs_review_started_by_fkey" FOREIGN KEY ("review_started_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;