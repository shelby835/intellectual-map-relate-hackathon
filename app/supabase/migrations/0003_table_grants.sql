-- Tables created through SQL need explicit API access grants.
-- Row-level security policies still restrict each user to their own rows.
grant usage on schema public to authenticated;

grant select, insert, update, delete on table public.profiles to authenticated;
grant select, insert, update, delete on table public.sources to authenticated;
grant select, insert, update, delete on table public.notes to authenticated;
grant select, insert, update, delete on table public.nodes to authenticated;
grant select, insert, update, delete on table public.edges to authenticated;
grant select, insert, update, delete on table public.extraction_jobs to authenticated;
