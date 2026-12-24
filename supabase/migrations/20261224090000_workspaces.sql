-- DATAFLOW: ownership, projects, sources and datasets.
-- Not applied to any project yet. Tested by tests/rls.test.ts against a real Postgres engine.
--
-- Every row belongs to a workspace, and every policy asks one function whether the caller owns it.
-- Shared workspaces can be added later by changing that function, not the policies.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.workspaces (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_at timestamptz not null default now()
);
create index workspaces_owner on public.workspaces (owner_id);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  description text not null default '',
  created_at timestamptz not null default now(),
  -- Lets children prove that they sit in the same workspace as their project.
  unique (id, workspace_id)
);
create index projects_workspace on public.projects (workspace_id);

create table public.data_sources (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  project_id uuid not null,
  provider text not null check (provider in ('ga4', 'firebase', 'supabase', 'rest')),
  -- Settings that are safe to show, such as a property number. Never a secret.
  settings jsonb not null default '{}',
  last_synced_at timestamptz,
  created_at timestamptz not null default now(),
  foreign key (project_id, workspace_id) references public.projects (id, workspace_id) on delete cascade
);
create index data_sources_project on public.data_sources (project_id, workspace_id);
create index data_sources_workspace on public.data_sources (workspace_id);

create table public.datasets (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces (id) on delete cascade,
  project_id uuid not null,
  name text not null check (char_length(name) between 1 and 200),
  source_kind text not null check (source_kind in ('csv', 'json', 'api')),
  row_count integer not null check (row_count >= 0),
  columns jsonb not null,
  mapping jsonb not null default '{}',
  report jsonb not null default '{}',
  -- The rows themselves live in a private storage bucket, under the workspace id.
  storage_path text not null,
  imported_at timestamptz not null default now(),
  foreign key (project_id, workspace_id) references public.projects (id, workspace_id) on delete cascade
);
create index datasets_project on public.datasets (project_id, workspace_id);
create index datasets_workspace on public.datasets (workspace_id);

-- Provider secrets. No policy and no grant: only server code with the service role can read them.
create table private.data_source_credentials (
  data_source_id uuid primary key references public.data_sources (id) on delete cascade,
  secret text not null,
  updated_at timestamptz not null default now()
);
alter table private.data_source_credentials enable row level security;

create function private.owns_workspace(target uuid) returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.workspaces w
    where w.id = target and w.owner_id = (select auth.uid())
  );
$$;
revoke all on function private.owns_workspace(uuid) from public;
grant execute on function private.owns_workspace(uuid) to authenticated;

alter table public.workspaces enable row level security;
alter table public.projects enable row level security;
alter table public.data_sources enable row level security;
alter table public.datasets enable row level security;

create policy "owners manage their workspaces" on public.workspaces
  for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create policy "owners manage projects" on public.projects
  for all to authenticated
  using (private.owns_workspace(workspace_id)) with check (private.owns_workspace(workspace_id));

create policy "owners manage data sources" on public.data_sources
  for all to authenticated
  using (private.owns_workspace(workspace_id)) with check (private.owns_workspace(workspace_id));

create policy "owners manage datasets" on public.datasets
  for all to authenticated
  using (private.owns_workspace(workspace_id)) with check (private.owns_workspace(workspace_id));

revoke all on public.workspaces, public.projects, public.data_sources, public.datasets from anon;
grant select, insert, update, delete on public.workspaces, public.projects, public.data_sources, public.datasets to authenticated;
