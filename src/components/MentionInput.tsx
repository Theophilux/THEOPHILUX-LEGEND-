import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import type { PersonSummary } from '../lib/types';
import { Avatar } from './Avatar';
import { VerifiedBadge } from './VerifiedBadge';

interface MentionInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  maxLength?: number;
  multiline?: boolean;
  rows?: number;
  id?: string;
  className?: string;
  dropdownPosition?: 'above' | 'below';
}

export function MentionInput({
  value,
  onChange,
  placeholder,
  maxLength = 500,
  multiline = false,
  rows = 3,
  id,
  className = '',
  dropdownPosition = 'above',
}: MentionInputProps) {
  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionStart, setMentionStart] = useState<number>(0);
  const [suggestions, setSuggestions] = useState<PersonSummary[]>([]);

  const detectMention = (text: string, cursorPos: number | null) => {
    const pos = cursorPos ?? text.length;
    const beforeCursor = text.slice(0, pos);
    const match = beforeCursor.match(/(?:^|\s)@([a-zA-Z0-9_.]*)$/);
    if (match) {
      const q = match[1];
      const atIndex = beforeCursor.lastIndexOf('@');
      setMentionStart(atIndex);
      setMentionQuery(q);
    } else {
      setMentionQuery(null);
      setSuggestions([]);
    }
  };

  useEffect(() => {
    if (mentionQuery === null || !isSupabaseConfigured) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        let query = supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url, county, is_verified')
          .limit(6);

        if (mentionQuery.trim().length > 0) {
          const escaped = mentionQuery.trim().replace(/[%_]/g, '');
          query = query.or(`username.ilike.%${escaped}%,display_name.ilike.%${escaped}%`);
        }

        const { data } = await query;
        if (cancelled) return;
        const rows = (data ?? []) as PersonSummary[];
        rows.sort((a, b) => Number(Boolean(b.is_verified)) - Number(Boolean(a.is_verified)));
        setSuggestions(rows);
      } catch {
        if (!cancelled) setSuggestions([]);
      }
    }, 150);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [mentionQuery]);

  const handleChange = (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const nextVal = e.target.value;
    onChange(nextVal);
    detectMention(nextVal, e.target.selectionStart);
  };

  const handleSelectSuggestion = (person: PersonSummary) => {
    const el = inputRef.current;
    const cursorPos = el?.selectionStart ?? value.length;
    const before = value.slice(0, mentionStart);
    const after = value.slice(cursorPos);
    const inserted = `@${person.username} `;
    const nextVal = `${before}${inserted}${after}`.slice(0, maxLength);
    onChange(nextVal);
    setMentionQuery(null);
    setSuggestions([]);
    window.setTimeout(() => {
      if (el) {
        el.focus();
        const nextCursor = Math.min(nextVal.length, before.length + inserted.length);
        el.setSelectionRange?.(nextCursor, nextCursor);
      }
    }, 10);
  };

  return (
    <div className="relative w-full">
      {suggestions.length > 0 && (
        <div
          className={`absolute left-0 right-0 z-40 max-h-48 overflow-y-auto rounded-2xl border border-black/10 dark:border-white/12 bg-white dark:bg-[#1C1C29] shadow-2xl divide-y divide-black/5 dark:divide-white/8 ${
            dropdownPosition === 'above' ? 'bottom-full mb-2' : 'top-full mt-2'
          }`}
        >
          {suggestions.map((person) => (
            <button
              key={person.id}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                handleSelectSuggestion(person);
              }}
              onClick={() => handleSelectSuggestion(person)}
              className="flex min-h-[44px] w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-black/5 dark:hover:bg-white/8 cursor-pointer"
            >
              <Avatar
                src={person.avatar_url}
                name={person.display_name || person.username}
                size="sm"
              />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 truncate text-xs font-bold">
                  <span className="truncate">@{person.username}</span>
                  {person.is_verified && <VerifiedBadge size={12} />}
                </p>
                <p className="truncate text-[11px] text-[#76768C] dark:text-[#9898B0]">
                  {person.display_name}
                </p>
              </div>
            </button>
          ))}
        </div>
      )}

      {multiline ? (
        <textarea
          ref={(el) => {
            inputRef.current = el;
          }}
          id={id}
          rows={rows}
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          onChange={handleChange}
          onClick={(e) => detectMention(value, e.currentTarget.selectionStart)}
          className={className}
        />
      ) : (
        <input
          ref={(el) => {
            inputRef.current = el;
          }}
          id={id}
          type="text"
          maxLength={maxLength}
          placeholder={placeholder}
          value={value}
          onChange={handleChange}
          onClick={(e) => detectMention(value, e.currentTarget.selectionStart)}
          className={className}
        />
      )}
    </div>
  );
}
