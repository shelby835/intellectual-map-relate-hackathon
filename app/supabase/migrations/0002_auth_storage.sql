alter table public.sources add column if not exists storage_path text;

insert into storage.buckets (id, name, public)
values ('source-files', 'source-files', false)
on conflict (id) do nothing;

create policy "source file owner read" on storage.objects for select
using (bucket_id = 'source-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "source file owner insert" on storage.objects for insert
with check (bucket_id = 'source-files' and (storage.foldername(name))[1] = auth.uid()::text);
create policy "source file owner delete" on storage.objects for delete
using (bucket_id = 'source-files' and (storage.foldername(name))[1] = auth.uid()::text);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();
