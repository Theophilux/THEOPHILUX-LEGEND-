import { ArrowLeft, ImagePlus, Plus, Search, Users, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BottomNav } from '../components/BottomNav';
import { GradientButton } from '../components/GradientButton';
import { MobileShell } from '../components/MobileShell';
import { TextInput } from '../components/TextInput';
import { useAuth } from '../hooks/useAuth';
import { useToast } from '../hooks/useToast';
import { compressClassCover, isImageFile, readFileAsObjectOrDataUrl } from '../lib/imageUtils';
import { MediaUploadError, uploadMedia } from '../lib/mediaUpload';
import { getSeedClasses } from '../lib/seedUsers200';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { ClassItem } from '../lib/types';

export function Classes() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const { showToast } = useToast();

  const [classes, setClasses] = useState<ClassItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchText, setSearchText] = useState('');
  const [busyClassId, setBusyClassId] = useState<string | null>(null);

  // Create class modal state
  const [createOpen, setCreateOpen] = useState(() => searchParams.get('create') === '1');
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [coverBlob, setCoverBlob] = useState<Blob | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const coverInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (searchParams.get('create') === '1') {
      setCreateOpen(true);
      const next = new URLSearchParams(searchParams);
      next.delete('create');
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  const loadClasses = useCallback(async () => {
    if (!user || !isSupabaseConfigured) {
      setClasses(getSeedClasses());
      setLoading(false);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const [{ data: classRows, error: classErr }, { data: myMemberRows }] = await Promise.all([
        supabase
          .from('classes')
          .select('id, name, description, cover_url, created_by, conversation_id, class_members(count)')
          .order('created_at', { ascending: false }),
        supabase.from('class_members').select('class_id').eq('user_id', user.id),
      ]);

      if (classErr) throw classErr;

      const myClassSet = new Set((myMemberRows ?? []).map((m) => String(m.class_id)));

      const mapped: ClassItem[] = (classRows ?? []).map((row) => {
        const rawCount = (row as Record<string, unknown>).class_members as
          | Array<{ count?: number }>
          | undefined;
        const memberCount = Array.isArray(rawCount) && rawCount[0] ? Number(rawCount[0].count ?? 0) : 0;
        const id = String(row.id);
        return {
          id,
          name: String(row.name),
          description: row.description ? String(row.description) : null,
          cover_url: row.cover_url ? String(row.cover_url) : null,
          created_by: String(row.created_by),
          conversation_id: row.conversation_id ? String(row.conversation_id) : null,
          member_count: memberCount,
          is_member: myClassSet.has(id),
        };
      });

      setClasses(mapped.length > 0 ? mapped : getSeedClasses());
    } catch {
      setClasses(getSeedClasses());
      setError(null);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadClasses();
  }, [loadClasses]);

  const myClasses = useMemo(() => classes.filter((c) => c.is_member), [classes]);

  const filteredClasses = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    if (!q) return classes;
    return classes.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        (c.description && c.description.toLowerCase().includes(q))
    );
  }, [classes, searchText]);

  const handleToggleMembership = async (cls: ClassItem) => {
    if (!user || !isSupabaseConfigured || busyClassId) return;

    const joining = !cls.is_member;
    setBusyClassId(cls.id);

    // Optimistic update
    setClasses((prev) =>
      prev.map((c) =>
        c.id === cls.id
          ? {
              ...c,
              is_member: joining,
              member_count: Math.max(0, c.member_count + (joining ? 1 : -1)),
            }
          : c
      )
    );

    try {
      const { error: rpcErr } = await supabase.rpc(joining ? 'join_class' : 'leave_class', {
        cid: cls.id,
      });
      if (rpcErr) throw rpcErr;
      showToast(joining ? `Joined ${cls.name} 🎓` : `Left ${cls.name}`, 'info');
    } catch {
      // Revert on failure
      setClasses((prev) =>
        prev.map((c) =>
          c.id === cls.id
            ? { ...c, is_member: cls.is_member, member_count: cls.member_count }
            : c
        )
      );
      showToast('Could not update class membership right now.', 'error');
    } finally {
      setBusyClassId(null);
    }
  };

  const handlePickCover = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isImageFile(file)) {
      showToast('Choose a JPG, PNG, or WebP image.', 'error');
      return;
    }

    try {
      const { src, revoke } = await readFileAsObjectOrDataUrl(file);
      try {
        const { blob, previewUrl } = await compressClassCover(src);
        if (coverPreview) URL.revokeObjectURL(coverPreview);
        setCoverBlob(blob);
        setCoverPreview(previewUrl);
      } finally {
        revoke();
      }
    } catch (err) {
      console.error('UPLOAD_ERROR', err);
      showToast('Could not process that cover photo.', 'error');
    }
  };

  const handleCreateClass = async (e: FormEvent) => {
    e.preventDefault();
    if (!user || !isSupabaseConfigured || creating) return;
    const cleanName = newName.trim();
    if (!cleanName) {
      showToast('Class name is required.', 'warning');
      return;
    }

    setCreating(true);
    try {
      let coverUrl: string | null = null;
      if (coverBlob) {
        coverUrl = await uploadMedia(coverBlob, 'class_cover', undefined, {
          fileName: 'class-cover.jpg',
        });
      }

      const { data, error: rpcErr } = await supabase.rpc('create_class', {
        class_name: cleanName,
        class_desc: newDesc.trim() || null,
        cover: coverUrl,
      });

      if (rpcErr) throw rpcErr;

      const createdId = String(data);
      setCreateOpen(false);
      setNewName('');
      setNewDesc('');
      if (coverPreview) URL.revokeObjectURL(coverPreview);
      setCoverBlob(null);
      setCoverPreview(null);

      showToast('Class created! 🎓', 'success');
      navigate(`/classes/${createdId}`);
    } catch (err) {
      showToast(
        err instanceof MediaUploadError
          ? err.message
          : 'Could not create class right now. Try again!',
        'error'
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <main className="flex flex-1 flex-col px-4 pt-3 pb-8 space-y-5">
      {/* Search + Create bar */}
      <div className="flex items-center gap-2">
        <div className="relative flex flex-1 items-center rounded-full border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 focus-within:border-[#EC4899]">
          <Search size={16} className="shrink-0 text-[#76768C]" />
          <input
            type="search"
            placeholder="Search classes..."
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            className="w-full min-h-[42px] bg-transparent px-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:outline-none"
          />
        </div>

        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-brand-gradient px-4 text-xs font-semibold text-white shadow-brand-glow cursor-pointer active:scale-95"
        >
          <Plus size={16} strokeWidth={2.5} />
          <span>Create</span>
        </button>
      </div>

      {/* My Classes Row */}
      {!loading && myClasses.length > 0 && !searchText.trim() && (
        <section className="space-y-2.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
            My classes
          </h2>
          <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar">
            {myClasses.map((cls) => (
              <button
                key={cls.id}
                type="button"
                onClick={() => navigate(`/classes/${cls.id}`)}
                className="w-40 shrink-0 overflow-hidden rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] text-left transition-transform active:scale-95 cursor-pointer"
              >
                <div className="h-20 w-full overflow-hidden bg-brand-gradient flex items-center justify-center">
                  {cls.cover_url ? (
                    <img
                      src={cls.cover_url}
                      alt={cls.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <span className="text-2xl" aria-hidden="true">
                      🎓
                    </span>
                  )}
                </div>
                <div className="p-2.5 space-y-0.5">
                  <p className="truncate text-xs font-bold">{cls.name}</p>
                  <p className="text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
                    {cls.member_count} {cls.member_count === 1 ? 'member' : 'members'}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Discover Classes List */}
      <section className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-[#76768C] dark:text-[#9898B0]">
          {searchText.trim() ? 'Matching classes' : 'Discover classes'}
        </h2>

        {loading ? (
          <div className="space-y-3">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-44 animate-pulse rounded-2xl bg-black/6 dark:bg-white/8"
              />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-center space-y-3">
            <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
            <GradientButton variant="secondary" fullWidth={false} onClick={loadClasses}>
              Try again
            </GradientButton>
          </div>
        ) : filteredClasses.length === 0 ? (
          <div className="rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-8 text-center space-y-3">
            <p className="font-display text-base font-bold">
              {searchText.trim() ? 'No matching classes found' : 'No classes created yet 🎓'}
            </p>
            <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
              Start a study group, campus club, or vibe circle for your county!
            </p>
            {!searchText.trim() && (
              <div className="flex justify-center pt-1">
                <GradientButton fullWidth={false} onClick={() => setCreateOpen(true)}>
                  Create class
                </GradientButton>
              </div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredClasses.map((cls) => (
              <article
                key={cls.id}
                className="overflow-hidden rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]"
              >
                <button
                  type="button"
                  onClick={() => navigate(`/classes/${cls.id}`)}
                  className="block w-full text-left cursor-pointer"
                >
                  <div className="relative h-28 w-full overflow-hidden bg-brand-gradient flex items-center justify-center">
                    {cls.cover_url ? (
                      <img
                        src={cls.cover_url}
                        alt={cls.name}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="text-4xl" aria-hidden="true">
                        🎓
                      </span>
                    )}
                  </div>
                </button>

                <div className="p-4 flex items-start justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => navigate(`/classes/${cls.id}`)}
                    className="min-w-0 flex-1 text-left space-y-1 cursor-pointer"
                  >
                    <h3 className="truncate font-display text-base font-bold">{cls.name}</h3>
                    {cls.description && (
                      <p className="line-clamp-2 text-xs leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
                        {cls.description}
                      </p>
                    )}
                    <p className="flex items-center gap-1 pt-0.5 text-xs text-[#76768C] dark:text-[#9898B0] tabular-nums">
                      <Users size={13} />
                      <span>
                        {cls.member_count} {cls.member_count === 1 ? 'member' : 'members'}
                      </span>
                    </p>
                  </button>

                  <button
                    type="button"
                    disabled={busyClassId === cls.id}
                    onClick={() => handleToggleMembership(cls)}
                    className={`min-h-[40px] shrink-0 rounded-full px-4 text-xs font-semibold transition-all cursor-pointer active:scale-95 ${
                      cls.is_member
                        ? 'border border-black/12 dark:border-white/15 text-[#111118] dark:text-[#F5F5FA]'
                        : 'bg-brand-gradient text-white shadow-brand-glow'
                    }`}
                  >
                    {cls.is_member ? 'Joined' : 'Join'}
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Create Class Modal */}
      {createOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Create class"
          onClick={() => !creating && setCreateOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <form
            onSubmit={handleCreateClass}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] rounded-3xl border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold">Create a class 🎓</h2>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                aria-label="Close"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <input
              ref={coverInputRef}
              type="file"
              accept="image/*"
              onChange={handlePickCover}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => coverInputRef.current?.click()}
              className="relative flex h-28 w-full items-center justify-center overflow-hidden rounded-2xl border border-dashed border-black/15 dark:border-white/20 bg-black/[0.03] dark:bg-[#0B0B12] cursor-pointer"
            >
              {coverPreview ? (
                <img src={coverPreview} alt="Cover preview" className="h-full w-full object-cover" />
              ) : (
                <div className="flex flex-col items-center gap-1.5 text-xs text-[#76768C] dark:text-[#9898B0]">
                  <ImagePlus size={20} className="text-[#EC4899]" />
                  <span>Add optional cover photo</span>
                </div>
              )}
            </button>

            <TextInput
              label="Class name"
              required
              maxLength={40}
              placeholder="e.g. UoN Tech & Vibes"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
            />

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <label htmlFor="class-desc" className="text-sm font-medium">
                  Description
                </label>
                <span className="text-[#76768C] tabular-nums">{newDesc.length} / 200</span>
              </div>
              <textarea
                id="class-desc"
                rows={3}
                maxLength={200}
                placeholder="What is this class about?"
                value={newDesc}
                onChange={(e) => setNewDesc(e.target.value)}
                className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#0B0B12] px-4 py-3 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none resize-none"
              />
            </div>

            <div className="flex gap-2.5 pt-1">
              <GradientButton
                variant="secondary"
                disabled={creating}
                onClick={() => setCreateOpen(false)}
              >
                Cancel
              </GradientButton>
              <GradientButton type="submit" loading={creating} disabled={!newName.trim()}>
                Create class
              </GradientButton>
            </div>
          </form>
        </div>
      )}
    </main>
  );
}

export function ClassesPage() {
  const navigate = useNavigate();

  return (
    <MobileShell withBottomNavPadding>
      <div className="flex flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/95 dark:bg-[#0B0B12]/95 px-4 backdrop-blur-md">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/home'))}
            aria-label="Go back"
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="font-display text-base font-bold">Classes</h1>
          <div className="w-11" aria-hidden="true" />
        </header>
        <Classes />
      </div>
      <BottomNav />
    </MobileShell>
  );
}
