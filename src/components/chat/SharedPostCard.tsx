import { ExternalLink, Film, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import { Avatar } from '../Avatar';
import { VerifiedBadge } from '../VerifiedBadge';

interface SharedPostPreview {
  id: string;
  media_url: string;
  caption: string | null;
  username: string;
  avatar_url: string | null;
  is_verified?: boolean;
  is_reel?: boolean;
}

interface StoryReplyPreview {
  id: string;
  media_url: string;
  user_id: string;
  username?: string;
}

const sharedPostCache = new Map<string, SharedPostPreview>();
const storyPreviewCache = new Map<string, StoryReplyPreview>();

interface SharedPostCardProps {
  postId?: string | null;
  storyId?: string | null;
  isMine: boolean;
  hasBody: boolean;
}

export function SharedPostCard({ postId, storyId, isMine, hasBody }: SharedPostCardProps) {
  const navigate = useNavigate();

  const [sharedPost, setSharedPost] = useState<SharedPostPreview | null>(() =>
    postId ? sharedPostCache.get(postId) ?? null : null
  );
  const [storyPreview, setStoryPreview] = useState<StoryReplyPreview | null>(() =>
    storyId ? storyPreviewCache.get(storyId) ?? null : null
  );

  useEffect(() => {
    if (!postId || !isSupabaseConfigured || sharedPostCache.has(postId)) return;
    let cancelled = false;
    supabase
      .from('feed_posts')
      .select('id, media_url, caption, username, avatar_url, is_verified, is_reel')
      .eq('id', postId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled || !data) return;
        const preview: SharedPostPreview = {
          id: String(data.id),
          media_url: String(data.media_url),
          caption: data.caption
            ? String(data.caption).replace(/\[audio:(.*?)\|(.*?)\|(.*?)\]/, '').trim()
            : null,
          username: String(data.username ?? 'member'),
          avatar_url: data.avatar_url ? String(data.avatar_url) : null,
          is_verified: Boolean(data.is_verified),
          is_reel: Boolean(data.is_reel),
        };
        sharedPostCache.set(postId, preview);
        setSharedPost(preview);
      });
    return () => {
      cancelled = true;
    };
  }, [postId]);

  useEffect(() => {
    if (!storyId || !isSupabaseConfigured || storyPreviewCache.has(storyId)) return;
    let cancelled = false;
    supabase
      .from('stories')
      .select('id, media_url, user_id')
      .eq('id', storyId)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled || !data) return;
        const preview: StoryReplyPreview = {
          id: String(data.id),
          media_url: String(data.media_url),
          user_id: String(data.user_id),
        };
        storyPreviewCache.set(storyId, preview);
        setStoryPreview(preview);
      });
    return () => {
      cancelled = true;
    };
  }, [storyId]);

  if (storyId) {
    return (
      <div
        className={`flex items-center gap-2.5 rounded-xl border p-2 ${
          isMine
            ? 'border-white/20 bg-black/20 text-white'
            : 'border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#12121B]'
        } ${hasBody ? 'mb-2' : ''}`}
      >
        {storyPreview ? (
          <img
            src={storyPreview.media_url}
            alt="Story thumbnail"
            referrerPolicy="no-referrer"
            className="h-14 w-10 shrink-0 rounded-lg object-cover bg-black/20"
          />
        ) : (
          <div className="flex h-14 w-10 shrink-0 items-center justify-center rounded-lg bg-black/15">
            <Sparkles size={15} />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold opacity-90">
            {isMine ? 'Replied to their story' : 'Replied to your story'}
          </p>
          <p className="text-[10.5px] opacity-65">Story</p>
        </div>
      </div>
    );
  }

  if (!postId) return null;

  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        navigate(`/post/${postId}`);
      }}
      className={`block w-[224px] overflow-hidden rounded-xl border text-left transition-opacity hover:opacity-95 cursor-pointer ${
        isMine
          ? 'border-white/20 bg-black/20 text-white'
          : 'border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#12121B]'
      } ${hasBody ? 'mb-2' : ''}`}
    >
      {sharedPost ? (
        <>
          <div className="flex items-center justify-between gap-2 px-2.5 py-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Avatar
                src={sharedPost.avatar_url}
                name={sharedPost.username}
                size="sm"
                className="!h-6 !w-6"
              />
              <span className="truncate text-xs font-bold">@{sharedPost.username}</span>
              {sharedPost.is_verified && <VerifiedBadge size={11} />}
            </div>
            {sharedPost.is_reel && <Film size={12} className="shrink-0 opacity-80" />}
          </div>
          <img
            src={sharedPost.media_url}
            alt={`Post by @${sharedPost.username}`}
            referrerPolicy="no-referrer"
            className="h-44 w-full object-cover bg-black/20"
          />
          {sharedPost.caption && (
            <p className="line-clamp-2 px-2.5 py-2 text-[11.5px] leading-snug opacity-90">
              {sharedPost.caption}
            </p>
          )}
        </>
      ) : (
        <div className="flex items-center justify-between px-3 py-3 text-xs font-semibold">
          <span>Shared post</span>
          <ExternalLink size={14} />
        </div>
      )}
    </button>
  );
}
