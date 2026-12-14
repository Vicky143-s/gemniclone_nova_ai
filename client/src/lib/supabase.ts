import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AuthUser, Chat } from '../types';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY || '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

let client: SupabaseClient | null = null;

export function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured) return null;
  if (!client) {
    client = createClient(supabaseUrl, supabaseAnonKey);
  }
  return client;
}

export async function getCurrentSupabaseUser(): Promise<AuthUser | null> {
  const sb = getSupabaseClient();
  if (!sb) return null;
  const { data } = await sb.auth.getUser();
  if (!data.user) return null;
  return { id: data.user.id, email: data.user.email || 'Signed-in user' };
}

export async function fetchRemoteChats(userId: string): Promise<Chat[]> {
  const sb = getSupabaseClient();
  if (!sb) return [];

  const { data, error } = await sb
    .from('nova_conversations')
    .select('id, title, created_at, updated_at, messages')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(60);

  if (error || !data) {
    throw new Error(error?.message || 'Failed to load remote conversations.');
  }

  return data.map((row) => ({
    id: row.id,
    title: row.title || 'New conversation',
    createdAt: new Date(row.created_at).getTime(),
    updatedAt: new Date(row.updated_at).getTime(),
    messages: Array.isArray(row.messages) ? row.messages : [],
  }));
}

export async function upsertRemoteChat(userId: string, chat: Chat): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;
  if (chat.messages.length === 0 && chat.title === 'New conversation') return;

  const cleanMessages = chat.messages.map((m) => ({
    id: m.id,
    role: m.role,
    text: m.text,
    createdAt: m.createdAt,
    imageName: m.imageName,
    imageMimeType: m.imageMimeType,
    sources: m.sources,
    queries: m.queries,
    searched: m.searched,
    model: m.model,
    isError: m.isError,
  }));

  const { error } = await sb.from('nova_conversations').upsert(
    {
      id: chat.id,
      user_id: userId,
      title: chat.title,
      messages: cleanMessages,
      created_at: new Date(chat.createdAt || Date.now()).toISOString(),
      updated_at: new Date(chat.updatedAt || Date.now()).toISOString(),
    },
    { onConflict: 'id' },
  );

  if (error) {
    throw new Error(error.message);
  }
}

export async function deleteRemoteChat(userId: string, chatId: string): Promise<void> {
  const sb = getSupabaseClient();
  if (!sb) return;

  const { error } = await sb
    .from('nova_conversations')
    .delete()
    .eq('id', chatId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }
}
