CREATE TABLE "feedback_report_images" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"report_id" uuid NOT NULL,
	"position" integer NOT NULL,
	"source" text NOT NULL,
	"storage_path" text NOT NULL,
	"mime_type" text NOT NULL,
	"size" integer NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "feedback_report_images_source_check" CHECK (source IN ('screenshot', 'upload'))
);
--> statement-breakpoint
ALTER TABLE "feedback_report_images" ADD CONSTRAINT "feedback_report_images_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "public"."feedback_reports"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "feedback_report_images_report_position_key" ON "feedback_report_images" USING btree ("report_id" uuid_ops,"position");