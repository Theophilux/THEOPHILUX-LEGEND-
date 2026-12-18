import { useNavigate } from 'react-router-dom';
import { useToast } from '../hooks/useToast';
import { isSupabaseConfigured, supabase } from '../lib/supabase';

interface RichTextProps {
  text: string;
  allowLinks?: boolean;
  inverted?: boolean;
  className?: string;
  onNavigate?: () => void;
}

const TOKEN_REGEX = /(https?:\/\/[^\s]+|#[a-zA-Z0-9_]+|@[a-zA-Z0-9_.]+)/g;

export function RichText({
  text,
  allowLinks = false,
  inverted = false,
  className = '',
  onNavigate,
}: RichTextProps) {
  const navigate = useNavigate();
  const { showToast } = useToast();

  const parts = text.split(TOKEN_REGEX);

  const handleMentionClick = async (usernameRaw: string) => {
    const cleanUsername = usernameRaw.slice(1).toLowerCase();
    if (!cleanUsername) return;

    if (!isSupabaseConfigured) {
      navigate(`/search?q=${encodeURIComponent(cleanUsername)}`);
      onNavigate?.();
      return;
    }

    try {
      const { data } = await supabase
        .from('profiles')
        .select('id')
        .ilike('username', cleanUsername)
        .maybeSingle();

      if (data?.id) {
        onNavigate?.();
        navigate(`/profile/${String(data.id)}`);
      } else {
        showToast(`@${cleanUsername} not found`, 'info');
      }
    } catch {
      showToast(`Could not open @${cleanUsername}`, 'error');
    }
  };

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        if (!part) return null;

        if (part.startsWith('#') && part.length > 1) {
          const tag = part.slice(1).toLowerCase();
          return (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onNavigate?.();
                navigate(`/hashtag/${encodeURIComponent(tag)}`);
              }}
              className={`font-semibold hover:underline cursor-pointer ${
                inverted ? 'text-white underline decoration-white/60' : 'text-[#EC4899]'
              }`}
            >
              {part}
            </button>
          );
        }

        if (part.startsWith('@') && part.length > 1) {
          return (
            <button
              key={idx}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                handleMentionClick(part);
              }}
              className={`font-semibold hover:underline cursor-pointer ${
                inverted
                  ? 'text-white underline decoration-white/60'
                  : 'text-[#7C3AED] dark:text-[#A78BFA]'
              }`}
            >
              {part}
            </button>
          );
        }

        if (allowLinks && /^https?:\/\//i.test(part)) {
          return (
            <a
              key={idx}
              href={part}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              className={`font-medium underline break-all ${
                inverted ? 'text-white' : 'text-sky-500'
              }`}
            >
              {part}
            </a>
          );
        }

        return <span key={idx}>{part}</span>;
      })}
    </span>
  );
}
