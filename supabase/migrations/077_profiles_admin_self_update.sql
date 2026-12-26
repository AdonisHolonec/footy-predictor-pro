-- 077: let an admin save their own profile.
--
-- users_update_own_profile (008) also required role = 'user'. That was the only thing
-- stopping a client from writing role = 'admin' on itself, but it refused EVERY update
-- on an admin's own row: favourite leagues, notification choices, and the "leagues
-- chosen" mark, so the welcome dialog came back for ever.
--
-- Since 027/029 the BEFORE UPDATE trigger protect_profiles_privilege_columns rejects any
-- client change to role, is_blocked, tier, subscription, trial and billing columns, for
-- every role. The escalation stays closed there; the policy only answers "is it my row".
-- A blocked account still cannot write.

alter policy "users_update_own_profile"
on public.profiles
using (auth.uid() = user_id)
with check (
  auth.uid() = user_id
  and is_blocked = false
);
