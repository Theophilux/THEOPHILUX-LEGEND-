-- ============================================================================
-- Face & Logo Guess 🎯 (Guess Arena) — Supabase Schema, RLS & Leaderboards
-- Run this SQL in Supabase Dashboard → SQL Editor.
-- Safe to run multiple times (idempotent).
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Scores table
create table if not exists public.guess_scores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null,
  score integer not null check (score >= 0 and score <= 10000),
  correct integer not null default 0 check (correct >= 0),
  total integer not null default 15 check (total > 0),
  created_at timestamptz not null default now()
);

create index if not exists idx_guess_scores_cat_score
  on public.guess_scores (category, score desc);

create index if not exists idx_guess_scores_user_cat
  on public.guess_scores (user_id, category);

-- 2. Row Level Security
alter table public.guess_scores enable row level security;

drop policy if exists "guess_scores_select_all" on public.guess_scores;
create policy "guess_scores_select_all"
  on public.guess_scores
  for select
  using (true);

drop policy if exists "guess_scores_insert_own" on public.guess_scores;
create policy "guess_scores_insert_own"
  on public.guess_scores
  for insert
  with check (auth.uid() = user_id);

-- 3. Per-category leaderboard RPC (each user's best score, top 50)
create or replace function public.guess_leaderboard(cat text)
returns table (
  pos bigint,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  best_score integer
)
language sql
stable
security definer
set search_path = public
as $$
  with best_per_user as (
    select
      gs.user_id,
      max(gs.score)::integer as best_score
    from public.guess_scores gs
    where gs.category = cat
    group by gs.user_id
  )
  select
    row_number() over (order by b.best_score desc, p.username asc) as pos,
    b.user_id,
    coalesce(p.username, 'player') as username,
    coalesce(p.display_name, p.username, 'Player') as display_name,
    p.avatar_url,
    b.best_score
  from best_per_user b
  left join public.profiles p on p.id = b.user_id
  order by b.best_score desc, p.username asc
  limit 50;
$$;

-- 4. Overall leaderboard RPC (sum of each user's best score per category, top 50)
create or replace function public.guess_overall_leaderboard()
returns table (
  pos bigint,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  best_score integer
)
language sql
stable
security definer
set search_path = public
as $$
  with best_per_user_cat as (
    select
      gs.user_id,
      gs.category,
      max(gs.score)::integer as best_cat_score
    from public.guess_scores gs
    group by gs.user_id, gs.category
  ),
  totals as (
    select
      user_id,
      sum(best_cat_score)::integer as best_score
    from best_per_user_cat
    group by user_id
  )
  select
    row_number() over (order by t.best_score desc, p.username asc) as pos,
    t.user_id,
    coalesce(p.username, 'player') as username,
    coalesce(p.display_name, p.username, 'Player') as display_name,
    p.avatar_url,
    t.best_score
  from totals t
  left join public.profiles p on p.id = t.user_id
  order by t.best_score desc, p.username asc
  limit 50;
$$;

grant execute on function public.guess_leaderboard(text) to anon, authenticated;
grant execute on function public.guess_overall_leaderboard() to anon, authenticated;

-- 5. Insert game row into public.games (idempotent)
insert into public.games (name, description, icon)
select
  'Face & Logo Guess 🎯',
  '22 photo categories: Footballers, Stadiums, Celebrities, Flags, Landmarks, Nature, Gaming & No-Name Logos.',
  '🎯'
where not exists (
  select 1
  from public.games g
  where g.name ilike '%face%logo%' or g.name ilike '%guess arena%'
);
