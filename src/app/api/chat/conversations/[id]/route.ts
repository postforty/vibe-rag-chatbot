import { NextResponse } from 'next/server';

import { getCurrentUserSession } from '@/features/auth/server';
import {
  deleteConversation,
  getConversationMessages,
} from '@/features/chat/server';

export async function GET(
  _request: Request,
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
    const messages = await getConversationMessages(session.userId, id);
    if (!messages) {
      return NextResponse.json(
        { error: '대화 세션을 찾을 수 없습니다.' },
        { status: 404 },
      );
    }
    return NextResponse.json({ messages });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : '대화 메시지를 불러오지 못했습니다.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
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
    const deleted = await deleteConversation(session.userId, id);
    if (!deleted) {
      return NextResponse.json(
        { error: '대화 세션을 찾을 수 없습니다.' },
        { status: 404 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : '대화 세션을 삭제하지 못했습니다.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
