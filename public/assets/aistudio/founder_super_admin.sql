-- ============================================================================
-- THEOPHILUX CONNECT - FOUNDER SUPER-ADMIN PANEL SQL
-- Exclusively grants full admin & moderation powers ONLY to:
--   Account: Theophilux
--   Email:   mogakatheophilus310@gmail.com
-- Safe & Idempotent (zero DROP TABLE statements; safe to re-run anytime).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Ensure audit log table exists
CREATE TABLE IF NOT EXISTS public.admin_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  action text NOT NULL,
  target_id uuid NULL,
  note text NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2. Strict Founder Verification Helper (mogakatheophilus310@gmail.com ONLY)
CREATE OR REPLACE FUNCTION public.is_founder_email()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT auth.uid() IS NOT NULL
     AND (
       lower(coalesce(auth.jwt() ->> 'email', '')) = 'mogakatheophilus310@gmail.com'
       OR EXISTS (
         SELECT 1
         FROM auth.users u
         WHERE u.id = auth.uid()
           AND lower(u.email) = 'mogakatheophilus310@gmail.com'
       )
     );
$$;

-- Override is_admin() so ONLY mogakatheophilus310@gmail.com has admin access
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
  SELECT public.is_founder_email();
$$;

-- Helper: log founder actions safely
DROP FUNCTION IF EXISTS public.admin_write_log(text, uuid, text);
CREATE OR REPLACE FUNCTION public.admin_write_log(
  p_action text,
  p_target_id uuid DEFAULT NULL,
  p_note text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.is_founder_email() THEN
    RETURN;
  END IF;
  INSERT INTO public.admin_logs (admin_id, action, target_id, note)
  VALUES (v_uid, p_action, p_target_id, p_note);
EXCEPTION WHEN OTHERS THEN
  NULL;
END;
$$;

-- Bootstrap Founder account privileges if Theophilux has signed up
DO $$
DECLARE
  v_founder_id uuid;
BEGIN
  SELECT u.id INTO v_founder_id
  FROM auth.users u
  WHERE lower(u.email) = 'mogakatheophilus310@gmail.com'
  LIMIT 1;

  IF v_founder_id IS NOT NULL THEN
    UPDATE public.profiles
    SET is_verified = true,
        is_banned = false
    WHERE id = v_founder_id;

    IF to_regclass('public.caption_admins') IS NOT NULL THEN
      DELETE FROM public.caption_admins WHERE user_id <> v_founder_id;
      INSERT INTO public.caption_admins (user_id, role, can_manage_all)
      VALUES (v_founder_id, 'founder', true)
      ON CONFLICT (user_id) DO UPDATE
      SET role = 'founder', can_manage_all = true;
    END IF;
  END IF;
END $$;

-- ============================================================================
-- 3. DASHBOARD STATS
-- ============================================================================
DROP FUNCTION IF EXISTS public.admin_stats();
CREATE OR REPLACE FUNCTION public.admin_stats()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_total_users bigint := 0;
  v_active_today bigint := 0;
  v_posts_today bigint := 0;
  v_total_posts bigint := 0;
  v_active_stories bigint := 0;
  v_total_classes bigint := 0;
  v_dares_completed bigint := 0;
  v_open_reports bigint := 0;
  v_new_signups_week bigint := 0;
  v_active_dating bigint := 0;
  v_total_xp bigint := 0;
  v_total_gems bigint := 0;
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;

  SELECT count(*), coalesce(sum(coalesce(xp, 0)), 0)
  INTO v_total_users, v_total_xp
  FROM public.profiles;

  SELECT count(*) INTO v_new_signups_week
  FROM public.profiles
  WHERE created_at >= now() - interval '7 days';

  BEGIN
    SELECT count(*) INTO v_active_today
    FROM public.profiles
    WHERE coalesce((to_jsonb(profiles)->>'last_seen_at')::timestamptz, created_at) >= now() - interval '24 hours';
  EXCEPTION WHEN OTHERS THEN
    v_active_today := 0;
  END;

  SELECT count(*), count(*) FILTER (WHERE created_at >= date_trunc('day', now()))
  INTO v_total_posts, v_posts_today
  FROM public.posts;

  BEGIN
    SELECT count(*) INTO v_active_stories
    FROM public.stories
    WHERE expires_at > now();
  EXCEPTION WHEN OTHERS THEN
    v_active_stories := 0;
  END;

  BEGIN
    SELECT count(*) INTO v_total_classes FROM public.classes;
  EXCEPTION WHEN OTHERS THEN
    v_total_classes := 0;
  END;

  BEGIN
    SELECT count(*) INTO v_dares_completed FROM public.challenge_submissions;
  EXCEPTION WHEN OTHERS THEN
    v_dares_completed := 0;
  END;

  BEGIN
    SELECT count(*) INTO v_open_reports
    FROM public.reports
    WHERE coalesce(status, 'open') = 'open';
  EXCEPTION WHEN OTHERS THEN
    v_open_reports := 0;
  END;

  BEGIN
    SELECT count(*) INTO v_active_dating
    FROM public.dating_profiles
    WHERE is_active = true;
  EXCEPTION WHEN OTHERS THEN
    v_active_dating := 0;
  END;

  BEGIN
    SELECT coalesce(sum(coalesce(gems, 0)), 0) INTO v_total_gems FROM public.wallets;
  EXCEPTION WHEN OTHERS THEN
    v_total_gems := 0;
  END;

  RETURN jsonb_build_object(
    'total_users', v_total_users,
    'active_today', v_active_today,
    'posts_today', v_posts_today,
    'total_posts', v_total_posts,
    'active_stories', v_active_stories,
    'total_classes', v_total_classes,
    'dares_completed', v_dares_completed,
    'open_reports', v_open_reports,
    'new_signups_week', v_new_signups_week,
    'active_dating_profiles', v_active_dating,
    'total_xp', v_total_xp,
    'total_gems', v_total_gems
  );
END;
$$;

-- ============================================================================
-- 4. USER MANAGEMENT (Search, Verify, Ban, XP +/-, Gems +/-, Title/Ring, Clear, Dating, Delete)
-- ============================================================================
DROP FUNCTION IF EXISTS public.admin_find_user(text);
CREATE OR REPLACE FUNCTION public.admin_find_user(q text DEFAULT '')
RETURNS TABLE (
  id uuid,
  username text,
  display_name text,
  avatar_url text,
  county text,
  xp integer,
  gems integer,
  email text,
  ring_style text,
  is_verified boolean,
  is_banned boolean,
  is_private boolean,
  bio text,
  custom_title text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_q text := trim(coalesce(q, ''));
  v_has_wallets boolean := to_regclass('public.wallets') IS NOT NULL;
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;

  IF v_has_wallets THEN
    RETURN QUERY
    SELECT
      p.id,
      p.username,
      p.display_name,
      p.avatar_url,
      p.county,
      coalesce(p.xp, 0)::integer AS xp,
      coalesce(w.gems, 0)::integer AS gems,
      u.email::text AS email,
      (to_jsonb(p)->>'ring_style')::text AS ring_style,
      coalesce(p.is_verified, false) AS is_verified,
      coalesce(p.is_banned, false) AS is_banned,
      coalesce(p.is_private, false) AS is_private,
      p.bio,
      (to_jsonb(p)->>'custom_title')::text AS custom_title,
      p.created_at
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = p.id
    LEFT JOIN public.wallets w ON w.user_id = p.id
    WHERE v_q = ''
       OR p.username ILIKE '%' || v_q || '%'
       OR p.display_name ILIKE '%' || v_q || '%'
       OR coalesce(p.county, '') ILIKE '%' || v_q || '%'
       OR coalesce(u.email::text, '') ILIKE '%' || v_q || '%'
    ORDER BY (lower(coalesce(u.email, '')) = 'mogakatheophilus310@gmail.com') DESC, p.created_at DESC
    LIMIT 60;
  ELSE
    RETURN QUERY
    SELECT
      p.id,
      p.username,
      p.display_name,
      p.avatar_url,
      p.county,
      coalesce(p.xp, 0)::integer AS xp,
      0::integer AS gems,
      u.email::text AS email,
      (to_jsonb(p)->>'ring_style')::text AS ring_style,
      coalesce(p.is_verified, false) AS is_verified,
      coalesce(p.is_banned, false) AS is_banned,
      coalesce(p.is_private, false) AS is_private,
      p.bio,
      (to_jsonb(p)->>'custom_title')::text AS custom_title,
      p.created_at
    FROM public.profiles p
    LEFT JOIN auth.users u ON u.id = p.id
    WHERE v_q = ''
       OR p.username ILIKE '%' || v_q || '%'
       OR p.display_name ILIKE '%' || v_q || '%'
       OR coalesce(p.county, '') ILIKE '%' || v_q || '%'
       OR coalesce(u.email::text, '') ILIKE '%' || v_q || '%'
    ORDER BY (lower(coalesce(u.email, '')) = 'mogakatheophilus310@gmail.com') DESC, p.created_at DESC
    LIMIT 60;
  END IF;
END;
$$;

DROP FUNCTION IF EXISTS public.admin_set_verified(uuid, boolean);
CREATE OR REPLACE FUNCTION public.admin_set_verified(uid uuid, v boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  UPDATE public.profiles SET is_verified = v WHERE id = uid;
  PERFORM public.admin_write_log(CASE WHEN v THEN 'verify_user' ELSE 'unverify_user' END, uid, NULL);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_ban_user(uuid, boolean);
DROP FUNCTION IF EXISTS public.admin_ban_user(uuid, boolean, text);
CREATE OR REPLACE FUNCTION public.admin_ban_user(uid uuid, ban boolean, note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_email text;
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;

  SELECT lower(email) INTO v_email FROM auth.users WHERE id = uid;
  IF ban AND v_email = 'mogakatheophilus310@gmail.com' THEN
    RAISE EXCEPTION 'cannot_ban_admin';
  END IF;

  UPDATE public.profiles SET is_banned = ban WHERE id = uid;
  PERFORM public.admin_write_log(CASE WHEN ban THEN 'ban_user' ELSE 'unban_user' END, uid, note);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_remove_xp(uuid, integer);
DROP FUNCTION IF EXISTS public.admin_remove_xp(uuid, integer, text);
CREATE OR REPLACE FUNCTION public.admin_remove_xp(uid uuid, amount integer, note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  UPDATE public.profiles
  SET xp = greatest(0, coalesce(xp, 0) - greatest(0, coalesce(amount, 0)))
  WHERE id = uid;
  PERFORM public.admin_write_log('remove_xp (' || greatest(0, coalesce(amount, 0)) || ')', uid, note);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_adjust_xp(uuid, integer);
DROP FUNCTION IF EXISTS public.admin_adjust_xp(uuid, integer, text);
CREATE OR REPLACE FUNCTION public.admin_adjust_xp(uid uuid, delta integer, note text DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_next integer;
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  UPDATE public.profiles
  SET xp = greatest(0, coalesce(xp, 0) + coalesce(delta, 0))
  WHERE id = uid
  RETURNING xp INTO v_next;

  PERFORM public.admin_write_log(
    CASE WHEN delta >= 0 THEN 'grant_xp (+' || delta || ')' ELSE 'deduct_xp (' || delta || ')' END,
    uid,
    note
  );
  RETURN coalesce(v_next, 0);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_adjust_gems(uuid, integer);
DROP FUNCTION IF EXISTS public.admin_adjust_gems(uuid, integer, text);
CREATE OR REPLACE FUNCTION public.admin_adjust_gems(uid uuid, delta integer, note text DEFAULT NULL)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_next integer := 0;
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;

  IF to_regclass('public.wallets') IS NOT NULL THEN
    INSERT INTO public.wallets (user_id, gems)
    VALUES (uid, greatest(0, delta))
    ON CONFLICT (user_id) DO UPDATE
    SET gems = greatest(0, coalesce(public.wallets.gems, 0) + delta)
    RETURNING gems INTO v_next;
  END IF;

  IF to_regclass('public.gem_ledger') IS NOT NULL THEN
    INSERT INTO public.gem_ledger (user_id, amount, reason)
    VALUES (uid, delta, coalesce(nullif(trim(note), ''), CASE WHEN delta >= 0 THEN 'admin_grant' ELSE 'admin_deduct' END));
  END IF;

  PERFORM public.admin_write_log(
    CASE WHEN delta >= 0 THEN 'grant_gems (+' || delta || ')' ELSE 'deduct_gems (' || delta || ')' END,
    uid,
    note
  );
  RETURN v_next;
END;
$$;

DROP FUNCTION IF EXISTS public.admin_set_profile_style(uuid, text, text);
CREATE OR REPLACE FUNCTION public.admin_set_profile_style(
  uid uuid,
  p_title text DEFAULT NULL,
  p_ring text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_clean_title text := nullif(left(trim(coalesce(p_title, '')), 24), '');
  v_clean_ring text := CASE WHEN p_ring IN ('gold', 'fire', 'neon', 'rainbow') THEN p_ring ELSE NULL END;
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;

  BEGIN
    UPDATE public.profiles
    SET custom_title = v_clean_title,
        ring_style = v_clean_ring
    WHERE id = uid;
  EXCEPTION WHEN undefined_column THEN
    NULL;
  END;

  PERFORM public.admin_write_log('update_profile_style', uid, coalesce(v_clean_title, 'none') || ' / ' || coalesce(v_clean_ring, 'none'));
END;
$$;

DROP FUNCTION IF EXISTS public.admin_clear_profile(uuid);
DROP FUNCTION IF EXISTS public.admin_clear_profile(uuid, text);
CREATE OR REPLACE FUNCTION public.admin_clear_profile(uid uuid, note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  UPDATE public.profiles
  SET bio = NULL,
      avatar_url = NULL
  WHERE id = uid;
  PERFORM public.admin_write_log('clear_profile', uid, note);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_remove_dating(uuid);
DROP FUNCTION IF EXISTS public.admin_remove_dating(uuid, text);
CREATE OR REPLACE FUNCTION public.admin_remove_dating(uid uuid, note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  IF to_regclass('public.dating_profiles') IS NOT NULL THEN
    DELETE FROM public.dating_profiles WHERE user_id = uid;
  END IF;
  PERFORM public.admin_write_log('remove_dating', uid, note);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_delete_user(uuid);
DROP FUNCTION IF EXISTS public.admin_delete_user(uuid, text);
CREATE OR REPLACE FUNCTION public.admin_delete_user(uid uuid, note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_email text;
  v_uname text;
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;

  SELECT lower(email) INTO v_email FROM auth.users WHERE id = uid;
  IF v_email = 'mogakatheophilus310@gmail.com' OR uid = auth.uid() THEN
    RAISE EXCEPTION 'cannot_delete_founder';
  END IF;

  SELECT username INTO v_uname FROM public.profiles WHERE id = uid;
  PERFORM public.admin_write_log('delete_user (@' || coalesce(v_uname, 'unknown') || ')', uid, note);

  DELETE FROM auth.users WHERE id = uid;
END;
$$;

-- ============================================================================
-- 5. POSTS, REELS & STORIES MANAGEMENT
-- ============================================================================
DROP FUNCTION IF EXISTS public.admin_list_posts(text, integer);
CREATE OR REPLACE FUNCTION public.admin_list_posts(q text DEFAULT '', lim integer DEFAULT 50)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  media_url text,
  caption text,
  is_reel boolean,
  pinned boolean,
  comments_off boolean,
  is_boosted boolean,
  likes_count bigint,
  comments_count bigint,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_q text := trim(coalesce(q, ''));
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;

  RETURN QUERY
  SELECT
    po.id,
    po.user_id,
    coalesce(pr.username, 'user') AS username,
    coalesce(pr.display_name, 'Member') AS display_name,
    pr.avatar_url,
    po.media_url,
    po.caption,
    coalesce(po.is_reel, false) AS is_reel,
    coalesce(po.pinned, false) AS pinned,
    coalesce(po.comments_off, false) AS comments_off,
    coalesce((to_jsonb(po)->>'is_boosted')::boolean, false) AS is_boosted,
    coalesce((SELECT count(*) FROM public.likes lk WHERE lk.post_id = po.id), 0) AS likes_count,
    coalesce((SELECT count(*) FROM public.comments cm WHERE cm.post_id = po.id), 0) AS comments_count,
    po.created_at
  FROM public.posts po
  LEFT JOIN public.profiles pr ON pr.id = po.user_id
  WHERE v_q = ''
     OR coalesce(po.caption, '') ILIKE '%' || v_q || '%'
     OR coalesce(pr.username, '') ILIKE '%' || v_q || '%'
     OR coalesce(pr.display_name, '') ILIKE '%' || v_q || '%'
  ORDER BY po.created_at DESC
  LIMIT greatest(1, least(coalesce(lim, 50), 150));
END;
$$;

DROP FUNCTION IF EXISTS public.admin_pin_post(uuid, boolean);
CREATE OR REPLACE FUNCTION public.admin_pin_post(pid uuid, p boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  UPDATE public.posts SET pinned = p WHERE id = pid;
  PERFORM public.admin_write_log(CASE WHEN p THEN 'pin_post' ELSE 'unpin_post' END, pid, NULL);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_toggle_post_comments(uuid, boolean);
CREATE OR REPLACE FUNCTION public.admin_toggle_post_comments(pid uuid, off boolean)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  UPDATE public.posts SET comments_off = off WHERE id = pid;
  PERFORM public.admin_write_log(CASE WHEN off THEN 'disable_comments' ELSE 'enable_comments' END, pid, NULL);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_edit_post_caption(uuid, text);
CREATE OR REPLACE FUNCTION public.admin_edit_post_caption(pid uuid, new_caption text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  UPDATE public.posts SET caption = nullif(trim(new_caption), '') WHERE id = pid;
  PERFORM public.admin_write_log('edit_post_caption', pid, left(trim(coalesce(new_caption, '')), 120));
END;
$$;

DROP FUNCTION IF EXISTS public.admin_delete_post(uuid);
DROP FUNCTION IF EXISTS public.admin_delete_post(uuid, text);
CREATE OR REPLACE FUNCTION public.admin_delete_post(pid uuid, note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  DELETE FROM public.posts WHERE id = pid;
  PERFORM public.admin_write_log('delete_post', pid, note);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_list_stories(integer);
CREATE OR REPLACE FUNCTION public.admin_list_stories(lim integer DEFAULT 60)
RETURNS TABLE (
  id uuid,
  user_id uuid,
  username text,
  display_name text,
  avatar_url text,
  media_url text,
  caption text,
  audience text,
  created_at timestamptz,
  expires_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;

  RETURN QUERY
  SELECT
    st.id,
    st.user_id,
    coalesce(pr.username, 'user') AS username,
    coalesce(pr.display_name, 'Member') AS display_name,
    pr.avatar_url,
    st.media_url,
    st.caption,
    coalesce((to_jsonb(st)->>'audience')::text, 'everyone') AS audience,
    st.created_at,
    st.expires_at
  FROM public.stories st
  LEFT JOIN public.profiles pr ON pr.id = st.user_id
  ORDER BY st.created_at DESC
  LIMIT greatest(1, least(coalesce(lim, 60), 150));
END;
$$;

DROP FUNCTION IF EXISTS public.admin_delete_story(uuid);
DROP FUNCTION IF EXISTS public.admin_delete_story(uuid, text);
CREATE OR REPLACE FUNCTION public.admin_delete_story(sid uuid, note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  DELETE FROM public.stories WHERE id = sid;
  PERFORM public.admin_write_log('delete_story', sid, note);
END;
$$;

-- ============================================================================
-- 6. CLASSES, CHALLENGES / DARES & SYSTEM BROADCASTS
-- ============================================================================
DROP FUNCTION IF EXISTS public.admin_list_classes(text, integer);
CREATE OR REPLACE FUNCTION public.admin_list_classes(q text DEFAULT '', lim integer DEFAULT 60)
RETURNS TABLE (
  id uuid,
  name text,
  description text,
  cover_url text,
  created_by uuid,
  creator_username text,
  member_count bigint,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_q text := trim(coalesce(q, ''));
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;

  RETURN QUERY
  SELECT
    cl.id,
    cl.name,
    cl.description,
    cl.cover_url,
    cl.created_by,
    pr.username AS creator_username,
    coalesce((SELECT count(*) FROM public.class_members cm WHERE cm.class_id = cl.id), 0) AS member_count,
    cl.created_at
  FROM public.classes cl
  LEFT JOIN public.profiles pr ON pr.id = cl.created_by
  WHERE v_q = ''
     OR cl.name ILIKE '%' || v_q || '%'
     OR coalesce(cl.description, '') ILIKE '%' || v_q || '%'
  ORDER BY cl.created_at DESC
  LIMIT greatest(1, least(coalesce(lim, 60), 150));
END;
$$;

DROP FUNCTION IF EXISTS public.admin_update_class(uuid, text, text);
CREATE OR REPLACE FUNCTION public.admin_update_class(cid uuid, new_name text, new_desc text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  UPDATE public.classes
  SET name = coalesce(nullif(trim(new_name), ''), name),
      description = nullif(trim(coalesce(new_desc, '')), '')
  WHERE id = cid;
  PERFORM public.admin_write_log('update_class', cid, trim(coalesce(new_name, '')));
END;
$$;

DROP FUNCTION IF EXISTS public.admin_delete_class(uuid);
DROP FUNCTION IF EXISTS public.admin_delete_class(uuid, text);
CREATE OR REPLACE FUNCTION public.admin_delete_class(cid uuid, note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  DELETE FROM public.classes WHERE id = cid;
  PERFORM public.admin_write_log('delete_class', cid, note);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_list_challenges();
CREATE OR REPLACE FUNCTION public.admin_list_challenges()
RETURNS TABLE (
  id uuid,
  title text,
  description text,
  category text,
  difficulty integer,
  xp integer,
  adult_only boolean,
  completions_count bigint
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;

  RETURN QUERY
  SELECT
    ch.id,
    ch.title,
    coalesce(ch.description, '') AS description,
    coalesce(ch.category, 'Fun') AS category,
    coalesce(ch.difficulty, 1)::integer AS difficulty,
    coalesce(ch.xp, 50)::integer AS xp,
    coalesce(ch.adult_only, false) AS adult_only,
    coalesce((SELECT count(*) FROM public.challenge_submissions cs WHERE cs.challenge_id = ch.id), 0) AS completions_count
  FROM public.challenges ch
  ORDER BY coalesce((to_jsonb(ch)->>'created_at')::timestamptz, now()) DESC, ch.title ASC;
END;
$$;

DROP FUNCTION IF EXISTS public.admin_create_challenge(text, text, text, integer, integer, boolean);
CREATE OR REPLACE FUNCTION public.admin_create_challenge(
  p_title text,
  p_description text,
  p_category text DEFAULT 'Fun',
  p_difficulty integer DEFAULT 1,
  p_xp integer DEFAULT 50,
  p_adult_only boolean DEFAULT false
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_id uuid;
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;

  INSERT INTO public.challenges (title, description, category, difficulty, xp, adult_only)
  VALUES (
    trim(p_title),
    coalesce(trim(p_description), ''),
    coalesce(nullif(trim(p_category), ''), 'Fun'),
    greatest(1, least(3, coalesce(p_difficulty, 1))),
    greatest(5, least(5000, coalesce(p_xp, 50))),
    coalesce(p_adult_only, false)
  )
  RETURNING id INTO v_id;

  PERFORM public.admin_write_log('create_challenge', v_id, trim(p_title));
  RETURN v_id;
END;
$$;

DROP FUNCTION IF EXISTS public.admin_delete_challenge(uuid);
DROP FUNCTION IF EXISTS public.admin_delete_challenge(uuid, text);
CREATE OR REPLACE FUNCTION public.admin_delete_challenge(cid uuid, note text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  DELETE FROM public.challenges WHERE id = cid;
  PERFORM public.admin_write_log('delete_challenge', cid, note);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_broadcast_notification(text, text);
CREATE OR REPLACE FUNCTION public.admin_broadcast_notification(
  msg text,
  target_username text DEFAULT NULL
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_sender uuid := auth.uid();
  v_clean_msg text := trim(coalesce(msg, ''));
  v_target_user uuid;
  v_count integer := 0;
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  IF v_clean_msg = '' THEN
    RAISE EXCEPTION 'empty_message';
  END IF;

  IF nullif(trim(coalesce(target_username, '')), '') IS NOT NULL THEN
    SELECT id INTO v_target_user
    FROM public.profiles
    WHERE lower(username) = lower(trim(ltrim(target_username, '@')))
    LIMIT 1;

    IF v_target_user IS NULL THEN
      RAISE EXCEPTION 'target_user_not_found';
    END IF;

    INSERT INTO public.notifications (user_id, actor_id, type, message, is_read)
    VALUES (v_target_user, v_sender, 'mention', '📢 Admin Notice: ' || v_clean_msg, false);
    v_count := 1;
  ELSE
    INSERT INTO public.notifications (user_id, actor_id, type, message, is_read)
    SELECT p.id, v_sender, 'mention', '📢 Theophilux Update: ' || v_clean_msg, false
    FROM public.profiles p
    WHERE p.id <> v_sender AND coalesce(p.is_banned, false) = false;
    GET DIAGNOSTICS v_count = ROW_COUNT;
  END IF;

  PERFORM public.admin_write_log(
    CASE WHEN v_target_user IS NULL THEN 'broadcast_all (' || v_count || ')' ELSE 'notify_user' END,
    v_target_user,
    left(v_clean_msg, 120)
  );
  RETURN v_count;
END;
$$;

-- ============================================================================
-- 7. REPORTS & AUDIT LOGS
-- ============================================================================
DROP FUNCTION IF EXISTS public.admin_reports(text);
CREATE OR REPLACE FUNCTION public.admin_reports(st text DEFAULT 'open')
RETURNS TABLE (
  id uuid,
  reporter_id uuid,
  reporter_username text,
  target_user_id uuid,
  target_username text,
  target_display_name text,
  target_avatar_url text,
  target_is_banned boolean,
  target_is_verified boolean,
  post_id uuid,
  post_caption text,
  post_media_url text,
  reason text,
  status text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;

  RETURN QUERY
  SELECT
    r.id,
    r.reporter_id,
    rep.username AS reporter_username,
    r.target_user_id,
    tgt.username AS target_username,
    tgt.display_name AS target_display_name,
    tgt.avatar_url AS target_avatar_url,
    coalesce(tgt.is_banned, false) AS target_is_banned,
    coalesce(tgt.is_verified, false) AS target_is_verified,
    coalesce(
      NULLIF(to_jsonb(r)->>'post_id', '')::uuid,
      NULLIF(to_jsonb(r)->>'target_post_id', '')::uuid
    ) AS post_id,
    po.caption AS post_caption,
    po.media_url AS post_media_url,
    r.reason,
    coalesce(r.status, 'open') AS status,
    r.created_at
  FROM public.reports r
  LEFT JOIN public.profiles rep ON rep.id = r.reporter_id
  LEFT JOIN public.profiles tgt ON tgt.id = r.target_user_id
  LEFT JOIN public.posts po ON po.id = coalesce(
    NULLIF(to_jsonb(r)->>'post_id', '')::uuid,
    NULLIF(to_jsonb(r)->>'target_post_id', '')::uuid
  )
  WHERE coalesce(r.status, 'open') = coalesce(st, 'open')
  ORDER BY r.created_at DESC
  LIMIT 100;
END;
$$;

DROP FUNCTION IF EXISTS public.admin_resolve_report(uuid);
DROP FUNCTION IF EXISTS public.admin_resolve_report(uuid, text);
CREATE OR REPLACE FUNCTION public.admin_resolve_report(rid uuid, res text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;
  UPDATE public.reports
  SET status = 'resolved'
  WHERE id = rid;
  PERFORM public.admin_write_log('resolve_report', rid, res);
END;
$$;

DROP FUNCTION IF EXISTS public.admin_log_list(integer);
CREATE OR REPLACE FUNCTION public.admin_log_list(lim integer DEFAULT 60)
RETURNS TABLE (
  id uuid,
  admin_id uuid,
  admin_username text,
  action text,
  target_id uuid,
  target_username text,
  note text,
  created_at timestamptz
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth
AS $$
BEGIN
  IF NOT public.is_founder_email() THEN
    RAISE EXCEPTION 'forbidden_founder_only';
  END IF;

  RETURN QUERY
  SELECT
    l.id,
    l.admin_id,
    adm.username AS admin_username,
    l.action,
    l.target_id,
    tgt.username AS target_username,
    l.note,
    l.created_at
  FROM public.admin_logs l
  LEFT JOIN public.profiles adm ON adm.id = l.admin_id
  LEFT JOIN public.profiles tgt ON tgt.id = l.target_id
  ORDER BY l.created_at DESC
  LIMIT greatest(1, least(coalesce(lim, 60), 200));
END;
$$;

-- ============================================================================
-- 8. LOCK DOWN EXECUTE PERMISSIONS TO AUTHENTICATED SESSION
--    (Every RPC enforces is_founder_email() inside BEFORE any data access)
-- ============================================================================
REVOKE ALL ON FUNCTION public.is_founder_email() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_founder_email() TO authenticated;

REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;

GRANT EXECUTE ON FUNCTION public.admin_stats() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_find_user(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_verified(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_ban_user(uuid, boolean, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_remove_xp(uuid, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_xp(uuid, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_gems(uuid, integer, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_set_profile_style(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_clear_profile(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_remove_dating(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_user(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_posts(text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_pin_post(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_toggle_post_comments(uuid, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_edit_post_caption(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_post(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_stories(integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_story(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_classes(text, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_class(uuid, text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_class(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_list_challenges() TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_create_challenge(text, text, text, integer, integer, boolean) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_delete_challenge(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_broadcast_notification(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_reports(text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_resolve_report(uuid, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_log_list(integer) TO authenticated;

-- ============================================================================
-- 9. FIX POST UPLOAD & COMMENTS RLS (ERROR 42501)
-- ============================================================================
DO $$
DECLARE
  fn RECORD;
  pol RECORD;
BEGIN
  FOR fn IN
    SELECT DISTINCT
      n.nspname AS schema_name,
      p.proname AS func_name,
      pg_get_function_identity_arguments(p.oid) AS func_args
    FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid
    JOIN pg_namespace cn ON cn.oid = c.relnamespace
    JOIN pg_proc p ON p.oid = t.tgfoid
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE NOT t.tgisinternal
      AND cn.nspname = 'public'
      AND c.relname IN ('posts', 'post_media', 'comments', 'comment_likes', 'likes', 'stories', 'notifications')
      AND NOT p.prosecdef
  LOOP
    EXECUTE format(
      'ALTER FUNCTION %I.%I(%s) SECURITY DEFINER SET search_path = public, auth',
      fn.schema_name,
      fn.func_name,
      fn.func_args
    );
  END LOOP;

  IF to_regclass('public.comments') IS NOT NULL THEN
    ALTER TABLE public.comments ENABLE ROW LEVEL SECURITY;

    FOR pol IN
      SELECT policyname
      FROM pg_policies
      WHERE schemaname = 'public'
        AND tablename = 'comments'
    LOOP
      EXECUTE format('DROP POLICY IF EXISTS %I ON public.comments', pol.policyname);
    END LOOP;

    GRANT SELECT ON TABLE public.comments TO anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.comments TO authenticated;

    CREATE POLICY tc_comments_select_all
      ON public.comments
      FOR SELECT
      TO anon, authenticated
      USING (true);

    CREATE POLICY tc_comments_insert_own
      ON public.comments
      FOR INSERT
      TO authenticated
      WITH CHECK (auth.uid() = user_id OR public.is_founder_email());

    CREATE POLICY tc_comments_update_own
      ON public.comments
      FOR UPDATE
      TO authenticated
      USING (auth.uid() = user_id OR public.is_founder_email())
      WITH CHECK (auth.uid() = user_id OR public.is_founder_email());

    CREATE POLICY tc_comments_delete_own_or_post_owner
      ON public.comments
      FOR DELETE
      TO authenticated
      USING (
        auth.uid() = user_id
        OR public.is_founder_email()
        OR EXISTS (
          SELECT 1
          FROM public.posts p
          WHERE p.id = comments.post_id
            AND p.user_id = auth.uid()
        )
      );
  END IF;
END $$;

