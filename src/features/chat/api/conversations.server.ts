import 'server-only';

import type {
  ChatMessage,
  ConversationSummary,
  SourceCitation,
} from '@/entities/chat';
import { createSupabaseServerClient } from '@/shared/supabase/server';

const MAX_TITLE_LENGTH = 36;

export function buildConversationTitle(question: string): string {
  const normalized = question.replace(/\s+/g, ' ').trim();
  if (!normalized) return '새 대화';
  if (normalized.length <= MAX_TITLE_LENGTH) return normalized;
  return `${normalized.slice(0, MAX_TITLE_LENGTH).trim()}…`;
}

export async function listConversations(
  userId: string,
): Promise<ConversationSummary[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from('conversations')
    .select('id, title, created_at, updated_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(50);

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => ({
    id: row.id as string,
    title: (row.title as string) || '새 대화',
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }));
}

export async function createConversation(
  userId: string,
  title?: string,
): Promise<ConversationSummary> {
  const supabase = await createSupabaseServerClient();
  const resolvedTitle = title ? buildConversationTitle(title) : '새 대화';

  const { data, error } = await supabase
    .from('conversations')
    .insert({
      user_id: userId,
      title: resolvedTitle,
    })
    .select('id, title, created_at, updated_at')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? '대화 세션 생성에 실패했습니다.');
  }

  return {
    id: data.id as string,
    title: data.title as string,
    createdAt: data.created_at as string,
    updatedAt: data.updated_at as string,
  };
}

export async function getConversationMessages(
  userId: string,
  conversationId: string,
): Promise<ChatMessage[] | null> {
  const supabase = await createSupabaseServerClient();
  const { data: conversation, error: convError } = await supabase
    .from('conversations')
    .select('id')
    .eq('id', conversationId)
    .eq('user_id', userId)
    .maybeSingle();

  if (convError) {
    throw new Error(convError.message);
  }
  if (!conversation) {
    return null;
  }

  const { data, error } = await supabase
    .from('messages')
    .select(
      'id, conversation_id, role, content, sources, follow_up_suggestions, created_at',
    )
    .eq('conversation_id', conversationId)
    .order('created_at', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => ({
    id: row.id as string,
    conversationId: row.conversation_id as string,
    role: row.role as 'user' | 'assistant',
    content: row.content as string,
    sources: Array.isArray(row.sources) ? (row.sources as SourceCitation[]) : [],
    followUpSuggestions: Array.isArray(row.follow_up_suggestions)
      ? (row.follow_up_suggestions as string[])
      : [],
    createdAt: row.created_at as string,
  }));
}

export async function saveConversationTurn(params: {
  userId: string;
  conversationId: string;
  userContent: string;
  assistantContent: string;
  sources?: SourceCitation[];
  followUpSuggestions?: string[];
}): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { data: conversation, error: convError } = await supabase
    .from('conversations')
    .select('id')
    .eq('id', params.conversationId)
    .eq('user_id', params.userId)
    .maybeSingle();

  if (convError) {
    throw new Error(convError.message);
  }
  if (!conversation) {
    return false;
  }

  const now = new Date();
  const assistantTime = new Date(now.getTime() + 1);

  const { error: insertError } = await supabase.from('messages').insert([
    {
      conversation_id: params.conversationId,
      role: 'user',
      content: params.userContent,
      sources: [],
      follow_up_suggestions: [],
      created_at: now.toISOString(),
    },
    {
      conversation_id: params.conversationId,
      role: 'assistant',
      content: params.assistantContent,
      sources: params.sources ?? [],
      follow_up_suggestions: params.followUpSuggestions ?? [],
      created_at: assistantTime.toISOString(),
    },
  ]);

  if (insertError) {
    throw new Error(insertError.message);
  }

  const { error: updateError } = await supabase
    .from('conversations')
    .update({ updated_at: assistantTime.toISOString() })
    .eq('id', params.conversationId)
    .eq('user_id', params.userId);

  if (updateError) {
    throw new Error(updateError.message);
  }

  return true;
}

export async function deleteConversation(
  userId: string,
  conversationId: string,
): Promise<boolean> {
  const supabase = await createSupabaseServerClient();
  const { error, count } = await supabase
    .from('conversations')
    .delete({ count: 'exact' })
    .eq('id', conversationId)
    .eq('user_id', userId);

  if (error) {
    throw new Error(error.message);
  }

  return (count ?? 0) > 0;
}
