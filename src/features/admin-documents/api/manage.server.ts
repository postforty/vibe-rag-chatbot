import 'server-only';

import { createSupabaseAdminClient } from '@/shared/supabase/server';

import type { TextEmbedder } from './embedder.server';

export interface AdminDocumentSummary {
  id: string;
  sourceType: string;
  status: string;
  title: string;
  category: string;
  department: string;
  version: string;
  referenceDate: string;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface SearchMatchChunk {
  id: string;
  documentId: string;
  title: string;
  content: string;
  section: string | null;
  page: number | null;
  similarity: number;
}

export async function listAdminDocuments(
  query?: string,
): Promise<AdminDocumentSummary[]> {
  const supabase = createSupabaseAdminClient();
  let builder = supabase
    .from('documents')
    .select(
      'id, source_type, status, title, category, department, version, reference_date, error_message, created_at, updated_at',
    )
    .order('created_at', { ascending: false });

  const trimmed = query?.trim();
  if (trimmed) {
    builder = builder.or(`title.ilike.%${trimmed}%,category.ilike.%${trimmed}%`);
  }

  const { data, error } = await builder;
  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row) => ({
    id: row.id as string,
    sourceType: row.source_type as string,
    status: row.status as string,
    title: row.title as string,
    category: row.category as string,
    department: row.department as string,
    version: row.version as string,
    referenceDate: row.reference_date as string,
    errorMessage: (row.error_message as string | null) ?? null,
    createdAt: row.created_at as string,
    updatedAt: row.updated_at as string,
  }));
}

export async function deleteAdminDocument(documentId: string): Promise<void> {
  const supabase = createSupabaseAdminClient();
  const { error } = await supabase
    .from('documents')
    .delete()
    .eq('id', documentId);

  if (error) {
    throw new Error(error.message);
  }
}

export async function verifyDocumentSearch(
  question: string,
  embedder: TextEmbedder,
  options?: { matchThreshold?: number; matchCount?: number },
): Promise<SearchMatchChunk[]> {
  const trimmed = question.trim();
  if (!trimmed) {
    return [];
  }

  const [queryEmbedding] = await embedder.embedTexts([trimmed]);
  if (!queryEmbedding || queryEmbedding.length === 0) {
    return [];
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.rpc('match_document_chunks', {
    query_embedding: queryEmbedding,
    match_threshold: options?.matchThreshold ?? 0.5,
    match_count: options?.matchCount ?? 5,
  });

  if (error) {
    throw new Error(error.message);
  }

  return (data ?? []).map((row: Record<string, unknown>) => ({
    id: row.id as string,
    documentId: row.document_id as string,
    title: row.title as string,
    content: row.content as string,
    section: (row.section as string | null) ?? null,
    page: (row.page as number | null) ?? null,
    similarity: Number(row.similarity ?? 0),
  }));
}

export async function expandNeighborChunks(
  matches: SearchMatchChunk[],
  options?: { topK?: number; windowSize?: number },
): Promise<SearchMatchChunk[]> {
  if (matches.length === 0) {
    return [];
  }

  const topK = options?.topK ?? 3;
  const windowSize = options?.windowSize ?? 1;
  const targets = matches.slice(0, topK);
  const targetIds = targets.map((item) => item.id);

  const supabase = createSupabaseAdminClient();
  const { data: targetRows, error: targetError } = await supabase
    .from('document_chunks')
    .select('id, document_id, chunk_index')
    .in('id', targetIds);

  if (targetError || !targetRows || targetRows.length === 0) {
    return matches;
  }

  const docIndexRanges = new Map<string, Set<number>>();
  const targetById = new Map<string, SearchMatchChunk>();
  for (const item of targets) {
    targetById.set(item.id, item);
  }

  for (const row of targetRows) {
    const docId = row.document_id as string;
    const chunkIndex = Number(row.chunk_index);
    if (!Number.isFinite(chunkIndex)) {
      continue;
    }
    let indices = docIndexRanges.get(docId);
    if (!indices) {
      indices = new Set<number>();
      docIndexRanges.set(docId, indices);
    }
    for (let offset = -windowSize; offset <= windowSize; offset++) {
      const idx = chunkIndex + offset;
      if (idx >= 0) {
        indices.add(idx);
      }
    }
  }

  const neighborMap = new Map<string, Map<number, string>>();
  await Promise.all(
    Array.from(docIndexRanges.entries()).map(async ([docId, indexSet]) => {
      const indices = Array.from(indexSet).sort((a, b) => a - b);
      const { data: rows, error } = await supabase
        .from('document_chunks')
        .select('chunk_index, content')
        .eq('document_id', docId)
        .in('chunk_index', indices)
        .order('chunk_index', { ascending: true });

      if (error || !rows) {
        return;
      }

      const contentByIndex = new Map<number, string>();
      for (const row of rows) {
        contentByIndex.set(Number(row.chunk_index), row.content as string);
      }
      neighborMap.set(docId, contentByIndex);
    }),
  );

  const indexById = new Map<string, number>();
  for (const row of targetRows) {
    indexById.set(row.id as string, Number(row.chunk_index));
  }

  return matches.map((match) => {
    const centerIndex = indexById.get(match.id);
    const contentByIndex = neighborMap.get(match.documentId);
    if (centerIndex === undefined || !contentByIndex) {
      return match;
    }

    const parts: string[] = [];
    for (let offset = -windowSize; offset <= windowSize; offset++) {
      const text = contentByIndex.get(centerIndex + offset);
      if (text) {
        parts.push(text);
      }
    }

    if (parts.length === 0) {
      return match;
    }

    return {
      ...match,
      content: parts.join('\n\n'),
    };
  });
}
