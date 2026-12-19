-- ============================================================================
-- Super Tournament v3.0 Upgrade 🏆⚡
-- • Supports 2 players minimum up to 48 players maximum
-- • Automatic server-authoritative elimination & instant round progression
-- • High-entropy non-repeating round seed per tournament
-- • Preserves v2 Gem prize payouts (+40 Champion, +20 Finalist, +10 Semi-Final)
-- • Optional safe player auto-forfeit helper if someone exits mid-round
-- Safe to run multiple times (idempotent).
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Update max_players CHECK constraint to allow 2..48 players
do $$
declare
  v_constraint text;
begin
  for v_constraint in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'public'
      and rel.relname = 'super_tournaments'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) ilike '%max_players%'
  loop
    execute format('alter table public.super_tournaments drop constraint if exists %I', v_constraint);
  end loop;
end $$;

alter table public.super_tournaments
  add constraint super_tournaments_max_players_range
  check (max_players >= 2 and max_players <= 48);

-- 2. Start countdown: Creator only, 2 to 48 players, high-entropy round seed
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
  if v_t.creator_id <> v_uid then raise exception 'not_creator'; end if;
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
    round_seed = replace(gen_random_uuid()::text, '-', '') || '-' || to_char(clock_timestamp(), 'YYYYMMDDHH24MISSMS'),
    updated_at = now()
  where id = p_tournament_id;

  return jsonb_build_object('ok', true, 'countdown_sec', v_sec, 'players', v_count);
end;
$$;

-- 3. Automatic forfeit / elimination if a player explicitly abandons an active match
create or replace function public.forfeit_super_tournament_player(p_tournament_id uuid)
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

  if v_t.status = 'lobby' then
    delete from public.super_tournament_players
    where tournament_id = p_tournament_id and user_id = v_uid;
    return jsonb_build_object('ok', true, 'status', 'left_lobby');
  end if;

  if v_t.status in ('countdown', 'active') then
    update public.super_tournament_players
    set status = 'eliminated',
        eliminated_round = greatest(1, v_t.current_round),
        current_round_submitted_at = coalesce(current_round_submitted_at, now())
    where tournament_id = p_tournament_id
      and user_id = v_uid
      and status in ('joined', 'playing');

    if v_t.status = 'active' then
      perform public.advance_super_tournament_state(p_tournament_id);
    end if;

    return jsonb_build_object('ok', true, 'status', 'eliminated');
  end if;

  return jsonb_build_object('ok', true, 'status', 'noop');
end;
$$;

-- 4. Keep advance_super_tournament_state accurate for 2..48 players
--    (e.g. 48 -> 24 -> 12 -> 6 -> 3 -> 2 -> 1 Champion across 6 rounds;
--     2-player duel goes straight to Championship Final in Round 1!)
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

  -- Phase A: Countdown finished -> Begin Round 1 for all joined players together
  if v_t.status = 'countdown' and v_t.countdown_ends_at is not null and now() >= v_t.countdown_ends_at then
    select count(*) into v_active_count
    from public.super_tournament_players
    where tournament_id = p_tournament_id and status = 'joined';

    if v_active_count = 0 then
      update public.super_tournaments set status = 'cancelled', updated_at = now() where id = p_tournament_id;
      return jsonb_build_object('ok', true, 'transition', 'cancelled_empty');
    end if;

    update public.super_tournament_players
    set status = 'playing',
        current_round_score = 0,
        current_round_correct = 0,
        current_round_time_ms = 0,
        current_round_submitted_at = null
    where tournament_id = p_tournament_id and status = 'joined';

    if v_active_count = 1 then
      select user_id into v_winner_id
      from public.super_tournament_players
      where tournament_id = p_tournament_id and status = 'playing'
      limit 1;

      update public.super_tournament_players
      set status = 'winner'
      where tournament_id = p_tournament_id and user_id = v_winner_id;

      update public.super_tournaments
      set status = 'finished', winner_id = v_winner_id, updated_at = now()
      where id = p_tournament_id;

      return jsonb_build_object('ok', true, 'transition', 'finished', 'winner_id', v_winner_id);
    end if;

    update public.super_tournaments
    set status = 'active',
        current_round = 1,
        round_ends_at = now() + make_interval(secs => v_t.round_duration_sec),
        updated_at = now()
    where id = p_tournament_id;

    return jsonb_build_object('ok', true, 'transition', 'round_1_started');
  end if;

  -- Phase B: Active round ready to close? (All submitted OR timer expired OR only 1 left)
  if v_t.status = 'active' then
    select count(*), count(*) filter (where current_round_submitted_at is not null)
    into v_active_count, v_submitted_count
    from public.super_tournament_players
    where tournament_id = p_tournament_id and status = 'playing';

    if v_active_count = 0 then
      update public.super_tournaments set status = 'finished', updated_at = now() where id = p_tournament_id;
      return jsonb_build_object('ok', true, 'transition', 'finished_empty');
    end if;

    -- Only 1 player still alive (e.g. opponent forfeited/timed out) -> Instant Champion!
    if v_active_count = 1 then
      select user_id into v_winner_id
      from public.super_tournament_players
      where tournament_id = p_tournament_id and status = 'playing'
      limit 1;

      update public.super_tournament_players
      set status = 'winner'
      where tournament_id = p_tournament_id and user_id = v_winner_id;

      perform public._award_super_points(v_winner_id, 500, 1, 1, 1);
      perform public._award_super_gems(v_winner_id, 40, 'super_tournament_champion');

      update public.super_tournaments
      set status = 'finished',
          winner_id = v_winner_id,
          updated_at = now()
      where id = p_tournament_id;

      return jsonb_build_object('ok', true, 'transition', 'finished', 'winner_id', v_winner_id);
    end if;

    if v_submitted_count < v_active_count and (v_t.round_ends_at is null or now() < v_t.round_ends_at) then
      return jsonb_build_object('ok', true, 'transition', 'waiting');
    end if;

    -- Final Round: crown Champion when <= 2 active players OR round 6 completes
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
          perform public._award_super_gems(v_rec.user_id, 40, 'super_tournament_champion');
        elsif v_rec.rk = 2 then
          update public.super_tournament_players
          set status = 'eliminated', eliminated_round = v_t.current_round
          where tournament_id = p_tournament_id and user_id = v_rec.user_id;
          perform public._award_super_points(v_rec.user_id, 250, 1, 0, 1);
          perform public._award_super_gems(v_rec.user_id, 20, 'super_tournament_finalist');
        elsif v_rec.rk <= 4 then
          update public.super_tournament_players
          set status = 'eliminated', eliminated_round = v_t.current_round
          where tournament_id = p_tournament_id and user_id = v_rec.user_id;
          perform public._award_super_points(v_rec.user_id, 120, 1, 0, 0);
          perform public._award_super_gems(v_rec.user_id, 10, 'super_tournament_semifinal');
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

    -- Regular Knockout Round: top ceil(active / 2) advance (minimum 2); bottom half eliminated automatically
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
        update public.super_tournament_players
        set current_round_score = 0,
            current_round_correct = 0,
            current_round_time_ms = 0,
            current_round_submitted_at = null
        where tournament_id = p_tournament_id and user_id = v_rec.user_id;
        perform public._award_super_points(v_rec.user_id, 30, 0, 0, 0);
      else
        update public.super_tournament_players
        set status = 'eliminated',
            eliminated_round = v_t.current_round
        where tournament_id = p_tournament_id and user_id = v_rec.user_id;
        perform public._award_super_points(v_rec.user_id, 40, 1, 0, 0);
      end if;
    end loop;

    -- Fresh unpredictable seed suffix for the next round (built-in UUID, no pgcrypto schema dependency)
    update public.super_tournaments
    set current_round = v_t.current_round + 1,
        round_ends_at = now() + make_interval(secs => v_t.round_duration_sec),
        round_seed = replace(gen_random_uuid()::text, '-', '') || '-' || md5(random()::text || clock_timestamp()::text) || '-' || (v_t.current_round + 1)::text,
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

grant execute on function public.forfeit_super_tournament_player(uuid) to authenticated;
grant execute on function public.start_super_tournament(uuid, integer) to authenticated;
grant execute on function public.advance_super_tournament_state(uuid) to authenticated;
