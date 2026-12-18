import { MessageCircle, RefreshCw, Search } from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { GradientButton } from '../../components/GradientButton';
import { LikesYouBanner } from '../../components/LikesYouBanner';
import { MatchModal } from '../../components/MatchModal';
import { useAuth } from '../../hooks/useAuth';
import { useDatingMatches } from '../../hooks/useDating';
import { formatTimeAgo } from '../../lib/timeUtils';
import type { DatingCandidate } from '../../lib/types';

interface MatchesProps {
  onGoDiscover: () => void;
}

export function Matches({ onGoDiscover }: MatchesProps) {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { matches, loading, error, refresh } = useDatingMatches(true);
  const [searchText, setSearchText] = useState('');
  const [matchState, setMatchState] = useState<{
    candidate: DatingCandidate;
    convo: string | null;
  } | null>(null);

  const newMatches = useMemo(() => {
    const cutoff = Date.now() - 24 * 60 * 60 * 1000;
    return matches.filter((m) => new Date(m.matched_at).getTime() >= cutoff);
  }, [matches]);

  const filteredMatches = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return matches;
    return matches.filter(
      (m) =>
        m.display_name.toLowerCase().includes(q) ||
        m.username.toLowerCase().includes(q) ||
        (m.headline || '').toLowerCase().includes(q)
    );
  }, [matches, searchText]);

  return (
    <div className="flex flex-1 flex-col px-4 pt-3 pb-6 space-y-4">
      <LikesYouBanner
        onMatched={(candidate, convo) => {
          void refresh();
          setMatchState({ candidate, convo });
        }}
        onListUpdated={() => void refresh()}
      />

      {/* Search box */}
      <div className="flex items-center rounded-full border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 focus-within:border-[#EC4899]">
        <Search size={15} className="shrink-0 text-[#76768C]" />
        <input
          type="search"
          placeholder="Search matches..."
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
          className="w-full min-h-[42px] bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
        />
      </div>

      {loading ? (
        <div className="space-y-3 animate-pulse">
          <div className="flex gap-3 overflow-hidden">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-16 w-16 shrink-0 rounded-full bg-black/8 dark:bg-white/10" />
            ))}
          </div>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-20 rounded-2xl bg-black/8 dark:bg-white/10" />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-6 text-center space-y-3">
          <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
          <GradientButton variant="secondary" fullWidth={false} onClick={refresh}>
            <span className="inline-flex items-center gap-1.5">
              <RefreshCw size={15} />
              <span>Retry</span>
            </span>
          </GradientButton>
        </div>
      ) : matches.length === 0 ? (
        <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-4">
          <p className="font-display text-lg font-bold">No matches yet. Keep swiping 💜</p>
          <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
            Like or Super Like people in Discover to start matching.
          </p>
          <div className="flex justify-center pt-1">
            <GradientButton fullWidth={false} onClick={onGoDiscover}>
              Go to Discover
            </GradientButton>
          </div>
        </div>
      ) : (
        <>
          {/* New Matches in the last 24 hours */}
          {newMatches.length > 0 && !searchText.trim() && (
            <section className="space-y-2.5">
              <h2 className="text-xs font-bold uppercase tracking-wider text-[#EC4899]">
                New matches (24h)
              </h2>
              <div className="no-scrollbar -mx-4 flex items-center gap-3.5 overflow-x-auto px-4 py-1">
                {newMatches.map((m) => (
                  <button
                    key={`new-${m.match_id}`}
                    type="button"
                    onClick={() => navigate(`/chats/${m.convo}`)}
                    className="flex w-16 shrink-0 flex-col items-center gap-1.5 cursor-pointer"
                  >
                    <Avatar
                      src={m.photo || m.avatar_url}
                      name={m.display_name}
                      size="lg"
                      ring
                    />
                    <span className="w-full truncate text-center text-[11px] font-semibold">
                      {m.display_name}
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* All Matches List */}
          <section className="space-y-2">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
              All matches
            </h2>

            {filteredMatches.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#76768C]">
                No matches match &ldquo;{searchText}&rdquo;.
              </p>
            ) : (
              filteredMatches.map((match) => (
                <button
                  key={match.match_id}
                  type="button"
                  onClick={() => navigate(`/chats/${match.convo}`)}
                  className="flex min-h-[76px] w-full items-center gap-3 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3 text-left transition-colors hover:border-[#EC4899]/50 cursor-pointer"
                >
                  <Avatar
                    src={match.photo || match.avatar_url}
                    name={match.display_name}
                    size="md"
                  />

                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="flex items-baseline gap-1.5">
                      <p className="truncate font-display text-sm font-bold">
                        {match.display_name}
                      </p>
                      {match.age_years && (
                        <span className="text-xs font-semibold text-[#76768C] tabular-nums shrink-0">
                          {match.age_years}
                        </span>
                      )}
                    </div>
                    {match.headline && (
                      <p className="truncate text-xs text-[#525266] dark:text-[#B4B4C7]">
                        {match.headline}
                      </p>
                    )}
                    <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
                      Matched {formatTimeAgo(match.matched_at)}
                    </p>
                  </div>

                  <MessageCircle size={18} className="shrink-0 text-[#EC4899]" />
                </button>
              ))
            )}
          </section>
        </>
      )}
      <AnimatePresence>
        {matchState && (
          <MatchModal
            myAvatarUrl={profile?.avatar_url}
            myName={profile?.display_name || 'You'}
            matchedCandidate={matchState.candidate}
            onSendMessage={() => {
              const convoId = matchState.convo;
              setMatchState(null);
              if (convoId) navigate(`/chats/${convoId}`);
            }}
            onKeepSwiping={() => setMatchState(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
