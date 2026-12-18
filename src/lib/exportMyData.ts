import { APP_VERSION } from './config';
import { supabase } from './supabase';

export async function exportMyData(userId: string, email?: string | null): Promise<void> {
  const [
    profileRes,
    contactsRes,
    postsRes,
    commentsRes,
    followsRes,
    messagesRes,
    submissionsRes,
  ] = await Promise.all([
    supabase.from('profiles').select('*').eq('id', userId).maybeSingle(),
    supabase.from('contacts').select('*').eq('user_id', userId).maybeSingle(),
    supabase
      .from('posts')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('comments')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
    supabase
      .from('follows')
      .select('*')
      .or(`follower_id.eq.${userId},following_id.eq.${userId}`),
    supabase
      .from('messages')
      .select('*')
      .eq('sender_id', userId)
      .order('created_at', { ascending: false })
      .limit(1000),
    supabase
      .from('challenge_submissions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false }),
  ]);

  const payload = {
    exported_at: new Date().toISOString(),
    app: 'Theophilux Connect',
    app_version: APP_VERSION,
    account: {
      id: userId,
      email: email ?? null,
    },
    profile: profileRes.data ?? null,
    contacts: contactsRes.data ?? null,
    posts: postsRes.data ?? [],
    comments: commentsRes.data ?? [],
    follows: followsRes.data ?? [],
    messages: messagesRes.data ?? [],
    challenge_submissions: submissionsRes.data ?? [],
  };

  const json = JSON.stringify(payload, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = 'theophilux-connect-data.json';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
