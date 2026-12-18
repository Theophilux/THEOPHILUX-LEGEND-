import { ChevronRight, Gamepad2, Trophy } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GradientButton } from '../components/GradientButton';
import { useAuth } from '../hooks/useAuth';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { GameItem } from '../lib/types';

export function resolveGamePath(game: Pick<GameItem, 'id' | 'name'>): string {
  const key = `${game.id} ${game.name}`.toLowerCase();
  if (/super\s*tournament/i.test(key)) return '/games/super-tournament';
  if (/face\s*&\s*logo|guess arena/i.test(key)) return '/games/guess-arena';
  if (key.includes('caption')) return '/games/caption-this';
  if (key.includes('never') || key.includes('ever')) return '/games/never-have-i-ever';
  if (key.includes('trivia') || key.includes('master')) return '/games/trivia-master';
  if (key.includes('footballer') || key.includes('soccer')) return '/games/guess-footballer';
  if (key.includes('truth')) return '/games/truth-or-dare';
  if (key.includes('rather') || key.includes('wyr')) return '/games/would-you-rather';
  if (key.includes('emoji')) return '/games/emoji-guess';
  if (key.includes('sheng')) return '/games/sheng-quiz';
  if (key.includes('tap')) return '/games/tap-battle';
  return `/games/truth-or-dare`;
}

export function Games() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [games, setGames] = useState<GameItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadGames = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [gamesRes, scoresRes] = await Promise.all([
        supabase.from('games').select('id, name, description, icon'),
        supabase.from('game_scores').select('game_id, score').eq('user_id', user.id),
      ]);

      if (gamesRes.error) throw gamesRes.error;

      const bestByGame = new Map<string, number>();
      for (const row of (scoresRes.data ?? []) as Array<{ game_id: string; score: number }>) {
        const gid = String(row.game_id);
        const s = Number(row.score ?? 0);
        const prev = bestByGame.get(gid) ?? -1;
        if (s > prev) bestByGame.set(gid, s);
      }

      const mapped: GameItem[] = ((gamesRes.data ?? []) as Array<Record<string, unknown>>).map(
        (g) => {
          const id = String(g.id ?? '');
          return {
            id,
            name: String(g.name ?? 'Game'),
            description: String(g.description ?? ''),
            icon: g.icon ? String(g.icon) : null,
            best_score: bestByGame.has(id) ? bestByGame.get(id)! : null,
          };
        }
      );

      const hasCaptionThis = mapped.some((g) => g.name.toLowerCase().includes('caption'));
      if (!hasCaptionThis) {
        mapped.unshift({
          id: 'caption-this',
          name: 'Caption This!',
          description:
            'Write the funniest caption for the picture, beat the deadline, and win community votes.',
          icon: '💬',
          best_score: null,
        });
      }

      const hasGuessArena = mapped.some((g) => /face\s*&\s*logo|guess arena/i.test(g.name));
      if (!hasGuessArena) {
        mapped.unshift({
          id: 'guess-arena',
          name: 'Face & Logo Guess 🎯',
          description:
            '22 photo categories: Footballers, Stadiums, Celebrities, Flags, Landmarks, Nature, Gaming & No-Name Logos.',
          icon: '🎯',
          best_score: null,
        });
      }

      const hasSuperTournament = mapped.some((g) => /super\s*tournament/i.test(g.name));
      if (!hasSuperTournament) {
        mapped.unshift({
          id: 'super-tournament',
          name: 'Super Tournament 🏆',
          description:
            'Host or join live 6-category knockout cups with countdowns & unlockable Super Profiles, Chat Themes & Story Frames.',
          icon: '🏆',
          best_score: null,
        });
      }

      if (!mapped.some((g) => g.name.toLowerCase().includes('never'))) {
        mapped.push({
          id: 'never-have-i-ever',
          name: 'Never Have I Ever 🔥',
          description: 'Confess funny secrets, answer spicy dilemmas, and challenge your squad.',
          icon: '🔥',
          best_score: null,
        });
      }

      if (!mapped.some((g) => g.name.toLowerCase().includes('trivia'))) {
        mapped.push({
          id: 'trivia-master',
          name: 'Trivia Master 🧠',
          description: 'Test your knowledge on Kenya, geography, and pop culture.',
          icon: '🧠',
          best_score: null,
        });
      }

      setGames(mapped);
    } catch {
      setError('Could not load games right now.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadGames();
  }, [loadGames]);

  return (
    <div className="flex flex-1 flex-col px-4 pt-3 pb-6 space-y-4">
      <div className="space-y-0.5">
        <h2 className="font-display text-lg font-bold">Squad Games 🎮</h2>
        <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
          Play quick rounds, flex your Sheng, or challenge friends in chat.
        </p>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-3 animate-pulse">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl bg-black/8 dark:bg-white/10" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
          <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
          <GradientButton variant="secondary" fullWidth={false} onClick={loadGames}>
            Try again
          </GradientButton>
        </div>
      ) : games.length === 0 ? (
        <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient text-white">
            <Gamepad2 size={24} />
          </div>
          <p className="font-display text-base font-bold">No games available right now</p>
          <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
            Check back soon for fresh Kenyan mini-games!
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {games.map((game) => {
            const path = resolveGamePath(game);
            return (
              <button
                key={game.id}
                type="button"
                onClick={() => navigate(`${path}?gameId=${encodeURIComponent(game.id)}`)}
                className="flex min-h-[88px] w-full items-center gap-3.5 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 text-left transition-all hover:border-[#EC4899]/50 active:scale-[0.99] cursor-pointer"
              >
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-brand-gradient text-2xl text-white shadow-brand-glow">
                  {game.icon || '🎮'}
                </div>

                <div className="min-w-0 flex-1 space-y-1">
                  <h3 className="font-display text-base font-bold truncate">{game.name}</h3>
                  {game.description && (
                    <p className="text-xs text-[#525266] dark:text-[#B4B4C7] line-clamp-2">
                      {game.description}
                    </p>
                  )}
                  {game.best_score !== null && game.best_score !== undefined && (
                    <p className="inline-flex items-center gap-1 text-xs font-bold text-[#F59E0B] tabular-nums">
                      <Trophy size={12} />
                      <span>Best: {game.best_score}</span>
                    </p>
                  )}
                </div>

                <ChevronRight size={19} className="shrink-0 text-[#76768C]" />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
