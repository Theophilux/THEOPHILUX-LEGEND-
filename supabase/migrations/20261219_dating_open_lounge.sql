-- ============================================================================
-- Theophilux Connect — Open Lounge v2 (Reliable Waves, Direct Chat, Shortlist)
-- Matching is disabled so every 18+ woman and man can meet ALL 18+ members.
--
-- Fixes:
--   1. Safe last_seen_at read (no crash if column missing on older schemas).
--   2. Dedicated public.lounge_waves table so waves always save and never fail
--      due to notifications RLS or type check constraints.
--   3. Dedicated public.lounge_favorites table for Saved / Shortlisted members.
--   4. Dynamic safe insert into public.conversations (works with or without
--      created_by / title defaults).
--
-- Safe to run multiple times (idempotent).
-- ============================================================================

create extension if not exists pgcrypto;

-- 1. Dedicated Lounge Waves table (received + sent waves with real status)
create table if not exists public.lounge_waves (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users (id) on delete cascade,
  recipient_id uuid not null references auth.users (id) on delete cascade,
  note text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'dismissed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (sender_id <> recipient_id)
);

create index if not exists idx_lounge_waves_recipient
  on public.lounge_waves (recipient_id, created_at desc);

create index if not exists idx_lounge_waves_sender
  on public.lounge_waves (sender_id, created_at desc);

alter table public.lounge_waves enable row level security;

drop policy if exists "lounge_waves_select_participants" on public.lounge_waves;
create policy "lounge_waves_select_participants"
  on public.lounge_waves for select
  using (auth.uid() = sender_id or auth.uid() = recipient_id);

drop policy if exists "lounge_waves_insert_sender" on public.lounge_waves;
create policy "lounge_waves_insert_sender"
  on public.lounge_waves for insert
  with check (auth.uid() = sender_id and sender_id <> recipient_id);

drop policy if exists "lounge_waves_update_recipient" on public.lounge_waves;
create policy "lounge_waves_update_recipient"
  on public.lounge_waves for update
  using (auth.uid() = recipient_id or auth.uid() = sender_id);

-- 2. Dedicated Lounge Favorites / Shortlist table
create table if not exists public.lounge_favorites (
  user_id uuid not null references auth.users (id) on delete cascade,
  target_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, target_id),
  check (user_id <> target_id)
);

alter table public.lounge_favorites enable row level security;

drop policy if exists "lounge_favorites_manage_own" on public.lounge_favorites;
create policy "lounge_favorites_manage_own"
  on public.lounge_favorites for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- 3. Open Lounge Directory: ALL non-banned, non-blocked 18+ members
drop function if exists public.open_lounge_directory(integer);
create or replace function public.open_lounge_directory(lim integer default 150)
returns table (
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  county text,
  bio text,
  age_years integer,
  is_verified boolean,
  last_seen_at timestamptz,
  has_dating_profile boolean,
  gender text,
  intent text,
  headline text,
  about text,
  interests text[],
  photos text[],
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_caller_dob date;
  v_caller_banned boolean := false;
begin
  if v_uid is null then
    raise exception 'not_authenticated';
  end if;

  select p.date_of_birth, coalesce(p.is_banned, false)
    into v_caller_dob, v_caller_banned
  from public.profiles p
  where p.id = v_uid;

  if v_caller_banned then
    raise exception 'banned';
  end if;

  if v_caller_dob is null or extract(year from age(current_date, v_caller_dob)) < 18 then
    raise exception 'adult_only';
  end if;

  return query
  select
    p.id as user_id,
    p.username::text,
    coalesce(nullif(trim(p.display_name), ''), p.username)::text as display_name,
    p.avatar_url::text,
    p.county::text,
    p.bio::text,
    greatest(18, floor(extract(year from age(current_date, p.date_of_birth)))::integer) as age_years,
    coalesce(p.is_verified, false) as is_verified,
    nullif(to_jsonb(p)->>'last_seen_at', '')::timestamptz as last_seen_at,
    (dp.user_id is not null and coalesce(dp.is_active, true)) as has_dating_profile,
    case when dp.gender in ('man', 'woman') then dp.gender::text else null end as gender,
    dp.intent::text as intent,
    nullif(trim(coalesce(dp.headline, '')), '')::text as headline,
    nullif(trim(coalesce(dp.about, '')), '')::text as about,
    coalesce(dp.interests, array[]::text[]) as interests,
    case
      when dp.user_id is not null and array_length(dp.photos, 1) > 0 then dp.photos
      when p.avatar_url is not null and length(trim(p.avatar_url)) > 0 then array[p.avatar_url]
      else array[]::text[]
    end as photos,
    coalesce(nullif(to_jsonb(p)->>'created_at', '')::timestamptz, now()) as created_at
  from public.profiles p
  left join public.dating_profiles dp
    on dp.user_id = p.id
   and coalesce(dp.is_active, true) = true
  where p.id <> v_uid
    and coalesce(p.is_banned, false) = false
    and p.date_of_birth is not null
    and extract(year from age(current_date, p.date_of_birth)) >= 18
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = v_uid and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = v_uid)
    )
    and not exists (
      select 1 from public.dating_profiles paused_dp
      where paused_dp.user_id = p.id
        and paused_dp.is_active = false
    )
  order by
    (dp.user_id is not null and array_length(dp.photos, 1) > 0) desc,
    (nullif(to_jsonb(p)->>'last_seen_at', '')::timestamptz >= now() - interval '15 minutes') desc nulls last,
    nullif(to_jsonb(p)->>'last_seen_at', '')::timestamptz desc nulls last,
    nullif(to_jsonb(p)->>'created_at', '')::timestamptz desc nulls last
  limit greatest(1, least(coalesce(lim, 150), 250));
end;
$$;

-- 4. Open Lounge Direct Chat: opens or creates a 1:1 DM without mutual match/follow
create or replace function public.open_lounge_chat(target uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_caller_dob date;
  v_target_dob date;
  v_caller_banned boolean := false;
  v_target_banned boolean := false;
  v_existing uuid;
  v_new_cid uuid;
  v_has_created_by boolean := false;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if target is null or target = v_uid then raise exception 'invalid_target'; end if;

  select date_of_birth, coalesce(is_banned, false)
    into v_caller_dob, v_caller_banned
  from public.profiles where id = v_uid;

  select date_of_birth, coalesce(is_banned, false)
    into v_target_dob, v_target_banned
  from public.profiles where id = target;

  if v_target_dob is null then raise exception 'target_not_found'; end if;
  if v_caller_banned or v_target_banned then raise exception 'not_allowed'; end if;
  if v_caller_dob is null
     or extract(year from age(current_date, v_caller_dob)) < 18
     or extract(year from age(current_date, v_target_dob)) < 18 then
    raise exception 'adult_only';
  end if;

  if exists (
    select 1 from public.blocks b
    where (b.blocker_id = v_uid and b.blocked_id = target)
       or (b.blocker_id = target and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked';
  end if;

  select c.id into v_existing
  from public.conversations c
  where coalesce(c.is_group, false) = false
    and exists (
      select 1 from public.conversation_members cm1
      where cm1.conversation_id = c.id and cm1.user_id = v_uid
    )
    and exists (
      select 1 from public.conversation_members cm2
      where cm2.conversation_id = c.id and cm2.user_id = target
    )
    and (
      select count(*) from public.conversation_members cm3
      where cm3.conversation_id = c.id
    ) = 2
  order by c.id
  limit 1;

  if v_existing is not null then
    return v_existing;
  end if;

  select exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'conversations'
      and column_name = 'created_by'
  ) into v_has_created_by;

  if v_has_created_by then
    execute 'insert into public.conversations (is_group, created_by) values (false, $1) returning id'
      into v_new_cid using v_uid;
  else
    insert into public.conversations (is_group)
    values (false)
    returning id into v_new_cid;
  end if;

  insert into public.conversation_members (conversation_id, user_id)
  values (v_new_cid, v_uid), (v_new_cid, target)
  on conflict do nothing;

  return v_new_cid;
end;
$$;

-- 5. Send Lounge Wave (stores reliably in public.lounge_waves + best-effort notification)
create or replace function public.send_lounge_wave(target uuid, note text default null)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_caller_dob date;
  v_target_dob date;
  v_caller_banned boolean := false;
  v_target_banned boolean := false;
  v_clean_note text;
  v_existing_id uuid;
  v_wave_id uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if target is null or target = v_uid then raise exception 'invalid_target'; end if;

  select date_of_birth, coalesce(is_banned, false)
    into v_caller_dob, v_caller_banned
  from public.profiles where id = v_uid;

  select date_of_birth, coalesce(is_banned, false)
    into v_target_dob, v_target_banned
  from public.profiles where id = target;

  if v_target_dob is null then raise exception 'target_not_found'; end if;
  if v_caller_banned or v_target_banned then raise exception 'not_allowed'; end if;
  if v_caller_dob is null
     or extract(year from age(current_date, v_caller_dob)) < 18
     or extract(year from age(current_date, v_target_dob)) < 18 then
    raise exception 'adult_only';
  end if;

  if exists (
    select 1 from public.blocks b
    where (b.blocker_id = v_uid and b.blocked_id = target)
       or (b.blocker_id = target and b.blocked_id = v_uid)
  ) then
    raise exception 'blocked';
  end if;

  v_clean_note := nullif(left(trim(coalesce(note, '')), 180), '');

  -- Throttle duplicate waves to the same recipient within 2 minutes unless a new note is provided
  select lw.id into v_existing_id
  from public.lounge_waves lw
  where lw.sender_id = v_uid
    and lw.recipient_id = target
    and lw.created_at >= now() - interval '2 minutes'
    and (v_clean_note is null or lw.note = v_clean_note)
  order by lw.created_at desc
  limit 1;

  if v_existing_id is not null then
    return jsonb_build_object('ok', true, 'wave_id', v_existing_id, 'throttled', true);
  end if;

  insert into public.lounge_waves (sender_id, recipient_id, note, status)
  values (v_uid, target, v_clean_note, 'pending')
  returning id into v_wave_id;

  -- Best-effort push notification insert (never breaks wave saving if notifications has a strict constraint)
  begin
    insert into public.notifications (user_id, actor_id, type, message, is_read)
    values (
      target,
      v_uid,
      'dating_match',
      coalesce(v_clean_note, 'Sent you a wave in Theophilux Lounge'),
      false
    );
  exception when others then
    null;
  end;

  return jsonb_build_object('ok', true, 'wave_id', v_wave_id, 'throttled', false);
end;
$$;

-- 6. List Received & Sent Lounge Waves with profile details
create or replace function public.my_lounge_waves()
returns table (
  id uuid,
  direction text,
  other_id uuid,
  username text,
  display_name text,
  avatar_url text,
  county text,
  is_verified boolean,
  age_years integer,
  note text,
  status text,
  created_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  return query
  select
    lw.id,
    case when lw.recipient_id = v_uid then 'received' else 'sent' end::text as direction,
    p.id as other_id,
    p.username::text,
    coalesce(nullif(trim(p.display_name), ''), p.username)::text as display_name,
    p.avatar_url::text,
    p.county::text,
    coalesce(p.is_verified, false) as is_verified,
    case
      when p.date_of_birth is not null then greatest(18, floor(extract(year from age(current_date, p.date_of_birth)))::integer)
      else null
    end as age_years,
    lw.note::text,
    lw.status::text,
    lw.created_at
  from public.lounge_waves lw
  join public.profiles p
    on p.id = case when lw.recipient_id = v_uid then lw.sender_id else lw.recipient_id end
  where (lw.recipient_id = v_uid or lw.sender_id = v_uid)
    and lw.status <> 'dismissed'
    and not exists (
      select 1 from public.blocks b
      where (b.blocker_id = v_uid and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = v_uid)
    )
  order by lw.created_at desc
  limit 80;
end;
$$;

-- 7. Respond to a received wave (accept opens chat automatically; dismiss hides it)
create or replace function public.respond_lounge_wave(p_wave_id uuid, p_accept boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_wave public.lounge_waves%rowtype;
  v_convo uuid;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;

  select * into v_wave
  from public.lounge_waves
  where id = p_wave_id and recipient_id = v_uid;

  if not found then
    raise exception 'wave_not_found';
  end if;

  update public.lounge_waves
  set status = case when p_accept then 'accepted' else 'dismissed' end,
      updated_at = now()
  where id = p_wave_id;

  if p_accept then
    v_convo := public.open_lounge_chat(v_wave.sender_id);
    return jsonb_build_object('ok', true, 'status', 'accepted', 'conversation_id', v_convo);
  end if;

  return jsonb_build_object('ok', true, 'status', 'dismissed', 'conversation_id', null);
end;
$$;

-- 8. Toggle & list Saved / Shortlisted members
create or replace function public.toggle_lounge_favorite(target uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_exists boolean;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if target is null or target = v_uid then raise exception 'invalid_target'; end if;

  select exists (
    select 1 from public.lounge_favorites
    where user_id = v_uid and target_id = target
  ) into v_exists;

  if v_exists then
    delete from public.lounge_favorites where user_id = v_uid and target_id = target;
    return false;
  else
    insert into public.lounge_favorites (user_id, target_id)
    values (v_uid, target)
    on conflict do nothing;
    return true;
  end if;
end;
$$;

create or replace function public.my_lounge_favorites()
returns table (target_id uuid)
language sql
security definer
set search_path = public
as $$
  select lf.target_id
  from public.lounge_favorites lf
  where lf.user_id = auth.uid()
  order by lf.created_at desc;
$$;

grant execute on function public.open_lounge_directory(integer) to authenticated;
grant execute on function public.open_lounge_chat(uuid) to authenticated;
grant execute on function public.send_lounge_wave(uuid, text) to authenticated;
grant execute on function public.my_lounge_waves() to authenticated;
grant execute on function public.respond_lounge_wave(uuid, boolean) to authenticated;
grant execute on function public.toggle_lounge_favorite(uuid) to authenticated;
grant execute on function public.my_lounge_favorites() to authenticated;
