-- Managed-services contracts stand on their own: a name and a slug, and a
-- company only when the contract is for a client (none for our internal
-- projects). Schedules, runs, findings and memories now belong to the
-- contract instead of the company. Existing rows are backfilled from the
-- contract their company had.

ALTER TABLE "managed_service_configs" ADD COLUMN "name" text;--> statement-breakpoint
ALTER TABLE "managed_service_configs" ADD COLUMN "slug" text;--> statement-breakpoint
UPDATE "managed_service_configs" AS c SET "name" = co."name", "slug" = coalesce(co."slug", c."id"::text) FROM "companies" AS co WHERE co."id" = c."company_id";--> statement-breakpoint
ALTER TABLE "managed_service_configs" ALTER COLUMN "name" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "managed_service_configs" ALTER COLUMN "slug" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "managed_service_configs" ALTER COLUMN "company_id" DROP NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "managed_service_configs_slug_key" ON "managed_service_configs" USING btree ("slug" text_ops) WHERE (deleted_at IS NULL);--> statement-breakpoint

ALTER TABLE "managed_service_schedules" ADD COLUMN "config_id" uuid;--> statement-breakpoint
ALTER TABLE "managed_service_runs" ADD COLUMN "config_id" uuid;--> statement-breakpoint
ALTER TABLE "managed_service_findings" ADD COLUMN "config_id" uuid;--> statement-breakpoint
ALTER TABLE "managed_service_memories" ADD COLUMN "config_id" uuid;--> statement-breakpoint

-- Each company's live contract (at most one), else its latest deleted one.
UPDATE "managed_service_schedules" AS t SET "config_id" = (SELECT c."id" FROM "managed_service_configs" AS c WHERE c."company_id" = t."company_id" ORDER BY (c."deleted_at" IS NULL) DESC, c."created_at" DESC LIMIT 1);--> statement-breakpoint
UPDATE "managed_service_runs" AS t SET "config_id" = (SELECT c."id" FROM "managed_service_configs" AS c WHERE c."company_id" = t."company_id" ORDER BY (c."deleted_at" IS NULL) DESC, c."created_at" DESC LIMIT 1);--> statement-breakpoint
UPDATE "managed_service_findings" AS t SET "config_id" = (SELECT c."id" FROM "managed_service_configs" AS c WHERE c."company_id" = t."company_id" ORDER BY (c."deleted_at" IS NULL) DESC, c."created_at" DESC LIMIT 1);--> statement-breakpoint
UPDATE "managed_service_memories" AS t SET "config_id" = (SELECT c."id" FROM "managed_service_configs" AS c WHERE c."company_id" = t."company_id" ORDER BY (c."deleted_at" IS NULL) DESC, c."created_at" DESC LIMIT 1);--> statement-breakpoint

ALTER TABLE "managed_service_schedules" ALTER COLUMN "config_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "managed_service_runs" ALTER COLUMN "config_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "managed_service_findings" ALTER COLUMN "config_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "managed_service_memories" ALTER COLUMN "config_id" SET NOT NULL;--> statement-breakpoint

-- Dropping company_id also drops its foreign keys, unique key and indexes.
ALTER TABLE "managed_service_schedules" DROP COLUMN "company_id";--> statement-breakpoint
ALTER TABLE "managed_service_runs" DROP COLUMN "company_id";--> statement-breakpoint
ALTER TABLE "managed_service_findings" DROP COLUMN "company_id";--> statement-breakpoint
ALTER TABLE "managed_service_memories" DROP COLUMN "company_id";--> statement-breakpoint

ALTER TABLE "managed_service_schedules" ADD CONSTRAINT "managed_service_schedules_config_id_fkey" FOREIGN KEY ("config_id") REFERENCES "public"."managed_service_configs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_runs" ADD CONSTRAINT "managed_service_runs_config_id_fkey" FOREIGN KEY ("config_id") REFERENCES "public"."managed_service_configs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_findings" ADD CONSTRAINT "managed_service_findings_config_id_fkey" FOREIGN KEY ("config_id") REFERENCES "public"."managed_service_configs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_memories" ADD CONSTRAINT "managed_service_memories_config_id_fkey" FOREIGN KEY ("config_id") REFERENCES "public"."managed_service_configs"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "managed_service_findings" ADD CONSTRAINT "managed_service_findings_config_key_key" UNIQUE("config_id","key");--> statement-breakpoint
CREATE INDEX "idx_managed_service_schedules_config" ON "managed_service_schedules" USING btree ("config_id" uuid_ops);--> statement-breakpoint
CREATE UNIQUE INDEX "managed_service_runs_schedule_slot_key" ON "managed_service_runs" USING btree ("config_id" uuid_ops,"kind" text_ops,"scheduled_for" timestamptz_ops) WHERE (scheduled_for IS NOT NULL);--> statement-breakpoint
CREATE UNIQUE INDEX "managed_service_runs_one_running_key" ON "managed_service_runs" USING btree ("config_id" uuid_ops,"kind" text_ops) WHERE (status = 'RUNNING'::managed_service_run_status);--> statement-breakpoint
CREATE INDEX "idx_managed_service_runs_config_started" ON "managed_service_runs" USING btree ("config_id" uuid_ops,"started_at" DESC NULLS FIRST);--> statement-breakpoint
CREATE INDEX "idx_managed_service_findings_config_status" ON "managed_service_findings" USING btree ("config_id" uuid_ops,"status");--> statement-breakpoint
CREATE INDEX "idx_managed_service_memories_config" ON "managed_service_memories" USING btree ("config_id" uuid_ops) WHERE (deleted_at IS NULL);
