import {
  ArrowDown,
  ArrowLeft,
  Ban,
  Dices,
  Flag,
  ImagePlus,
  Loader2,
  MoreVertical,
  Pencil,
  Phone,
  Send,
  ShieldCheck,
  Smile,
  Sparkles,
  User as UserIcon,
  Users,
  X,
} from 'lucide-react';
import { AnimatePresence } from 'motion/react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
  type TouchEvent,
} from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AvatarRing } from '../components/AvatarRing';
import { ChatBubble } from '../components/ChatBubble';
import { ReactionBar } from '../components/chat/ReactionBar';
import { ReplyPreview } from '../components/chat/ReplyPreview';
import { TypingIndicator } from '../components/chat/TypingIndicator';
import { VoiceRecorder } from '../components/chat/VoiceRecorder';
import { DateDareSheet } from '../components/DateDareSheet';
import { DatingIcebreakerSheet } from '../components/DatingIcebreakerSheet';
import { GradientButton } from '../components/GradientButton';
import { GroupInfoSheet } from '../components/GroupInfoSheet';
import { MobileShell } from '../components/MobileShell';
import { VerifiedBadge } from '../components/VerifiedBadge';
import { useAuth } from '../hooks/useAuth';
import { notifyInboxRefresh } from '../hooks/useConversations';
import { useMessages } from '../hooks/useMessages';
import { usePresence } from '../hooks/usePresence';
import { seedProfileStyles, useProfileStyle } from '../hooks/useProfileStyles';
import { isFounderIdentity, useSuperProgress } from '../hooks/useSuperPerks';
import { getSuperPerkById } from '../lib/superPerks';
import { useToast } from '../hooks/useToast';
import { useTyping } from '../hooks/useTyping';
import { DATING_REPORT_REASONS, getIntentLabel } from '../lib/datingConstants';
import { compressChatImage, isImageFile, readFileAsObjectOrDataUrl } from '../lib/imageUtils';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { formatDateSeparator, getDayKey } from '../lib/timeUtils';
import type {
  ChatMemberProfile,
  ChatMessage,
  ConversationReadState,
  DatingCandidate,
  DatingMatch,
} from '../lib/types';

const QUICK_EMOJIS = [
  '🔥',
  '❤️',
  '😂',
  '🙌',
  '🎉',
  '🥺',
  '💀',
  '😭',
  '✨',
  '💜',
  '💯',
  '👀',
  '🇰🇪',
  '👋',
  '🙏',
  '😍',
];

export function ChatRoom() {
  const { conversationId = '' } = useParams<{ conversationId: string }>();
  const navigate = useNavigate();
  const { user, isOwner } = useAuth();
  const { showToast } = useToast();
  const mySuperProgress = useSuperProgress(user?.id, {
    isFounder: isFounderIdentity({ email: user?.email, isOwner }),
  });
  const activeChatTheme = getSuperPerkById(mySuperProgress?.active_chat_theme);

  const [isGroup, setIsGroup] = useState(false);
  const [title, setTitle] = useState('Chat');
  const [members, setMembers] = useState<ChatMemberProfile[]>([]);
  const [otherUser, setOtherUser] = useState<ChatMemberProfile | null>(null);
  const [isClassChat, setIsClassChat] = useState(false);
  const [classId, setClassId] = useState<string | null>(null);
  const [metaLoading, setMetaLoading] = useState(true);

  const [draft, setDraft] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  const [editingMsg, setEditingMsg] = useState<ChatMessage | null>(null);
  const [actionTargetMsg, setActionTargetMsg] = useState<ChatMessage | null>(null);
  const [confirmDeleteMsg, setConfirmDeleteMsg] = useState<ChatMessage | null>(null);
  const [highlightedMsgId, setHighlightedMsgId] = useState<string | null>(null);
  const [voiceRecordingLockedOrActive, setVoiceRecordingLockedOrActive] = useState(false);
  const [showScrollLatest, setShowScrollLatest] = useState(false);

  // Read state & New messages divider
  const [otherReadAtMap, setOtherReadAtMap] = useState<Record<string, string>>({});
  const [initialLastReadAt, setInitialLastReadAt] = useState<string | null>(null);
  const [readBaselineCaptured, setReadBaselineCaptured] = useState(false);

  // Lightbox with pinch-to-zoom & swipe down to close
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);
  const [lightboxScale, setLightboxScale] = useState(1);
  const [lightboxDragY, setLightboxDragY] = useState(0);
  const pinchDistRef = useRef<number | null>(null);
  const lightboxSwipeStartYRef = useRef<number | null>(null);

  // Dating match extras
  const [datingMatch, setDatingMatch] = useState<DatingMatch | null>(null);
  const [datingMenuOpen, setDatingMenuOpen] = useState(false);
  const [dateDareOpen, setDateDareOpen] = useState(false);
  const [icebreakerOpen, setIcebreakerOpen] = useState(false);
  const [matchProfileModal, setMatchProfileModal] = useState<DatingCandidate | null>(null);
  const [loadingMatchProfile, setLoadingMatchProfile] = useState(false);
  const [confirmWhatsappOpen, setConfirmWhatsappOpen] = useState(false);
  const [whatsappBusy, setWhatsappBusy] = useState(false);
  const [confirmUnmatchOpen, setConfirmUnmatchOpen] = useState(false);
  const [unmatchBusy, setUnmatchBusy] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportReason, setReportReason] = useState<string>(DATING_REPORT_REASONS[0]);
  const [reportBusy, setReportBusy] = useState(false);

  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const msgRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const isNearBottomRef = useRef(true);
  const initialScrolledRef = useRef(false);

  const { typingUsers, notifyTyping } = useTyping(conversationId);
  const { getStatus } = usePresence(otherUser ? [otherUser.user_id] : []);
  const otherPresence = otherUser ? getStatus(otherUser.user_id) : null;

  const fetchReadState = useCallback(async () => {
    if (!conversationId || !user || !isSupabaseConfigured) return;
    try {
      const { data, error: rsErr } = await supabase.rpc('conversation_read_state', {
        cid: conversationId,
      });
      if (rsErr || !Array.isArray(data)) return;
      const next: Record<string, string> = {};
      for (const row of data as ConversationReadState[]) {
        if (row.user_id && row.last_read_at) {
          next[String(row.user_id)] = String(row.last_read_at);
        }
      }
      setOtherReadAtMap(next);
    } catch {
      // Non-blocking
    }
  }, [conversationId, user]);

  const markRead = useCallback(async () => {
    if (!conversationId || !user || !isSupabaseConfigured) return;
    try {
      await supabase.rpc('mark_read', { cid: conversationId });
      notifyInboxRefresh();
    } catch {
      // Non-blocking
    }
  }, [conversationId, user]);

  const {
    messages,
    reactionsByMsg,
    loading,
    loadingOlder,
    hasMoreOlder,
    error,
    reload,
    loadOlder,
    sendMessage,
    retryMessage,
    editMessage,
    deleteMessage,
    toggleReaction,
  } = useMessages({
    conversationId,
    onIncomingMessage: () => {
      markRead();
      fetchReadState();
    },
  });

  const loadMeta = useCallback(async () => {
    if (!conversationId || !user || !isSupabaseConfigured) {
      setMetaLoading(false);
      return;
    }

    setMetaLoading(true);
    try {
      const [{ data: convRow }, { data: memberRows }, matchesRes, { data: classRow }] =
        await Promise.all([
          supabase
            .from('conversations')
            .select('id, is_group, title')
            .eq('id', conversationId)
            .maybeSingle(),
          supabase
            .from('conversation_members')
            .select('user_id')
            .eq('conversation_id', conversationId),
          supabase.rpc('my_matches'),
          supabase
            .from('classes')
            .select('id')
            .eq('conversation_id', conversationId)
            .maybeSingle(),
        ]);

      setIsClassChat(Boolean(classRow?.id));
      setClassId(classRow?.id ? String(classRow.id) : null);

      const matchRows = (!matchesRes.error && Array.isArray(matchesRes.data)
        ? matchesRes.data
        : []) as Array<Record<string, unknown>>;
      const foundMatch = matchRows.find((r) => String(r.convo ?? '') === conversationId);

      if (foundMatch) {
        setDatingMatch({
          match_id: String(foundMatch.match_id ?? ''),
          convo: String(foundMatch.convo ?? ''),
          matched_at: String(foundMatch.matched_at ?? ''),
          other_id: String(foundMatch.other_id ?? ''),
          username: String(foundMatch.username ?? 'match'),
          display_name: String(foundMatch.display_name ?? foundMatch.username ?? 'Match'),
          avatar_url: foundMatch.avatar_url ? String(foundMatch.avatar_url) : null,
          headline: foundMatch.headline ? String(foundMatch.headline) : null,
          photo: foundMatch.photo ? String(foundMatch.photo) : null,
          age_years:
            foundMatch.age_years !== null && foundMatch.age_years !== undefined
              ? Number(foundMatch.age_years)
              : null,
        });
      } else {
        setDatingMatch(null);
      }

      const memberIds = (memberRows ?? []).map((m) => String(m.user_id));
      let loadedMembers: ChatMemberProfile[] = [];

      if (memberIds.length > 0) {
        const { data: profilesData } = await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, is_verified, ring_style, custom_title')
          .in('id', memberIds);

        const styleEntries: Array<{
          id: string;
          ring_style?: string | null;
          custom_title?: string | null;
        }> = [];

        loadedMembers = ((profilesData ?? []) as Array<Record<string, unknown>>).map((p) => {
          const pid = String(p.id);
          styleEntries.push({
            id: pid,
            ring_style: p.ring_style ? String(p.ring_style) : null,
            custom_title: p.custom_title ? String(p.custom_title) : null,
          });
          return {
            user_id: pid,
            username: String(p.username),
            display_name: String(p.display_name),
            avatar_url: p.avatar_url ? String(p.avatar_url) : null,
            is_verified: Boolean(p.is_verified),
          };
        });
        seedProfileStyles(styleEntries);
      }

      const groupFlag = Boolean(convRow?.is_group);
      setIsGroup(groupFlag);
      setMembers(loadedMembers);

      if (groupFlag) {
        setTitle(convRow?.title ? String(convRow.title) : 'Group Chat');
        setOtherUser(null);
      } else {
        const other = loadedMembers.find((m) => m.user_id !== user.id) ?? null;
        setOtherUser(other);
        setTitle(
          other
            ? other.display_name || other.username
            : foundMatch
            ? String(foundMatch.display_name ?? foundMatch.username ?? 'Match')
            : 'Chat'
        );
      }
    } finally {
      setMetaLoading(false);
    }
  }, [conversationId, user]);

  useEffect(() => {
    loadMeta();
  }, [loadMeta]);

  // Capture initial last_read_at for "New messages" divider, then mark read & load read state
  useEffect(() => {
    if (!conversationId || !user || !isSupabaseConfigured) return;
    let cancelled = false;
    initialScrolledRef.current = false;
    setReadBaselineCaptured(false);

    (async () => {
      try {
        const { data: myMember } = await supabase
          .from('conversation_members')
          .select('last_read_at')
          .eq('conversation_id', conversationId)
          .eq('user_id', user.id)
          .maybeSingle();

        if (!cancelled) {
          setInitialLastReadAt(myMember?.last_read_at ? String(myMember.last_read_at) : null);
          setReadBaselineCaptured(true);
        }
      } finally {
        if (!cancelled) {
          await markRead();
          await fetchReadState();
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [conversationId, fetchReadState, markRead, user]);

  // Refresh read state on focus & realtime conversation_members updates
  useEffect(() => {
    if (!conversationId || !user || !isSupabaseConfigured) return;

    const onFocus = () => {
      fetchReadState();
      markRead();
    };
    window.addEventListener('focus', onFocus);

    const channel = supabase
      .channel(`read-state-${conversationId}-${Date.now()}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'conversation_members',
          filter: `conversation_id=eq.${conversationId}`,
        },
        () => {
          fetchReadState();
        }
      )
      .subscribe();

    return () => {
      window.removeEventListener('focus', onFocus);
      supabase.removeChannel(channel);
    };
  }, [conversationId, fetchReadState, markRead, user]);

  const memberMap = useMemo(() => {
    const map = new Map<string, ChatMemberProfile>();
    for (const m of members) {
      map.set(m.user_id, m);
    }
    return map;
  }, [members]);

  const messageById = useMemo(() => {
    const map = new Map<string, ChatMessage>();
    for (const m of messages) {
      map.set(m.id, m);
    }
    return map;
  }, [messages]);

  // First unread message id when opening the chat
  const firstUnreadMessageId = useMemo(() => {
    if (!readBaselineCaptured || !user || !initialLastReadAt) return null;
    const readTs = new Date(initialLastReadAt).getTime();
    if (Number.isNaN(readTs)) return null;
    const found = messages.find(
      (m) => m.sender_id !== user.id && new Date(m.created_at).getTime() > readTs
    );
    return found?.id ?? null;
  }, [initialLastReadAt, messages, readBaselineCaptured, user]);

  // Latest my message id for Seen / Delivered indicator in 1-to-1 chats
  const latestMyMessageId = useMemo(() => {
    if (!user) return null;
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].sender_id === user.id && !messages[i].clientStatus) {
        return messages[i].id;
      }
    }
    return null;
  }, [messages, user]);

  const otherLastReadAt = otherUser ? otherReadAtMap[otherUser.user_id] ?? null : null;

  const scrollToBottom = useCallback((smooth = true) => {
    const el = scrollContainerRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: smooth ? 'smooth' : 'auto',
    });
    setShowScrollLatest(false);
    isNearBottomRef.current = true;
  }, []);

  useEffect(() => {
    if (loading || messages.length === 0) return;

    if (!initialScrolledRef.current) {
      initialScrolledRef.current = true;
      window.requestAnimationFrame(() => scrollToBottom(false));
      return;
    }

    if (isNearBottomRef.current) {
      window.requestAnimationFrame(() => scrollToBottom(true));
    }
  }, [loading, messages.length, scrollToBottom]);

  const handleScroll = async () => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const nearBottom = distanceFromBottom < 140;
    isNearBottomRef.current = nearBottom;
    setShowScrollLatest(distanceFromBottom > 200);

    if (el.scrollTop < 60 && hasMoreOlder && !loadingOlder) {
      const prevScrollHeight = el.scrollHeight;
      const loaded = await loadOlder();
      if (loaded) {
        window.requestAnimationFrame(() => {
          const nextEl = scrollContainerRef.current;
          if (nextEl) {
            nextEl.scrollTop = nextEl.scrollHeight - prevScrollHeight;
          }
        });
      }
    }
  };

  const handleJumpToMessage = (messageId: string) => {
    const target = msgRefs.current[messageId];
    if (!target) {
      showToast('Original message is further up in history.', 'info');
      return;
    }
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedMsgId(messageId);
    window.setTimeout(() => {
      setHighlightedMsgId((curr) => (curr === messageId ? null : curr));
    }, 1500);
  };

  const handleDraftChange = (value: string) => {
    setDraft(value);
    if (!editingMsg) {
      notifyTyping(Boolean(value.trim()));
    }
    const ta = textareaRef.current;
    if (ta) {
      ta.style.height = 'auto';
      ta.style.height = `${Math.min(96, ta.scrollHeight)}px`;
    }
  };

  const handleSendText = async (e?: FormEvent) => {
    e?.preventDefault();
    const trimmed = draft.trim();
    if (!trimmed) return;

    if (editingMsg) {
      const targetId = editingMsg.id;
      setEditingMsg(null);
      setDraft('');
      if (textareaRef.current) textareaRef.current.style.height = 'auto';
      await editMessage(targetId, trimmed);
      return;
    }

    const replyId = replyingTo?.id ?? null;
    setDraft('');
    setReplyingTo(null);
    setEmojiOpen(false);
    notifyTyping(false);
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
    }
    isNearBottomRef.current = true;
    await sendMessage({ body: trimmed, replyTo: replyId });
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendText();
    }
  };

  const handlePickImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!isImageFile(file)) {
      showToast('Pick a JPG, PNG, or WebP image.', 'error');
      return;
    }

    try {
      const { src, revoke } = await readFileAsObjectOrDataUrl(file);
      try {
        const { blob, previewUrl } = await compressChatImage(src);
        const replyId = replyingTo?.id ?? null;
        setReplyingTo(null);
        isNearBottomRef.current = true;
        await sendMessage({ mediaBlob: blob, localPreviewUrl: previewUrl, replyTo: replyId });
      } finally {
        revoke();
      }
    } catch (err) {
      console.error('UPLOAD_ERROR', err);
      showToast('Could not send that photo. Try another one.', 'error');
    }
  };

  const handleSendVoice = async (blob: Blob, seconds: number, mimeType: string) => {
    const replyId = replyingTo?.id ?? null;
    setReplyingTo(null);
    isNearBottomRef.current = true;
    await sendMessage({
      audioBlob: blob,
      audioSeconds: seconds,
      audioMimeType: mimeType,
      replyTo: replyId,
    });
  };

  // Lightbox pinch & swipe-down handlers
  const handleLightboxTouchStart = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      pinchDistRef.current = Math.hypot(dx, dy);
    } else if (e.touches.length === 1 && lightboxScale <= 1.05) {
      lightboxSwipeStartYRef.current = e.touches[0].clientY;
    }
  };

  const handleLightboxTouchMove = (e: TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && pinchDistRef.current) {
      const dx = e.touches[0].clientX - e.touches[1].clientX;
      const dy = e.touches[0].clientY - e.touches[1].clientY;
      const dist = Math.hypot(dx, dy);
      const ratio = dist / pinchDistRef.current;
      pinchDistRef.current = dist;
      setLightboxScale((s) => Math.max(1, Math.min(3.5, s * ratio)));
    } else if (e.touches.length === 1 && lightboxSwipeStartYRef.current !== null && lightboxScale <= 1.05) {
      const dy = e.touches[0].clientY - lightboxSwipeStartYRef.current;
      if (dy > 0) setLightboxDragY(Math.min(200, dy));
    }
  };

  const handleLightboxTouchEnd = () => {
    pinchDistRef.current = null;
    if (lightboxDragY > 90) {
      setLightboxUrl(null);
      setLightboxScale(1);
    }
    setLightboxDragY(0);
    lightboxSwipeStartYRef.current = null;
  };

  const handleViewMatchProfile = async () => {
    if (!datingMatch || !isSupabaseConfigured) return;
    setDatingMenuOpen(false);
    setLoadingMatchProfile(true);
    try {
      const [{ data: dp }, { data: prof }] = await Promise.all([
        supabase
          .from('dating_profiles')
          .select('headline, about, interests, photos, intent')
          .eq('user_id', datingMatch.other_id)
          .maybeSingle(),
        supabase
          .from('profiles')
          .select('county')
          .eq('id', datingMatch.other_id)
          .maybeSingle(),
      ]);

      const photos = Array.isArray(dp?.photos)
        ? dp.photos.map(String).filter(Boolean)
        : datingMatch.photo
        ? [datingMatch.photo]
        : [];

      setMatchProfileModal({
        user_id: datingMatch.other_id,
        username: datingMatch.username,
        display_name: datingMatch.display_name,
        age_years: datingMatch.age_years ?? 18,
        county: prof?.county ? String(prof.county) : null,
        headline: dp?.headline ? String(dp.headline) : datingMatch.headline,
        about: dp?.about ? String(dp.about) : null,
        interests: Array.isArray(dp?.interests) ? dp.interests.map(String) : [],
        photos,
        intent: dp?.intent ? String(dp.intent) : null,
        avatar_url: datingMatch.avatar_url,
        super_liked_me: false,
      });
    } catch {
      navigate(`/profile/${datingMatch.other_id}`);
    } finally {
      setLoadingMatchProfile(false);
    }
  };

  const handleConfirmShareWhatsapp = async () => {
    if (!user || !isSupabaseConfigured || whatsappBusy) return;
    setWhatsappBusy(true);
    try {
      const { data: contactRow } = await supabase
        .from('contacts')
        .select('whatsapp')
        .eq('user_id', user.id)
        .maybeSingle();

      const wa = contactRow?.whatsapp ? String(contactRow.whatsapp).trim() : '';
      setConfirmWhatsappOpen(false);

      if (!wa) {
        showToast('Add your WhatsApp number in Profile → Edit profile first 📱', 'info');
        return;
      }

      isNearBottomRef.current = true;
      await sendMessage({ body: `My WhatsApp: ${wa}` });
      showToast('WhatsApp shared in chat 📱', 'success');
    } catch {
      showToast('Could not read your WhatsApp number right now.', 'error');
    } finally {
      setWhatsappBusy(false);
    }
  };

  const handleConfirmUnmatch = async () => {
    if (!datingMatch || !isSupabaseConfigured || unmatchBusy) return;
    setUnmatchBusy(true);
    try {
      const { error: unmatchErr } = await supabase.rpc('dating_unmatch', {
        mid: datingMatch.match_id,
      });
      if (unmatchErr) throw unmatchErr;
      setConfirmUnmatchOpen(false);
      notifyInboxRefresh();
      showToast('Unmatched cleanly.', 'info');
      navigate('/dating?tab=matches', { replace: true });
    } catch {
      showToast('Could not unmatch right now.', 'error');
    } finally {
      setUnmatchBusy(false);
    }
  };

  const handleSubmitDatingReport = async () => {
    if (!user || !datingMatch || !isSupabaseConfigured || reportBusy) return;
    setReportBusy(true);
    try {
      const { error: repErr } = await supabase.from('reports').insert({
        reporter_id: user.id,
        target_user_id: datingMatch.other_id,
        reason: reportReason,
      });
      if (repErr) throw repErr;
      setReportOpen(false);
      showToast('Report submitted. Thanks for keeping Dating safe.', 'success');
    } catch {
      showToast('Could not submit report right now.', 'error');
    } finally {
      setReportBusy(false);
    }
  };

  const actionMsgMyReaction = actionTargetMsg && user
    ? (reactionsByMsg[actionTargetMsg.id] ?? []).find((r) => r.user_id === user.id)?.emoji ?? null
    : null;

  return (
    <MobileShell>
      <div className="flex h-dvh sm:h-[calc(100dvh-2rem)] flex-col overflow-hidden">
        {/* Header */}
        <header className="flex h-14 shrink-0 items-center justify-between border-b border-black/6 dark:border-white/8 bg-[#F6F6FA]/95 dark:bg-[#0B0B12]/95 px-3 backdrop-blur-md">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() => navigate('/chats')}
              aria-label="Back to chats"
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <ArrowLeft size={20} />
            </button>

            <button
              type="button"
              onClick={() => {
                if (isGroup) setGroupInfoOpen(true);
                else if (datingMatch) handleViewMatchProfile();
                else if (otherUser) navigate(`/profile/${otherUser.user_id}`);
              }}
              className="flex min-h-[44px] min-w-0 items-center gap-2.5 text-left cursor-pointer"
            >
              {isGroup ? (
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-white">
                  <Users size={17} />
                </div>
              ) : (
                <ChatHeaderAvatar
                  userId={otherUser?.user_id || datingMatch?.other_id}
                  src={datingMatch?.photo || otherUser?.avatar_url}
                  name={title}
                  isActive={Boolean(otherPresence?.isActiveNow)}
                />
              )}
              <div className="min-w-0">
                <div className="flex items-center gap-1">
                  <p className="truncate font-display text-sm font-bold leading-tight">
                    {metaLoading ? 'Loading...' : title}
                  </p>
                  {!isGroup && otherUser?.is_verified && <VerifiedBadge size={13} />}
                  {datingMatch && (
                    <span className="shrink-0 text-xs" aria-label="Dating match">
                      💘
                    </span>
                  )}
                </div>
                {typingUsers.length > 0 ? (
                  <TypingIndicator
                    names={typingUsers.map((t) => t.name)}
                    isGroup={isGroup}
                  />
                ) : isGroup ? (
                  <p className="text-[11px] text-[#76768C] dark:text-[#9898B0] tabular-nums">
                    {members.length} members · Tap for info
                  </p>
                ) : datingMatch ? (
                  <p className="text-[11px] text-[#EC4899] font-semibold">
                    {otherPresence ? `${otherPresence.label} · ` : ''}Dating match
                  </p>
                ) : otherPresence ? (
                  <p
                    className={`text-[11px] font-medium ${
                      otherPresence.isActiveNow
                        ? 'text-emerald-500'
                        : 'text-[#76768C] dark:text-[#9898B0]'
                    }`}
                  >
                    {otherPresence.label}
                  </p>
                ) : otherUser ? (
                  <p className="text-[11px] text-[#76768C] dark:text-[#9898B0]">
                    @{otherUser.username}
                  </p>
                ) : null}
              </div>
            </button>
          </div>

          {datingMatch && (
            <div className="relative shrink-0">
              <button
                type="button"
                onClick={() => setDatingMenuOpen((p) => !p)}
                aria-label="Dating chat options"
                className="flex h-11 w-11 items-center justify-center rounded-full text-[#525266] dark:text-[#B4B4C7] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                <MoreVertical size={20} />
              </button>

              {datingMenuOpen && (
                <>
                  <div
                    className="fixed inset-0 z-20"
                    onClick={() => setDatingMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div className="absolute right-0 top-12 z-30 w-56 overflow-hidden rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl py-1">
                    <button
                      type="button"
                      onClick={handleViewMatchProfile}
                      className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                    >
                      <UserIcon size={16} className="text-[#7C3AED]" />
                      <span>View profile</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDatingMenuOpen(false);
                        setIcebreakerOpen(true);
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                    >
                      <Sparkles size={16} className="text-[#EC4899]" />
                      <span>Play Icebreaker Game</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDatingMenuOpen(false);
                        setDateDareOpen(true);
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                    >
                      <Dices size={16} className="text-[#EC4899]" />
                      <span>Send a Date Dare</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDatingMenuOpen(false);
                        setConfirmWhatsappOpen(true);
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
                    >
                      <Phone size={16} className="text-emerald-500" />
                      <span>Share my WhatsApp</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDatingMenuOpen(false);
                        setConfirmUnmatchOpen(true);
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Ban size={16} />
                      <span>Unmatch</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDatingMenuOpen(false);
                        setReportOpen(true);
                      }}
                      className="flex min-h-[44px] w-full items-center gap-2.5 px-4 text-sm font-semibold text-amber-500 hover:bg-amber-500/10 cursor-pointer"
                    >
                      <Flag size={16} />
                      <span>Report</span>
                    </button>
                  </div>
                </>
              )}
            </div>
          )}
        </header>

        {/* Pinned Dating Safety Banner */}
        {datingMatch && (
          <div className="flex items-start gap-2 border-b border-amber-500/20 bg-amber-500/10 px-3.5 py-2 text-[11.5px] font-medium text-amber-800 dark:text-amber-200">
            <ShieldCheck size={15} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-300" />
            <p>
              Stay safe: never send money, meet in public, tell a friend where you&apos;re going.
            </p>
          </div>
        )}

        {/* Scrollable Message Thread */}
        <div
          ref={scrollContainerRef}
          onScroll={handleScroll}
          className={`relative flex-1 overflow-y-auto px-3.5 py-4 space-y-2 transition-colors ${
            activeChatTheme?.containerClass ?? ''
          }`}
        >
          {loadingOlder && (
            <div className="flex justify-center py-2">
              <Loader2 size={18} className="animate-spin text-[#EC4899]" />
            </div>
          )}

          {loading ? (
            <div className="space-y-3 pt-4">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className={`flex ${i % 2 === 0 ? 'justify-start' : 'justify-end'}`}
                >
                  <div className="h-11 w-48 animate-pulse rounded-2xl bg-black/8 dark:bg-white/10" />
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="my-10 rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-center space-y-3">
              <p className="text-sm text-rose-500 dark:text-rose-200">{error}</p>
              <GradientButton variant="secondary" fullWidth={false} onClick={reload}>
                Try again
              </GradientButton>
            </div>
          ) : messages.length === 0 ? (
            <div className="my-14 text-center space-y-3">
              <div className="space-y-1">
                <p className="font-display text-base font-bold">Start the convo 👋</p>
                <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                  Send a message, voice note, or drop a photo below.
                </p>
              </div>
              {datingMatch && (
                <button
                  type="button"
                  onClick={() => setIcebreakerOpen(true)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-brand-gradient px-4 text-xs font-bold text-white shadow-sm cursor-pointer"
                >
                  <Sparkles size={14} />
                  <span>Play an Icebreaker Game</span>
                </button>
              )}
            </div>
          ) : (
            messages.map((msg, idx) => {
              const prevMsg = messages[idx - 1];
              const nextMsg = messages[idx + 1];

              const showDateSep =
                !prevMsg || getDayKey(prevMsg.created_at) !== getDayKey(msg.created_at);

              const showNewMessagesDivider = firstUnreadMessageId === msg.id;

              const sameSenderAsPrev =
                Boolean(prevMsg) &&
                !showDateSep &&
                !showNewMessagesDivider &&
                prevMsg.sender_id === msg.sender_id &&
                new Date(msg.created_at).getTime() - new Date(prevMsg.created_at).getTime() <
                  3 * 60 * 1000;

              const sameSenderAsNext =
                Boolean(nextMsg) &&
                getDayKey(nextMsg.created_at) === getDayKey(msg.created_at) &&
                nextMsg.sender_id === msg.sender_id &&
                new Date(nextMsg.created_at).getTime() - new Date(msg.created_at).getTime() <
                  3 * 60 * 1000;

              const isMine = msg.sender_id === user?.id;
              const replyTarget = msg.reply_to ? messageById.get(msg.reply_to) : undefined;
              const replyTargetSender = replyTarget
                ? memberMap.get(replyTarget.sender_id)
                : undefined;

              let readStatus: 'seen' | 'delivered' | null = null;
              if (!isGroup && isMine && msg.id === latestMyMessageId) {
                if (
                  otherLastReadAt &&
                  new Date(otherLastReadAt).getTime() >= new Date(msg.created_at).getTime()
                ) {
                  readStatus = 'seen';
                } else {
                  readStatus = 'delivered';
                }
              }

              return (
                <div
                  key={msg.id}
                  ref={(el) => {
                    msgRefs.current[msg.id] = el;
                  }}
                  className="space-y-1"
                >
                  {showDateSep && (
                    <div className="py-2 text-center">
                      <span className="text-[11px] font-semibold text-[#76768C] dark:text-[#9898B0]">
                        {formatDateSeparator(msg.created_at)}
                      </span>
                    </div>
                  )}

                  {showNewMessagesDivider && (
                    <div className="flex items-center gap-3 py-2">
                      <span className="h-px flex-1 bg-[#EC4899]/40" />
                      <span className="text-[11px] font-bold text-[#EC4899]">New messages</span>
                      <span className="h-px flex-1 bg-[#EC4899]/40" />
                    </div>
                  )}

                  <ChatBubble
                    message={msg}
                    isMine={isMine}
                    isGroup={isGroup}
                    currentUserId={user?.id}
                    showSenderHeader={!sameSenderAsPrev}
                    showTime={!sameSenderAsNext || Boolean(readStatus)}
                    sender={memberMap.get(msg.sender_id)}
                    replyTarget={replyTarget}
                    replyTargetSender={replyTargetSender}
                    reactions={reactionsByMsg[msg.id] ?? []}
                    readStatus={readStatus}
                    highlighted={highlightedMsgId === msg.id}
                    onImageClick={(url) => {
                      setLightboxScale(1);
                      setLightboxDragY(0);
                      setLightboxUrl(url);
                    }}
                    onRetry={retryMessage}
                    onReply={(m) => {
                      setEditingMsg(null);
                      setReplyingTo(m);
                      textareaRef.current?.focus();
                    }}
                    onOpenActions={setActionTargetMsg}
                    onToggleReaction={toggleReaction}
                    onJumpToMessage={handleJumpToMessage}
                    bubbleMineClass={activeChatTheme?.bubbleMineClass}
                    bubbleOtherClass={activeChatTheme?.bubbleOtherClass}
                  />
                </div>
              );
            })
          )}
        </div>

        {/* Scroll to latest floating button */}
        {showScrollLatest && (
          <div className="pointer-events-none relative flex justify-center">
            <button
              type="button"
              onClick={() => scrollToBottom(true)}
              className="pointer-events-auto absolute bottom-3 flex min-h-[36px] items-center gap-1.5 rounded-full border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] px-3.5 py-1.5 text-xs font-semibold shadow-lg cursor-pointer"
            >
              <ArrowDown size={14} className="text-[#EC4899]" />
              <span>Scroll to latest</span>
            </button>
          </div>
        )}

        {/* Quick Emoji Picker */}
        {emojiOpen && (
          <div className="border-t border-black/6 dark:border-white/8 bg-white dark:bg-[#15151F] px-3 py-2.5">
            <div className="grid grid-cols-8 gap-1">
              {QUICK_EMOJIS.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => handleDraftChange(`${draft}${em}`)}
                  className="flex h-10 items-center justify-center rounded-xl text-xl hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Reply Banner */}
        {replyingTo && !editingMsg && (
          <ReplyPreview
            variant="composer"
            message={replyingTo}
            sender={memberMap.get(replyingTo.sender_id)}
            isOwnMessage={replyingTo.sender_id === user?.id}
            onCancel={() => setReplyingTo(null)}
          />
        )}

        {/* Editing Banner */}
        {editingMsg && (
          <div className="flex items-center justify-between gap-2.5 border-t border-black/8 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#101018] px-3.5 py-2">
            <div className="flex min-w-0 items-center gap-2">
              <Pencil size={15} className="shrink-0 text-sky-500" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold text-sky-500">Editing message</p>
                <p className="truncate text-xs text-[#525266] dark:text-[#B4B4C7]">
                  {editingMsg.body}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setEditingMsg(null);
                setDraft('');
                if (textareaRef.current) textareaRef.current.style.height = 'auto';
              }}
              aria-label="Cancel edit"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#76768C] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        )}

        {/* Input Bar */}
        <form
          onSubmit={handleSendText}
          className="shrink-0 border-t border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-2.5 py-2 pb-safe"
        >
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            onChange={handlePickImage}
            className="hidden"
          />

          <div className="flex items-end gap-1.5">
            {!voiceRecordingLockedOrActive && (
              <>
                <button
                  type="button"
                  onClick={() => setEmojiOpen((prev) => !prev)}
                  aria-label="Toggle emoji picker"
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors cursor-pointer ${
                    emojiOpen
                      ? 'bg-[#EC4899]/15 text-[#EC4899]'
                      : 'text-[#76768C] dark:text-[#9898B0] hover:bg-black/5 dark:hover:bg-white/10'
                  }`}
                >
                  <Smile size={21} />
                </button>

                {!editingMsg && (
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    aria-label="Attach image"
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#76768C] dark:text-[#9898B0] hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <ImagePlus size={21} />
                  </button>
                )}

                <textarea
                  ref={textareaRef}
                  rows={1}
                  placeholder={editingMsg ? 'Edit message...' : 'Message...'}
                  value={draft}
                  onChange={(e) => handleDraftChange(e.target.value)}
                  onKeyDown={handleKeyDown}
                  className="max-h-24 min-h-[42px] flex-1 resize-none rounded-2xl border border-black/10 dark:border-white/10 bg-[#F6F6FA] dark:bg-[#0B0B12] px-3.5 py-2.5 text-sm text-[#111118] dark:text-[#F5F5FA] placeholder:text-[#76768C] focus:border-[#EC4899] focus:outline-none"
                />
              </>
            )}

            {draft.trim() || editingMsg ? (
              <button
                type="submit"
                disabled={!draft.trim()}
                aria-label={editingMsg ? 'Save message edit' : 'Send message'}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-white shadow-brand-glow transition-opacity disabled:opacity-40 cursor-pointer"
              >
                <Send size={17} />
              </button>
            ) : (
              <VoiceRecorder
                onSendVoice={handleSendVoice}
                onRecordingStateChange={setVoiceRecordingLockedOrActive}
              />
            )}
          </div>
        </form>
      </div>

      {/* Group Info Sheet */}
      <AnimatePresence>
        {groupInfoOpen && (
          <GroupInfoSheet
            open={groupInfoOpen}
            conversationId={conversationId}
            title={title}
            members={members}
            isClassChat={isClassChat}
            classId={classId}
            onClose={() => setGroupInfoOpen(false)}
            onTitleUpdated={(nextTitle) => setTitle(nextTitle)}
            onMembersAdded={loadMeta}
          />
        )}
      </AnimatePresence>

      {/* Long-Press Message Reaction & Actions Bar */}
      <AnimatePresence>
        {actionTargetMsg && (
          <ReactionBar
            message={actionTargetMsg}
            isMine={actionTargetMsg.sender_id === user?.id}
            myReaction={actionMsgMyReaction}
            onReact={(emoji) => toggleReaction(actionTargetMsg.id, emoji)}
            onReply={() => {
              setEditingMsg(null);
              setReplyingTo(actionTargetMsg);
              textareaRef.current?.focus();
            }}
            onCopy={async () => {
              if (!actionTargetMsg.body) return;
              try {
                await navigator.clipboard.writeText(actionTargetMsg.body);
                showToast('Copied to clipboard', 'info');
              } catch {
                showToast('Could not copy text.', 'error');
              }
            }}
            onEdit={() => {
              setReplyingTo(null);
              setEditingMsg(actionTargetMsg);
              setDraft(actionTargetMsg.body || '');
              window.setTimeout(() => textareaRef.current?.focus(), 40);
            }}
            onDelete={() => setConfirmDeleteMsg(actionTargetMsg)}
            onClose={() => setActionTargetMsg(null)}
          />
        )}
      </AnimatePresence>

      {/* Fullscreen Image Lightbox with Pinch-to-Zoom & Swipe-Down-to-Close */}
      {lightboxUrl && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Image preview"
          onTouchStart={handleLightboxTouchStart}
          onTouchMove={handleLightboxTouchMove}
          onTouchEnd={handleLightboxTouchEnd}
          onClick={() => {
            if (lightboxScale <= 1.05) {
              setLightboxUrl(null);
            } else {
              setLightboxScale(1);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/94 p-4 touch-none select-none"
        >
          <button
            type="button"
            onClick={() => setLightboxUrl(null)}
            aria-label="Close image"
            className="absolute right-4 top-4 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/15 text-white hover:bg-white/25 cursor-pointer"
          >
            <X size={22} />
          </button>
          <img
            src={lightboxUrl}
            alt="Full screen attachment"
            referrerPolicy="no-referrer"
            onDoubleClick={(e) => {
              e.stopPropagation();
              setLightboxScale((s) => (s > 1.1 ? 1 : 2.2));
            }}
            onClick={(e) => e.stopPropagation()}
            style={{
              transform: `translateY(${lightboxDragY}px) scale(${lightboxScale})`,
            }}
            className="max-h-[88dvh] max-w-full rounded-2xl object-contain transition-transform duration-100"
          />
          <p className="pointer-events-none fixed bottom-6 text-center text-[11px] text-white/55">
            Pinch or double-tap to zoom · Swipe down to close
          </p>
        </div>
      )}

      {/* Delete Confirmation */}
      {confirmDeleteMsg && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Delete message"
          onClick={() => setConfirmDeleteMsg(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[340px] rounded-3xl border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl text-center"
          >
            <h2 className="font-display text-base font-bold">Delete this message?</h2>
            <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
              It will be removed from this conversation for everyone.
            </p>
            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setConfirmDeleteMsg(null)}>
                Cancel
              </GradientButton>
              <button
                type="button"
                onClick={async () => {
                  const targetId = confirmDeleteMsg.id;
                  setConfirmDeleteMsg(null);
                  await deleteMessage(targetId);
                }}
                className="min-h-[48px] w-full rounded-full bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-500 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Date Dare & Icebreaker Sheets */}
      <AnimatePresence>
        {dateDareOpen && datingMatch && (
          <DateDareSheet
            matchOtherId={datingMatch.other_id}
            matchName={datingMatch.display_name}
            onSendChatText={async (text) => {
              isNearBottomRef.current = true;
              await sendMessage({ body: text });
            }}
            onClose={() => setDateDareOpen(false)}
          />
        )}
        {icebreakerOpen && datingMatch && (
          <DatingIcebreakerSheet
            matchName={datingMatch.display_name}
            onSendChatText={async (text) => {
              isNearBottomRef.current = true;
              await sendMessage({ body: text });
            }}
            onClose={() => setIcebreakerOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Match Dating Profile Modal */}
      {(matchProfileModal || loadingMatchProfile) && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Match dating profile"
          onClick={() => !loadingMatchProfile && setMatchProfileModal(null)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88dvh] w-full max-w-[460px] flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border-t sm:border border-black/10 dark:border-white/12 bg-white dark:bg-[#15151F] shadow-2xl"
          >
            {loadingMatchProfile || !matchProfileModal ? (
              <div className="flex h-60 items-center justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-[#EC4899]" />
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-black/6 dark:border-white/8 px-4 py-3">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold truncate">
                      {matchProfileModal.display_name}, {matchProfileModal.age_years}
                    </h3>
                    <p className="text-xs text-[#76768C] dark:text-[#9898B0]">
                      {matchProfileModal.county ? `${matchProfileModal.county} · ` : ''}
                      {getIntentLabel(matchProfileModal.intent)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setMatchProfileModal(null)}
                    aria-label="Close match profile"
                    className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                  {matchProfileModal.headline && (
                    <p className="font-display text-base font-bold">{matchProfileModal.headline}</p>
                  )}

                  {matchProfileModal.about && (
                    <p className="text-sm leading-relaxed text-[#525266] dark:text-[#B4B4C7]">
                      {matchProfileModal.about}
                    </p>
                  )}

                  {matchProfileModal.interests.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {matchProfileModal.interests.map((interest) => (
                        <span
                          key={interest}
                          className="rounded-full border border-[#EC4899]/30 bg-[#EC4899]/10 px-3 py-1 text-xs font-semibold"
                        >
                          {interest}
                        </span>
                      ))}
                    </div>
                  )}

                  {matchProfileModal.photos.map((url, idx) => (
                    <img
                      key={`${url}-${idx}`}
                      src={url}
                      alt={`${matchProfileModal.display_name} photo ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full rounded-2xl object-cover aspect-[3/4] bg-black/10"
                    />
                  ))}

                  <GradientButton
                    variant="secondary"
                    onClick={() => {
                      const uid = matchProfileModal.user_id;
                      setMatchProfileModal(null);
                      navigate(`/profile/${uid}`);
                    }}
                  >
                    View social profile
                  </GradientButton>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Share WhatsApp Confirmation */}
      {confirmWhatsappOpen && datingMatch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share WhatsApp number"
          onClick={() => setConfirmWhatsappOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-3xl border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl text-center"
          >
            <h2 className="font-display text-base font-bold">
              Share your WhatsApp with {datingMatch.display_name}?
            </h2>
            <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
              Only share your number when you feel comfortable. This posts your saved WhatsApp number in this chat.
            </p>
            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setConfirmWhatsappOpen(false)}>
                Cancel
              </GradientButton>
              <GradientButton onClick={handleConfirmShareWhatsapp} loading={whatsappBusy}>
                Share number
              </GradientButton>
            </div>
          </div>
        </div>
      )}

      {/* Unmatch Confirmation */}
      {confirmUnmatchOpen && datingMatch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Confirm unmatch"
          onClick={() => setConfirmUnmatchOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[360px] rounded-3xl border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl text-center"
          >
            <h2 className="font-display text-base font-bold">
              Unmatch {datingMatch.display_name}?
            </h2>
            <p className="text-xs text-[#525266] dark:text-[#B4B4C7]">
              This removes the match and deletes this conversation. You can&apos;t undo this.
            </p>
            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setConfirmUnmatchOpen(false)}>
                Cancel
              </GradientButton>
              <button
                type="button"
                disabled={unmatchBusy}
                onClick={handleConfirmUnmatch}
                className="min-h-[48px] w-full rounded-full bg-rose-600 px-5 text-sm font-semibold text-white hover:bg-rose-500 disabled:opacity-60 cursor-pointer"
              >
                {unmatchBusy ? 'Unmatching...' : 'Unmatch'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Match Modal */}
      {reportOpen && datingMatch && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report match"
          onClick={() => setReportOpen(false)}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm sm:p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] rounded-t-3xl sm:rounded-3xl border-t sm:border border-white/12 bg-white dark:bg-[#15151F] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold">
                Report {datingMatch.display_name}
              </h3>
              <button
                type="button"
                onClick={() => setReportOpen(false)}
                aria-label="Close report dialog"
                className="flex h-10 w-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X size={18} />
              </button>
            </div>

            <div className="space-y-2">
              {DATING_REPORT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setReportReason(r)}
                  className={`flex min-h-[44px] w-full items-center rounded-2xl border px-4 text-sm font-medium cursor-pointer ${
                    reportReason === r
                      ? 'border-[#EC4899] bg-[#EC4899]/10 text-[#EC4899]'
                      : 'border-black/10 dark:border-white/10'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>

            <div className="flex gap-2.5">
              <GradientButton variant="secondary" onClick={() => setReportOpen(false)}>
                Cancel
              </GradientButton>
              <GradientButton onClick={handleSubmitDatingReport} loading={reportBusy}>
                Submit report
              </GradientButton>
            </div>
          </div>
        </div>
      )}
    </MobileShell>
  );
}

function ChatHeaderAvatar({
  userId,
  src,
  name,
  isActive,
}: {
  userId?: string | null;
  src?: string | null;
  name: string;
  isActive: boolean;
}) {
  const style = useProfileStyle(userId);
  return (
    <AvatarRing
      src={src}
      name={name}
      size="sm"
      ringStyle={style.ring_style}
      isActive={isActive}
    />
  );
}
