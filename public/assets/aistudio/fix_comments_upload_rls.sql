-- ============================================================================
-- THEOPHILUX CONNECT - FIX POST UPLOAD & COMMENTS RLS (ERROR 42501)
-- Fixes:
--   1. Triggers on posts / comments / likes / stories / notifications that
--      were created without SECURITY DEFINER (causing 42501 on comments when
--      creating posts or seeding likes/comments).
--   2. Clean, non-conflicting RLS policies on public.comments (plus safe
--      insert/select policies on posts, post_media, stories, likes).
-- Safe & Idempotent: zero DROP TABLE statements; safe to re-run anytime.
-- ============================================================================

-- 1. Upgrade any SECURITY INVOKER trigger functions attached to core social
--    tables so system triggers (e.g., auto-likes/auto-comments on new posts)
--    run as SECURITY DEFINER and never fail caller RLS (42501).
DO $$
DECLARE
  fn RECORD;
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

  -- Catch any standalone public trigger functions touching comments/likes/notifications
  FOR fn IN
    SELECT
      n.nspname AS schema_name,
      p.proname AS func_name,
      pg_get_function_identity_arguments(p.oid) AS func_args
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
    WHERE n.nspname = 'public'
      AND p.prorettype = 'pg_catalog.trigger'::regtype
      AND NOT p.prosecdef
      AND (
        pg_get_functiondef(p.oid) ILIKE '%comments%'
        OR pg_get_functiondef(p.oid) ILIKE '%likes%'
        OR pg_get_functiondef(p.oid) ILIKE '%notifications%'
      )
  LOOP
    EXECUTE format(
      'ALTER FUNCTION %I.%I(%s) SECURITY DEFINER SET search_path = public, auth',
      fn.schema_name,
      fn.func_name,
      fn.func_args
    );
  END LOOP;
END $$;

-- 2. Reset & normalize RLS policies on public.comments
DO $$
DECLARE
  pol RECORD;
BEGIN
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
      WITH CHECK (
        auth.uid() = user_id
        OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'mogakatheophilus310@gmail.com'
      );

    CREATE POLICY tc_comments_update_own
      ON public.comments
      FOR UPDATE
      TO authenticated
      USING (
        auth.uid() = user_id
        OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'mogakatheophilus310@gmail.com'
      )
      WITH CHECK (
        auth.uid() = user_id
        OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'mogakatheophilus310@gmail.com'
      );

    CREATE POLICY tc_comments_delete_own_or_post_owner
      ON public.comments
      FOR DELETE
      TO authenticated
      USING (
        auth.uid() = user_id
        OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'mogakatheophilus310@gmail.com'
        OR EXISTS (
          SELECT 1
          FROM public.posts p
          WHERE p.id = comments.post_id
            AND p.user_id = auth.uid()
        )
      );
  END IF;
END $$;

-- 3. Ensure permissive own-row RLS policies also exist for posts, post_media,
--    stories, and likes so uploads/publishes never fail 42501.
DO $$
BEGIN
  IF to_regclass('public.posts') IS NOT NULL THEN
    ALTER TABLE public.posts ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON TABLE public.posts TO anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.posts TO authenticated;

    DROP POLICY IF EXISTS tc_posts_insert_own ON public.posts;
    CREATE POLICY tc_posts_insert_own
      ON public.posts
      FOR INSERT
      TO authenticated
      WITH CHECK (
        auth.uid() = user_id
        OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'mogakatheophilus310@gmail.com'
      );
  END IF;

  IF to_regclass('public.post_media') IS NOT NULL THEN
    ALTER TABLE public.post_media ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON TABLE public.post_media TO anon;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.post_media TO authenticated;

    DROP POLICY IF EXISTS tc_post_media_select_all ON public.post_media;
    CREATE POLICY tc_post_media_select_all
      ON public.post_media
      FOR SELECT
      TO anon, authenticated
      USING (true);

    DROP POLICY IF EXISTS tc_post_media_insert_own ON public.post_media;
    CREATE POLICY tc_post_media_insert_own
      ON public.post_media
      FOR INSERT
      TO authenticated
      WITH CHECK (
        lower(coalesce(auth.jwt() ->> 'email', '')) = 'mogakatheophilus310@gmail.com'
        OR EXISTS (
          SELECT 1
          FROM public.posts p
          WHERE p.id = post_media.post_id
            AND p.user_id = auth.uid()
        )
      );
  END IF;

  IF to_regclass('public.stories') IS NOT NULL THEN
    ALTER TABLE public.stories ENABLE ROW LEVEL SECURITY;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.stories TO authenticated;

    DROP POLICY IF EXISTS tc_stories_insert_own ON public.stories;
    CREATE POLICY tc_stories_insert_own
      ON public.stories
      FOR INSERT
      TO authenticated
      WITH CHECK (
        auth.uid() = user_id
        OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'mogakatheophilus310@gmail.com'
      );
  END IF;

  IF to_regclass('public.likes') IS NOT NULL THEN
    ALTER TABLE public.likes ENABLE ROW LEVEL SECURITY;
    GRANT SELECT ON TABLE public.likes TO anon;
    GRANT SELECT, INSERT, DELETE ON TABLE public.likes TO authenticated;

    DROP POLICY IF EXISTS tc_likes_insert_own ON public.likes;
    CREATE POLICY tc_likes_insert_own
      ON public.likes
      FOR INSERT
      TO authenticated
      WITH CHECK (
        auth.uid() = user_id
        OR lower(coalesce(auth.jwt() ->> 'email', '')) = 'mogakatheophilus310@gmail.com'
      );
  END IF;
END $$;
