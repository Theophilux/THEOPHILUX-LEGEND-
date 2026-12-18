-- ============================================================================
-- CAPTION THIS! - THEOPHILUX CONNECT
-- Complete Database Schema, RLS Policies, Triggers & Secure RPC Functions
-- Safe to run multiple times (idempotent where possible).
-- ============================================================================

-- 1. Ensure 'Caption This!' exists in the existing games catalog
INSERT INTO public.games (name, description, icon)
SELECT
  'Caption This!',
  'Write the funniest caption for the picture, beat the deadline, and win community votes.',
  '💬'
WHERE NOT EXISTS (
  SELECT 1 FROM public.games WHERE lower(name) LIKE '%caption%'
);

-- 2. Admin & Founder Role Table
-- Founder retains overall control; community admins are scoped to community_id unless can_manage_all = true.
CREATE TABLE IF NOT EXISTS public.caption_admins (
  user_id uuid PRIMARY KEY REFERENCES public.profiles(id) ON DELETE CASCADE,
  role text NOT NULL CHECK (role IN ('founder', 'global_admin', 'community_admin')),
  community_id uuid NULL REFERENCES public.classes(id) ON DELETE SET NULL,
  can_manage_all boolean NOT NULL DEFAULT false,
  granted_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Bootstrap the founder account automatically by email if present in auth.users & profiles
INSERT INTO public.caption_admins (user_id, role, can_manage_all)
SELECT u.id, 'founder', true
FROM auth.users u
JOIN public.profiles p ON p.id = u.id
WHERE lower(u.email) = 'mogakatheophilus310@gmail.com'
ON CONFLICT (user_id) DO UPDATE
SET role = 'founder', can_manage_all = true;

-- 3. Challenge Pictures Library (reusable & uploaded pictures)
CREATE TABLE IF NOT EXISTS public.caption_pictures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  image_url text NOT NULL,
  title text NOT NULL DEFAULT '',
  alt_text text NOT NULL DEFAULT 'Caption challenge picture',
  uploaded_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  community_id uuid NULL REFERENCES public.classes(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 4. Caption Challenges Table
CREATE TABLE IF NOT EXISTS public.caption_challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  game_id integer NULL REFERENCES public.games(id) ON DELETE SET NULL,
  picture_id uuid NULL REFERENCES public.caption_pictures(id) ON DELETE SET NULL,
  image_url text NOT NULL,
  title text NOT NULL CHECK (char_length(trim(title)) BETWEEN 3 AND 120),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 600),
  mode text NOT NULL CHECK (mode IN ('daily', 'weekly', 'friends', 'community', 'special')),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'paused', 'closed', 'completed')),
  community_id uuid NULL REFERENCES public.classes(id) ON DELETE SET NULL,
  created_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  starts_at timestamptz NOT NULL DEFAULT now(),
  submission_deadline timestamptz NOT NULL,
  voting_deadline timestamptz NOT NULL,
  winners_announced_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT caption_challenges_deadlines_chk CHECK (
    submission_deadline > starts_at AND voting_deadline > submission_deadline
  )
);

CREATE INDEX IF NOT EXISTS idx_caption_challenges_status_mode
  ON public.caption_challenges (status, mode, starts_at DESC);
CREATE INDEX IF NOT EXISTS idx_caption_challenges_community
  ON public.caption_challenges (community_id);

-- 5. Caption Submissions (one caption per user per challenge)
CREATE TABLE IF NOT EXISTS public.caption_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES public.caption_challenges(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  caption_text text NOT NULL CHECK (char_length(trim(caption_text)) BETWEEN 2 AND 240),
  votes_count integer NOT NULL DEFAULT 0 CHECK (votes_count >= 0),
  is_disqualified boolean NOT NULL DEFAULT false,
  disqualified_reason text NULL,
  disqualified_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT caption_submissions_one_per_user UNIQUE (challenge_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_caption_submissions_challenge_votes
  ON public.caption_submissions (challenge_id, votes_count DESC, created_at ASC);

-- 6. Caption Votes (one vote per user per challenge; no self-voting)
CREATE TABLE IF NOT EXISTS public.caption_votes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES public.caption_challenges(id) ON DELETE CASCADE,
  submission_id uuid NOT NULL REFERENCES public.caption_submissions(id) ON DELETE CASCADE,
  voter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT caption_votes_one_per_challenge UNIQUE (challenge_id, voter_id)
);

CREATE INDEX IF NOT EXISTS idx_caption_votes_submission
  ON public.caption_votes (submission_id);

-- 7. Competition Results (final placements per challenge)
CREATE TABLE IF NOT EXISTS public.caption_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES public.caption_challenges(id) ON DELETE CASCADE,
  submission_id uuid NOT NULL REFERENCES public.caption_submissions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  rank integer NOT NULL CHECK (rank >= 1),
  votes_count integer NOT NULL DEFAULT 0,
  bonus_points integer NOT NULL DEFAULT 0,
  announced_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT caption_results_unique_user UNIQUE (challenge_id, user_id),
  CONSTRAINT caption_results_unique_rank UNIQUE (challenge_id, rank)
);

-- 8. Immutable Game Points Ledger (prevents duplicate rewards & score tampering)
CREATE TABLE IF NOT EXISTS public.caption_point_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  challenge_id uuid NULL REFERENCES public.caption_challenges(id) ON DELETE SET NULL,
  community_id uuid NULL REFERENCES public.classes(id) ON DELETE SET NULL,
  source_type text NOT NULL CHECK (
    source_type IN ('submission', 'vote_received', 'rank_1', 'rank_2', 'rank_3', 'admin_adjustment')
  ),
  source_key text NOT NULL,
  points integer NOT NULL,
  note text NULL,
  created_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT caption_point_ledger_idempotent UNIQUE (user_id, source_type, source_key)
);

CREATE INDEX IF NOT EXISTS idx_caption_point_ledger_user_created
  ON public.caption_point_ledger (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_caption_point_ledger_community
  ON public.caption_point_ledger (community_id, created_at DESC);

-- 9. Achievement Badges
CREATE TABLE IF NOT EXISTS public.caption_achievements (
  code text PRIMARY KEY,
  title text NOT NULL,
  description text NOT NULL,
  icon text NOT NULL DEFAULT '🏆',
  sort_order integer NOT NULL DEFAULT 0
);

INSERT INTO public.caption_achievements (code, title, description, icon, sort_order) VALUES
  ('first_caption', 'First Punchline', 'Submitted your first Caption This entry', '✍️', 1),
  ('crowd_pleaser', 'Crowd Pleaser', 'Received 10 or more total votes', '👏', 2),
  ('first_place', 'Comedy Champion', 'Won 1st place in a Caption This challenge', '👑', 3),
  ('podium_regular', 'Podium Regular', 'Finished Top 3 in three competitions', '🥇', 4),
  ('five_entries', 'Caption Machine', 'Submitted captions to 5 competitions', '🔥', 5),
  ('viral_caption', 'Viral Hit', 'Earned 10+ votes on a single caption', '⚡', 6)
ON CONFLICT (code) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  icon = EXCLUDED.icon,
  sort_order = EXCLUDED.sort_order;

CREATE TABLE IF NOT EXISTS public.caption_user_achievements (
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  achievement_code text NOT NULL REFERENCES public.caption_achievements(code) ON DELETE CASCADE,
  unlocked_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, achievement_code)
);

-- 10. Reports & Moderation Audit Logs
CREATE TABLE IF NOT EXISTS public.caption_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  challenge_id uuid NOT NULL REFERENCES public.caption_challenges(id) ON DELETE CASCADE,
  submission_id uuid NOT NULL REFERENCES public.caption_submissions(id) ON DELETE CASCADE,
  reporter_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  reason text NOT NULL CHECK (char_length(trim(reason)) BETWEEN 3 AND 300),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'dismissed', 'actioned')),
  reviewed_by uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolution_note text NULL,
  reviewed_at timestamptz NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT caption_reports_one_per_user UNIQUE (submission_id, reporter_id)
);

CREATE TABLE IF NOT EXISTS public.caption_audit_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  target_user_id uuid NULL REFERENCES public.profiles(id) ON DELETE SET NULL,
  challenge_id uuid NULL REFERENCES public.caption_challenges(id) ON DELETE SET NULL,
  submission_id uuid NULL REFERENCES public.caption_submissions(id) ON DELETE SET NULL,
  action text NOT NULL,
  delta_points integer NULL,
  reason text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ============================================================================
-- HELPER AUTHORIZATION FUNCTIONS
-- ============================================================================

CREATE OR REPLACE FUNCTION public.caption_is_founder(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.caption_admins ca
    WHERE ca.user_id = uid AND ca.role = 'founder'
  ) OR EXISTS (
    SELECT 1 FROM auth.users u
    WHERE u.id = uid AND lower(u.email) = 'mogakatheophilus310@gmail.com'
  );
$$;

CREATE OR REPLACE FUNCTION public.caption_is_global_admin(uid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.caption_is_founder(uid) OR EXISTS (
    SELECT 1 FROM public.caption_admins ca
    WHERE ca.user_id = uid AND (ca.role = 'global_admin' OR ca.can_manage_all = true)
  );
$$;

CREATE OR REPLACE FUNCTION public.caption_can_manage_community(uid uuid, cid uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.caption_is_global_admin(uid)
  OR (
    cid IS NOT NULL AND (
      EXISTS (
        SELECT 1 FROM public.caption_admins ca
        WHERE ca.user_id = uid AND ca.community_id = cid
      )
      OR EXISTS (
        SELECT 1 FROM public.class_members cm
        WHERE cm.class_id = cid AND cm.user_id = uid AND lower(cm.role) IN ('admin', 'creator')
      )
      OR EXISTS (
        SELECT 1 FROM public.classes c
        WHERE c.id = cid AND c.created_by = uid
      )
    )
  );
$$;

CREATE OR REPLACE FUNCTION public.caption_can_manage_challenge(uid uuid, ch_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.caption_challenges ch
    WHERE ch.id = ch_id
      AND (
        public.caption_is_global_admin(uid)
        OR (ch.community_id IS NOT NULL AND public.caption_can_manage_community(uid, ch.community_id))
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.caption_can_view_challenge(uid uuid, ch_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.caption_challenges ch
    WHERE ch.id = ch_id
      AND (
        public.caption_can_manage_challenge(uid, ch.id)
        OR (
          ch.status IN ('published', 'paused', 'closed', 'completed')
          AND (
            ch.mode IN ('daily', 'weekly', 'special')
            OR (
              ch.mode = 'community' AND ch.community_id IS NOT NULL AND EXISTS (
                SELECT 1 FROM public.class_members cm
                WHERE cm.class_id = ch.community_id AND cm.user_id = uid
              )
            )
            OR (
              ch.mode = 'friends' AND (
                ch.created_by = uid
                OR (
                  EXISTS (SELECT 1 FROM public.follows f1 WHERE f1.follower_id = uid AND f1.following_id = ch.created_by)
                  AND EXISTS (SELECT 1 FROM public.follows f2 WHERE f2.follower_id = ch.created_by AND f2.following_id = uid)
                )
              )
            )
          )
        )
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.caption_award_achievements(target_uid uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_sub_count integer;
  v_total_votes integer;
  v_max_votes integer;
  v_wins integer;
  v_podiums integer;
BEGIN
  SELECT count(*), COALESCE(sum(votes_count), 0), COALESCE(max(votes_count), 0)
  INTO v_sub_count, v_total_votes, v_max_votes
  FROM public.caption_submissions
  WHERE user_id = target_uid AND is_disqualified = false;

  SELECT
    count(*) FILTER (WHERE rank = 1),
    count(*) FILTER (WHERE rank IN (1, 2, 3))
  INTO v_wins, v_podiums
  FROM public.caption_results
  WHERE user_id = target_uid;

  IF v_sub_count >= 1 THEN
    INSERT INTO public.caption_user_achievements (user_id, achievement_code)
    VALUES (target_uid, 'first_caption') ON CONFLICT DO NOTHING;
  END IF;

  IF v_total_votes >= 10 THEN
    INSERT INTO public.caption_user_achievements (user_id, achievement_code)
    VALUES (target_uid, 'crowd_pleaser') ON CONFLICT DO NOTHING;
  END IF;

  IF v_wins >= 1 THEN
    INSERT INTO public.caption_user_achievements (user_id, achievement_code)
    VALUES (target_uid, 'first_place') ON CONFLICT DO NOTHING;
  END IF;

  IF v_podiums >= 3 THEN
    INSERT INTO public.caption_user_achievements (user_id, achievement_code)
    VALUES (target_uid, 'podium_regular') ON CONFLICT DO NOTHING;
  END IF;

  IF v_sub_count >= 5 THEN
    INSERT INTO public.caption_user_achievements (user_id, achievement_code)
    VALUES (target_uid, 'five_entries') ON CONFLICT DO NOTHING;
  END IF;

  IF v_max_votes >= 10 THEN
    INSERT INTO public.caption_user_achievements (user_id, achievement_code)
    VALUES (target_uid, 'viral_caption') ON CONFLICT DO NOTHING;
  END IF;
END;
$$;

-- Sync user's total Caption This points into game_scores so Games hub reflects personal best
CREATE OR REPLACE FUNCTION public.caption_sync_game_score(target_uid uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_game_id integer;
  v_total integer;
BEGIN
  SELECT id INTO v_game_id FROM public.games WHERE lower(name) LIKE '%caption%' LIMIT 1;
  IF v_game_id IS NULL THEN
    RETURN;
  END IF;

  SELECT GREATEST(0, COALESCE(sum(points), 0))::integer INTO v_total
  FROM public.caption_point_ledger
  WHERE user_id = target_uid;

  DELETE FROM public.game_scores WHERE game_id = v_game_id AND user_id = target_uid;
  IF v_total > 0 THEN
    INSERT INTO public.game_scores (game_id, user_id, score)
    VALUES (v_game_id, target_uid, LEAST(v_total, 10000));
  END IF;
END;
$$;

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.caption_admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caption_pictures ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caption_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caption_submissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caption_votes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caption_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caption_point_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caption_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caption_user_achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caption_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.caption_audit_logs ENABLE ROW LEVEL SECURITY;

-- Policies (drop & recreate cleanly)
DROP POLICY IF EXISTS "caption_admins_read" ON public.caption_admins;
CREATE POLICY "caption_admins_read" ON public.caption_admins
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.caption_is_global_admin(auth.uid()));

DROP POLICY IF EXISTS "caption_pictures_read" ON public.caption_pictures;
CREATE POLICY "caption_pictures_read" ON public.caption_pictures
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "caption_challenges_read" ON public.caption_challenges;
CREATE POLICY "caption_challenges_read" ON public.caption_challenges
  FOR SELECT TO authenticated
  USING (public.caption_can_view_challenge(auth.uid(), id));

-- Submissions are visible to: own author, challenge managers, OR anyone with access AFTER submission_deadline or close/complete
DROP POLICY IF EXISTS "caption_submissions_read" ON public.caption_submissions;
CREATE POLICY "caption_submissions_read" ON public.caption_submissions
  FOR SELECT TO authenticated
  USING (
    user_id = auth.uid()
    OR public.caption_can_manage_challenge(auth.uid(), challenge_id)
    OR (
      public.caption_can_view_challenge(auth.uid(), challenge_id)
      AND is_disqualified = false
      AND EXISTS (
        SELECT 1 FROM public.caption_challenges ch
        WHERE ch.id = challenge_id
          AND (now() >= ch.submission_deadline OR ch.status IN ('closed', 'completed'))
      )
    )
  );

DROP POLICY IF EXISTS "caption_votes_read" ON public.caption_votes;
CREATE POLICY "caption_votes_read" ON public.caption_votes
  FOR SELECT TO authenticated
  USING (voter_id = auth.uid() OR public.caption_can_manage_challenge(auth.uid(), challenge_id));

DROP POLICY IF EXISTS "caption_results_read" ON public.caption_results;
CREATE POLICY "caption_results_read" ON public.caption_results
  FOR SELECT TO authenticated
  USING (public.caption_can_view_challenge(auth.uid(), challenge_id));

DROP POLICY IF EXISTS "caption_ledger_read" ON public.caption_point_ledger;
CREATE POLICY "caption_ledger_read" ON public.caption_point_ledger
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "caption_achievements_read" ON public.caption_achievements;
CREATE POLICY "caption_achievements_read" ON public.caption_achievements
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "caption_user_achievements_read" ON public.caption_user_achievements;
CREATE POLICY "caption_user_achievements_read" ON public.caption_user_achievements
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "caption_reports_read" ON public.caption_reports;
CREATE POLICY "caption_reports_read" ON public.caption_reports
  FOR SELECT TO authenticated
  USING (reporter_id = auth.uid() OR public.caption_can_manage_challenge(auth.uid(), challenge_id));

DROP POLICY IF EXISTS "caption_audit_logs_read" ON public.caption_audit_logs;
CREATE POLICY "caption_audit_logs_read" ON public.caption_audit_logs
  FOR SELECT TO authenticated
  USING (
    public.caption_is_global_admin(auth.uid())
    OR (challenge_id IS NOT NULL AND public.caption_can_manage_challenge(auth.uid(), challenge_id))
  );

-- Direct client INSERT/UPDATE/DELETE blocked on all tables; all writes go through validated SECURITY DEFINER RPCs.

-- ============================================================================
-- SECURE RPC FUNCTIONS
-- ============================================================================

-- A. Check current user's Caption This permissions & manageable communities
CREATE OR REPLACE FUNCTION public.caption_my_permissions()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_founder boolean;
  v_is_global boolean;
  v_communities jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  v_is_founder := public.caption_is_founder(v_uid);
  IF v_is_founder THEN
    INSERT INTO public.caption_admins (user_id, role, can_manage_all)
    SELECT p.id, 'founder', true
    FROM public.profiles p
    WHERE p.id = v_uid
    ON CONFLICT (user_id) DO UPDATE
    SET role = 'founder', can_manage_all = true;
  END IF;

  v_is_global := public.caption_is_global_admin(v_uid);

  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name) ORDER BY c.name), '[]'::jsonb)
  INTO v_communities
  FROM public.classes c
  WHERE v_is_global OR public.caption_can_manage_community(v_uid, c.id);

  RETURN jsonb_build_object(
    'is_founder', v_is_founder,
    'is_global_admin', v_is_global,
    'is_community_admin', jsonb_array_length(v_communities) > 0,
    'manageable_communities', v_communities
  );
END;
$$;

-- B. Create or update a challenge (Founder, Global Admin, or Community Admin for their community)
CREATE OR REPLACE FUNCTION public.caption_upsert_challenge(
  p_challenge_id uuid DEFAULT NULL,
  p_title text DEFAULT '',
  p_description text DEFAULT '',
  p_image_url text DEFAULT '',
  p_mode text DEFAULT 'daily',
  p_community_id uuid DEFAULT NULL,
  p_starts_at timestamptz DEFAULT now(),
  p_submission_deadline timestamptz DEFAULT (now() + interval '12 hours'),
  p_voting_deadline timestamptz DEFAULT (now() + interval '24 hours'),
  p_status text DEFAULT 'published'
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean_title text := trim(COALESCE(p_title, ''));
  v_clean_desc text := trim(COALESCE(p_description, ''));
  v_clean_img text := trim(COALESCE(p_image_url, ''));
  v_game_id integer;
  v_pic_id uuid;
  v_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  IF p_mode NOT IN ('daily', 'weekly', 'friends', 'community', 'special') THEN
    RAISE EXCEPTION 'invalid_mode';
  END IF;

  IF p_status NOT IN ('draft', 'published', 'paused', 'closed') THEN
    RAISE EXCEPTION 'invalid_status';
  END IF;

  IF p_mode = 'community' THEN
    IF p_community_id IS NULL THEN
      RAISE EXCEPTION 'community_required';
    END IF;
    IF NOT public.caption_can_manage_community(v_uid, p_community_id) THEN
      RAISE EXCEPTION 'forbidden';
    END IF;
  ELSE
    IF NOT public.caption_is_global_admin(v_uid) THEN
      IF p_community_id IS NULL OR NOT public.caption_can_manage_community(v_uid, p_community_id) THEN
        RAISE EXCEPTION 'forbidden';
      END IF;
    END IF;
  END IF;

  IF char_length(v_clean_title) < 3 OR char_length(v_clean_title) > 120 THEN
    RAISE EXCEPTION 'invalid_title';
  END IF;
  IF v_clean_img = '' OR NOT (v_clean_img ~* '^https?://' OR v_clean_img LIKE '/%') THEN
    RAISE EXCEPTION 'picture_required';
  END IF;
  IF p_submission_deadline <= p_starts_at OR p_voting_deadline <= p_submission_deadline THEN
    RAISE EXCEPTION 'invalid_deadlines';
  END IF;

  SELECT id INTO v_game_id FROM public.games WHERE lower(name) LIKE '%caption%' LIMIT 1;

  INSERT INTO public.caption_pictures (image_url, title, alt_text, uploaded_by, community_id)
  VALUES (v_clean_img, v_clean_title, v_clean_title, v_uid, p_community_id)
  RETURNING id INTO v_pic_id;

  IF p_challenge_id IS NULL THEN
    INSERT INTO public.caption_challenges (
      game_id, picture_id, image_url, title, description, mode, status,
      community_id, created_by, starts_at, submission_deadline, voting_deadline
    )
    VALUES (
      v_game_id, v_pic_id, v_clean_img, v_clean_title, v_clean_desc, p_mode, p_status,
      p_community_id, v_uid, p_starts_at, p_submission_deadline, p_voting_deadline
    )
    RETURNING id INTO v_id;

    INSERT INTO public.caption_audit_logs (actor_id, challenge_id, action, reason)
    VALUES (v_uid, v_id, 'challenge_created', v_clean_title);
  ELSE
    IF NOT public.caption_can_manage_challenge(v_uid, p_challenge_id) THEN
      RAISE EXCEPTION 'forbidden';
    END IF;

    UPDATE public.caption_challenges
    SET
      picture_id = v_pic_id,
      image_url = v_clean_img,
      title = v_clean_title,
      description = v_clean_desc,
      mode = p_mode,
      status = p_status,
      community_id = p_community_id,
      starts_at = p_starts_at,
      submission_deadline = p_submission_deadline,
      voting_deadline = p_voting_deadline,
      updated_at = now()
    WHERE id = p_challenge_id
    RETURNING id INTO v_id;

    INSERT INTO public.caption_audit_logs (actor_id, challenge_id, action, reason)
    VALUES (v_uid, v_id, 'challenge_updated', v_clean_title);
  END IF;

  RETURN v_id;
END;
$$;

-- C. Publish / Pause / Close a challenge
CREATE OR REPLACE FUNCTION public.caption_set_challenge_status(
  p_challenge_id uuid,
  p_status text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF NOT public.caption_can_manage_challenge(v_uid, p_challenge_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF p_status NOT IN ('draft', 'published', 'paused', 'closed') THEN
    RAISE EXCEPTION 'invalid_status';
  END IF;

  UPDATE public.caption_challenges
  SET status = p_status, updated_at = now()
  WHERE id = p_challenge_id;

  INSERT INTO public.caption_audit_logs (actor_id, challenge_id, action, reason)
  VALUES (v_uid, p_challenge_id, 'challenge_status_' || p_status, 'Status changed to ' || p_status);
END;
$$;

-- C2. Delete a challenge completely (Founder, Global Admin, or Community Manager)
CREATE OR REPLACE FUNCTION public.caption_delete_challenge(
  p_challenge_id uuid
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_title text;
  v_affected_users uuid[];
  v_u uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF NOT public.caption_can_manage_challenge(v_uid, p_challenge_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT title INTO v_title FROM public.caption_challenges WHERE id = p_challenge_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'challenge_not_found';
  END IF;

  SELECT array_agg(DISTINCT user_id) INTO v_affected_users
  FROM public.caption_point_ledger
  WHERE challenge_id = p_challenge_id;

  DELETE FROM public.caption_point_ledger WHERE challenge_id = p_challenge_id;
  DELETE FROM public.caption_challenges WHERE id = p_challenge_id;

  INSERT INTO public.caption_audit_logs (actor_id, action, reason)
  VALUES (v_uid, 'challenge_deleted', COALESCE(v_title, 'Competition deleted'));

  IF v_affected_users IS NOT NULL THEN
    FOREACH v_u IN ARRAY v_affected_users LOOP
      PERFORM public.caption_sync_game_score(v_u);
    END LOOP;
  END IF;
END;
$$;

-- D. Submit or edit own caption before submission_deadline (awards +5 points once)
CREATE OR REPLACE FUNCTION public.caption_submit_caption(
  p_challenge_id uuid,
  p_caption_text text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ch public.caption_challenges%ROWTYPE;
  v_clean text := trim(regexp_replace(COALESCE(p_caption_text, ''), '\s+', ' ', 'g'));
  v_existing public.caption_submissions%ROWTYPE;
  v_sub_id uuid;
  v_points_awarded integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_uid) THEN
    RAISE EXCEPTION 'profile_required';
  END IF;
  IF char_length(v_clean) < 2 OR char_length(v_clean) > 240 THEN
    RAISE EXCEPTION 'invalid_caption_length';
  END IF;

  SELECT * INTO v_ch FROM public.caption_challenges WHERE id = p_challenge_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'challenge_not_found';
  END IF;
  IF NOT public.caption_can_view_challenge(v_uid, p_challenge_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF v_ch.status <> 'published' THEN
    RAISE EXCEPTION 'submissions_closed';
  END IF;
  IF now() < v_ch.starts_at THEN
    RAISE EXCEPTION 'challenge_not_started';
  END IF;
  IF now() >= v_ch.submission_deadline THEN
    RAISE EXCEPTION 'submissions_closed';
  END IF;

  SELECT * INTO v_existing
  FROM public.caption_submissions
  WHERE challenge_id = p_challenge_id AND user_id = v_uid;

  IF FOUND THEN
    IF v_existing.is_disqualified THEN
      RAISE EXCEPTION 'entry_disqualified';
    END IF;

    UPDATE public.caption_submissions
    SET caption_text = v_clean, updated_at = now()
    WHERE id = v_existing.id
    RETURNING id INTO v_sub_id;

    RETURN jsonb_build_object('submission_id', v_sub_id, 'edited', true, 'points_awarded', 0);
  ELSE
    INSERT INTO public.caption_submissions (challenge_id, user_id, caption_text)
    VALUES (p_challenge_id, v_uid, v_clean)
    RETURNING id INTO v_sub_id;

    INSERT INTO public.caption_point_ledger (user_id, challenge_id, community_id, source_type, source_key, points, note)
    VALUES (v_uid, p_challenge_id, v_ch.community_id, 'submission', p_challenge_id::text, 5, 'Submitted caption')
    ON CONFLICT DO NOTHING;

    IF FOUND THEN
      v_points_awarded := 5;
    END IF;

    PERFORM public.caption_award_achievements(v_uid);
    PERFORM public.caption_sync_game_score(v_uid);

    RETURN jsonb_build_object('submission_id', v_sub_id, 'edited', false, 'points_awarded', v_points_awarded);
  END IF;
END;
$$;

-- E. Cast a vote (blocks self-voting, duplicate votes, early/late votes, disqualified entries)
CREATE OR REPLACE FUNCTION public.caption_cast_vote(
  p_challenge_id uuid,
  p_submission_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ch public.caption_challenges%ROWTYPE;
  v_sub public.caption_submissions%ROWTYPE;
  v_vote_id uuid;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_ch FROM public.caption_challenges WHERE id = p_challenge_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'challenge_not_found';
  END IF;
  IF NOT public.caption_can_view_challenge(v_uid, p_challenge_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF v_ch.status <> 'published' THEN
    RAISE EXCEPTION 'voting_closed';
  END IF;
  IF now() < v_ch.submission_deadline THEN
    RAISE EXCEPTION 'voting_not_started';
  END IF;
  IF now() >= v_ch.voting_deadline THEN
    RAISE EXCEPTION 'voting_closed';
  END IF;

  SELECT * INTO v_sub
  FROM public.caption_submissions
  WHERE id = p_submission_id AND challenge_id = p_challenge_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'submission_not_found';
  END IF;
  IF v_sub.is_disqualified THEN
    RAISE EXCEPTION 'submission_disqualified';
  END IF;
  IF v_sub.user_id = v_uid THEN
    RAISE EXCEPTION 'cannot_self_vote';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.caption_votes
    WHERE challenge_id = p_challenge_id AND voter_id = v_uid
  ) THEN
    RAISE EXCEPTION 'already_voted';
  END IF;

  INSERT INTO public.caption_votes (challenge_id, submission_id, voter_id)
  VALUES (p_challenge_id, p_submission_id, v_uid)
  RETURNING id INTO v_vote_id;

  UPDATE public.caption_submissions
  SET votes_count = votes_count + 1
  WHERE id = p_submission_id;

  INSERT INTO public.caption_point_ledger (user_id, challenge_id, community_id, source_type, source_key, points, note)
  VALUES (v_sub.user_id, p_challenge_id, v_ch.community_id, 'vote_received', v_vote_id::text, 2, 'Vote received')
  ON CONFLICT DO NOTHING;

  PERFORM public.caption_award_achievements(v_sub.user_id);
  PERFORM public.caption_sync_game_score(v_sub.user_id);

  RETURN jsonb_build_object('vote_id', v_vote_id, 'submission_id', p_submission_id);
END;
$$;

-- F. Report an inappropriate caption
CREATE OR REPLACE FUNCTION public.caption_report_submission(
  p_submission_id uuid,
  p_reason text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sub public.caption_submissions%ROWTYPE;
  v_clean text := trim(COALESCE(p_reason, ''));
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF char_length(v_clean) < 3 OR char_length(v_clean) > 300 THEN
    RAISE EXCEPTION 'invalid_reason';
  END IF;

  SELECT * INTO v_sub FROM public.caption_submissions WHERE id = p_submission_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'submission_not_found';
  END IF;
  IF NOT public.caption_can_view_challenge(v_uid, v_sub.challenge_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  INSERT INTO public.caption_reports (challenge_id, submission_id, reporter_id, reason)
  VALUES (v_sub.challenge_id, p_submission_id, v_uid, v_clean)
  ON CONFLICT (submission_id, reporter_id) DO UPDATE
  SET reason = EXCLUDED.reason, status = 'pending';
END;
$$;

-- G. Admin moderation: disqualify or delete a submission
CREATE OR REPLACE FUNCTION public.caption_moderate_submission(
  p_submission_id uuid,
  p_action text,
  p_reason text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_sub public.caption_submissions%ROWTYPE;
  v_clean_reason text := COALESCE(NULLIF(trim(p_reason), ''), 'Community rules violation');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  SELECT * INTO v_sub FROM public.caption_submissions WHERE id = p_submission_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'submission_not_found';
  END IF;
  IF NOT public.caption_can_manage_challenge(v_uid, v_sub.challenge_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  IF p_action = 'disqualify' THEN
    UPDATE public.caption_submissions
    SET is_disqualified = true, disqualified_reason = v_clean_reason, disqualified_by = v_uid
    WHERE id = p_submission_id;

    DELETE FROM public.caption_point_ledger
    WHERE user_id = v_sub.user_id
      AND challenge_id = v_sub.challenge_id
      AND source_type IN ('submission', 'vote_received');
    PERFORM public.caption_sync_game_score(v_sub.user_id);

    UPDATE public.caption_reports
    SET status = 'actioned', reviewed_by = v_uid, resolution_note = v_clean_reason, reviewed_at = now()
    WHERE submission_id = p_submission_id AND status = 'pending';

    INSERT INTO public.caption_audit_logs (actor_id, target_user_id, challenge_id, submission_id, action, reason)
    VALUES (v_uid, v_sub.user_id, v_sub.challenge_id, p_submission_id, 'submission_disqualified', v_clean_reason);
  ELSIF p_action = 'reinstate' THEN
    UPDATE public.caption_submissions
    SET is_disqualified = false, disqualified_reason = NULL, disqualified_by = NULL
    WHERE id = p_submission_id;

    INSERT INTO public.caption_audit_logs (actor_id, target_user_id, challenge_id, submission_id, action, reason)
    VALUES (v_uid, v_sub.user_id, v_sub.challenge_id, p_submission_id, 'submission_reinstated', v_clean_reason);
  ELSIF p_action = 'delete' THEN
    DELETE FROM public.caption_point_ledger
    WHERE user_id = v_sub.user_id
      AND challenge_id = v_sub.challenge_id
      AND source_type IN ('submission', 'vote_received');
    PERFORM public.caption_sync_game_score(v_sub.user_id);

    INSERT INTO public.caption_audit_logs (actor_id, target_user_id, challenge_id, action, reason, metadata)
    VALUES (
      v_uid, v_sub.user_id, v_sub.challenge_id, 'submission_deleted', v_clean_reason,
      jsonb_build_object('caption_text', v_sub.caption_text)
    );

    DELETE FROM public.caption_submissions WHERE id = p_submission_id;
  ELSE
    RAISE EXCEPTION 'invalid_action';
  END IF;
END;
$$;

-- H. Admin resolve report without deleting
CREATE OR REPLACE FUNCTION public.caption_resolve_report(
  p_report_id uuid,
  p_status text,
  p_note text DEFAULT ''
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rep public.caption_reports%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  SELECT * INTO v_rep FROM public.caption_reports WHERE id = p_report_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'report_not_found';
  END IF;
  IF NOT public.caption_can_manage_challenge(v_uid, v_rep.challenge_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;
  IF p_status NOT IN ('dismissed', 'actioned') THEN
    RAISE EXCEPTION 'invalid_status';
  END IF;

  UPDATE public.caption_reports
  SET status = p_status, reviewed_by = v_uid, resolution_note = trim(COALESCE(p_note, '')), reviewed_at = now()
  WHERE id = p_report_id;

  INSERT INTO public.caption_audit_logs (actor_id, challenge_id, submission_id, action, reason)
  VALUES (v_uid, v_rep.challenge_id, v_rep.submission_id, 'report_' || p_status, COALESCE(NULLIF(trim(p_note), ''), p_status));
END;
$$;

-- I. Finalize challenge & announce winners (idempotent; awards +30 / +20 / +10 once)
CREATE OR REPLACE FUNCTION public.caption_finalize_challenge(
  p_challenge_id uuid,
  p_force_admin boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ch public.caption_challenges%ROWTYPE;
  v_row record;
  v_rank integer := 0;
  v_bonus integer;
  v_src text;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_ch FROM public.caption_challenges WHERE id = p_challenge_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'challenge_not_found';
  END IF;

  IF v_ch.status = 'completed' THEN
    RETURN jsonb_build_object('already_completed', true);
  END IF;

  IF p_force_admin THEN
    IF NOT public.caption_can_manage_challenge(v_uid, p_challenge_id) THEN
      RAISE EXCEPTION 'forbidden';
    END IF;
  ELSE
    IF NOT (now() >= v_ch.voting_deadline OR v_ch.status = 'closed') THEN
      RAISE EXCEPTION 'voting_still_open';
    END IF;
  END IF;

  FOR v_row IN
    SELECT s.id, s.user_id, s.votes_count
    FROM public.caption_submissions s
    WHERE s.challenge_id = p_challenge_id AND s.is_disqualified = false
    ORDER BY s.votes_count DESC, s.created_at ASC
  LOOP
    v_rank := v_rank + 1;
    v_bonus := CASE
      WHEN v_rank = 1 THEN 30
      WHEN v_rank = 2 THEN 20
      WHEN v_rank = 3 THEN 10
      ELSE 0
    END;

    INSERT INTO public.caption_results (challenge_id, submission_id, user_id, rank, votes_count, bonus_points)
    VALUES (p_challenge_id, v_row.id, v_row.user_id, v_rank, v_row.votes_count, v_bonus)
    ON CONFLICT (challenge_id, user_id) DO NOTHING;

    IF v_bonus > 0 THEN
      v_src := 'rank_' || v_rank::text;
      INSERT INTO public.caption_point_ledger (user_id, challenge_id, community_id, source_type, source_key, points, note)
      VALUES (v_row.user_id, p_challenge_id, v_ch.community_id, v_src, p_challenge_id::text, v_bonus, 'Position #' || v_rank || ' bonus')
      ON CONFLICT DO NOTHING;
    END IF;

    PERFORM public.caption_award_achievements(v_row.user_id);
    PERFORM public.caption_sync_game_score(v_row.user_id);
  END LOOP;

  UPDATE public.caption_challenges
  SET status = 'completed', winners_announced_at = COALESCE(winners_announced_at, now()), updated_at = now()
  WHERE id = p_challenge_id;

  IF p_force_admin THEN
    INSERT INTO public.caption_audit_logs (actor_id, challenge_id, action, reason)
    VALUES (v_uid, p_challenge_id, 'winners_announced', 'Winners finalized by administrator');
  END IF;

  RETURN jsonb_build_object('completed', true, 'ranked_entries', v_rank);
END;
$$;

-- J. Admin point adjustment with immutable audit record
CREATE OR REPLACE FUNCTION public.caption_adjust_points(
  p_target_user_id uuid,
  p_delta_points integer,
  p_reason text,
  p_challenge_id uuid DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_clean_reason text := trim(COALESCE(p_reason, ''));
  v_comm_id uuid := NULL;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF p_delta_points = 0 OR abs(p_delta_points) > 500 THEN
    RAISE EXCEPTION 'invalid_points_delta';
  END IF;
  IF char_length(v_clean_reason) < 3 THEN
    RAISE EXCEPTION 'reason_required';
  END IF;

  IF p_challenge_id IS NOT NULL THEN
    IF NOT public.caption_can_manage_challenge(v_uid, p_challenge_id) THEN
      RAISE EXCEPTION 'forbidden';
    END IF;
    SELECT community_id INTO v_comm_id FROM public.caption_challenges WHERE id = p_challenge_id;
  ELSE
    IF NOT public.caption_is_global_admin(v_uid) THEN
      RAISE EXCEPTION 'forbidden';
    END IF;
  END IF;

  INSERT INTO public.caption_point_ledger (
    user_id, challenge_id, community_id, source_type, source_key, points, note, created_by
  )
  VALUES (
    p_target_user_id, p_challenge_id, v_comm_id, 'admin_adjustment',
    gen_random_uuid()::text, p_delta_points, v_clean_reason, v_uid
  );

  INSERT INTO public.caption_audit_logs (
    actor_id, target_user_id, challenge_id, action, delta_points, reason
  )
  VALUES (
    v_uid, p_target_user_id, p_challenge_id, 'points_adjusted', p_delta_points, v_clean_reason
  );

  PERFORM public.caption_sync_game_score(p_target_user_id);
END;
$$;

-- K. Founder-only admin role management
CREATE OR REPLACE FUNCTION public.caption_manage_admin(
  p_target_user_id uuid,
  p_role text,
  p_community_id uuid DEFAULT NULL,
  p_can_manage_all boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  IF v_uid IS NULL OR NOT public.caption_is_founder(v_uid) THEN
    RAISE EXCEPTION 'founder_only';
  END IF;

  IF p_role = 'revoke' THEN
    DELETE FROM public.caption_admins WHERE user_id = p_target_user_id AND role <> 'founder';
    INSERT INTO public.caption_audit_logs (actor_id, target_user_id, action, reason)
    VALUES (v_uid, p_target_user_id, 'admin_revoked', 'Permissions revoked by founder');
    RETURN;
  END IF;

  IF p_role NOT IN ('global_admin', 'community_admin') THEN
    RAISE EXCEPTION 'invalid_role';
  END IF;

  INSERT INTO public.caption_admins (user_id, role, community_id, can_manage_all, granted_by)
  VALUES (
    p_target_user_id,
    p_role,
    CASE WHEN p_role = 'community_admin' THEN p_community_id ELSE NULL END,
    CASE WHEN p_role = 'global_admin' THEN true ELSE COALESCE(p_can_manage_all, false) END,
    v_uid
  )
  ON CONFLICT (user_id) DO UPDATE SET
    role = CASE WHEN public.caption_admins.role = 'founder' THEN 'founder' ELSE EXCLUDED.role END,
    community_id = EXCLUDED.community_id,
    can_manage_all = EXCLUDED.can_manage_all,
    granted_by = v_uid;

  INSERT INTO public.caption_audit_logs (actor_id, target_user_id, action, reason)
  VALUES (v_uid, p_target_user_id, 'admin_granted_' || p_role, 'Permissions updated by founder');
END;
$$;

-- L. Fetch visible challenges with computed phase, user's own status, and safe counts
CREATE OR REPLACE FUNCTION public.caption_get_challenges()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rows jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT COALESCE(jsonb_agg(item ORDER BY item->>'starts_at' DESC), '[]'::jsonb)
  INTO v_rows
  FROM (
    SELECT jsonb_build_object(
      'id', ch.id,
      'game_id', ch.game_id,
      'image_url', ch.image_url,
      'title', ch.title,
      'description', ch.description,
      'mode', ch.mode,
      'status', ch.status,
      'community_id', ch.community_id,
      'community_name', c.name,
      'created_by', ch.created_by,
      'starts_at', ch.starts_at,
      'submission_deadline', ch.submission_deadline,
      'voting_deadline', ch.voting_deadline,
      'winners_announced_at', ch.winners_announced_at,
      'created_at', ch.created_at,
      'can_manage', public.caption_can_manage_challenge(v_uid, ch.id),
      'submissions_count', (
        SELECT count(*) FROM public.caption_submissions s
        WHERE s.challenge_id = ch.id AND s.is_disqualified = false
      ),
      'votes_count', (
        SELECT count(*) FROM public.caption_votes v
        WHERE v.challenge_id = ch.id
      ),
      'my_submission_id', (
        SELECT s.id FROM public.caption_submissions s
        WHERE s.challenge_id = ch.id AND s.user_id = v_uid LIMIT 1
      ),
      'my_vote_submission_id', (
        SELECT v.submission_id FROM public.caption_votes v
        WHERE v.challenge_id = ch.id AND v.voter_id = v_uid LIMIT 1
      ),
      'winner', (
        SELECT jsonb_build_object(
          'user_id', r.user_id,
          'display_name', p.display_name,
          'username', p.username,
          'avatar_url', p.avatar_url,
          'caption_text', s.caption_text,
          'votes_count', r.votes_count
        )
        FROM public.caption_results r
        JOIN public.profiles p ON p.id = r.user_id
        JOIN public.caption_submissions s ON s.id = r.submission_id
        WHERE r.challenge_id = ch.id AND r.rank = 1
        LIMIT 1
      )
    ) AS item
    FROM public.caption_challenges ch
    LEFT JOIN public.classes c ON c.id = ch.community_id
    WHERE public.caption_can_view_challenge(v_uid, ch.id)
  ) sub;

  RETURN v_rows;
END;
$$;

-- M. Fetch single challenge detail (submissions masked before submission_deadline except own/admin)
CREATE OR REPLACE FUNCTION public.caption_get_challenge_detail(p_challenge_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_ch public.caption_challenges%ROWTYPE;
  v_can_manage boolean;
  v_can_view_all boolean;
  v_submissions jsonb;
  v_results jsonb;
  v_reports jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT * INTO v_ch FROM public.caption_challenges WHERE id = p_challenge_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'challenge_not_found';
  END IF;
  IF NOT public.caption_can_view_challenge(v_uid, p_challenge_id) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  -- Auto-finalize if voting has ended and still published
  IF v_ch.status = 'published' AND now() >= v_ch.voting_deadline THEN
    PERFORM public.caption_finalize_challenge(p_challenge_id, false);
    SELECT * INTO v_ch FROM public.caption_challenges WHERE id = p_challenge_id;
  END IF;

  v_can_manage := public.caption_can_manage_challenge(v_uid, p_challenge_id);
  v_can_view_all := v_can_manage OR now() >= v_ch.submission_deadline OR v_ch.status IN ('closed', 'completed');

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', s.id,
      'challenge_id', s.challenge_id,
      'user_id', s.user_id,
      'display_name', p.display_name,
      'username', p.username,
      'avatar_url', p.avatar_url,
      'caption_text', s.caption_text,
      'votes_count', s.votes_count,
      'is_disqualified', s.is_disqualified,
      'disqualified_reason', s.disqualified_reason,
      'created_at', s.created_at,
      'updated_at', s.updated_at,
      'is_mine', (s.user_id = v_uid),
      'voted_by_me', EXISTS (
        SELECT 1 FROM public.caption_votes v
        WHERE v.challenge_id = p_challenge_id AND v.submission_id = s.id AND v.voter_id = v_uid
      )
    )
    ORDER BY
      CASE WHEN v_ch.status = 'completed' OR now() >= v_ch.voting_deadline THEN s.votes_count ELSE 0 END DESC,
      s.created_at ASC
  ), '[]'::jsonb)
  INTO v_submissions
  FROM public.caption_submissions s
  JOIN public.profiles p ON p.id = s.user_id
  WHERE s.challenge_id = p_challenge_id
    AND (
      s.user_id = v_uid
      OR (v_can_manage)
      OR (v_can_view_all AND s.is_disqualified = false)
    );

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'rank', r.rank,
      'submission_id', r.submission_id,
      'user_id', r.user_id,
      'display_name', p.display_name,
      'username', p.username,
      'avatar_url', p.avatar_url,
      'caption_text', s.caption_text,
      'votes_count', r.votes_count,
      'bonus_points', r.bonus_points
    )
    ORDER BY r.rank ASC
  ), '[]'::jsonb)
  INTO v_results
  FROM public.caption_results r
  JOIN public.profiles p ON p.id = r.user_id
  JOIN public.caption_submissions s ON s.id = r.submission_id
  WHERE r.challenge_id = p_challenge_id;

  IF v_can_manage THEN
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'id', rep.id,
        'submission_id', rep.submission_id,
        'caption_text', s.caption_text,
        'author_username', pa.username,
        'reporter_username', pr.username,
        'reason', rep.reason,
        'status', rep.status,
        'created_at', rep.created_at
      )
      ORDER BY rep.created_at DESC
    ), '[]'::jsonb)
    INTO v_reports
    FROM public.caption_reports rep
    JOIN public.caption_submissions s ON s.id = rep.submission_id
    JOIN public.profiles pa ON pa.id = s.user_id
    JOIN public.profiles pr ON pr.id = rep.reporter_id
    WHERE rep.challenge_id = p_challenge_id;
  ELSE
    v_reports := '[]'::jsonb;
  END IF;

  RETURN jsonb_build_object(
    'challenge', jsonb_build_object(
      'id', v_ch.id,
      'image_url', v_ch.image_url,
      'title', v_ch.title,
      'description', v_ch.description,
      'mode', v_ch.mode,
      'status', v_ch.status,
      'community_id', v_ch.community_id,
      'starts_at', v_ch.starts_at,
      'submission_deadline', v_ch.submission_deadline,
      'voting_deadline', v_ch.voting_deadline,
      'winners_announced_at', v_ch.winners_announced_at,
      'can_manage', v_can_manage,
      'can_view_all_captions', v_can_view_all
    ),
    'submissions', v_submissions,
    'results', v_results,
    'reports', v_reports
  );
END;
$$;

-- N. Leaderboards & Achievements Bundle
CREATE OR REPLACE FUNCTION public.caption_get_leaderboards()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_weekly jsonb;
  v_all_time jsonb;
  v_communities jsonb;
  v_champions_weekly jsonb;
  v_champions_all jsonb;
  v_badges jsonb;
  v_my_points integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  SELECT COALESCE(sum(points), 0)::integer INTO v_my_points
  FROM public.caption_point_ledger WHERE user_id = v_uid;

  SELECT COALESCE(jsonb_agg(row_data ORDER BY (row_data->>'points')::int DESC), '[]'::jsonb)
  INTO v_weekly
  FROM (
    SELECT jsonb_build_object(
      'user_id', l.user_id,
      'display_name', p.display_name,
      'username', p.username,
      'avatar_url', p.avatar_url,
      'points', GREATEST(0, sum(l.points))
    ) AS row_data
    FROM public.caption_point_ledger l
    JOIN public.profiles p ON p.id = l.user_id
    WHERE l.created_at >= now() - interval '7 days'
    GROUP BY l.user_id, p.display_name, p.username, p.avatar_url
    HAVING sum(l.points) > 0
    ORDER BY sum(l.points) DESC
    LIMIT 25
  ) t;

  SELECT COALESCE(jsonb_agg(row_data ORDER BY (row_data->>'points')::int DESC), '[]'::jsonb)
  INTO v_all_time
  FROM (
    SELECT jsonb_build_object(
      'user_id', l.user_id,
      'display_name', p.display_name,
      'username', p.username,
      'avatar_url', p.avatar_url,
      'points', GREATEST(0, sum(l.points))
    ) AS row_data
    FROM public.caption_point_ledger l
    JOIN public.profiles p ON p.id = l.user_id
    GROUP BY l.user_id, p.display_name, p.username, p.avatar_url
    HAVING sum(l.points) > 0
    ORDER BY sum(l.points) DESC
    LIMIT 25
  ) t;

  SELECT COALESCE(jsonb_agg(row_data ORDER BY (row_data->>'points')::int DESC), '[]'::jsonb)
  INTO v_communities
  FROM (
    SELECT jsonb_build_object(
      'community_id', c.id,
      'community_name', c.name,
      'cover_url', c.cover_url,
      'points', GREATEST(0, sum(l.points)),
      'players_count', count(DISTINCT l.user_id)
    ) AS row_data
    FROM public.caption_point_ledger l
    JOIN public.classes c ON c.id = l.community_id
    GROUP BY c.id, c.name, c.cover_url
    HAVING sum(l.points) > 0
    ORDER BY sum(l.points) DESC
    LIMIT 20
  ) t;

  SELECT COALESCE(jsonb_agg(row_data ORDER BY (row_data->>'wins')::int DESC, (row_data->>'votes')::int DESC), '[]'::jsonb)
  INTO v_champions_weekly
  FROM (
    SELECT jsonb_build_object(
      'user_id', r.user_id,
      'display_name', p.display_name,
      'username', p.username,
      'avatar_url', p.avatar_url,
      'wins', count(*) FILTER (WHERE r.rank = 1),
      'podiums', count(*) FILTER (WHERE r.rank IN (1, 2, 3)),
      'votes', sum(r.votes_count)
    ) AS row_data
    FROM public.caption_results r
    JOIN public.profiles p ON p.id = r.user_id
    WHERE r.announced_at >= now() - interval '7 days' AND r.rank <= 3
    GROUP BY r.user_id, p.display_name, p.username, p.avatar_url
    ORDER BY count(*) FILTER (WHERE r.rank = 1) DESC, sum(r.votes_count) DESC
    LIMIT 15
  ) t;

  SELECT COALESCE(jsonb_agg(row_data ORDER BY (row_data->>'wins')::int DESC, (row_data->>'votes')::int DESC), '[]'::jsonb)
  INTO v_champions_all
  FROM (
    SELECT jsonb_build_object(
      'user_id', r.user_id,
      'display_name', p.display_name,
      'username', p.username,
      'avatar_url', p.avatar_url,
      'wins', count(*) FILTER (WHERE r.rank = 1),
      'podiums', count(*) FILTER (WHERE r.rank IN (1, 2, 3)),
      'votes', sum(r.votes_count)
    ) AS row_data
    FROM public.caption_results r
    JOIN public.profiles p ON p.id = r.user_id
    WHERE r.rank <= 3
    GROUP BY r.user_id, p.display_name, p.username, p.avatar_url
    ORDER BY count(*) FILTER (WHERE r.rank = 1) DESC, sum(r.votes_count) DESC
    LIMIT 15
  ) t;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'code', a.code,
      'title', a.title,
      'description', a.description,
      'icon', a.icon,
      'unlocked', (ua.user_id IS NOT NULL),
      'unlocked_at', ua.unlocked_at
    )
    ORDER BY a.sort_order ASC
  ), '[]'::jsonb)
  INTO v_badges
  FROM public.caption_achievements a
  LEFT JOIN public.caption_user_achievements ua
    ON ua.achievement_code = a.code AND ua.user_id = v_uid;

  RETURN jsonb_build_object(
    'my_points', v_my_points,
    'weekly_leaderboard', v_weekly,
    'all_time_leaderboard', v_all_time,
    'community_leaderboard', v_communities,
    'weekly_champions', v_champions_weekly,
    'all_time_champions', v_champions_all,
    'badges', v_badges
  );
END;
$$;

-- O. Admin Dashboard Bundle (reports, audit logs, picture library, and admin roster for founder)
CREATE OR REPLACE FUNCTION public.caption_get_admin_dashboard()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_founder boolean;
  v_is_global boolean;
  v_reports jsonb;
  v_logs jsonb;
  v_admins jsonb;
  v_pictures jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;

  v_is_founder := public.caption_is_founder(v_uid);
  v_is_global := public.caption_is_global_admin(v_uid);

  IF NOT v_is_global AND NOT EXISTS (
    SELECT 1 FROM public.classes c WHERE public.caption_can_manage_community(v_uid, c.id)
  ) THEN
    RAISE EXCEPTION 'forbidden';
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', rep.id,
      'challenge_id', rep.challenge_id,
      'challenge_title', ch.title,
      'submission_id', rep.submission_id,
      'caption_text', s.caption_text,
      'author_username', pa.username,
      'reporter_username', pr.username,
      'reason', rep.reason,
      'status', rep.status,
      'created_at', rep.created_at
    )
    ORDER BY (rep.status = 'pending') DESC, rep.created_at DESC
  ), '[]'::jsonb)
  INTO v_reports
  FROM public.caption_reports rep
  JOIN public.caption_challenges ch ON ch.id = rep.challenge_id
  JOIN public.caption_submissions s ON s.id = rep.submission_id
  JOIN public.profiles pa ON pa.id = s.user_id
  JOIN public.profiles pr ON pr.id = rep.reporter_id
  WHERE public.caption_can_manage_challenge(v_uid, rep.challenge_id);

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', l.id,
      'actor_username', pa.username,
      'target_username', pt.username,
      'challenge_title', ch.title,
      'action', l.action,
      'delta_points', l.delta_points,
      'reason', l.reason,
      'created_at', l.created_at
    )
    ORDER BY l.created_at DESC
  ), '[]'::jsonb)
  INTO v_logs
  FROM (
    SELECT * FROM public.caption_audit_logs al
    WHERE v_is_global OR (al.challenge_id IS NOT NULL AND public.caption_can_manage_challenge(v_uid, al.challenge_id))
    ORDER BY al.created_at DESC
    LIMIT 60
  ) l
  JOIN public.profiles pa ON pa.id = l.actor_id
  LEFT JOIN public.profiles pt ON pt.id = l.target_user_id
  LEFT JOIN public.caption_challenges ch ON ch.id = l.challenge_id;

  IF v_is_founder THEN
    SELECT COALESCE(jsonb_agg(
      jsonb_build_object(
        'user_id', ca.user_id,
        'username', p.username,
        'display_name', p.display_name,
        'avatar_url', p.avatar_url,
        'role', ca.role,
        'community_id', ca.community_id,
        'community_name', c.name,
        'can_manage_all', ca.can_manage_all,
        'created_at', ca.created_at
      )
      ORDER BY (ca.role = 'founder') DESC, ca.created_at ASC
    ), '[]'::jsonb)
    INTO v_admins
    FROM public.caption_admins ca
    JOIN public.profiles p ON p.id = ca.user_id
    LEFT JOIN public.classes c ON c.id = ca.community_id;
  ELSE
    v_admins := '[]'::jsonb;
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', pic.id,
      'image_url', pic.image_url,
      'title', pic.title,
      'created_at', pic.created_at
    )
    ORDER BY pic.created_at DESC
  ), '[]'::jsonb)
  INTO v_pictures
  FROM (
    SELECT DISTINCT ON (image_url) id, image_url, title, created_at
    FROM public.caption_pictures
    WHERE v_is_global OR uploaded_by = v_uid OR (community_id IS NOT NULL AND public.caption_can_manage_community(v_uid, community_id))
    ORDER BY image_url, created_at DESC
    LIMIT 24
  ) pic;

  RETURN jsonb_build_object(
    'reports', v_reports,
    'audit_logs', v_logs,
    'admins', v_admins,
    'pictures', v_pictures
  );
END;
$$;

