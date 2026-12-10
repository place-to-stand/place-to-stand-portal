-- Security scan finding #15: the forced password reset flag moves from
-- user_metadata (the user can write it) to app_metadata (only the service
-- role can). Copy every pending flag across; additive, so the code still
-- reading user_metadata keeps working until the new code deploys.
UPDATE auth.users
SET raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"must_reset_password": true}'::jsonb
WHERE raw_user_meta_data ->> 'must_reset_password' = 'true'
  AND coalesce(raw_app_meta_data ->> 'must_reset_password', '') <> 'true';
