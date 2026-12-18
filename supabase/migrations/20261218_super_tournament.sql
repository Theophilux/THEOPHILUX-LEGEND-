-- ============================================================================
-- Super Tournament 🏆 & Super Account Perks ✨
-- Server-authoritative multiplayer knockout tournaments (6 chosen categories),
-- live synchronized countdown, automatic knockout eliminations to Finals,
-- permanent Tournament Points, and unlockable Super Chat Themes,
-- Super Profile Themes, Super Story Frames & Super Badges.
-- Safe to run multiple times (idempotent).
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Tournaments table
create table if not exists public.super_tournaments (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references auth.users (id) on delete cascade,
  code text not null unique,
  title text not null check (char_length(trim(title)) between 3 and 80),
  description text default '',
  rules jsonb not null default '["Play fairly — no leaving mid-round","Every player gets the same 6 categories at the same time","Bottom half is knocked out after each round until the Final","Winner & finalists earn permanent Super Tournament Points"]'::jsonb,
  categories jsonb not null check (jsonb_typeof(categories) = 'array' and jsonb_array_length(categories) = 6),
  max_players integer not null default 16 check (max_players in (4, 8, 16, 32, 64)),
  round_duration_sec integer not null default 120 check (round_duration_sec between 45 and 300),
  status text not null default 'lobby' check (status in ('lobby', 'countdown', 'active', 'finished', 'cancelled')),
  current_round integer not null default 0 check (current_round >= 0 and current_round <= 6),
  countdown_ends_at timestamptz,
  round_ends_at timestamptz,
  round_seed text not null default encode(gen_random_bytes(8), 'hex'),
  winner_id uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_super_tournaments_status_created
  on public.super_tournaments (status, created_at desc);

create index if not exists idx_super_tournaments_code
  on public.super_tournaments (code);

-- 2. Tournament players table
create table if not exists public.super_tournament_players (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.super_tournaments (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  status text not null default 'joined' check (status in ('joined', 'playing', 'eliminated', 'winner', 'left')),
  total_points integer not null default 0,
  current_round_score integer not null default 0,
  current_round_correct integer not null default 0,
  current_round_time_ms integer not null default 0,
  current_round_submitted_at timestamptz,
  eliminated_round integer,
  rules_accepted boolean not null default true,
  joined_at timestamptz not null default now(),
  unique (tournament_id, user_id)
);

create index if not exists idx_super_tournament_players_tid
  on public.super_tournament_players (tournament_id, status, current_round_score desc);

-- 3. Per-round submission log (prevents double-submits)
create table if not exists public.super_tournament_rounds (
  id uuid primary key default gen_random_uuid(),
  tournament_id uuid not null references public.super_tournaments (id) on delete cascade,
  round_number integer not null check (round_number between 1 and 6),
  category_id text not null,
  user_id uuid not null references auth.users (id) on delete cascade,
  score integer not null default 0 check (score >= 0 and score <= 5000),
  correct integer not null default 0 check (correct >= 0 and correct <= 20),
  total integer not null default 6 check (total > 0 and total <= 20),
  time_ms integer not null default 0 check (time_ms >= 0),
  created_at timestamptz not null default now(),
  unique (tournament_id, round_number, user_id)
);

create index if not exists idx_super_tournament_rounds_tid_round
  on public.super_tournament_rounds (tournament_id, round_number, score desc, time_ms asc);

-- 4. Permanent Super Points & Equipped Perks
create table if not exists public.user_super_progress (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tournament_points integer not null default 0 check (tournament_points >= 0),
  tournaments_played integer not null default 0 check (tournaments_played >= 0),
  tournaments_won integer not null default 0 check (tournaments_won >= 0),
  finals_reached integer not null default 0 check (finals_reached >= 0),
  active_chat_theme text,
  active_profile_theme text,
  active_story_frame text,
  active_super_badge text,
  updated_at timestamptz not null default now()
);

-- 5. Enable RLS
alter table public.super_tournaments enable row level security;
alter table public.super_tournament_players enable row level security;
alter table public.super_tournament_rounds enable row level security;
alter table public.user_super_progress enable row level security;

-- Public SELECT so brackets, profiles, chat themes & story rings render for everyone
drop policy if exists "super_tournaments_select_all" on public.super_tournaments;
create policy "super_tournaments_select_all"
  on public.super_tournaments for select using (true);

drop policy if exists "super_tournaments_insert_own" on public.super_tournaments;
create policy "super_tournaments_insert_own"
  on public.super_tournaments for insert
  with check (auth.uid() = creator_id);

drop policy if exists "super_tournaments_update_creator" on public.super_tournaments;
create policy "super_tournaments_update_creator"
  on public.super_tournaments for update
  using (auth.uid() = creator_id);

drop policy if exists "super_players_select_all" on public.super_tournament_players;
create policy "super_players_select_all"
  on public.super_tournament_players for select using (true);

drop policy if exists "super_rounds_select_all" on public.super_tournament_rounds;
create policy "super_rounds_select_all"
  on public.super_tournament_rounds for select using (true);

drop policy if exists "super_progress_select_all" on public.user_super_progress;
create policy "super_progress_select_all"
  on public.user_super_progress for select using (true);

-- 6. RPC: Join tournament (checks rules, capacity, lobby state)
create or replace function public.join_super_tournament(p_tournament_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.super_tournaments%rowtype;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select * into v_t from public.super_tournaments where id = p_tournament_id for update;
  if not found then
    raise exception 'tournament_not_found';
  end if;

  if exists (
    select 1 from public.super_tournament_players
    where tournament_id = p_tournament_id and user_id = v_uid and status <> 'left'
  ) then
    return jsonb_build_object('ok', true, 'already_joined', true);
  end if;

  if v_t.status <> 'lobby' then
    raise exception 'tournament_already_started';
  end if;

  select count(*) into v_count
  from public.super_tournament_players
  where tournament_id = p_tournament_id and status <> 'left';

  if v_count >= v_t.max_players then
    raise exception 'tournament_full';
  end if;

  insert into public.super_tournament_players (tournament_id, user_id, status, rules_accepted)
  values (p_tournament_id, v_uid, 'joined', true)
  on conflict (tournament_id, user_id)
  do update set status = 'joined', rules_accepted = true, joined_at = now();

  return jsonb_build_object('ok', true, 'already_joined', false);
end;
$$;

-- 7. RPC: Leave tournament (lobby only)
create or replace function public.leave_super_tournament(p_tournament_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  delete from public.super_tournament_players
  where tournament_id = p_tournament_id and user_id = v_uid
    and exists (
      select 1 from public.super_tournaments
      where id = p_tournament_id and status = 'lobby'
    );
  return jsonb_build_object('ok', true);
end;
$$;

-- 8. RPC: Start countdown (creator only, >= 2 players)
create or replace function public.start_super_tournament(
  p_tournament_id uuid,
  p_countdown_sec integer default 15
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.super_tournaments%rowtype;
  v_count integer;
  v_sec integer := greatest(5, least(60, coalesce(p_countdown_sec, 15)));
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_t from public.super_tournaments where id = p_tournament_id for update;
  if not found then raise exception 'tournament_not_found'; end if;
  if v_t.creator_id <> v_uid then raise exception 'not_creator'; end if;
  if v_t.status <> 'lobby' then raise exception 'invalid_status'; end if;

  select count(*) into v_count
  from public.super_tournament_players
  where tournament_id = p_tournament_id and status = 'joined';

  if v_count < 2 then
    raise exception 'need_at_least_2_players';
  end if;

  update public.super_tournaments
  set
    status = 'countdown',
    countdown_ends_at = now() + make_interval(secs => v_sec),
    round_seed = encode(gen_random_bytes(8), 'hex'),
    updated_at = now()
  where id = p_tournament_id;

  return jsonb_build_object('ok', true, 'countdown_sec', v_sec);
end;
$$;

-- 9. Internal helper to award permanent Super Tournament Points
create or replace function public._award_super_points(
  p_user_id uuid,
  p_pts integer,
  p_played_delta integer default 0,
  p_won_delta integer default 0,
  p_finals_delta integer default 0
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.user_super_progress (
    user_id, tournament_points, tournaments_played, tournaments_won, finals_reached, updated_at
  )
  values (
    p_user_id, greatest(0, p_pts), greatest(0, p_played_delta), greatest(0, p_won_delta), greatest(0, p_finals_delta), now()
  )
  on conflict (user_id) do update set
    tournament_points = public.user_super_progress.tournament_points + greatest(0, p_pts),
    tournaments_played = public.user_super_progress.tournaments_played + greatest(0, p_played_delta),
    tournaments_won = public.user_super_progress.tournaments_won + greatest(0, p_won_delta),
    finals_reached = public.user_super_progress.finals_reached + greatest(0, p_finals_delta),
    updated_at = now();
end;
$$;

-- 10. RPC: Advance countdown -> Round 1 OR resolve knockout round -> Next Round / Finals Winner
create or replace function public.advance_super_tournament_state(p_tournament_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_t public.super_tournaments%rowtype;
  v_active_count integer;
  v_submitted_count integer;
  v_advance_count integer;
  v_winner_id uuid;
  v_rec record;
begin
  select * into v_t from public.super_tournaments where id = p_tournament_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'not_found');
  end if;

  -- Phase A: Countdown finished -> Begin Round 1 for everyone simultaneously!
  if v_t.status = 'countdown' and v_t.countdown_ends_at is not null and now() >= v_t.countdown_ends_at then
    update public.super_tournament_players
    set status = 'playing',
        current_round_score = 0,
        current_round_correct = 0,
        current_round_time_ms = 0,
        current_round_submitted_at = null
    where tournament_id = p_tournament_id and status = 'joined';

    update public.super_tournaments
    set status = 'active',
        current_round = 1,
        round_ends_at = now() + make_interval(secs => v_t.round_duration_sec),
        updated_at = now()
    where id = p_tournament_id;

    return jsonb_build_object('ok', true, 'transition', 'round_1_started');
  end if;

  -- Phase B: Active round ready to close? (All submitted OR timer expired)
  if v_t.status = 'active' then
    select count(*), count(*) filter (where current_round_submitted_at is not null)
    into v_active_count, v_submitted_count
    from public.super_tournament_players
    where tournament_id = p_tournament_id and status = 'playing';

    if v_active_count = 0 then
      update public.super_tournaments set status = 'finished', updated_at = now() where id = p_tournament_id;
      return jsonb_build_object('ok', true, 'transition', 'finished_empty');
    end if;

    if v_submitted_count < v_active_count and (v_t.round_ends_at is null or now() < v_t.round_ends_at) then
      return jsonb_build_object('ok', true, 'transition', 'waiting');
    end if;

    -- Final Round: crown the champion when <= 2 active players OR round 6 completes
    if v_active_count <= 2 or v_t.current_round >= 6 then
      for v_rec in
        select
          user_id,
          row_number() over (
            order by
              coalesce(current_round_score, 0) desc,
              coalesce(total_points, 0) desc,
              case when current_round_submitted_at is null then 9999999 else current_round_time_ms end asc,
              joined_at asc
          ) as rk
        from public.super_tournament_players
        where tournament_id = p_tournament_id and status = 'playing'
      loop
        if v_rec.rk = 1 then
          v_winner_id := v_rec.user_id;
          update public.super_tournament_players
          set status = 'winner'
          where tournament_id = p_tournament_id and user_id = v_rec.user_id;
          perform public._award_super_points(v_rec.user_id, 500, 1, 1, 1);
        elsif v_rec.rk = 2 then
          update public.super_tournament_players
          set status = 'eliminated', eliminated_round = v_t.current_round
          where tournament_id = p_tournament_id and user_id = v_rec.user_id;
          perform public._award_super_points(v_rec.user_id, 250, 1, 0, 1);
        elsif v_rec.rk <= 4 then
          update public.super_tournament_players
          set status = 'eliminated', eliminated_round = v_t.current_round
          where tournament_id = p_tournament_id and user_id = v_rec.user_id;
          perform public._award_super_points(v_rec.user_id, 120, 1, 0, 0);
        else
          update public.super_tournament_players
          set status = 'eliminated', eliminated_round = v_t.current_round
          where tournament_id = p_tournament_id and user_id = v_rec.user_id;
          perform public._award_super_points(v_rec.user_id, 40, 1, 0, 0);
        end if;
      end loop;

      update public.super_tournaments
      set status = 'finished',
          winner_id = v_winner_id,
          updated_at = now()
      where id = p_tournament_id;

      return jsonb_build_object('ok', true, 'transition', 'finished', 'winner_id', v_winner_id);
    end if;

    -- Regular Knockout Round: top ceil(active / 2) advance (minimum 2)
    v_advance_count := greatest(2, ceil(v_active_count / 2.0)::integer);

    for v_rec in
      select
        user_id,
        row_number() over (
          order by
            coalesce(current_round_score, 0) desc,
            case when current_round_submitted_at is null then 9999999 else current_round_time_ms end asc,
            joined_at asc
        ) as rk
      from public.super_tournament_players
      where tournament_id = p_tournament_id and status = 'playing'
    loop
      if v_rec.rk <= v_advance_count then
        -- Reset for next round & award knockout survival bonus
        update public.super_tournament_players
        set current_round_score = 0,
            current_round_correct = 0,
            current_round_time_ms = 0,
            current_round_submitted_at = null
        where tournament_id = p_tournament_id and user_id = v_rec.user_id;
        perform public._award_super_points(v_rec.user_id, 30, 0, 0, 0);
      else
        -- Knocked out!
        update public.super_tournament_players
        set status = 'eliminated',
            eliminated_round = v_t.current_round
        where tournament_id = p_tournament_id and user_id = v_rec.user_id;
        perform public._award_super_points(v_rec.user_id, 40, 1, 0, 0);
      end if;
    end loop;

    update public.super_tournaments
    set current_round = v_t.current_round + 1,
        round_ends_at = now() + make_interval(secs => v_t.round_duration_sec),
        updated_at = now()
    where id = p_tournament_id;

    return jsonb_build_object(
      'ok', true,
      'transition', 'next_round',
      'round', v_t.current_round + 1,
      'advancing', v_advance_count
    );
  end if;

  return jsonb_build_object('ok', true, 'transition', 'noop');
end;
$$;

-- 11. RPC: Submit round score atomically + award base tournament points
create or replace function public.submit_super_round_score(
  p_tournament_id uuid,
  p_round integer,
  p_category text,
  p_score integer,
  p_correct integer,
  p_total integer,
  p_time_ms integer
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.super_tournaments%rowtype;
  v_clamped_score integer := greatest(0, least(5000, coalesce(p_score, 0)));
  v_clamped_correct integer := greatest(0, least(20, coalesce(p_correct, 0)));
  v_clamped_total integer := greatest(1, least(20, coalesce(p_total, 6)));
  v_clamped_ms integer := greatest(0, least(600000, coalesce(p_time_ms, 0)));
  v_pts_gain integer := greatest(15, round(v_clamped_score / 10.0)::integer);
  v_inserted integer := 0;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_t from public.super_tournaments where id = p_tournament_id;
  if not found then raise exception 'tournament_not_found'; end if;
  if v_t.status <> 'active' or v_t.current_round <> p_round then
    return jsonb_build_object('ok', false, 'reason', 'round_closed');
  end if;

  if not exists (
    select 1 from public.super_tournament_players
    where tournament_id = p_tournament_id and user_id = v_uid and status = 'playing'
  ) then
    return jsonb_build_object('ok', false, 'reason', 'not_playing');
  end if;

  insert into public.super_tournament_rounds (
    tournament_id, round_number, category_id, user_id, score, correct, total, time_ms
  )
  values (
    p_tournament_id, p_round, p_category, v_uid, v_clamped_score, v_clamped_correct, v_clamped_total, v_clamped_ms
  )
  on conflict (tournament_id, round_number, user_id) do nothing;

  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return jsonb_build_object('ok', true, 'duplicate', true);
  end if;

  update public.super_tournament_players
  set total_points = total_points + v_pts_gain,
      current_round_score = v_clamped_score,
      current_round_correct = v_clamped_correct,
      current_round_time_ms = v_clamped_ms,
      current_round_submitted_at = now()
  where tournament_id = p_tournament_id and user_id = v_uid;

  perform public._award_super_points(v_uid, v_pts_gain, 0, 0, 0);

  -- Auto-advance immediately if all remaining players submitted!
  perform public.advance_super_tournament_state(p_tournament_id);

  return jsonb_build_object('ok', true, 'points_earned', v_pts_gain);
end;
$$;

-- 12. RPC: Equip Super Perk (server verifies permanent Tournament Points threshold!)
create or replace function public.equip_super_perk(
  p_slot text,
  p_perk_id text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_pts integer := 0;
  v_req integer := 0;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  insert into public.user_super_progress (user_id)
  values (v_uid)
  on conflict (user_id) do nothing;

  select tournament_points into v_pts
  from public.user_super_progress
  where user_id = v_uid;

  if p_perk_id is not null and p_perk_id <> '' then
    v_req := case p_perk_id
      -- Story frames
      when 'aurora_glass' then 200
      when 'solar_flare' then 900
      when 'mythic_crown' then 3500
      -- Chat themes
      when 'cyber_midnight' then 400
      when 'emerald_luxe' then 1200
      when 'rose_sovereign' then 2200
      -- Profile themes
      when 'royal_gold' then 650
      when 'nebula_elite' then 1600
      when 'mythic_champion' then 3000
      -- Super badges
      when 'contender' then 100
      when 'knockout_pro' then 500
      when 'finalist' then 1000
      when 'champion' then 2000
      when 'grandmaster' then 3500
      when 'mythic_legend' then 5000
      else 9999999
    end;

    if v_pts < v_req then
      raise exception 'perk_locked';
    end if;
  end if;

  if p_slot = 'chat_theme' then
    update public.user_super_progress set active_chat_theme = nullif(p_perk_id, ''), updated_at = now() where user_id = v_uid;
  elsif p_slot = 'profile_theme' then
    update public.user_super_progress set active_profile_theme = nullif(p_perk_id, ''), updated_at = now() where user_id = v_uid;
  elsif p_slot = 'story_frame' then
    update public.user_super_progress set active_story_frame = nullif(p_perk_id, ''), updated_at = now() where user_id = v_uid;
  elsif p_slot = 'super_badge' then
    update public.user_super_progress set active_super_badge = nullif(p_perk_id, ''), updated_at = now() where user_id = v_uid;
  else
    raise exception 'invalid_slot';
  end if;

  return jsonb_build_object('ok', true, 'slot', p_slot, 'perk_id', nullif(p_perk_id, ''));
end;
$$;

-- 13. RPC: Global Super Tournament Champions Leaderboard
create or replace function public.super_tournament_leaderboard()
returns table (
  pos bigint,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  tournament_points integer,
  tournaments_won integer,
  finals_reached integer,
  active_super_badge text
)
language sql
stable
security definer
set search_path = public
as $$
  select
    row_number() over (order by s.tournament_points desc, s.tournaments_won desc, p.username asc) as pos,
    s.user_id,
    coalesce(p.username, 'player') as username,
    coalesce(p.display_name, p.username, 'Player') as display_name,
    p.avatar_url,
    s.tournament_points,
    s.tournaments_won,
    s.finals_reached,
    s.active_super_badge
  from public.user_super_progress s
  left join public.profiles p on p.id = s.user_id
  where s.tournament_points > 0
  order by s.tournament_points desc, s.tournaments_won desc, p.username asc
  limit 50;
$$;

grant execute on function public.join_super_tournament(uuid) to authenticated;
grant execute on function public.leave_super_tournament(uuid) to authenticated;
grant execute on function public.start_super_tournament(uuid, integer) to authenticated;
grant execute on function public.advance_super_tournament_state(uuid) to authenticated;
grant execute on function public.submit_super_round_score(uuid, integer, text, integer, integer, integer, integer) to authenticated;
grant execute on function public.equip_super_perk(text, text) to authenticated;
grant execute on function public.super_tournament_leaderboard() to anon, authenticated;

-- 14. Realtime publication (idempotent)
do $$
begin
  begin
    alter publication supabase_realtime add table public.super_tournaments;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.super_tournament_players;
  exception when duplicate_object then null;
  end;
  begin
    alter publication supabase_realtime add table public.user_super_progress;
  exception when duplicate_object then null;
  end;
end $$;

-- 15. Insert game row into public.games (idempotent)
insert into public.games (name, description, icon)
select
  'Super Tournament 🏆',
  'Host or join live 6-category knockout cups with countdowns, brackets, and unlockable Super Profiles, Chat Themes & Story Frames.',
  '🏆'
where not exists (
  select 1
  from public.games g
  where g.name ilike '%super tournament%'
);

-- 16. Trial award for founder/admin account (Theophilux) — idempotent
insert into public.user_super_progress (
  user_id,
  tournament_points,
  tournaments_played,
  tournaments_won,
  finals_reached,
  active_chat_theme,
  active_profile_theme,
  active_story_frame,
  active_super_badge,
  updated_at
)
select
  u.id,
  5000,
  6,
  3,
  5,
  'cyber_midnight',
  'mythic_champion',
  'mythic_crown',
  'mythic_legend',
  now()
from auth.users u
where lower(u.email) = 'mogakatheophilus310@gmail.com'
on conflict (user_id) do update set
  tournament_points = greatest(public.user_super_progress.tournament_points, 5000),
  active_profile_theme = coalesce(public.user_super_progress.active_profile_theme, 'mythic_champion'),
  active_story_frame = coalesce(public.user_super_progress.active_story_frame, 'mythic_crown'),
  active_chat_theme = coalesce(public.user_super_progress.active_chat_theme, 'cyber_midnight'),
  active_super_badge = coalesce(public.user_super_progress.active_super_badge, 'mythic_legend'),
  updated_at = now();
