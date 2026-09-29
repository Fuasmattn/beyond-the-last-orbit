-- Beyond the Last Orbit global leaderboard (M11, daily boards M16, player IDs and runs M24).
-- Run once in the Supabase dashboard: SQL Editor → New query → paste → Run. Safe to re-run.

create table if not exists public.scores (
  id         bigint generated always as identity primary key,
  mode       text        not null,
  initials   text        not null check (initials ~ '^[A-Z0-9]{3}$'),
  score      integer     not null check (score between 1 and 100000000),
  world      smallint    not null check (world between 0 and 9),
  stage      smallint    not null check (stage between 1 and 20),
  loop       smallint    not null check (loop between 0 and 99),
  created_at timestamptz not null default now()
);

-- M24: anonymous per-browser player ID (random UUID from the client). Older rows stay null.
alter table public.scores add column if not exists player_id uuid;

-- Boards: the main run and one per day (`daily:YYYY-MM-DD`). Rows from the retired 'rhythm' run stay valid.
alter table public.scores drop constraint if exists scores_mode_check;
alter table public.scores add constraint scores_mode_check
  check (mode ~ '^(rogue|rhythm|daily:\d{4}-\d{2}-\d{2})$');

create index if not exists scores_top_idx on public.scores (mode, score desc, created_at);

alter table public.scores enable row level security;

-- Anyone may read the board and add a row. No update or delete policies: rows are append-only for clients.
drop policy if exists "scores are public" on public.scores;
create policy "scores are public" on public.scores for select to anon using (true);

drop policy if exists "anyone can submit a score" on public.scores;
create policy "anyone can submit a score" on public.scores for insert to anon with check (true);

-- Column-level grants: clients cannot set id or created_at, and cannot update or delete.
-- player_id is write-only for clients; only the dashboard (service role) can read it.
revoke all on public.scores from anon, authenticated;
grant select (id, mode, initials, score, world, stage, loop, created_at) on public.scores to anon;
grant insert (mode, initials, score, world, stage, loop, player_id) on public.scores to anon;

-- M24: one row per finished run (death or END RUN), for player stats. Write-only for clients.
create table if not exists public.runs (
  id         bigint generated always as identity primary key,
  player_id  uuid        not null,
  mode       text        not null check (mode ~ '^(rogue|daily:\d{4}-\d{2}-\d{2})$'),
  score      integer     not null check (score between 0 and 100000000),
  world      smallint    not null check (world between 0 and 9),
  stage      smallint    not null check (stage between 1 and 20),
  loop       smallint    not null check (loop between 0 and 99),
  kills      integer     not null check (kills between 0 and 1000000),
  bosses     smallint    not null check (bosses between 0 and 999),
  upgrades   smallint    not null check (upgrades between 0 and 999),
  created_at timestamptz not null default now()
);

create index if not exists runs_player_idx on public.runs (player_id, created_at);

alter table public.runs enable row level security;

drop policy if exists "anyone can log a run" on public.runs;
create policy "anyone can log a run" on public.runs for insert to anon with check (true);

revoke all on public.runs from anon, authenticated;
grant insert (player_id, mode, score, world, stage, loop, kills, bosses, upgrades) on public.runs to anon;
