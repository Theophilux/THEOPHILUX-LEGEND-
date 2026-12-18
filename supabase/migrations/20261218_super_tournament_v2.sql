-- ============================================================================
-- Super Tournament v2.0 Upgrade 🏆💎
-- Adds server-authoritative Gem Prize payouts (+40 Champion, +20 Finalist,
-- +10 Semi-Finalist) on top of permanent Super Tournament Points.
-- Safe to run multiple times (idempotent).
-- ============================================================================

create or replace function public._award_super_gems(
  p_user_id uuid,
  p_gems integer,
  p_reason text default 'super_tournament_prize'
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if coalesce(p_gems, 0) <= 0 then
    return;
  end if;

  if to_regclass('public.wallets') is not null then
    insert into public.wallets (user_id, gems)
    values (p_user_id, p_gems)
    on conflict (user_id) do update
    set gems = coalesce(public.wallets.gems, 0) + p_gems;
  end if;

  if to_regclass('public.gem_ledger') is not null then
    insert into public.gem_ledger (user_id, amount, reason)
    values (p_user_id, p_gems, coalesce(nullif(trim(p_reason), ''), 'super_tournament_prize'));
  end if;
end;
$$;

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
