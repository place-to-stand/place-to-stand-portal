-- A notice for every authenticator app added or removed, written by the
-- database so no path can skip it: the portals' own pages, a script calling
-- Supabase's API with a stolen session, or anything else. The portal's
-- /api/cron/security-notices job mails each with our template. Supabase's
-- own mfa_factor_enrolled / mfa_factor_unenrolled notices are off.
--
-- SECURITY DEFINER: the writes to auth.mfa_factors come from Supabase Auth's
-- own role, which can't insert into public tables.
--
-- An admin's reset (lib/people/person-sign-in.ts) deletes the apps itself
-- with pts.security_notice = 'reset' set for its transaction, and writes one
-- two_factor_reset notice instead of one "removed" per app. That needs the
-- portal's database role to delete from auth.mfa_factors, so stop here, before
-- anything changes, if it can't (hosted Supabase narrows what it may do in
-- auth).
DO $$
begin
	if not has_table_privilege(current_user, 'auth.mfa_factors', 'DELETE') then
		raise exception 'The portal role % cannot delete from auth.mfa_factors, which an admin''s two-factor reset needs', current_user;
	end if;
end
$$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.record_two_factor_notice()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
	if tg_op = 'UPDATE' then
		insert into public.security_notices (user_id, kind)
		values (new.user_id, 'two_factor_added');
		return new;
	end if;
	-- Nothing when the whole sign-in is being deleted (the apps go with it).
	if coalesce(current_setting('pts.security_notice', true), '') <> 'reset'
		and exists (select 1 from auth.users where id = old.user_id) then
		insert into public.security_notices (user_id, kind)
		values (old.user_id, 'two_factor_removed');
	end if;
	return old;
end;
$function$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.record_two_factor_notice() FROM PUBLIC, anon, authenticated;
--> statement-breakpoint
-- Verifying an app is what turns it on: unverified -> verified, once. Every
-- factor type, so a phone or passkey factor, should one ever be switched on,
-- can't be added quietly either.
CREATE TRIGGER security_notice_two_factor_added
	AFTER UPDATE OF status ON auth.mfa_factors
	FOR EACH ROW
	WHEN (old.status <> 'verified' AND new.status = 'verified')
	EXECUTE FUNCTION public.record_two_factor_notice();
--> statement-breakpoint
-- Only an app that worked: setup throws away unfinished (unverified) ones.
CREATE TRIGGER security_notice_two_factor_removed
	AFTER DELETE ON auth.mfa_factors
	FOR EACH ROW
	WHEN (old.status = 'verified')
	EXECUTE FUNCTION public.record_two_factor_notice();
