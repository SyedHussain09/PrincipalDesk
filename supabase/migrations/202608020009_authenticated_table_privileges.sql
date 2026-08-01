-- PrincipalDesk API roles need table privileges before row-level policies are evaluated.
-- RLS remains enabled on every exposed table and continues to enforce tenant isolation.
begin;

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete
on all tables in schema public
to authenticated;

grant usage, select
on all sequences in schema public
to authenticated;

grant select
on public.plans, public.plan_entitlements
to anon;

commit;
