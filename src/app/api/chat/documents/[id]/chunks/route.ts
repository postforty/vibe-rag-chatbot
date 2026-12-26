import { NextResponse } from 'next/server';

import { getDocumentChunks } from '@/features/chat/server';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const { id } = await context.params;
    const documentId = id?.trim();

    if (!documentId) {
      return NextResponse.json(
        { error: '문서 ID가 필요합니다.' },
        { status: 400 },
      );
    }

    const chunks = await getDocumentChunks(documentId);
    return NextResponse.json({ chunks });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : '문서 청크를 불러오는 중 오류가 발생했습니다.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
