ALTER TABLE "managed_service_findings" ADD COLUMN "number" integer;--> statement-breakpoint

-- Number each contract's findings from 1 in the order they were first seen
-- (the first run's start, else when the row was made; findings from one run
-- share both, so their key breaks the tie).
UPDATE "managed_service_findings" AS t SET "number" = n."number"
FROM (
  SELECT f."id", row_number() OVER (
    PARTITION BY f."config_id"
    ORDER BY COALESCE(r."started_at", f."created_at"), f."created_at", f."key"
  ) AS "number"
  FROM "managed_service_findings" AS f
  LEFT JOIN "managed_service_runs" AS r ON r."id" = f."first_seen_run_id"
) AS n
WHERE n."id" = t."id";--> statement-breakpoint

ALTER TABLE "managed_service_findings" ALTER COLUMN "number" SET NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "managed_service_findings_config_number_key" ON "managed_service_findings" USING btree ("config_id","number");
