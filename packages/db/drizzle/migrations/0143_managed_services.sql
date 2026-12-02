CREATE TYPE "public"."managed_service_cadence" AS ENUM('DAILY', 'WEEKLY', 'BIWEEKLY', 'MONTHLY');--> statement-breakpoint
CREATE TYPE "public"."managed_service_finding_status" AS ENUM('OPEN', 'RESOLVED', 'ACCEPTED_RISK', 'FALSE_POSITIVE');--> statement-breakpoint
CREATE TYPE "public"."managed_service_memory_kind" AS ENUM('DECISION', 'FACT', 'ANSWER');--> statement-breakpoint
CREATE TYPE "public"."managed_service_occurrence_kind" AS ENUM('FINDING', 'FLAGGED', 'DISMISSED');--> statement-breakpoint
CREATE TYPE "public"."managed_service_provider" AS ENUM('VERCEL', 'SUPABASE', 'POSTHOG', 'GITHUB');--> statement-breakpoint
CREATE TYPE "public"."managed_service_rating" AS ENUM('GREEN', 'YELLOW', 'RED');--> statement-breakpoint
CREATE TYPE "public"."managed_service_run_status" AS ENUM('RUNNING', 'COMPLETED', 'FAILED');--> statement-breakpoint
CREATE TYPE "public"."managed_service_run_trigger" AS ENUM('MANUAL', 'SCHEDULED');--> statement-breakpoint
CREATE TYPE "public"."managed_service_schedule_overlap" AS ENUM('RUN_BOTH', 'SKIP');--> statement-breakpoint
CREATE TABLE "managed_service_apps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"config_id" uuid NOT NULL,
	"project_id" uuid NOT NULL,
	"posthog_projects" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "managed_service_configs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"runner_key" text,
	"models" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"activated_at" timestamp with time zone,
	"activated_by" uuid,
	"baseline_run_id" uuid,
	"review_policy" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"known_noise" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "managed_service_connections" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"config_id" uuid NOT NULL,
	"service" "managed_service_provider" NOT NULL,
	"vault_secret_id" uuid NOT NULL,
	"token_hint" text NOT NULL,
	"token_saved_at" timestamp with time zone NOT NULL,
	"tested_at" timestamp with time zone,
	"test_error" text,
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "managed_service_findings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"key" text NOT NULL,
	"job" text NOT NULL,
	"area" text,
	"severity" text NOT NULL,
	"title" text NOT NULL,
	"evidence" text NOT NULL,
	"suggested_fix" text,
	"status" "managed_service_finding_status" DEFAULT 'OPEN' NOT NULL,
	"first_seen_run_id" uuid,
	"last_seen_run_id" uuid,
	"missed_runs" integer DEFAULT 0 NOT NULL,
	"decision_note" text,
	"decision_pr_url" text,
	"decided_by" uuid,
	"decided_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "managed_service_findings_company_key_key" UNIQUE("company_id","key")
);
--> statement-breakpoint
CREATE TABLE "managed_service_memories" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"kind" "managed_service_memory_kind" NOT NULL,
	"title" text NOT NULL,
	"scope" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"finding_id" uuid,
	"body" text NOT NULL,
	"anchor" jsonb,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "managed_service_run_findings" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"run_id" uuid NOT NULL,
	"finding_id" uuid NOT NULL,
	"kind" "managed_service_occurrence_kind" NOT NULL,
	"severity" text NOT NULL,
	"title" text NOT NULL,
	"evidence" text NOT NULL,
	"verified" text,
	"related_keys" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "managed_service_run_findings_run_finding_key" UNIQUE("run_id","finding_id")
);
--> statement-breakpoint
CREATE TABLE "managed_service_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"kind" text NOT NULL,
	"workflow_run_id" text,
	"status" "managed_service_run_status" DEFAULT 'RUNNING' NOT NULL,
	"trigger" "managed_service_run_trigger" DEFAULT 'MANUAL' NOT NULL,
	"scheduled_for" timestamp with time zone,
	"requested_by" uuid,
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone,
	"overall_rating" "managed_service_rating",
	"overall_reason" text,
	"report_markdown" text,
	"attention" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"jobs" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"followups" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"connections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"models" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"head_shas" jsonb,
	"cost_usd" numeric(10, 4),
	"cost_detail" jsonb,
	"progress" jsonb,
	"task_id" uuid,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "managed_service_runs_workflow_run_id_key" UNIQUE("workflow_run_id")
);
--> statement-breakpoint
CREATE TABLE "managed_service_schedules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"company_id" uuid NOT NULL,
	"kinds" text[] NOT NULL,
	"cadence" "managed_service_cadence" NOT NULL,
	"next_run_at" timestamp with time zone NOT NULL,
	"skips" timestamp with time zone[] DEFAULT '{}'::timestamptz[] NOT NULL,
	"forced" timestamp with time zone[] DEFAULT '{}'::timestamptz[] NOT NULL,
	"overlap" "managed_service_schedule_overlap",
	"created_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "managed_service_apps" ADD CONSTRAINT "managed_service_apps_config_id_fkey" FOREIGN KEY ("config_id") REFERENCES "public"."managed_service_configs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_apps" ADD CONSTRAINT "managed_service_apps_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_configs" ADD CONSTRAINT "managed_service_configs_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_configs" ADD CONSTRAINT "managed_service_configs_activated_by_fkey" FOREIGN KEY ("activated_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_connections" ADD CONSTRAINT "managed_service_connections_config_id_fkey" FOREIGN KEY ("config_id") REFERENCES "public"."managed_service_configs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_connections" ADD CONSTRAINT "managed_service_connections_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_findings" ADD CONSTRAINT "managed_service_findings_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_findings" ADD CONSTRAINT "managed_service_findings_first_seen_run_id_fkey" FOREIGN KEY ("first_seen_run_id") REFERENCES "public"."managed_service_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_findings" ADD CONSTRAINT "managed_service_findings_last_seen_run_id_fkey" FOREIGN KEY ("last_seen_run_id") REFERENCES "public"."managed_service_runs"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_findings" ADD CONSTRAINT "managed_service_findings_decided_by_fkey" FOREIGN KEY ("decided_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_memories" ADD CONSTRAINT "managed_service_memories_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_memories" ADD CONSTRAINT "managed_service_memories_finding_id_fkey" FOREIGN KEY ("finding_id") REFERENCES "public"."managed_service_findings"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_memories" ADD CONSTRAINT "managed_service_memories_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_run_findings" ADD CONSTRAINT "managed_service_run_findings_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "public"."managed_service_runs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_run_findings" ADD CONSTRAINT "managed_service_run_findings_finding_id_fkey" FOREIGN KEY ("finding_id") REFERENCES "public"."managed_service_findings"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_runs" ADD CONSTRAINT "managed_service_runs_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_runs" ADD CONSTRAINT "managed_service_runs_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "public"."tasks"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_runs" ADD CONSTRAINT "managed_service_runs_requested_by_fkey" FOREIGN KEY ("requested_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_schedules" ADD CONSTRAINT "managed_service_schedules_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."companies"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_schedules" ADD CONSTRAINT "managed_service_schedules_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "managed_service_apps_config_project_key" ON "managed_service_apps" USING btree ("config_id" uuid_ops,"project_id" uuid_ops) WHERE (deleted_at IS NULL);--> statement-breakpoint
CREATE UNIQUE INDEX "managed_service_configs_company_key" ON "managed_service_configs" USING btree ("company_id" uuid_ops) WHERE (deleted_at IS NULL);--> statement-breakpoint
CREATE UNIQUE INDEX "managed_service_connections_config_service_key" ON "managed_service_connections" USING btree ("config_id" uuid_ops,"service") WHERE (deleted_at IS NULL);--> statement-breakpoint
CREATE INDEX "idx_managed_service_findings_company_status" ON "managed_service_findings" USING btree ("company_id" uuid_ops,"status");--> statement-breakpoint
CREATE INDEX "idx_managed_service_memories_company" ON "managed_service_memories" USING btree ("company_id" uuid_ops) WHERE (deleted_at IS NULL);--> statement-breakpoint
CREATE INDEX "idx_managed_service_run_findings_finding" ON "managed_service_run_findings" USING btree ("finding_id" uuid_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "managed_service_runs_schedule_slot_key" ON "managed_service_runs" USING btree ("company_id" uuid_ops,"kind" text_ops,"scheduled_for" timestamptz_ops) WHERE (scheduled_for IS NOT NULL);--> statement-breakpoint
CREATE UNIQUE INDEX "managed_service_runs_one_running_key" ON "managed_service_runs" USING btree ("company_id" uuid_ops,"kind" text_ops) WHERE (status = 'RUNNING'::managed_service_run_status);--> statement-breakpoint
CREATE INDEX "idx_managed_service_runs_company_started" ON "managed_service_runs" USING btree ("company_id" uuid_ops,"started_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "idx_managed_service_schedules_due" ON "managed_service_schedules" USING btree ("next_run_at") WHERE (deleted_at IS NULL);--> statement-breakpoint
CREATE INDEX "idx_managed_service_schedules_company" ON "managed_service_schedules" USING btree ("company_id" uuid_ops);