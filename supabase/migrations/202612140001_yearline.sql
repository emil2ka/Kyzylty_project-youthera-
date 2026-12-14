-- Supabase stores published program details and an aggregate hourly count.
-- No chat history, names, speech, IPs or student budget fields.
begin;
create table if not exists public.yearline_programs (
  career text primary key,
  code text not null,
  title_ru text not null,
  title_kk text not null,
  slug text not null check (slug ~ '^[a-z0-9-]+$'),
  verified_on date not null,
  published boolean not null default false
);
alter table public.yearline_programs enable row level security;
revoke all on public.yearline_programs from public, anon, authenticated;
grant select on public.yearline_programs to anon, authenticated, service_role;
drop policy if exists yearline_public_read on public.yearline_programs;
create policy yearline_public_read on public.yearline_programs
  for select to anon, authenticated using (published);

insert into public.yearline_programs (career, code, title_ru, title_kk, slug, verified_on, published)
values ('teacher', '6В01506', 'Математика', 'Математика', 'matematika-poliyazychnoe-obuchenie', '2026-12-14', true),
       ('programmer','6B06104','Информационные системы','Ақпараттық жүйелер','informacionnye-sistemy','2026-12-14', true),
       ('accountant','6B04105','Бухгалтерский учёт и экономический анализ','Бухгалтерлік есеп және экономикалық талдау','buhgalterskij-uchet-i-ekonomicheskij-analiz','2026-12-14',true)
on conflict (career) do nothing;

create table if not exists public.yearline_usage (
  bucket timestamptz primary key,
  turns integer not null check (turns between 1 and 60)
);
alter table public.yearline_usage enable row level security;
revoke all on public.yearline_usage from public, anon, authenticated;
grant select, insert, update, delete on public.yearline_usage to service_role;
create or replace function public.yearline_turn() returns boolean
language plpgsql security invoker set search_path = '' as $$
declare
  current_hour timestamptz := date_trunc('hour', now(), 'UTC');
begin
  delete from public.yearline_usage where bucket < current_hour - interval '24 hours';
  insert into public.yearline_usage as usage (bucket,turns) values (current_hour,1)
    on conflict(bucket) do update set turns=usage.turns+1 where usage.turns<60;
  return found;
end;
$$;
revoke all on function public.yearline_turn() from public, anon, authenticated;
grant execute on function public.yearline_turn() to service_role;
commit;
