-- Superior Learning Hub: Announcements Table, RLS Policies & Realtime Configuration
-- Run this in the Supabase SQL Editor if your announcements table needs RLS DELETE/INSERT policies.

create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  message text not null,
  category text not null default 'General Notice',
  author_id uuid references auth.users(id) on delete set null,
  author_username text not null default '@faizan00',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.announcements enable row level security;

-- Ensure Realtime DELETE payloads always include the deleted row's id
alter table public.announcements replica identity full;

-- Helper predicate for designated Superior Learning Hub admins
create or replace function public.is_slh_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    lower(coalesce(auth.jwt() ->> 'email', '')) = 'su92-bssem-f25-231@superior.edu.pk'
    or exists (
      select 1
      from public.profiles p
      where p.id = auth.uid()
        and (
          lower(coalesce(p.role, '')) = 'admin'
          or lower(replace(coalesce(p.username, ''), '@', '')) = 'faizan00'
        )
    );
$$;

-- 1. All authenticated students and admins can read published announcements
drop policy if exists "Authenticated users can read announcements" on public.announcements;
create policy "Authenticated users can read announcements"
  on public.announcements
  for select
  to authenticated
  using (true);

-- 2. Authenticated admins can publish new announcements
drop policy if exists "Admins can insert announcements" on public.announcements;
create policy "Admins can insert announcements"
  on public.announcements
  for insert
  to authenticated
  with check (public.is_slh_admin());

-- 3. Authenticated admins can update announcements
drop policy if exists "Admins can update announcements" on public.announcements;
create policy "Admins can update announcements"
  on public.announcements
  for update
  to authenticated
  using (public.is_slh_admin())
  with check (public.is_slh_admin());

-- 4. Authenticated admins can delete announcements cleanly (no silent RLS denial)
drop policy if exists "Admins can delete announcements" on public.announcements;
create policy "Admins can delete announcements"
  on public.announcements
  for delete
  to authenticated
  using (public.is_slh_admin());

-- Add announcements table to Realtime publication so deletes vanish immediately on all student dashboards
do $$
begin
  if not exists (
    select 1
    from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'announcements'
  ) then
    alter publication supabase_realtime add table public.announcements;
  end if;
end $$;
