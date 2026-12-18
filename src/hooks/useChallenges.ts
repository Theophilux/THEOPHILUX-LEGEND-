import { useCallback, useEffect, useMemo, useState } from 'react';
import { getCached, setCached } from '../lib/cache';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ChallengeStatus } from '../lib/types';
import { useAuth } from './useAuth';

interface ChallengesCachePayload {
  challenges: ChallengeStatus[];
  dailyChallenge: ChallengeStatus | null;
}
const CHALLENGES_CACHE_MAX_AGE = 5 * 60 * 1000;

const KENYAN_FALLBACK_CHALLENGES: ChallengeStatus[] = [
  {
    id: 'kc-1',
    title: 'Chai na Mandazi Morning Vibe ☕️',
    description:
      'Enjoy hot Kenyan chai with fresh golden mandazi and share your morning setup with the squad.',
    category: 'Kenya Vibes',
    difficulty: 1,
    xp: 40,
    adult_only: false,
    completed: false,
    completions_count: 124,
  },
  {
    id: 'kc-2',
    title: 'Matatu Stage Navigation 🚐',
    description:
      'Snap a photo or share a moment at your local matatu stage and rep your favorite Sacco.',
    category: 'Hustle',
    difficulty: 2,
    xp: 50,
    adult_only: false,
    completed: false,
    completions_count: 98,
  },
  {
    id: 'kc-3',
    title: 'Sheng Master Flex 🇰🇪',
    description:
      'Drop your best Sheng phrase of the day in your post caption and test your squad comprehension.',
    category: 'Brain',
    difficulty: 1,
    xp: 45,
    adult_only: false,
    completed: false,
    completions_count: 156,
  },
  {
    id: 'kc-4',
    title: 'County Golden Hour Sunset 🌇',
    description:
      'Capture a stunning photo of the evening sunset in your county and share it on your feed.',
    category: 'Creative',
    difficulty: 2,
    xp: 60,
    adult_only: false,
    completed: false,
    completions_count: 210,
  },
  {
    id: 'kc-5',
    title: 'Nyama Choma Weekend Vibe 🥩',
    description: 'Share your weekend choma setup with ugali and fresh kachumbari.',
    category: 'Fun',
    difficulty: 3,
    xp: 75,
    adult_only: false,
    completed: false,
    completions_count: 340,
  },
  {
    id: 'kc-6',
    title: 'Upcountry Shago Memories 🌳',
    description: 'Share a nostalgic photo or memory from visiting your shago / upcountry home.',
    category: 'Friendship',
    difficulty: 1,
    xp: 55,
    adult_only: false,
    completed: false,
    completions_count: 88,
  },
  {
    id: 'kc-7',
    title: 'Tech & Startup Hustle 💻',
    description:
      'Build, code, or design something ambitious on your laptop today. No cap, greatness takes work.',
    category: 'Hustle',
    difficulty: 3,
    xp: 70,
    adult_only: false,
    completed: false,
    completions_count: 112,
  },
  {
    id: 'kc-8',
    title: 'Fitness & Gym Jog 🏃🏾‍♂️',
    description: 'Hit a morning run or gym session across your neighborhood to stay active and healthy.',
    category: 'Fitness',
    difficulty: 2,
    xp: 50,
    adult_only: false,
    completed: false,
    completions_count: 145,
  },
];

function normalizeChallenge(row: Record<string, unknown>): ChallengeStatus {
  return {
    id: String(row.id ?? ''),
    title: String(row.title ?? 'Challenge'),
    description: String(row.description ?? ''),
    category: String(row.category ?? 'Fun'),
    difficulty: Math.min(3, Math.max(1, Number(row.difficulty ?? 1) || 1)),
    xp: Math.max(0, Number(row.xp ?? 0) || 0),
    adult_only: Boolean(row.adult_only),
    completed: Boolean(row.completed),
    completions_count: Math.max(0, Number(row.completions_count ?? 0) || 0),
  };
}

export function useChallenges() {
  const { user } = useAuth();
  const cachedInit = user
    ? getCached<ChallengesCachePayload>(`challenges_v2_${user.id}`, CHALLENGES_CACHE_MAX_AGE)
    : null;

  const [challenges, setChallenges] = useState<ChallengeStatus[]>(
    () => cachedInit?.challenges ?? KENYAN_FALLBACK_CHALLENGES
  );
  const [dailyChallenge, setDailyChallenge] = useState<ChallengeStatus | null>(
    () => cachedInit?.dailyChallenge ?? KENYAN_FALLBACK_CHALLENGES[0]
  );
  const [loading, setLoading] = useState(!cachedInit);
  const [error, setError] = useState<string | null>(null);

  const loadChallenges = useCallback(async () => {
    if (!user) {
      setChallenges(KENYAN_FALLBACK_CHALLENGES);
      setDailyChallenge(KENYAN_FALLBACK_CHALLENGES[0]);
      setLoading(false);
      return;
    }

    const cached = getCached<ChallengesCachePayload>(
      `challenges_v2_${user.id}`,
      CHALLENGES_CACHE_MAX_AGE
    );
    if (cached) {
      setChallenges(cached.challenges);
      setDailyChallenge(cached.dailyChallenge);
      setLoading(false);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      if (!isSupabaseConfigured) {
        setChallenges(KENYAN_FALLBACK_CHALLENGES);
        setDailyChallenge(KENYAN_FALLBACK_CHALLENGES[0]);
        setLoading(false);
        return;
      }

      const [statusRes, dailyRes] = await Promise.all([
        supabase
          .from('challenges_status')
          .select(
            'id, title, description, category, difficulty, xp, adult_only, completed, completions_count'
          ),
        supabase.rpc('daily_challenge'),
      ]);

      const dbList = ((statusRes.data ?? []) as Array<Record<string, unknown>>).map(
        normalizeChallenge
      );
      const combined = dbList.length > 0 ? dbList : KENYAN_FALLBACK_CHALLENGES;
      setChallenges(combined);

      let dailyRow: Record<string, unknown> | null = null;
      if (!dailyRes.error && dailyRes.data) {
        dailyRow = Array.isArray(dailyRes.data)
          ? ((dailyRes.data[0] as Record<string, unknown> | undefined) ?? null)
          : (dailyRes.data as Record<string, unknown>);
      }

      let nextDaily: ChallengeStatus | null = null;
      if (dailyRow) {
        const normalizedDaily = normalizeChallenge(dailyRow);
        const matched = combined.find((c) => c.id === normalizedDaily.id);
        nextDaily = matched ?? normalizedDaily;
      } else {
        nextDaily = combined[0] ?? null;
      }
      setDailyChallenge(nextDaily);

      setCached<ChallengesCachePayload>(`challenges_v2_${user.id}`, {
        challenges: combined,
        dailyChallenge: nextDaily,
      });
    } catch {
      if (!cached) {
        setChallenges(KENYAN_FALLBACK_CHALLENGES);
        setDailyChallenge(KENYAN_FALLBACK_CHALLENGES[0]);
        setError('Could not load challenges right now.');
      }
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadChallenges();
  }, [loadChallenges]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onRefresh = () => {
      void loadChallenges();
    };
    window.addEventListener('tc:assignments-refresh', onRefresh);
    return () => {
      window.removeEventListener('tc:assignments-refresh', onRefresh);
    };
  }, [loadChallenges]);

  const hasDatingCategory = useMemo(
    () => challenges.some((c) => c.category.trim().toLowerCase() === 'dating'),
    [challenges]
  );

  return {
    challenges,
    dailyChallenge,
    hasDatingCategory,
    loading,
    error,
    refresh: loadChallenges,
  };
}
