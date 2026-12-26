import 'server-only';

import { createSupabaseAdminClient } from '@/shared/supabase/server';

export interface DocumentChunkItem {
  id: string;
  chunkIndex: number;
  content: string;
}

export async function getDocumentChunks(
  documentId: string,
): Promise<DocumentChunkItem[]> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from('document_chunks')
    .select('id, chunk_index, content')
    .eq('document_id', documentId)
    .order('chunk_index', { ascending: true });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => ({
    id: row.id as string,
    chunkIndex: row.chunk_index as number,
    content: row.content as string,
  }));
}
