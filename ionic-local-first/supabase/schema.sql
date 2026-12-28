-- Run this once in the Supabase SQL editor.
-- It creates the tasks table, locks it down with Row Level Security,
-- and adds a push function that resolves conflicts with "last write wins".

create table if not exists public.tasks (
  id uuid primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 500),
  done boolean not null default false,
  deleted boolean not null default false,
  -- When the user made the change, from the device clock. Used to pick a winner.
  updated_at timestamptz not null,
  -- When the server stored the change. Used by devices to pull new changes.
  server_updated_at timestamptz not null default now()
);

create index if not exists tasks_user_server_updated_idx
  on public.tasks (user_id, server_updated_at, id);

alter table public.tasks enable row level security;

drop policy if exists "Users manage their own tasks" on public.tasks;
create policy "Users manage their own tasks" on public.tasks
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

-- Stamp every insert and update with the server time.
create or replace function public.tasks_touch_server_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.server_updated_at := now();
  return new;
end;
$$;

drop trigger if exists tasks_touch on public.tasks;
create trigger tasks_touch
  before insert or update on public.tasks
  for each row execute function public.tasks_touch_server_updated_at();

-- Devices send their pending changes here as a JSON array.
-- A change is applied only if it is newer than what the server has,
-- so an old offline edit can't overwrite a newer one.
-- It returns what the server holds for every row sent, accepted or not,
-- so a device whose edit lost can adopt the winning version.
drop function if exists public.push_tasks(jsonb);
create function public.push_tasks(rows jsonb)
returns setof public.tasks
language sql
security invoker
set search_path = ''
as $$
  insert into public.tasks (id, title, done, deleted, updated_at)
  select
    (r ->> 'id')::uuid,
    r ->> 'title',
    (r ->> 'done')::boolean,
    (r ->> 'deleted')::boolean,
    (r ->> 'updated_at')::timestamptz
  from jsonb_array_elements(rows) as r
  on conflict (id) do update
    set title = excluded.title,
        done = excluded.done,
        deleted = excluded.deleted,
        updated_at = excluded.updated_at
    where public.tasks.updated_at < excluded.updated_at;

  select t.*
  from public.tasks as t
  where t.id in (select (r ->> 'id')::uuid from jsonb_array_elements(rows) as r);
$$;

grant execute on function public.push_tasks(jsonb) to authenticated;
