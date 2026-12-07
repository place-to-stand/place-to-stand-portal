-- Each report's one screenshot becomes its first image. Spam reports never
-- kept a picture, so they have none to copy.
INSERT INTO "feedback_report_images" ("report_id", "position", "source", "storage_path", "mime_type", "size", "created_at")
SELECT "id", 0, 'screenshot', "screenshot_path", "screenshot_mime_type", GREATEST(COALESCE("screenshot_size", 1), 1), "created_at"
FROM "feedback_reports"
WHERE "screenshot_path" IS NOT NULL AND "screenshot_mime_type" IS NOT NULL
ON CONFLICT DO NOTHING;
