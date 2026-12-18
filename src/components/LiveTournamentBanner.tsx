import { ChevronRight, Swords, Trophy } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface ActiveCupSummary {
  id: string;
  title: string;
  code: string;
  status: 'lobby' | 'countdown' | 'active';
  current_round: number;
  max_players: number;
  countdown_ends_at: string | null;
  playerCount: number;
}

export function LiveTournamentBanner() {
  const navigate = useNavigate();
  const [cup, setCup] = useState<ActiveCupSummary | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const loadLiveCup = useCallback(async () => {
    if (!isSupabaseConfigured) return;
    try {
      const { data, error } = await supabase
        .from('super_tournaments')
        .select('id, title, code, status, current_round, max_players, countdown_ends_at')
        .in('status', ['countdown', 'active', 'lobby'])
        .order('created_at', { ascending: false })
        .limit(3);

      if (error || !data || data.length === 0) {
        setCup(null);
        return;
      }

      // Prioritize countdown -> lobby -> active
      const sorted = [...(data as Array<Record<string, unknown>>)].sort((a, b) => {
        const order = (s: string) => (s === 'countdown' ? 0 : s === 'lobby' ? 1 : 2);
        return order(String(a.status)) - order(String(b.status));
      });
      const top = sorted[0];
      const tid = String(top.id);

      const { count } = await supabase
        .from('super_tournament_players')
        .select('id', { count: 'exact', head: true })
        .eq('tournament_id', tid)
        .neq('status', 'left');

      setCup({
        id: tid,
        title: String(top.title ?? 'Super Tournament'),
        code: String(top.code ?? ''),
        status: String(top.status) as ActiveCupSummary['status'],
        current_round: Number(top.current_round ?? 0),
        max_players: Number(top.max_players ?? 16),
        countdown_ends_at: top.countdown_ends_at ? String(top.countdown_ends_at) : null,
        playerCount: Number(count ?? 0),
      });
    } catch {
      // ignore non-critical home banner fetch errors
    }
  }, []);

  useEffect(() => {
    void loadLiveCup();
    if (!isSupabaseConfigured) return;

    const ch = supabase
      .channel('home-live-super-cup')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'super_tournaments' },
        () => void loadLiveCup()
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(ch);
    };
  }, [loadLiveCup]);

  useEffect(() => {
    if (!cup || cup.status !== 'countdown' || !cup.countdown_ends_at) return;
    const iv = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(iv);
  }, [cup]);

  if (!cup) return null;

  const countdownSec =
    cup.status === 'countdown' && cup.countdown_ends_at
      ? Math.max(0, Math.ceil((new Date(cup.countdown_ends_at).getTime() - nowMs) / 1000))
      : null;

  const statusMeta =
    cup.status === 'countdown' && countdownSec !== null
      ? `Starts in ${countdownSec}s`
      : cup.status === 'active'
        ? `Round ${Math.max(1, cup.current_round)}/6 Live`
        : 'Open Lobby';

  return (
    <div className="px-4 py-2.5 border-b border-black/6 dark:border-white/8 bg-[#F6F6FA] dark:bg-[#0B0B12]">
      <button
        type="button"
        onClick={() => navigate(`/games/super-tournament?id=${cup.id}`)}
        className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#EC4899]/25 bg-white dark:bg-[#15151F] px-3.5 py-2.5 text-left transition-colors hover:border-[#EC4899]/55 cursor-pointer"
      >
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-gradient text-white shadow-sm">
            {cup.status === 'active' ? <Swords size={18} /> : <Trophy size={18} />}
          </div>
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold text-[#111118] dark:text-white">
              {cup.title}
            </p>
            <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
              {statusMeta} · {cup.playerCount}/{cup.max_players} players · +40 💎 Prize
            </p>
          </div>
        </div>

        <span className="inline-flex min-h-[36px] shrink-0 items-center gap-1 rounded-xl bg-[#EC4899]/12 px-3 text-xs font-bold text-[#EC4899] whitespace-nowrap">
          <span>{cup.status === 'lobby' ? 'Join Cup' : 'Watch Live'}</span>
          <ChevronRight size={14} />
        </span>
      </button>
    </div>
  );
}
