-- ============================================================================
-- Theophilux Connect v2.0 — Real Background Web Push Notifications 🔔
-- Delivers OS / lock-screen notifications even when users are NOT in the app
-- for texts/DMs, voice notes, likes, comments, replies, follows, follow
-- requests, mentions, tags, dares, dating matches, super tournaments &
-- founder broadcasts.
--
-- Safe to run multiple times (idempotent).
-- ============================================================================

create extension if not exists pgcrypto;

-- Try to enable pg_net so Postgres triggers fire push-notify immediately
do $$
begin
  create extension if not exists pg_net;
exception when others then
  raise notice 'pg_net extension could not be enabled automatically: %', sqlerrm;
end $$;

-- 1. Extend user_settings with new notification preference toggles
alter table public.user_settings
  add column if not exists notify_messages boolean not null default true,
  add column if not exists notify_matches boolean not null default true,
  add column if not exists notify_tournaments boolean not null default true;

-- 2. Device push subscriptions table (multiple phones/browsers per user)
create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user
  on public.push_subscriptions (user_id);

alter table public.push_subscriptions enable row level security;

drop policy if exists "push_subs_select_own" on public.push_subscriptions;
create policy "push_subs_select_own"
  on public.push_subscriptions for select
  using (auth.uid() = user_id);

drop policy if exists "push_subs_insert_own" on public.push_subscriptions;
create policy "push_subs_insert_own"
  on public.push_subscriptions for insert
  with check (auth.uid() = user_id);

drop policy if exists "push_subs_update_own" on public.push_subscriptions;
create policy "push_subs_update_own"
  on public.push_subscriptions for update
  using (auth.uid() = user_id);

drop policy if exists "push_subs_delete_own" on public.push_subscriptions;
create policy "push_subs_delete_own"
  on public.push_subscriptions for delete
  using (auth.uid() = user_id);

-- 3. Private dispatch config (stores Edge Function URL + shared webhook secret)
-- No RLS policies means ONLY security definer triggers & service_role can read!
create table if not exists public.push_dispatch_config (
  id integer primary key check (id = 1),
  edge_function_url text not null,
  webhook_secret text not null,
  enabled boolean not null default true,
  updated_at timestamptz not null default now()
);

alter table public.push_dispatch_config enable row level security;

-- 4. RPCs for client subscription management
create or replace function public.save_push_subscription(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default ''
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if coalesce(trim(p_endpoint), '') = '' or coalesce(trim(p_p256dh), '') = '' or coalesce(trim(p_auth), '') = '' then
    raise exception 'invalid_subscription';
  end if;

  insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent, updated_at)
  values (v_uid, trim(p_endpoint), trim(p_p256dh), trim(p_auth), left(coalesce(p_user_agent, ''), 280), now())
  on conflict (endpoint) do update set
    user_id = v_uid,
    p256dh = excluded.p256dh,
    auth = excluded.auth,
    user_agent = excluded.user_agent,
    updated_at = now();

  return jsonb_build_object('ok', true);
end;
$$;

create or replace function public.remove_push_subscription(p_endpoint text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  delete from public.push_subscriptions
  where user_id = v_uid and endpoint = trim(p_endpoint);
  return jsonb_build_object('ok', true);
end;
$$;

grant execute on function public.save_push_subscription(text, text, text, text) to authenticated;
grant execute on function public.remove_push_subscription(text) to authenticated;

-- 5. Internal non-blocking HTTP push dispatcher via pg_net
create or replace function public._dispatch_web_push(
  p_user_ids uuid[],
  p_title text,
  p_body text,
  p_url text,
  p_type text,
  p_tag text default 'tc-general',
  p_icon text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_cfg public.push_dispatch_config%rowtype;
  v_has_subs boolean;
begin
  if p_user_ids is null or array_length(p_user_ids, 1) is null then
    return;
  end if;

  select * into v_cfg from public.push_dispatch_config where id = 1 and enabled = true;
  if not found or coalesce(v_cfg.edge_function_url, '') = '' or coalesce(v_cfg.webhook_secret, '') = '' then
    return;
  end if;

  -- Skip network call if none of the recipients have push enabled on any device
  select exists (
    select 1 from public.push_subscriptions where user_id = any(p_user_ids)
  ) into v_has_subs;
  if not v_has_subs then
    return;
  end if;

  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is not null then
    perform net.http_post(
      url := v_cfg.edge_function_url,
      headers := jsonb_build_object(
        'Content-Type', 'application/json',
        'x-push-secret', v_cfg.webhook_secret
      ),
      body := jsonb_build_object(
        'action', 'dispatch',
        'user_ids', to_jsonb(p_user_ids),
        'title', coalesce(p_title, 'Theophilux Connect'),
        'body', coalesce(p_body, 'You have a new notification.'),
        'url', coalesce(p_url, '/notifications'),
        'type', coalesce(p_type, 'general'),
        'tag', coalesce(p_tag, 'tc-general'),
        'icon', p_icon
      ),
      timeout_milliseconds := 5000
    );
  end if;
exception when others then
  -- Never block normal likes, follows, or chat sends if push dispatch fails
  null;
end;
$$;

-- 6. Trigger A: ALL entries inserted into public.notifications
--    (likes, comment likes, comments, replies, follows, follow requests,
--     follow accepted, mentions, tags, dares, proofs, broadcasts)
create or replace function public._trg_push_on_notification()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_name text;
  v_actor_avatar text;
  v_title text;
  v_body text;
  v_url text := '/notifications';
  v_tag text := 'tc-notif-' || coalesce(new.type, 'general');
begin
  -- Do not notify someone about their own action
  if new.user_id is null or (new.actor_id is not null and new.actor_id = new.user_id) then
    return new;
  end if;

  if new.actor_id is not null then
    select coalesce(nullif(display_name, ''), username, 'Someone'), avatar_url
      into v_actor_name, v_actor_avatar
    from public.profiles
    where id = new.actor_id;
  end if;
  v_actor_name := coalesce(v_actor_name, 'Theophilux Connect');

  case new.type
    when 'like' then
      v_title := v_actor_name;
      v_body := '❤️ liked your post';
      if new.post_id is not null then v_url := '/post/' || new.post_id::text; end if;
    when 'comment_like' then
      v_title := v_actor_name;
      v_body := '❤️ liked your comment';
      if new.post_id is not null then v_url := '/post/' || new.post_id::text; end if;
    when 'comment' then
      v_title := v_actor_name;
      v_body := case when coalesce(new.message, '') <> '' then '💬 ' || left(new.message, 120) else '💬 commented on your post' end;
      if new.post_id is not null then v_url := '/post/' || new.post_id::text; end if;
    when 'reply' then
      v_title := v_actor_name;
      v_body := case when coalesce(new.message, '') <> '' then '↩️ ' || left(new.message, 120) else '↩️ replied to your comment' end;
      if new.post_id is not null then v_url := '/post/' || new.post_id::text; end if;
    when 'follow' then
      v_title := v_actor_name;
      v_body := 'started following you 👋';
      if new.actor_id is not null then v_url := '/profile/' || new.actor_id::text; end if;
    when 'follow_request' then
      v_title := v_actor_name;
      v_body := 'requested to follow you';
      v_url := '/follow-requests';
    when 'follow_accepted' then
      v_title := v_actor_name;
      v_body := 'accepted your follow request 🤝';
      if new.actor_id is not null then v_url := '/profile/' || new.actor_id::text; end if;
    when 'mention' then
      v_title := v_actor_name;
      v_body := 'mentioned you in a post @';
      if new.post_id is not null then v_url := '/post/' || new.post_id::text; end if;
    when 'tag' then
      v_title := v_actor_name;
      v_body := 'tagged you in a post 🏷️';
      if new.post_id is not null then v_url := '/post/' || new.post_id::text; end if;
    when 'dare' then
      v_title := v_actor_name || ' challenged you 🎯';
      v_body := coalesce(nullif(left(new.message, 120), ''), 'Open to view your new dare!');
      v_url := '/challenges?filter=for_me';
    when 'dare_submitted' then
      v_title := v_actor_name;
      v_body := 'sent proof for your dare ✅ Tap to review';
      v_url := '/challenges?sub=sent';
    when 'dare_approved' then
      v_title := 'Dare approved 🎉';
      v_body := v_actor_name || ' approved your dare!';
      v_url := '/challenges?filter=for_me';
    when 'dare_rejected' then
      v_title := v_actor_name;
      v_body := 'asked you to redo your dare';
      v_url := '/challenges?filter=for_me';
    when 'dare_verify' then
      v_title := v_actor_name;
      v_body := 'asked you to verify their dare';
      v_url := '/challenges?sub=sent';
    when 'broadcast' then
      v_title := 'Theophilux Connect 📣';
      v_body := coalesce(nullif(left(new.message, 160), ''), 'New announcement!');
      v_url := '/notifications';
    else
      v_title := v_actor_name;
      v_body := coalesce(nullif(left(new.message, 140), ''), 'sent you a notification');
  end case;

  perform public._dispatch_web_push(
    array[new.user_id],
    v_title,
    v_body,
    v_url,
    coalesce(new.type, 'general'),
    v_tag,
    v_actor_avatar
  );

  return new;
end;
$$;

drop trigger if exists trg_push_on_notification on public.notifications;
create trigger trg_push_on_notification
  after insert on public.notifications
  for each row execute function public._trg_push_on_notification();

-- 7. Trigger B: Texts, photos, videos, voice notes & shared posts in public.messages
create or replace function public._trg_push_on_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_sender_name text;
  v_sender_avatar text;
  v_recipients uuid[];
  v_preview text;
begin
  select coalesce(nullif(display_name, ''), username, 'Friend'), avatar_url
    into v_sender_name, v_sender_avatar
  from public.profiles
  where id = new.sender_id;

  -- All other members of the conversation who haven't muted it
  select array_agg(cm.user_id)
    into v_recipients
  from public.conversation_members cm
  where cm.conversation_id = new.conversation_id
    and cm.user_id <> new.sender_id
    and coalesce(cm.muted, false) = false;

  if v_recipients is null or array_length(v_recipients, 1) is null then
    return new;
  end if;

  if coalesce(new.audio_url, '') <> '' then
    v_preview := '🎤 Sent a voice message';
  elsif coalesce(new.media_url, '') <> '' then
    v_preview := case when coalesce(trim(new.body), '') <> '' then '📷 ' || left(trim(new.body), 120) else '📷 Sent a photo' end;
  elsif new.story_id is not null then
    v_preview := 'Replied to your story';
  elsif new.post_id is not null then
    v_preview := '📎 Shared a post with you';
  else
    v_preview := coalesce(nullif(left(trim(new.body), 140), ''), 'Sent you a message');
  end if;

  perform public._dispatch_web_push(
    v_recipients,
    coalesce(v_sender_name, 'New message'),
    v_preview,
    '/chats/' || new.conversation_id::text,
    'message',
    'tc-chat-' || new.conversation_id::text,
    v_sender_avatar
  );

  return new;
end;
$$;

drop trigger if exists trg_push_on_message on public.messages;
create trigger trg_push_on_message
  after insert on public.messages
  for each row execute function public._trg_push_on_message();

-- 8. Trigger C: Super Tournament countdown / live start alert (only if table exists)
do $$
begin
  if to_regclass('public.super_tournaments') is not null then
    execute $fn$
      create or replace function public._trg_push_on_super_tournament()
      returns trigger
      language plpgsql
      security definer
      set search_path = public
      as $inner$
      declare
        v_players uuid[];
      begin
        if old.status is distinct from new.status and new.status = 'countdown' then
          select array_agg(user_id) into v_players
          from public.super_tournament_players
          where tournament_id = new.id and status <> 'left';

          perform public._dispatch_web_push(
            v_players,
            'Tournament Starting! 🏆',
            new.title || ' countdown has started — join now!',
            '/games/super-tournament?id=' || new.id::text,
            'tournament',
            'tc-cup-' || new.id::text,
            null
          );
        end if;
        return new;
      end;
      $inner$;
    $fn$;

    execute 'drop trigger if exists trg_push_on_super_tournament on public.super_tournaments';
    execute 'create trigger trg_push_on_super_tournament after update on public.super_tournaments for each row execute function public._trg_push_on_super_tournament()';
  end if;
end $$;

-- 9. Trigger D: Dating matches alert (safe dynamic check for column names)
do $$
begin
  if to_regclass('public.dating_matches') is not null then
    if exists (
      select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'dating_matches' and column_name = 'user_a'
    ) then
      execute $fn$
        create or replace function public._trg_push_on_dating_match()
        returns trigger
        language plpgsql
        security definer
        set search_path = public
        as $inner$
        begin
          perform public._dispatch_web_push(
            array[new.user_a, new.user_b],
            'It''s a Match! 💕',
            'You matched on Theophilux Connect — say hi!',
            '/dating',
            'dating_match',
            'tc-match-' || coalesce(new.id::text, 'new'),
            null
          );
          return new;
        end;
        $inner$;
      $fn$;
      execute 'drop trigger if exists trg_push_on_dating_match on public.dating_matches';
      execute 'create trigger trg_push_on_dating_match after insert on public.dating_matches for each row execute function public._trg_push_on_dating_match()';
    end if;
  end if;
end $$;

-- ============================================================================
-- FINAL ONE-TIME ACTIVATION (replace the 2 placeholders after deploying
-- the Edge Function "push-notify" and setting your VAPID secrets):
--
--   insert into public.push_dispatch_config (id, edge_function_url, webhook_secret, enabled)
--   values (
--     1,
--     'https://YOUR_PROJECT_REF.supabase.co/functions/v1/push-notify',
--     'YOUR_SAME_PUSH_WEBHOOK_SECRET',
--     true
--   )
--   on conflict (id) do update set
--     edge_function_url = excluded.edge_function_url,
--     webhook_secret = excluded.webhook_secret,
--     enabled = excluded.enabled,
--     updated_at = now();
-- ============================================================================
