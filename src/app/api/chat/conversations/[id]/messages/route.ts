import { NextResponse } from 'next/server';

import type { SourceCitation } from '@/entities/chat';
import { getCurrentUserSession } from '@/features/auth/server';
import { saveConversationTurn } from '@/features/chat/server';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getCurrentUserSession();
  if (!session) {
    return NextResponse.json(
      { error: '로그인이 필요합니다.' },
      { status: 401 },
    );
  }

  const { id } = await context.params;
  if (!id) {
    return NextResponse.json(
      { error: '유효하지 않은 대화 ID입니다.' },
      { status: 400 },
    );
  }

  try {
    const body = (await request.json().catch(() => null)) as {
      userContent?: unknown;
      assistantContent?: unknown;
      sources?: unknown;
      followUpSuggestions?: unknown;
    } | null;

    const userContent =
      typeof body?.userContent === 'string' ? body.userContent.trim() : '';
    const assistantContent =
      typeof body?.assistantContent === 'string'
        ? body.assistantContent.trim()
        : '';

    if (!userContent || !assistantContent) {
      return NextResponse.json(
        { error: '저장할 질문과 답변 내용이 필요합니다.' },
        { status: 400 },
      );
    }

    const sources = Array.isArray(body?.sources)
      ? (body.sources as SourceCitation[])
      : [];
    const followUpSuggestions = Array.isArray(body?.followUpSuggestions)
      ? (body.followUpSuggestions.filter(
          (item): item is string => typeof item === 'string',
        ) as string[])
      : [];

    const saved = await saveConversationTurn({
      userId: session.userId,
      conversationId: id,
      userContent,
      assistantContent,
      sources,
      followUpSuggestions,
    });

    if (!saved) {
      return NextResponse.json(
        { error: '대화 세션을 찾을 수 없습니다.' },
        { status: 404 },
      );
    }

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : '대화 메시지를 저장하지 못했습니다.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
