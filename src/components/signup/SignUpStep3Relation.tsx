import { RefreshCw, ShieldAlert } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { isSupabaseConfigured, supabase } from '../../lib/supabase';
import type { RelationOption, SignUpFormData } from '../../lib/types';
import { Chip } from '../Chip';
import { GradientButton } from '../GradientButton';

interface Props {
  form: SignUpFormData;
  error?: string;
  onChange: (patch: Partial<SignUpFormData>) => void;
}

function describeRelationFetchError(err: { code?: string; message?: string }): string {
  const msg = (err.message || '').toLowerCase();
  const code = err.code || '';

  if (msg.includes('invalid api key') || msg.includes('apikey') || msg.includes('jwt')) {
    return 'Your Supabase URL or anon key looks invalid. Double-check src/lib/supabase.ts or your Secrets.';
  }
  if (code === '42501' || msg.includes('permission denied') || msg.includes('row-level security')) {
    return 'Permission denied reading relation_options. Make sure your Part 1 SQL allows public SELECT on relation_options.';
  }
  if (code === '42P01' || msg.includes('does not exist')) {
    return 'The relation_options table was not found in Supabase. Make sure you ran the Part 1 SQL script.';
  }
  if (msg.includes('fetch') || msg.includes('network')) {
    return 'Network error reaching Supabase. Check your Project URL and internet connection.';
  }
  return `Could not load relation options (${err.message || 'unknown error'}).`;
}

export function SignUpStep3Relation({ form, error, onChange }: Props) {
  const [options, setOptions] = useState<RelationOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadOptions = useCallback(async () => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      setLoadError(
        'Supabase is not connected yet. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in Secrets, or paste them into src/lib/supabase.ts.'
      );
      return;
    }

    setLoading(true);
    setLoadError(null);
    try {
      const { data, error: fetchError } = await supabase
        .from('relation_options')
        .select('id, label, emoji, adult_only')
        .order('label', { ascending: true });

      if (fetchError) {
        setLoadError(describeRelationFetchError(fetchError));
        return;
      }

      setOptions(data ?? []);
    } catch (err) {
      setLoadError(
        describeRelationFetchError({
          message: err instanceof Error ? err.message : 'Network or unexpected error',
        })
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOptions();
  }, [loadOptions]);

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <h1 className="font-display text-2xl font-bold tracking-tight">
          Who are you to Theophilux? 💜
        </h1>
        <p className="text-sm text-[#525266] dark:text-[#B4B4C7]">
          Pick the one badge that describes your connection best.
        </p>
      </div>

      {!form.isAdult && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-black/8 dark:border-white/10 bg-white dark:bg-[#15151F] px-3.5 py-2.5 text-xs text-[#525266] dark:text-[#B4B4C7]">
          <ShieldAlert size={16} className="mt-0.5 shrink-0 text-[#F59E0B]" aria-hidden="true" />
          <span>Options marked 18+ only are locked for accounts under 18.</span>
        </div>
      )}

      {loading ? (
        <div className="grid grid-cols-2 gap-2.5" aria-busy="true" aria-label="Loading options">
          {Array.from({ length: 10 }).map((_, idx) => (
            <div
              key={idx}
              className="h-[54px] animate-pulse rounded-2xl bg-black/5 dark:bg-white/6"
            />
          ))}
        </div>
      ) : loadError ? (
        <div className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-4 space-y-3 text-center">
          <p className="text-sm text-rose-600 dark:text-rose-200">{loadError}</p>
          <GradientButton variant="secondary" fullWidth={false} onClick={loadOptions}>
            <span className="inline-flex items-center gap-1.5">
              <RefreshCw size={15} />
              Try again
            </span>
          </GradientButton>
        </div>
      ) : options.length === 0 ? (
        <div className="rounded-2xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#15151F] p-5 text-center text-sm text-[#525266] dark:text-[#B4B4C7]">
          No options found in <code className="font-mono">relation_options</code> yet. Make sure you
          ran the SQL seed script and allowed SELECT access for anon users.
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5">
          {options.map((opt, idx) => {
            const optionId = String(opt.id);
            const isLocked = Boolean(opt.adult_only) && !form.isAdult;
            const isSelected = form.relationId === optionId;
            return (
              <Chip
                key={optionId}
                emoji={opt.emoji || '✨'}
                label={opt.label}
                selected={isSelected}
                disabled={isLocked}
                lockedNote={isLocked ? '18+ only' : undefined}
                colorIndex={idx}
                onClick={() => {
                  if (isLocked) return;
                  onChange({ relationId: optionId, relationOption: opt });
                }}
              />
            );
          })}
        </div>
      )}

      {error && (
        <p className="text-xs font-medium text-rose-500 dark:text-rose-400" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
