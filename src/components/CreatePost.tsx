import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Check,
  Film,
  GripVertical,
  ImagePlus,
  Loader2,
  MapPin,
  Music,
  Pause,
  Play,
  Plus,
  Search,
  Sparkles,
  Tag,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { useIsAdmin } from '../hooks/useIsAdmin';
import { useMediaStatus } from '../hooks/useMediaStatus';
import { useMusicStatus } from '../hooks/useMusicStatus';
import { useToast } from '../hooks/useToast';
import { pauseCurrentMusic, startAudioSegment, stopAllMusic, subscribeAudioPlayback } from '../lib/audioPreview';
import {
  captureVideoThumbnail,
  createFallbackVideoPoster,
  cropAndCompressPostImage,
  isImageFile,
  isVideoFile,
  readFileAsObjectOrDataUrl,
} from '../lib/imageUtils';
import {
  extractUploadErrorDetails,
  MediaUploadError,
  uploadMedia,
  validateVideoBeforeUpload,
} from '../lib/mediaUpload';
import { resolveSongs, upsertPostMusic, type MusicSelectionDraft } from '../lib/music';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { PersonSummary } from '../lib/types';
import { Avatar } from './Avatar';
import { BottomNav } from './BottomNav';
import { GradientButton } from './GradientButton';
import { MentionInput } from './MentionInput';
import { MobileShell } from './MobileShell';
import { MusicPicker } from './music/MusicPicker';
import { VerifiedBadge } from './VerifiedBadge';

const MAX_CAPTION = 300;
const MAX_CAROUSEL_ITEMS = 10;

interface DraftMediaItem {
  id: string;
  kind: 'image' | 'video';
  file?: File;
  uploadBlob: Blob;
  previewUrl: string;
  thumbnailBlob?: Blob;
  thumbnailPreviewUrl?: string;
  durationSec?: number;
  sizeLabel: string;
  uploadStatus?: 'idle' | 'uploading' | 'done' | 'error';
  uploadProgress?: number;
  uploadedUrl?: string;
  uploadedThumbUrl?: string;
}

export function CreatePost() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, profile } = useAuth();
  const { isAdmin } = useIsAdmin();
  const { showToast } = useToast();
  const { enabled: musicEnabled } = useMusicStatus();
  const { limits: mediaLimits } = useMediaStatus();

  const initialMode = searchParams.get('type') === 'reel' ? 'reel' : 'post';
  const [postMode, setPostMode] = useState<'post' | 'reel'>(initialMode);

  // Inputs
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const mediaInputRef = useRef<HTMLInputElement>(null);
  const reelInputRef = useRef<HTMLInputElement>(null);
  const reelRecordInputRef = useRef<HTMLInputElement>(null);

  // Carousel media items (up to 10 photos/videos)
  const [mediaItems, setMediaItems] = useState<DraftMediaItem[]>([]);
  const [activePreviewIdx, setActivePreviewIdx] = useState(0);
  const [dragIndex, setDragIndex] = useState<number | null>(null);

  // Reel single video
  const [reelItem, setReelItem] = useState<DraftMediaItem | null>(null);
  const [audioTitle, setAudioTitle] = useState('Original Audio · Kenya Vibes');

  // Soundstripe attached music
  const [musicSelection, setMusicSelection] = useState<MusicSelectionDraft | null>(null);
  const [showMusicPicker, setShowMusicPicker] = useState(false);
  const [songAudioPlaying, setSongAudioPlaying] = useState(false);

  // Extra IG fields
  const [caption, setCaption] = useState('');
  const [location, setLocation] = useState('');
  const [taggedPeople, setTaggedPeople] = useState<PersonSummary[]>([]);
  const [tagModalOpen, setTagModalOpen] = useState(false);
  const [tagQuery, setTagQuery] = useState('');
  const [tagResults, setTagResults] = useState<PersonSummary[]>([]);
  const [searchingTags, setSearchingTags] = useState(false);

  const [commentsOff, setCommentsOff] = useState(false);
  const [hideLikes, setHideLikes] = useState(false);

  const [joinedClasses, setJoinedClasses] = useState<Array<{ id: string; name: string }>>([]);
  const [selectedClassId, setSelectedClassId] = useState<string>(
    () => searchParams.get('classId') ?? ''
  );

  const [step, setStep] = useState<'pick' | 'details'>('pick');
  const [processing, setProcessing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [errorDetails, setErrorDetails] = useState<{
    message: string;
    statusCode?: string | number;
  } | null>(null);
  const [showErrorDetails, setShowErrorDetails] = useState(false);
  const [failedIndices, setFailedIndices] = useState<number[]>([]);
  const draftPostIdRef = useRef<string | null>(null);

  const preselectSongId = searchParams.get('songId');

  useEffect(() => {
    const unsub = subscribeAudioPlayback((st) => {
      setSongAudioPlaying(st.activeKey === 'create-post-preview' && st.playing);
    });
    return () => {
      unsub();
      stopAllMusic();
    };
  }, []);

  useEffect(() => {
    if (!musicEnabled || !preselectSongId) return;
    let cancelled = false;
    resolveSongs([preselectSongId], false)
      .then(({ tracksById }) => {
        if (cancelled) return;
        const track = tracksById[preselectSongId];
        if (!track) return;
        const cap = Math.min(30, Math.max(1, Math.floor(track.durationSec || 30)));
        setMusicSelection({
          track,
          start_sec: 0,
          clip_sec: cap,
          music_volume: 1,
          original_volume: 0.5,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [musicEnabled, preselectSongId]);

  useEffect(() => {
    if (!user || !isSupabaseConfigured) return;
    let active = true;

    supabase
      .from('class_members')
      .select('class_id, classes(id, name)')
      .eq('user_id', user.id)
      .then(({ data }) => {
        if (!active || !data) return;
        const mapped: Array<{ id: string; name: string }> = [];
        for (const row of data as Array<Record<string, unknown>>) {
          const rawCls = row.classes as
            | { id?: string; name?: string }
            | Array<{ id?: string; name?: string }>
            | null
            | undefined;
          const cls = Array.isArray(rawCls) ? rawCls[0] : rawCls;
          const id = cls?.id ? String(cls.id) : row.class_id ? String(row.class_id) : '';
          const name = cls?.name ? String(cls.name) : '';
          if (id && name) mapped.push({ id, name });
        }
        mapped.sort((a, b) => a.name.localeCompare(b.name));
        setJoinedClasses(mapped);
      });

    return () => {
      active = false;
    };
  }, [user]);

  // Search profiles for tagging
  useEffect(() => {
    if (!tagModalOpen || !isSupabaseConfigured) return;
    let cancelled = false;
    setSearchingTags(true);

    const timer = window.setTimeout(async () => {
      try {
        let query = supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, county, is_verified')
          .limit(20);

        const q = tagQuery.trim().replace(/[%_]/g, '');
        if (q) {
          query = query.or(`username.ilike.%${q}%,display_name.ilike.%${q}%`);
        }

        const { data } = await query;
        if (cancelled) return;
        const list = ((data ?? []) as PersonSummary[]).filter((p) => p.id !== user?.id);
        list.sort((a, b) => Number(Boolean(b.is_verified)) - Number(Boolean(a.is_verified)));
        setTagResults(list);
      } catch {
        if (!cancelled) setTagResults([]);
      } finally {
        if (!cancelled) setSearchingTags(false);
      }
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [tagModalOpen, tagQuery, user?.id]);

  const processSingleImageFile = async (file: File): Promise<DraftMediaItem> => {
    const { src, revoke } = await readFileAsObjectOrDataUrl(file);
    try {
      const { blob, previewUrl } = await cropAndCompressPostImage(src);
      return {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        kind: 'image',
        file,
        uploadBlob: blob,
        previewUrl,
        sizeLabel: `${Math.max(1, Math.round(blob.size / 1024))} KB`,
        uploadStatus: 'idle',
        uploadProgress: 0,
      };
    } finally {
      revoke();
    }
  };

  const processSingleVideoFile = async (file: File): Promise<DraftMediaItem> => {
    await validateVideoBeforeUpload(file);

    let thumbBlob: Blob | undefined;
    let thumbPreview: string | undefined;
    let duration = 0;

    try {
      const thumb = await captureVideoThumbnail(file);
      thumbBlob = thumb.blob;
      thumbPreview = thumb.previewUrl;
      duration = thumb.duration;
    } catch {
      try {
        const fallback = await createFallbackVideoPoster();
        thumbBlob = fallback.blob;
        thumbPreview = fallback.previewUrl;
      } catch {
        // Proceed without poster if canvas failed
      }
    }

    if (duration > 0) {
      try {
        await validateVideoBeforeUpload(file, { durationSec: duration });
      } catch (err) {
        if (thumbPreview) URL.revokeObjectURL(thumbPreview);
        throw err;
      }
    }

    const videoUrl = URL.createObjectURL(file);
    return {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      kind: 'video',
      file,
      uploadBlob: file,
      previewUrl: videoUrl,
      thumbnailBlob: thumbBlob,
      thumbnailPreviewUrl: thumbPreview,
      durationSec: duration > 0 ? Math.round(duration) : 30,
      sizeLabel: `${(file.size / (1024 * 1024)).toFixed(1)} MB`,
      uploadStatus: 'idle',
      uploadProgress: 0,
    };
  };

  const handleCarouselFilesChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (files.length === 0) return;

    const remainingSlots = MAX_CAROUSEL_ITEMS - mediaItems.length;
    if (remainingSlots <= 0) {
      setError('You can select up to 10 photos or videos per post.');
      return;
    }

    const toProcess = files.slice(0, remainingSlots);
    if (files.length > remainingSlots) {
      showToast(`Only the first ${remainingSlots} item(s) were added (max 10).`, 'warning');
    }

    setProcessing(true);
    setError(null);
    setErrorDetails(null);
    setShowErrorDetails(false);
    try {
      const processed: DraftMediaItem[] = [];
      for (const file of toProcess) {
        if (isImageFile(file)) {
          processed.push(await processSingleImageFile(file));
        } else if (isVideoFile(file)) {
          processed.push(await processSingleVideoFile(file));
        } else {
          showToast(`Skipped unsupported file "${file.name}".`, 'warning');
        }
      }

      if (processed.length > 0) {
        setMediaItems((prev) => [...prev, ...processed]);
        setStep('details');
      }
    } catch (err) {
      console.error('UPLOAD_ERROR', err);
      setError(err instanceof Error ? err.message : 'Could not prepare one of your files.');
      setErrorDetails(extractUploadErrorDetails(err));
    } finally {
      setProcessing(false);
    }
  };

  const handleReelFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!isVideoFile(file)) {
      setError('Please pick a valid MP4, WebM, or MOV video for your Reel.');
      return;
    }

    setProcessing(true);
    setError(null);
    setErrorDetails(null);
    setShowErrorDetails(false);
    try {
      const item = await processSingleVideoFile(file);
      if (reelItem) {
        URL.revokeObjectURL(reelItem.previewUrl);
        if (reelItem.thumbnailPreviewUrl) URL.revokeObjectURL(reelItem.thumbnailPreviewUrl);
      }
      setReelItem(item);
      draftPostIdRef.current = null;
      setStep('details');
    } catch (err) {
      console.error('UPLOAD_ERROR', err);
      setError(err instanceof Error ? err.message : 'Could not load that video.');
      setErrorDetails(extractUploadErrorDetails(err));
    } finally {
      setProcessing(false);
    }
  };

  const removeMediaAt = (idx: number) => {
    draftPostIdRef.current = null;
    setMediaItems((prev) => {
      const target = prev[idx];
      if (target) {
        URL.revokeObjectURL(target.previewUrl);
        if (target.thumbnailPreviewUrl) URL.revokeObjectURL(target.thumbnailPreviewUrl);
      }
      const next = prev.filter((_, i) => i !== idx);
      if (next.length === 0) setStep('pick');
      else if (activePreviewIdx >= next.length) setActivePreviewIdx(next.length - 1);
      return next;
    });
  };

  const moveMediaItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= mediaItems.length || fromIdx === toIdx) return;
    setMediaItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(fromIdx, 1);
      copy.splice(toIdx, 0, moved);
      return copy;
    });
    setActivePreviewIdx(toIdx);
  };

  const toggleTaggedPerson = (person: PersonSummary) => {
    setTaggedPeople((prev) => {
      const exists = prev.some((p) => p.id === person.id);
      if (exists) return prev.filter((p) => p.id !== person.id);
      if (prev.length >= 10) {
        showToast('You can tag up to 10 people per post.', 'warning');
        return prev;
      }
      return [...prev, person];
    });
  };

  const executePublish = async (retryFailedOnly = false) => {
    if (!user || uploading) return;

    if (postMode === 'reel' && !reelItem) {
      setError('Please select a video for your Reel.');
      return;
    }
    if (postMode === 'post' && mediaItems.length === 0) {
      setError('Please select at least 1 photo or video.');
      return;
    }

    let activeUserId = user.id;

    if (isSupabaseConfigured) {
      let {
        data: { session },
        error: sessionErr,
      } = await supabase.auth.getSession();

      const expiresSoon =
        typeof session?.expires_at === 'number' &&
        session.expires_at * 1000 <= Date.now() + 90_000;

      if (sessionErr || !session?.user || expiresSoon) {
        const refreshed = await supabase.auth.refreshSession();
        if (!refreshed.error && refreshed.data.session?.user) {
          session = refreshed.data.session;
          sessionErr = null;
        }
      }

      if (sessionErr || !session?.user) {
        setError('Please log in again');
        showToast('Please log in again', 'error');
        navigate('/login', { replace: true });
        return;
      }
      activeUserId = session.user.id;
    }

    setUploading(true);
    setUploadProgress(5);
    setError(null);
    setErrorDetails(null);
    setShowErrorDetails(false);
    if (!retryFailedOnly) {
      setFailedIndices([]);
    }

    try {
      const stamp = Date.now();

      if (postMode === 'reel' && reelItem) {
        let finalVideoUrl = reelItem.uploadedUrl || reelItem.previewUrl;
        let finalThumbUrl =
          reelItem.uploadedThumbUrl || reelItem.thumbnailPreviewUrl || reelItem.previewUrl;

        if (isSupabaseConfigured) {
          if (!reelItem.uploadedUrl) {
            setReelItem((prev) =>
              prev ? { ...prev, uploadStatus: 'uploading', uploadProgress: 5 } : prev
            );
            try {
              finalVideoUrl = await uploadMedia(
                reelItem.uploadBlob,
                'post_media',
                (pct) => {
                  setUploadProgress(Math.round(5 + pct * 0.7));
                  setReelItem((prev) =>
                    prev ? { ...prev, uploadStatus: 'uploading', uploadProgress: pct } : prev
                  );
                },
                { fileName: reelItem.file?.name || 'reel.mp4' }
              );
              setReelItem((prev) =>
                prev
                  ? {
                      ...prev,
                      uploadStatus: 'done',
                      uploadProgress: 100,
                      uploadedUrl: finalVideoUrl,
                    }
                  : prev
              );
            } catch (vidErr) {
              setReelItem((prev) =>
                prev ? { ...prev, uploadStatus: 'error', uploadProgress: 0 } : prev
              );
              setFailedIndices([0]);
              throw vidErr;
            }
          }

          setUploadProgress(78);
          if (reelItem.thumbnailBlob && !reelItem.uploadedThumbUrl) {
            try {
              finalThumbUrl = await uploadMedia(
                reelItem.thumbnailBlob,
                'post_media',
                undefined,
                { fileName: 'reel-thumb.jpg' }
              );
              setReelItem((prev) =>
                prev ? { ...prev, uploadedThumbUrl: finalThumbUrl } : prev
              );
            } catch {
              finalThumbUrl = finalVideoUrl;
            }
          }

          setUploadProgress(86);
          let postId = draftPostIdRef.current;
          if (!postId) {
            const { data: createdPost, error: postErr } = await supabase
              .from('posts')
              .insert({
                user_id: activeUserId,
                media_url: finalThumbUrl,
                caption: caption.trim() || null,
                location: location.trim().slice(0, 60) || null,
                is_reel: true,
                comments_off: commentsOff,
                hide_likes: hideLikes,
                class_id: selectedClassId || null,
              })
              .select('id')
              .single();

            if (postErr) throw postErr;
            postId = String(createdPost.id);
            draftPostIdRef.current = postId;
          }

          const resolvedPostId = postId;
          const { error: reelMediaErr } = await supabase.from('post_media').insert({
            post_id: resolvedPostId,
            url: finalVideoUrl,
            kind: 'video',
            position: 0,
          });
          if (reelMediaErr) throw reelMediaErr;

          const insertedPost = { id: resolvedPostId };

          if (taggedPeople.length > 0) {
            await supabase.from('post_tags').insert(
              taggedPeople.map((p) => ({
                post_id: insertedPost.id,
                user_id: p.id,
              }))
            );
          }

          // Music attached LAST — never blocks post publishing
          if (musicEnabled && musicSelection) {
            const draftMusic = musicSelection;
            try {
              await upsertPostMusic(insertedPost.id, draftMusic);
            } catch {
              showToast('Posted without music', 'warning', {
                actionLabel: 'Retry',
                durationMs: 8000,
                onAction: () => {
                  upsertPostMusic(insertedPost.id, draftMusic)
                    .then(() => showToast('Music attached! 🎵', 'success'))
                    .catch(() => showToast('Could not attach music right now.', 'error'));
                },
              });
            }
          }
        }

        try {
          const localReel = {
            id: `user-reel-${stamp}`,
            userId: user.id,
            username: profile?.username || user.email?.split('@')[0] || 'you',
            displayName: profile?.display_name || 'You',
            avatarUrl: profile?.avatar_url || null,
            videoUrl: finalVideoUrl,
            caption: caption.trim() || 'My new reel on Theophilux Connect 🔥',
            audioTitle:
              musicSelection?.track.title || audioTitle.trim() || 'Original Audio',
            audioArtist: musicSelection?.track.artist || profile?.display_name || 'You',
            audioCoverUrl:
              musicSelection?.track.artwork || profile?.avatar_url || undefined,
            likesCount: 0,
            commentsCount: 0,
            sharesCount: 0,
            likedByMe: false,
            savedByMe: false,
            isFollowing: false,
            county: profile?.county || 'Nairobi',
          };
          const rawExisting = localStorage.getItem('theophilux_user_reels');
          const existing = rawExisting ? JSON.parse(rawExisting) : [];
          localStorage.setItem('theophilux_user_reels', JSON.stringify([localReel, ...existing]));
        } catch {}

        setFailedIndices([]);
        setUploadProgress(100);
        showToast('Reel published! 🎬🔥', 'success');
        navigate('/reels', { replace: true });
        return;
      }

      // Carousel / Single Post upload
      const uploadedUrls: Array<string | undefined> = mediaItems.map((m) => m.uploadedUrl);
      let firstThumbUrl: string | undefined = mediaItems[0]?.uploadedThumbUrl;

      if (isSupabaseConfigured) {
        const total = mediaItems.length;
        const nextFailed: number[] = [];
        let firstFriendlyError: string | null = null;

        for (let i = 0; i < total; i++) {
          const item = mediaItems[i];
          if (item.uploadedUrl && (!retryFailedOnly || item.uploadStatus === 'done')) {
            uploadedUrls[i] = item.uploadedUrl;
            if (i === 0 && item.kind === 'video' && item.thumbnailBlob && !firstThumbUrl) {
              try {
                firstThumbUrl = await uploadMedia(item.thumbnailBlob, 'post_media', undefined, {
                  fileName: 'thumb.jpg',
                });
                setMediaItems((prev) =>
                  prev.map((m, idx) =>
                    idx === i ? { ...m, uploadedThumbUrl: firstThumbUrl } : m
                  )
                );
              } catch {
                firstThumbUrl = item.uploadedUrl;
              }
            }
            continue;
          }

          setMediaItems((prev) =>
            prev.map((m, idx) =>
              idx === i ? { ...m, uploadStatus: 'uploading', uploadProgress: 5 } : m
            )
          );

          try {
            const fileName =
              item.kind === 'video'
                ? item.file?.name || `video-${i}.mp4`
                : `photo-${i}.jpg`;

            const publicUrl = await uploadMedia(
              item.uploadBlob,
              'post_media',
              (pct) => {
                setMediaItems((prev) =>
                  prev.map((m, idx) =>
                    idx === i ? { ...m, uploadStatus: 'uploading', uploadProgress: pct } : m
                  )
                );
                const overall = Math.round(10 + ((i + pct / 100) / total) * 65);
                setUploadProgress(Math.min(78, overall));
              },
              { fileName }
            );

            uploadedUrls[i] = publicUrl;

            let thumbPublicUrl = item.uploadedThumbUrl;
            if (i === 0 && item.kind === 'video' && item.thumbnailBlob && !thumbPublicUrl) {
              try {
                thumbPublicUrl = await uploadMedia(item.thumbnailBlob, 'post_media', undefined, {
                  fileName: 'thumb.jpg',
                });
              } catch {
                thumbPublicUrl = publicUrl;
              }
              firstThumbUrl = thumbPublicUrl;
            }

            setMediaItems((prev) =>
              prev.map((m, idx) =>
                idx === i
                  ? {
                      ...m,
                      uploadStatus: 'done',
                      uploadProgress: 100,
                      uploadedUrl: publicUrl,
                      uploadedThumbUrl: thumbPublicUrl,
                    }
                  : m
              )
            );
          } catch (fileErr) {
            console.error('UPLOAD_ERROR', fileErr);
            nextFailed.push(i);
            if (!firstFriendlyError) {
              firstFriendlyError =
                fileErr instanceof MediaUploadError
                  ? fileErr.message
                  : 'Some files could not upload. Check your connection and retry.';
              setErrorDetails(extractUploadErrorDetails(fileErr));
            }
            setMediaItems((prev) =>
              prev.map((m, idx) =>
                idx === i ? { ...m, uploadStatus: 'error', uploadProgress: 0 } : m
              )
            );
          }
        }

        if (nextFailed.length > 0) {
          setFailedIndices(nextFailed);
          setError(firstFriendlyError || 'Some files failed to upload.');
          setUploadProgress(0);
          return;
        }

        setFailedIndices([]);
        const uploadedMedia: Array<{ url: string; kind: 'image' | 'video'; position: number }> =
          mediaItems.map((item, idx) => {
            const url = uploadedUrls[idx];
            if (!url || url.startsWith('blob:')) {
              throw new MediaUploadError(
                'upload_failed',
                'One or more media items did not finish uploading. Please retry.'
              );
            }
            return {
              url,
              kind: item.kind,
              position: idx,
            };
          });

        const coverMediaUrl =
          mediaItems[0].kind === 'video'
            ? firstThumbUrl && !firstThumbUrl.startsWith('blob:')
              ? firstThumbUrl
              : uploadedMedia[0].url
            : uploadedMedia[0].url;

        setUploadProgress(82);
        const finalCaption = caption.trim();

        let postId = draftPostIdRef.current;
        if (!postId) {
          const { data: createdPost, error: postErr } = await supabase
            .from('posts')
            .insert({
              user_id: activeUserId,
              media_url: coverMediaUrl,
              caption: finalCaption || null,
              location: location.trim().slice(0, 60) || null,
              is_reel: false,
              comments_off: commentsOff,
              hide_likes: hideLikes,
              class_id: selectedClassId || null,
            })
            .select('id')
            .single();

          if (postErr) throw postErr;
          postId = String(createdPost.id);
          draftPostIdRef.current = postId;
        }
        const insertedPost = { id: postId };

        setUploadProgress(90);
        if (uploadedMedia.length > 0) {
          const { error: mediaErr } = await supabase.from('post_media').insert(
            uploadedMedia.map((m) => ({
              post_id: insertedPost.id,
              url: m.url,
              kind: m.kind,
              position: m.position,
            }))
          );
          if (mediaErr) throw mediaErr;
        }

        if (taggedPeople.length > 0) {
          await supabase.from('post_tags').insert(
            taggedPeople.map((p) => ({
              post_id: insertedPost.id,
              user_id: p.id,
            }))
          );
        }

        // Music attached LAST — never blocks post publishing
        if (musicEnabled && musicSelection) {
          const draftMusic = musicSelection;
          try {
            await upsertPostMusic(insertedPost.id, draftMusic);
          } catch {
            showToast('Posted without music', 'warning', {
              actionLabel: 'Retry',
              durationMs: 8000,
              onAction: () => {
                upsertPostMusic(insertedPost.id, draftMusic)
                  .then(() => showToast('Music attached! 🎵', 'success'))
                  .catch(() => showToast('Could not attach music right now.', 'error'));
              },
            });
          }
        }
      } else {
        const finalCaption = caption.trim();
        const localPost = {
          id: `local-post-${stamp}`,
          user_id: user.id,
          username: profile?.username || 'you',
          display_name: profile?.display_name || 'You',
          avatar_url: profile?.avatar_url || null,
          county: profile?.county || 'Nairobi',
          location: location.trim() || null,
          media_url: mediaItems[0].thumbnailPreviewUrl || mediaItems[0].previewUrl,
          media: mediaItems.map((m, idx) => ({
            url: m.previewUrl,
            kind: m.kind,
            position: idx,
          })),
          caption: finalCaption || null,
          comments_off: commentsOff,
          hide_likes: hideLikes,
          created_at: new Date().toISOString(),
          likes_count: 0,
          comments_count: 0,
          liked_by_me: false,
          saved_by_me: false,
        };
        const raw = localStorage.getItem('theophilux_user_posts');
        const existing = raw ? JSON.parse(raw) : [];
        localStorage.setItem('theophilux_user_posts', JSON.stringify([localPost, ...existing]));
      }

      draftPostIdRef.current = null;
      setUploadProgress(100);
      showToast(
        mediaItems.length > 1
          ? `Carousel (${mediaItems.length} slides) shared! 🔥`
          : 'Post shared with the squad! 🔥',
        'success'
      );
      navigate(selectedClassId ? `/classes/${selectedClassId}` : '/home', { replace: true });
    } catch (err) {
      const details = extractUploadErrorDetails(err);
      const isRlsErr =
        String(details.statusCode ?? '') === '42501' ||
        details.message.toLowerCase().includes('row-level security');
      if (isRlsErr) {
        console.error('POST_PUBLISH_ERROR', err);
      } else {
        console.error('UPLOAD_ERROR', err);
      }
      const friendly =
        err instanceof MediaUploadError
          ? err.message
          : isRlsErr
          ? isAdmin
            ? 'Your media uploaded, but a database permission/trigger rule (42501) blocked saving the post.'
            : 'Could not save your post right now. Please try again in a moment.'
          : 'Could not upload your media right now. Check your connection and try again.';
      setError(friendly);
      setErrorDetails(details);
      setUploadProgress(0);
    } finally {
      setUploading(false);
    }
  };

  const handlePublish = () => {
    void executePublish(false);
  };

  const handleRetryFailed = () => {
    void executePublish(true);
  };

  const displayName = profile?.display_name || user?.user_metadata?.display_name || 'You';
  const username = profile?.username || user?.user_metadata?.username || 'member';
  const currentCarouselItem = mediaItems[activePreviewIdx] ?? mediaItems[0];

  const hasVideoInPost = useMemo(() => {
    if (postMode === 'reel') return Boolean(reelItem);
    return mediaItems.some((m) => m.kind === 'video');
  }, [mediaItems, postMode, reelItem]);

  const maxClipSec = useMemo(() => {
    if (postMode === 'reel') {
      return Math.min(90, Math.max(1, Math.round(reelItem?.durationSec || 60)));
    }
    const videoDur = mediaItems.find((m) => m.kind === 'video')?.durationSec;
    if (videoDur && videoDur > 0) {
      return Math.min(90, Math.max(1, Math.round(videoDur)));
    }
    return 30;
  }, [mediaItems, postMode, reelItem?.durationSec]);

  return (
    <MobileShell withBottomNavPadding>
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleCarouselFilesChange}
        className="hidden"
      />
      <input
        ref={mediaInputRef}
        type="file"
        accept="image/*,video/mp4,video/webm,video/quicktime,video/*"
        multiple
        onChange={handleCarouselFilesChange}
        className="hidden"
      />
      <input
        ref={reelInputRef}
        type="file"
        accept="video/mp4,video/webm,video/quicktime,video/*"
        onChange={handleReelFileChange}
        className="hidden"
      />
      <input
        ref={reelRecordInputRef}
        type="file"
        accept="video/*"
        capture="environment"
        onChange={handleReelFileChange}
        className="hidden"
      />

      <div className="flex flex-1 flex-col px-5 pt-5 pb-6">
        <header className="flex items-center justify-between pb-3 border-b border-black/6 dark:border-white/8">
          <button
            type="button"
            onClick={() => {
              if (step === 'details') setStep('pick');
              else navigate('/home');
            }}
            aria-label="Go back"
            className="flex h-11 w-11 -ml-2 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="font-display text-base font-bold">
            {postMode === 'reel' ? 'Create Reel 🎬' : 'New Post 📸'}
          </h1>
          <div className="w-11" aria-hidden="true" />
        </header>

        {/* Mode Toggle: Post (Carousel) vs Reel */}
        {step === 'pick' && (
          <div className="mt-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-black/6 dark:bg-[#15151F] p-1 border border-black/5 dark:border-white/8">
            <button
              type="button"
              onClick={() => {
                setPostMode('post');
                setError(null);
              }}
              className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                postMode === 'post'
                  ? 'bg-brand-gradient text-white shadow-brand-glow'
                  : 'text-[#525266] dark:text-[#9898B0]'
              }`}
            >
              <ImagePlus size={15} />
              <span>Post / Carousel</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPostMode('reel');
                setError(null);
              }}
              className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                postMode === 'reel'
                  ? 'bg-brand-gradient text-white shadow-brand-glow'
                  : 'text-[#525266] dark:text-[#9898B0]'
              }`}
            >
              <Film size={15} />
              <span>Reel</span>
            </button>
          </div>
        )}

        <main className="mt-4 flex flex-1 flex-col space-y-5">
          {step === 'pick' && (
            <div className="my-auto rounded-3xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-6 text-center space-y-5">
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-gradient text-white shadow-brand-glow">
                {processing ? (
                  <Loader2 size={28} className="animate-spin" />
                ) : postMode === 'reel' ? (
                  <Film size={28} />
                ) : (
                  <Sparkles size={28} />
                )}
              </div>

              <div className="space-y-1.5">
                <h2 className="font-display text-xl font-bold">
                  {postMode === 'reel' ? 'Share a Video Reel 🎬' : 'Create a Post or Carousel ✨'}
                </h2>
                <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
                  {postMode === 'reel'
                    ? `Pick or record a vertical video up to 60 seconds (max ${mediaLimits.videoMB} MB).`
                    : 'Select up to 10 photos or videos, reorder slides, tag friends, and add music.'}
                </p>
              </div>

              {postMode === 'reel' ? (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => reelRecordInputRef.current?.click()}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.04] px-4 text-sm font-semibold hover:border-[#EC4899]/60 cursor-pointer"
                  >
                    <Camera size={18} className="text-[#EC4899]" />
                    <span>Record</span>
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => reelInputRef.current?.click()}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-brand-gradient px-4 text-sm font-bold text-white shadow-brand-glow cursor-pointer"
                  >
                    <Video size={18} />
                    <span>Pick video</span>
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-black/10 dark:border-white/12 bg-black/[0.03] dark:bg-white/[0.04] px-4 text-sm font-semibold hover:border-[#EC4899]/60 cursor-pointer"
                  >
                    <Camera size={18} className="text-[#EC4899]" />
                    <span>Camera</span>
                  </button>
                  <button
                    type="button"
                    disabled={processing}
                    onClick={() => mediaInputRef.current?.click()}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-full bg-brand-gradient px-4 text-sm font-bold text-white shadow-brand-glow cursor-pointer"
                  >
                    <ImagePlus size={18} />
                    <span>Gallery (1–10)</span>
                  </button>
                </div>
              )}
            </div>
          )}

          {step === 'details' && (
            <div className="space-y-4">
              {/* Preview Card */}
              <div className="overflow-hidden rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F]">
                <div className="flex items-center justify-between px-3.5 py-2.5">
                  <div className="flex items-center gap-2.5">
                    <Avatar src={profile?.avatar_url} name={displayName} size="sm" ring />
                    <div>
                      <p className="flex items-center gap-1 text-xs font-bold">
                        <span>{username}</span>
                        {profile?.is_verified && <VerifiedBadge size={12} />}
                      </p>
                      <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
                        {location.trim() || profile?.county || 'Kenya'} ·{' '}
                        {postMode === 'reel'
                          ? 'Reel 🎬'
                          : mediaItems.length > 1
                          ? `${activePreviewIdx + 1}/${mediaItems.length}`
                          : 'Post'}
                      </p>
                    </div>
                  </div>
                  {postMode === 'reel' && reelItem ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500 tabular-nums">
                      <Volume2 size={13} /> {reelItem.sizeLabel}
                    </span>
                  ) : currentCarouselItem ? (
                    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-500 tabular-nums">
                      <Check size={12} /> {currentCarouselItem.sizeLabel}
                    </span>
                  ) : null}
                </div>

                <div className="aspect-[4/5] w-full bg-black overflow-hidden relative flex items-center justify-center">
                  {postMode === 'reel' && reelItem ? (
                    <video
                      src={reelItem.previewUrl}
                      poster={reelItem.thumbnailPreviewUrl}
                      preload="metadata"
                      controls
                      autoPlay
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  ) : currentCarouselItem?.kind === 'video' ? (
                    <video
                      src={currentCarouselItem.previewUrl}
                      poster={currentCarouselItem.thumbnailPreviewUrl}
                      preload="metadata"
                      controls
                      playsInline
                      className="h-full w-full object-cover"
                    />
                  ) : currentCarouselItem ? (
                    <img
                      src={currentCarouselItem.previewUrl}
                      alt="Selected preview"
                      className="h-full w-full object-cover"
                    />
                  ) : null}
                </div>
              </div>

              {/* Carousel Slide Reorder Strip (Drag or Arrows + Add More) */}
              {postMode === 'post' && (
                <div className="space-y-2 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3">
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Slides ({mediaItems.length}/10) · Drag or tap arrows to reorder</span>
                    {mediaItems.length < MAX_CAROUSEL_ITEMS && (
                      <button
                        type="button"
                        onClick={() => mediaInputRef.current?.click()}
                        className="inline-flex items-center gap-1 text-[#EC4899] font-bold cursor-pointer"
                      >
                        <Plus size={14} /> Add more
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
                    {mediaItems.map((item, idx) => (
                      <div
                        key={item.id}
                        draggable
                        onDragStart={() => setDragIndex(idx)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragIndex !== null && dragIndex !== idx) {
                            moveMediaItem(dragIndex, idx);
                          }
                          setDragIndex(null);
                        }}
                        className={`relative shrink-0 w-20 rounded-xl border p-1 transition-all ${
                          idx === activePreviewIdx
                            ? 'border-[#EC4899] bg-[#EC4899]/10'
                            : 'border-black/10 dark:border-white/10'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setActivePreviewIdx(idx)}
                          className="relative block h-20 w-full overflow-hidden rounded-lg bg-black cursor-pointer"
                        >
                          <img
                            src={
                              item.kind === 'video'
                                ? item.thumbnailPreviewUrl || item.previewUrl
                                : item.previewUrl
                            }
                            alt={`Slide ${idx + 1}`}
                            className="h-full w-full object-cover"
                          />
                          {item.kind === 'video' && (
                            <span className="absolute bottom-1 right-1 rounded bg-black/70 p-0.5 text-white">
                              <Video size={10} />
                            </span>
                          )}
                          <span className="absolute top-1 left-1 flex items-center gap-0.5 rounded bg-black/70 px-1 text-[10px] font-bold text-white">
                            <GripVertical size={9} />
                            {idx + 1}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => removeMediaAt(idx)}
                          aria-label={`Remove slide ${idx + 1}`}
                          className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-rose-600 text-white shadow cursor-pointer"
                        >
                          <X size={11} />
                        </button>

                        <div className="mt-1 flex items-center justify-between px-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveMediaItem(idx, idx - 1)}
                            aria-label="Move left"
                            className="rounded p-0.5 text-[#76768C] disabled:opacity-30 hover:text-[#111118] dark:hover:text-white cursor-pointer"
                          >
                            <ArrowLeft size={12} />
                          </button>
                          <button
                            type="button"
                            disabled={idx === mediaItems.length - 1}
                            onClick={() => moveMediaItem(idx, idx + 1)}
                            aria-label="Move right"
                            className="rounded p-0.5 text-[#76768C] disabled:opacity-30 hover:text-[#111118] dark:hover:text-white cursor-pointer"
                          >
                            <ArrowRight size={12} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Soundstripe Music Attachment (for Posts & Reels) */}
              {musicEnabled && (
                <div className="space-y-2">
                  {musicSelection ? (
                    <div className="flex items-center justify-between gap-2.5 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3">
                      <button
                        type="button"
                        onClick={() => {
                          if (songAudioPlaying) {
                            pauseCurrentMusic();
                          } else {
                            void startAudioSegment({
                              key: 'create-post-preview',
                              previewUrl: musicSelection.track.previewUrl,
                              songId: musicSelection.track.id,
                              startSec: musicSelection.start_sec,
                              clipSec: musicSelection.clip_sec,
                              volume: musicSelection.music_volume,
                              muted: false,
                              loop: true,
                              maxPreviewSec: 90,
                            });
                          }
                        }}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left cursor-pointer"
                      >
                        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-brand-gradient text-white">
                          {songAudioPlaying ? <Pause size={15} /> : <Play size={15} className="ml-0.5" />}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-emerald-600 dark:text-emerald-400">
                            {musicSelection.track.title}
                          </p>
                          <p className="truncate text-[11px] text-[#76768C] dark:text-[#9898B0]">
                            {musicSelection.track.artist} · {musicSelection.clip_sec}s
                          </p>
                        </div>
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            stopAllMusic();
                            setShowMusicPicker(true);
                          }}
                          className="min-h-[34px] rounded-full border border-black/10 dark:border-white/15 px-3 text-[11px] font-bold hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            stopAllMusic();
                            setMusicSelection(null);
                          }}
                          aria-label="Remove music"
                          className="flex h-8 w-8 items-center justify-center rounded-full text-[#76768C] hover:text-rose-500 cursor-pointer"
                        >
                          <X size={15} />
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setShowMusicPicker(true)}
                      className="flex min-h-[46px] w-full items-center justify-between rounded-2xl border border-dashed border-[#EC4899]/50 bg-[#EC4899]/5 px-4 text-xs font-bold text-[#EC4899] hover:bg-[#EC4899]/10 cursor-pointer"
                    >
                      <span className="flex items-center gap-2">
                        <Music size={16} />
                        <span>Add Music</span>
                      </span>
                      <span className="rounded-lg bg-[#EC4899] px-2.5 py-1 text-[11px] text-white font-bold">
                        + Add Song
                      </span>
                    </button>
                  )}
                </div>
              )}

              {postMode === 'reel' && !musicSelection && (
                <div className="space-y-1.5">
                  <label htmlFor="audio-title" className="flex items-center gap-1.5 text-xs font-semibold">
                    <Music size={14} className="text-[#EC4899]" />
                    <span>Original Audio Label</span>
                  </label>
                  <input
                    id="audio-title"
                    type="text"
                    maxLength={60}
                    value={audioTitle}
                    onChange={(e) => setAudioTitle(e.target.value)}
                    className="w-full min-h-[46px] rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-4 text-sm focus:border-[#EC4899] focus:outline-none"
                  />
                </div>
              )}

              {/* Caption with @mention autocomplete */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="post-caption" className="font-semibold">
                    Caption
                  </label>
                  <span className="text-[#76768C] dark:text-[#9898B0] tabular-nums">
                    {caption.length} / {MAX_CAPTION}
                  </span>
                </div>
                <MentionInput
                  id="post-caption"
                  multiline
                  rows={3}
                  maxLength={MAX_CAPTION}
                  placeholder="Write a caption, add #hashtags or @mention friends..."
                  value={caption}
                  onChange={setCaption}
                  className="w-full rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-4 py-3 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none resize-none"
                />
              </div>

              {/* Location */}
              <div className="space-y-1.5">
                <label htmlFor="post-location" className="flex items-center gap-1.5 text-xs font-semibold">
                  <MapPin size={14} className="text-[#EC4899]" />
                  <span>Location</span>
                </label>
                <input
                  id="post-location"
                  type="text"
                  maxLength={60}
                  placeholder="Add location (e.g. Westlands, Nairobi)"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full min-h-[46px] rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-4 text-sm placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none"
                />
              </div>

              {/* Tag People */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => setTagModalOpen(true)}
                  className="flex min-h-[46px] w-full items-center justify-between rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-4 text-sm font-medium cursor-pointer"
                >
                  <span className="flex items-center gap-2">
                    <Tag size={15} className="text-[#EC4899]" />
                    <span>Tag people</span>
                  </span>
                  <span className="text-xs font-semibold text-[#76768C] dark:text-[#9898B0]">
                    {taggedPeople.length > 0 ? `${taggedPeople.length} tagged` : 'Add'}
                  </span>
                </button>

                {taggedPeople.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {taggedPeople.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => toggleTaggedPerson(p)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#EC4899]/12 px-2.5 py-1 text-xs font-semibold text-[#EC4899] cursor-pointer"
                      >
                        <span>@{p.username}</span>
                        <X size={12} />
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Post to Class */}
              <div className="space-y-1.5">
                <label htmlFor="post-class-select" className="block text-xs font-semibold">
                  Post to class
                </label>
                <select
                  id="post-class-select"
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full min-h-[46px] rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3.5 text-sm focus:border-[#EC4899] focus:outline-none"
                >
                  <option value="">Main feed (Everyone)</option>
                  {joinedClasses.map((cls) => (
                    <option key={cls.id} value={cls.id}>
                      {cls.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Privacy / Post Switches */}
              <div className="rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] divide-y divide-black/6 dark:divide-white/8">
                <label className="flex min-h-[50px] items-center justify-between px-4 py-2 cursor-pointer">
                  <span className="text-sm font-medium">Turn off commenting</span>
                  <input
                    type="checkbox"
                    checked={commentsOff}
                    onChange={(e) => setCommentsOff(e.target.checked)}
                    className="h-5 w-5 accent-[#EC4899] cursor-pointer"
                  />
                </label>
                <label className="flex min-h-[50px] items-center justify-between px-4 py-2 cursor-pointer">
                  <span className="text-sm font-medium">Hide like count</span>
                  <input
                    type="checkbox"
                    checked={hideLikes}
                    onChange={(e) => setHideLikes(e.target.checked)}
                    className="h-5 w-5 accent-[#EC4899] cursor-pointer"
                  />
                </label>
              </div>

              {/* Upload Progress (overall + per-file) */}
              {(uploading || failedIndices.length > 0) && (
                <div className="space-y-2 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] p-3.5">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span>
                      {uploading
                        ? 'Uploading media...'
                        : `${failedIndices.length} ${failedIndices.length === 1 ? 'file' : 'files'} failed`}
                    </span>
                    <span className="tabular-nums font-bold">{uploadProgress}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-black/10 dark:bg-white/10">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        failedIndices.length > 0 && !uploading ? 'bg-rose-500' : 'bg-brand-gradient'
                      }`}
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                  {postMode === 'post' && mediaItems.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {mediaItems.map((item, idx) => (
                        <div key={item.id} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] text-[#525266] dark:text-[#B4B4C7]">
                            <span className="truncate">
                              {item.kind === 'video' ? 'Video' : 'Photo'} {idx + 1} · {item.sizeLabel}
                            </span>
                            <span className="tabular-nums font-semibold">
                              {item.uploadStatus === 'done'
                                ? 'Done ✓'
                                : item.uploadStatus === 'error'
                                ? 'Failed'
                                : `${item.uploadProgress ?? 0}%`}
                            </span>
                          </div>
                          <div className="h-1 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10">
                            <div
                              className={`h-full rounded-full transition-all duration-200 ${
                                item.uploadStatus === 'error'
                                  ? 'bg-rose-500'
                                  : item.uploadStatus === 'done'
                                  ? 'bg-emerald-500'
                                  : 'bg-[#EC4899]'
                              }`}
                              style={{ width: `${item.uploadProgress ?? 0}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              <div className="flex gap-3">
                <GradientButton
                  variant="secondary"
                  disabled={uploading}
                  onClick={() => setStep('pick')}
                >
                  Back
                </GradientButton>
                <GradientButton onClick={handlePublish} loading={uploading}>
                  {postMode === 'reel' ? 'Publish Reel 🚀' : 'Share Post 📸'}
                </GradientButton>
              </div>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-2xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-sm text-rose-500 dark:text-rose-300 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{error}</span>
                {failedIndices.length > 0 && !uploading && (
                  <button
                    type="button"
                    onClick={handleRetryFailed}
                    className="min-h-[36px] shrink-0 rounded-full bg-rose-600 hover:bg-rose-500 px-3.5 py-1 text-xs font-bold text-white cursor-pointer"
                  >
                    Retry failed files ({failedIndices.length})
                  </button>
                )}
              </div>

              {isAdmin && errorDetails && (
                <div className="pt-1 border-t border-rose-500/20">
                  <button
                    type="button"
                    onClick={() => setShowErrorDetails((p) => !p)}
                    className="text-xs font-semibold underline hover:opacity-80 cursor-pointer"
                  >
                    {showErrorDetails ? 'Hide details' : 'Show details'}
                  </button>
                  {showErrorDetails && (
                    <div className="mt-1.5 rounded-xl bg-black/20 p-2.5 text-[11px] font-mono break-all text-rose-200 space-y-0.5">
                      {errorDetails.statusCode !== undefined && (
                        <p>Status: {String(errorDetails.statusCode)}</p>
                      )}
                      <p>Message: {errorDetails.message}</p>
                      {String(errorDetails.statusCode ?? '') === '42501' && (
                        <p className="pt-1 font-sans text-amber-300">
                          Tip: Run the “Fix Post Upload &amp; Comments RLS SQL” from Admin → Dashboard in
                          your Supabase SQL Editor.
                        </p>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Tag People Modal */}
      {tagModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tag people"
          onClick={() => setTagModalOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[80dvh] w-full max-w-[440px] flex-col rounded-t-3xl sm:rounded-3xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl overflow-hidden pb-safe"
          >
            <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-4 py-3">
              <h3 className="font-display text-base font-bold">Tag people ({taggedPeople.length}/10)</h3>
              <button
                type="button"
                onClick={() => setTagModalOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="p-3 border-b border-black/6 dark:border-white/8">
              <div className="flex items-center rounded-2xl border border-black/10 dark:border-white/12 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3">
                <Search size={15} className="text-[#76768C]" />
                <input
                  type="search"
                  placeholder="Search by username or name..."
                  value={tagQuery}
                  onChange={(e) => setTagQuery(e.target.value)}
                  className="w-full min-h-[42px] bg-transparent px-2 text-sm focus:outline-none"
                />
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {searchingTags ? (
                <div className="flex justify-center py-6">
                  <Loader2 size={20} className="animate-spin text-[#EC4899]" />
                </div>
              ) : tagResults.length === 0 ? (
                <p className="py-8 text-center text-xs text-[#76768C]">No profiles found.</p>
              ) : (
                tagResults.map((person) => {
                  const isTagged = taggedPeople.some((p) => p.id === person.id);
                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => toggleTaggedPerson(person)}
                      className="flex min-h-[48px] w-full items-center justify-between rounded-2xl px-2.5 py-2 hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                    >
                      <div className="flex min-w-0 items-center gap-3 text-left">
                        <Avatar
                          src={person.avatar_url}
                          name={person.display_name || person.username}
                          size="sm"
                        />
                        <div className="min-w-0">
                          <p className="flex items-center gap-1 text-sm font-bold truncate">
                            <span className="truncate">@{person.username}</span>
                            {person.is_verified && <VerifiedBadge size={12} />}
                          </p>
                          <p className="text-xs text-[#76768C] dark:text-[#9898B0] truncate">
                            {person.display_name}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full border text-xs ${
                          isTagged
                            ? 'border-[#EC4899] bg-[#EC4899] text-white'
                            : 'border-black/20 dark:border-white/25'
                        }`}
                      >
                        {isTagged && <Check size={13} />}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      {showMusicPicker && musicEnabled && (
        <MusicPicker
          maxClipSec={maxClipSec}
          hasOriginalAudio={hasVideoInPost}
          initialSelection={musicSelection}
          onConfirm={(sel) => {
            setMusicSelection(sel);
            setShowMusicPicker(false);
            showToast(`Added "${sel.track.title}" 🎵`, 'success');
          }}
          onRemove={
            musicSelection
              ? () => {
                  setMusicSelection(null);
                  setShowMusicPicker(false);
                }
              : undefined
          }
          onClose={() => setShowMusicPicker(false)}
        />
      )}

      <BottomNav />
    </MobileShell>
  );
}
