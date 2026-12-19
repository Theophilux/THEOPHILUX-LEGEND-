-- ============================================================================
-- Super Tournament Moderation, Co-Host (Mini-Admin), Add Players & Delete 🏆🛡️
-- • Adds moderator_id (1 Co-Host slot: Owner + 1 Co-Host = max 2 people who can start/manage)
-- • Allows Owner, Co-Host, or App Founder to start, add players, remove players & delete
-- • Allows Owner (or Founder) to appoint or remove the 1 Co-Host
-- • Safe to run multiple times (idempotent)
-- ============================================================================

alter table public.super_tournaments
  add column if not exists moderator_id uuid references auth.users (id) on delete set null;

-- Helper: checks if p_uid is the tournament creator, appointed co-host, or founder admin
create or replace function public._is_super_tournament_admin(
  p_uid uuid,
  p_creator_id uuid,
  p_moderator_id uuid
)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    p_uid is not null and (
      p_uid = p_creator_id
      or (p_moderator_id is not null and p_uid = p_moderator_id)
      or exists (
        select 1 from auth.users u
        where u.id = p_uid
          and lower(u.email) = 'mogakatheophilus310@gmail.com'
      )
    );
$$;

-- RLS DELETE policy so creator, co-host, or founder can delete directly too
drop policy if exists "super_tournaments_delete_admin" on public.super_tournaments;
create policy "super_tournaments_delete_admin"
  on public.super_tournaments for delete
  using (public._is_super_tournament_admin(auth.uid(), creator_id, moderator_id));

-- Start countdown: Owner OR appointed Co-Host (max 2 managers) OR Founder
create or replace function public.start_super_tournament(
  p_tournament_id uuid,
  p_countdown_sec integer default 12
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
  v_sec integer := greatest(3, least(60, coalesce(p_countdown_sec, 12)));
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_t from public.super_tournaments where id = p_tournament_id for update;
  if not found then raise exception 'tournament_not_found'; end if;
  if not public._is_super_tournament_admin(v_uid, v_t.creator_id, v_t.moderator_id) then
    raise exception 'not_authorized';
  end if;
  if v_t.status <> 'lobby' then raise exception 'invalid_status'; end if;

  select count(*) into v_count
  from public.super_tournament_players
  where tournament_id = p_tournament_id and status in ('joined', 'playing');

  if v_count < 2 then
    raise exception 'need_at_least_2_players';
  end if;

  update public.super_tournaments
  set
    status = 'countdown',
    countdown_ends_at = now() + make_interval(secs => v_sec),
    round_seed = replace(gen_random_uuid()::text, '-', '') || '-' || md5(random()::text || clock_timestamp()::text) || '-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS'),
    updated_at = now()
  where id = p_tournament_id;

  return jsonb_build_object('ok', true, 'countdown_sec', v_sec, 'players', v_count);
end;
$$;

-- Appoint or remove the 1 Co-Host / Mini-Admin (Owner or Founder only)
create or replace function public.set_super_tournament_moderator(
  p_tournament_id uuid,
  p_moderator_id uuid default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.super_tournaments%rowtype;
  v_is_founder boolean := false;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_t from public.super_tournaments where id = p_tournament_id for update;
  if not found then raise exception 'tournament_not_found'; end if;

  select exists (
    select 1 from auth.users u
    where u.id = v_uid and lower(u.email) = 'mogakatheophilus310@gmail.com'
  ) into v_is_founder;

  if v_uid <> v_t.creator_id and not v_is_founder then
    raise exception 'only_owner_can_assign_moderator';
  end if;

  if p_moderator_id is null or p_moderator_id = v_t.creator_id then
    update public.super_tournaments
    set moderator_id = null, updated_at = now()
    where id = p_tournament_id;
    return jsonb_build_object('ok', true, 'moderator_id', null);
  end if;

  if not exists (
    select 1 from public.super_tournament_players
    where tournament_id = p_tournament_id
      and user_id = p_moderator_id
      and status in ('joined', 'playing')
  ) then
    raise exception 'player_not_in_tournament';
  end if;

  update public.super_tournaments
  set moderator_id = p_moderator_id, updated_at = now()
  where id = p_tournament_id;

  return jsonb_build_object('ok', true, 'moderator_id', p_moderator_id);
end;
$$;

-- Add a player directly to the tournament lobby (Owner, Co-Host, or Founder)
create or replace function public.add_player_to_super_tournament(
  p_tournament_id uuid,
  p_target_user_id uuid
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
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_target_user_id is null then raise exception 'invalid_player'; end if;

  select * into v_t from public.super_tournaments where id = p_tournament_id for update;
  if not found then raise exception 'tournament_not_found'; end if;

  if not public._is_super_tournament_admin(v_uid, v_t.creator_id, v_t.moderator_id) then
    raise exception 'not_authorized';
  end if;

  if v_t.status <> 'lobby' then
    raise exception 'tournament_already_started';
  end if;

  if exists (
    select 1 from public.super_tournament_players
    where tournament_id = p_tournament_id
      and user_id = p_target_user_id
      and status <> 'left'
  ) then
    return jsonb_build_object('ok', true, 'already_joined', true);
  end if;

  select count(*) into v_count
  from public.super_tournament_players
  where tournament_id = p_tournament_id and status <> 'left';

  if v_count >= v_t.max_players then
    raise exception 'tournament_full';
  end if;

  insert into public.super_tournament_players (tournament_id, user_id, status, rules_accepted)
  values (p_tournament_id, p_target_user_id, 'joined', true)
  on conflict (tournament_id, user_id)
  do update set status = 'joined', rules_accepted = true, joined_at = now();

  return jsonb_build_object('ok', true, 'already_joined', false, 'user_id', p_target_user_id);
end;
$$;

-- Remove / kick a player (Owner, Co-Host, or Founder; cannot kick creator)
create or replace function public.remove_player_from_super_tournament(
  p_tournament_id uuid,
  p_target_user_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.super_tournaments%rowtype;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_t from public.super_tournaments where id = p_tournament_id for update;
  if not found then raise exception 'tournament_not_found'; end if;

  if not public._is_super_tournament_admin(v_uid, v_t.creator_id, v_t.moderator_id) then
    raise exception 'not_authorized';
  end if;

  if p_target_user_id = v_t.creator_id then
    raise exception 'cannot_remove_owner';
  end if;

  if v_t.moderator_id = p_target_user_id then
    update public.super_tournaments
    set moderator_id = null, updated_at = now()
    where id = p_tournament_id;
  end if;

  if v_t.status = 'lobby' then
    delete from public.super_tournament_players
    where tournament_id = p_tournament_id and user_id = p_target_user_id;
    return jsonb_build_object('ok', true, 'action', 'removed_from_lobby');
  end if;

  if v_t.status in ('countdown', 'active') then
    update public.super_tournament_players
    set status = 'eliminated',
        eliminated_round = greatest(1, v_t.current_round),
        current_round_submitted_at = coalesce(current_round_submitted_at, now())
    where tournament_id = p_tournament_id
      and user_id = p_target_user_id
      and status in ('joined', 'playing');

    if v_t.status = 'active' then
      perform public.advance_super_tournament_state(p_tournament_id);
    end if;

    return jsonb_build_object('ok', true, 'action', 'eliminated');
  end if;

  return jsonb_build_object('ok', true, 'action', 'noop');
end;
$$;

-- Delete tournament completely (Owner, Co-Host, or Founder)
create or replace function public.delete_super_tournament(p_tournament_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_t public.super_tournaments%rowtype;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_t from public.super_tournaments where id = p_tournament_id for update;
  if not found then
    return jsonb_build_object('ok', true, 'already_deleted', true);
  end if;

  if not public._is_super_tournament_admin(v_uid, v_t.creator_id, v_t.moderator_id) then
    raise exception 'not_authorized';
  end if;

  delete from public.super_tournaments where id = p_tournament_id;
  return jsonb_build_object('ok', true, 'deleted_id', p_tournament_id);
end;
$$;

grant execute on function public.set_super_tournament_moderator(uuid, uuid) to authenticated;
grant execute on function public.add_player_to_super_tournament(uuid, uuid) to authenticated;
grant execute on function public.remove_player_from_super_tournament(uuid, uuid) to authenticated;
grant execute on function public.delete_super_tournament(uuid) to authenticated;
grant execute on function public.start_super_tournament(uuid, integer) to authenticated;
