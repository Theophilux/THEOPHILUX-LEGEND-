import {
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  Heart,
  KeyRound,
  RefreshCw,
  Search,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Avatar } from '../../components/Avatar';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { useToast } from '../../hooks/useToast';
import {
  SEED_200_POSTS,
  SEED_200_USERS,
  SEED_8_CLASSES,
  SEED_ACTIVE_STORIES,
} from '../../lib/seedUsers200';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';

type SeedFilter = 'all' | 'M' | 'F' | 'dating';

const SQL_ASSET_PATH = '/assets/aistudio/seed_200_kenyan_users_complete.sql';

export function AdminSeedUsers() {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<SeedFilter>('all');
  const [visibleLimit, setVisibleLimit] = useState(30);

  const [checkingDb, setCheckingDb] = useState(true);
  const [dbCounts, setDbCounts] = useState<{
    profiles: number;
    dating: number;
    posts: number;
    classes: number;
  } | null>(null);

  const [sqlBusy, setSqlBusy] = useState<'copy' | 'download' | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const checkLiveSeedCounts = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setDbCounts(null);
      setCheckingDb(false);
      return;
    }

    setCheckingDb(true);
    try {
      const [profRes, datingRes, postsRes, classRes] = await Promise.all([
        supabase
          .from('profiles')
          .select('id', { count: 'exact', head: true })
          .gte('id', 'a0000000-0000-4000-8000-000000000001')
          .lte('id', 'a0000000-0000-4000-8000-000000000200'),
        supabase
          .from('dating_profiles')
          .select('user_id', { count: 'exact', head: true })
          .gte('user_id', 'a0000000-0000-4000-8000-000000000001')
          .lte('user_id', 'a0000000-0000-4000-8000-000000000200'),
        supabase
          .from('posts')
          .select('id', { count: 'exact', head: true })
          .gte('id', 'b0000000-0000-4000-8000-000000000001')
          .lte('id', 'b0000000-0000-4000-8000-000000009999'),
        supabase
          .from('classes')
          .select('id', { count: 'exact', head: true })
          .gte('id', 'c0000000-0000-4000-8000-000000000001')
          .lte('id', 'c0000000-0000-4000-8000-000000000008'),
      ]);

      setDbCounts({
        profiles: Number(profRes.count ?? 0),
        dating: Number(datingRes.count ?? 0),
        posts: Number(postsRes.count ?? 0),
        classes: Number(classRes.count ?? 0),
      });
    } catch {
      setDbCounts(null);
    } finally {
      setCheckingDb(false);
    }
  }, []);

  useEffect(() => {
    void checkLiveSeedCounts();
  }, [checkLiveSeedCounts]);

  const handleCopySql = async () => {
    if (sqlBusy) return;
    setSqlBusy('copy');
    try {
      const res = await fetch(SQL_ASSET_PATH);
      if (!res.ok) throw new Error('SQL file missing');
      const sqlText = await res.text();
      await navigator.clipboard.writeText(sqlText);
      showToast('Complete 200-user SQL copied! Paste into Supabase SQL Editor & Run.', 'success');
    } catch {
      showToast('Could not copy SQL script directly — use Download .sql instead.', 'error');
    } finally {
      setSqlBusy(null);
    }
  };

  const handleDownloadSql = async () => {
    if (sqlBusy) return;
    setSqlBusy('download');
    try {
      const res = await fetch(SQL_ASSET_PATH);
      if (!res.ok) throw new Error('SQL file missing');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'seed_200_kenyan_users_complete.sql';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Downloaded seed_200_kenyan_users_complete.sql', 'success');
    } catch {
      showToast('Could not download SQL file right now.', 'error');
    } finally {
      setSqlBusy(null);
    }
  };

  const copyText = async (key: string, value: string, label: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedId(key);
      showToast(`Copied ${label}`, 'info');
      window.setTimeout(() => setCopiedId((prev) => (prev === key ? null : prev)), 1500);
    } catch {
      showToast('Copy failed.', 'error');
    }
  };

  const filteredUsers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SEED_200_USERS.filter((u) => {
      if (filter === 'M' && u.gender_code !== 'M') return false;
      if (filter === 'F' && u.gender_code !== 'F') return false;
      if (filter === 'dating' && !u.dating) return false;
      if (!q) return true;
      return (
        u.display_name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.county.toLowerCase().includes(q) ||
        u.relation_label.toLowerCase().includes(q)
      );
    });
  }, [filter, query]);

  const displayedUsers = filteredUsers.slice(0, visibleLimit);

  return (
    <div className="space-y-4">
      {/* Live Injection Status & SQL Exporter */}
      <section className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-4 space-y-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-0.5">
            <h2 className="flex items-center gap-1.5 font-display text-base font-extrabold">
              <Database size={16} className="text-[#EC4899]" />
              <span>200 Kenyan Seed Accounts</span>
            </h2>
            <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
              100M / 100F · {SEED_8_CLASSES.length} Classes · {SEED_200_POSTS.length} Posts ·{' '}
              {SEED_ACTIVE_STORIES.length} Stories · Full Auth Logins
            </p>
          </div>
          <button
            type="button"
            disabled={checkingDb}
            onClick={() => void checkLiveSeedCounts()}
            aria-label="Refresh Supabase seed status"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-black/10 dark:border-white/12 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <RefreshCw size={14} className={checkingDb ? 'animate-spin' : ''} />
          </button>
        </div>

        {/* Live Supabase Progress */}
        <div className="grid grid-cols-4 gap-2 text-center">
          <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] p-2">
            <p className="font-display text-sm font-extrabold tabular-nums">
              {dbCounts ? `${dbCounts.profiles}/200` : '—'}
            </p>
            <p className="text-[10.5px] text-[#76768C] dark:text-[#9898B0]">Profiles</p>
          </div>
          <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] p-2">
            <p className="font-display text-sm font-extrabold tabular-nums">
              {dbCounts ? `${dbCounts.dating}/150` : '—'}
            </p>
            <p className="text-[10.5px] text-[#76768C] dark:text-[#9898B0]">Dating</p>
          </div>
          <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] p-2">
            <p className="font-display text-sm font-extrabold tabular-nums">
              {dbCounts ? `${dbCounts.posts}/500` : '—'}
            </p>
            <p className="text-[10.5px] text-[#76768C] dark:text-[#9898B0]">Posts</p>
          </div>
          <div className="rounded-xl bg-black/[0.03] dark:bg-white/[0.04] p-2">
            <p className="font-display text-sm font-extrabold tabular-nums">
              {dbCounts ? `${dbCounts.classes}/8` : '—'}
            </p>
            <p className="text-[10.5px] text-[#76768C] dark:text-[#9898B0]">Classes</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            disabled={sqlBusy !== null}
            onClick={handleCopySql}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-brand-gradient px-3 text-xs font-bold text-white shadow-brand-glow cursor-pointer active:scale-[0.98]"
          >
            <Copy size={14} />
            <span>{sqlBusy === 'copy' ? 'Copying…' : 'Copy Complete SQL'}</span>
          </button>

          <button
            type="button"
            disabled={sqlBusy !== null}
            onClick={handleDownloadSql}
            className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-black/12 dark:border-white/15 px-3 text-xs font-bold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer active:scale-[0.98]"
          >
            <Download size={14} />
            <span>{sqlBusy === 'download' ? 'Preparing…' : 'Download .sql'}</span>
          </button>
        </div>

        <p className="text-[11px] leading-relaxed text-[#76768C] dark:text-[#9898B0]">
          Idempotent &amp; non-destructive (zero DROP TABLE). Paste into{' '}
          <strong className="text-[#111118] dark:text-white">Supabase Dashboard &rarr; SQL Editor</strong>{' '}
          and click <strong className="text-[#111118] dark:text-white">Run</strong> to inject all 200
          real auth logins, profiles, contacts, 8 classes, follows, dating cards, posts, likes,
          comments &amp; stories.
        </p>
      </section>

      {/* Search & Filter */}
      <div className="space-y-2.5">
        <div className="flex items-center rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 focus-within:border-[#EC4899]">
          <Search size={16} className="shrink-0 text-[#76768C]" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setVisibleLimit(30);
            }}
            placeholder="Search name, @username, email, county, relation…"
            aria-label="Search 200 seed users"
            className="w-full min-h-[42px] bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {(
            [
              { id: 'all', label: 'All (200)' },
              { id: 'M', label: 'Men (100)' },
              { id: 'F', label: 'Women (100)' },
              { id: 'dating', label: 'Dating (150)' },
            ] as const
          ).map((f) => {
            const active = filter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => {
                  setFilter(f.id);
                  setVisibleLimit(30);
                }}
                className={`min-h-[36px] rounded-xl text-[11px] font-bold transition-colors cursor-pointer ${
                  active
                    ? 'bg-brand-gradient text-white shadow-sm'
                    : 'border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] text-[#525266] dark:text-[#B4B4C7]'
                }`}
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Directory List */}
      <div className="space-y-2.5">
        {displayedUsers.map((u) => {
          const emailKey = `em-${u.id}`;
          const pwKey = `pw-${u.id}`;
          const age = Math.max(18, 2026 - Number(u.date_of_birth.slice(0, 4)));

          return (
            <article
              key={u.id}
              className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3.5 space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2.5">
                <button
                  type="button"
                  onClick={() => navigate(`/profile/${u.id}`)}
                  className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                >
                  <Avatar src={u.avatar_url} name={u.display_name} size="md" />
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <p className="flex items-center gap-1 truncate text-sm font-bold">
                      <span className="truncate">
                        #{u.num} {u.display_name}
                      </span>
                      {u.is_verified && <VerifiedBadge size={13} />}
                    </p>
                    <p className="truncate text-xs text-[#76768C] dark:text-[#9898B0]">
                      @{u.username} · {u.gender_code === 'M' ? 'Man' : 'Woman'}, {age} · {u.county}
                    </p>
                    <p className="truncate text-[11px] font-semibold text-[#EC4899]">
                      {u.relation_label} · {u.xp} XP · {u.classes_joined.length} classes
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => navigate(`/profile/${u.id}`)}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1 rounded-xl border border-black/10 dark:border-white/12 px-2.5 text-[11px] font-bold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  <span>Profile</span>
                  <ExternalLink size={11} />
                </button>
              </div>

              {/* Quick Credentials Row for Instant Test Login */}
              <div className="flex flex-wrap items-center gap-1.5 rounded-xl bg-black/[0.03] dark:bg-white/[0.04] px-2.5 py-2 text-[11px]">
                <KeyRound size={12} className="shrink-0 text-[#F59E0B]" />
                <button
                  type="button"
                  onClick={() => void copyText(emailKey, u.email, 'email')}
                  className="inline-flex items-center gap-1 font-mono text-[#111118] dark:text-[#E8E8F2] hover:text-[#EC4899] cursor-pointer"
                >
                  <span className="truncate max-w-[175px]">{u.email}</span>
                  {copiedId === emailKey ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                </button>
                <span className="text-[#76768C]">·</span>
                <button
                  type="button"
                  onClick={() => void copyText(pwKey, u.password, 'password')}
                  className="inline-flex items-center gap-1 font-mono font-bold text-[#7C3AED] dark:text-[#A78BFA] hover:text-[#EC4899] cursor-pointer"
                >
                  <span>{u.password}</span>
                  {copiedId === pwKey ? <Check size={11} className="text-emerald-500" /> : <Copy size={11} />}
                </button>
                {u.dating && (
                  <span className="ml-auto inline-flex items-center gap-0.5 text-[10px] font-bold text-pink-500">
                    <Heart size={10} className="fill-pink-500" />
                    <span>18+</span>
                  </span>
                )}
              </div>
            </article>
          );
        })}

        {displayedUsers.length === 0 && (
          <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center text-sm text-[#76768C] dark:text-[#9898B0]">
            No seeded accounts match your filter.
          </div>
        )}

        {filteredUsers.length > visibleLimit && (
          <button
            type="button"
            onClick={() => setVisibleLimit((prev) => prev + 50)}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] text-xs font-bold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <Users size={14} />
            <span>
              Show more ({filteredUsers.length - visibleLimit} remaining)
            </span>
          </button>
        )}
      </div>
    </div>
  );
}
