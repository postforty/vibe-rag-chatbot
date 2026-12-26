import { NextResponse } from 'next/server';

import { getCurrentUserSession } from '@/features/auth/server';
import {
  createConversation,
  listConversations,
} from '@/features/chat/server';

export async function GET() {
  const session = await getCurrentUserSession();
  if (!session) {
    return NextResponse.json(
      { error: '로그인이 필요합니다.' },
      { status: 401 },
    );
  }

  try {
    const conversations = await listConversations(session.userId);
    return NextResponse.json({ conversations });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : '대화 이력을 불러오지 못했습니다.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const session = await getCurrentUserSession();
  if (!session) {
    return NextResponse.json(
      { error: '로그인이 필요합니다.' },
      { status: 401 },
    );
  }

  try {
    const body = (await request.json().catch(() => ({}))) as { title?: unknown };
    const title = typeof body.title === 'string' ? body.title : undefined;
    const conversation = await createConversation(session.userId, title);
    return NextResponse.json({ conversation }, { status: 201 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : '대화 세션을 생성하지 못했습니다.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
