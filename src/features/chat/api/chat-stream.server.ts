import 'server-only';

import { ChatGoogleGenerativeAI } from '@langchain/google-genai';

import {
  createGeminiEmbedder,
  expandNeighborChunks,
  verifyDocumentSearch,
} from '@/features/admin-documents/server';
import { getServerEnv } from '@/shared/config/env.server';

import {
  buildRagPrompt,
  NO_CONTEXT_ANSWER,
  toSourceCitations,
} from '../model/rag-prompt';

export const GEMINI_CHAT_MODEL = 'gemini-3.5-flash-lite';

export function createRagAnswerStream(question: string): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
      };

      try {
        const embedder = createGeminiEmbedder();
        const matches = await verifyDocumentSearch(question, embedder, {
          matchThreshold: 0.35,
          matchCount: 10,
        });

        if (matches.length === 0) {
          send({ type: 'sources', sources: [] });
          send({ type: 'token', content: NO_CONTEXT_ANSWER });
          send({ type: 'done' });
          return;
        }

        const expandedMatches = await expandNeighborChunks(matches, {
          topK: 3,
          windowSize: 1,
        });

        const sources = toSourceCitations(expandedMatches);
        send({ type: 'sources', sources });

        const { geminiApiKey } = getServerEnv();
        const model = new ChatGoogleGenerativeAI({
          apiKey: geminiApiKey,
          model: GEMINI_CHAT_MODEL,
          temperature: 0.2,
          streaming: true,
        });

        const prompt = buildRagPrompt(question, expandedMatches);
        const stream = await model.stream(prompt);

        for await (const chunk of stream) {
          const text =
            typeof chunk.content === 'string'
              ? chunk.content
              : Array.isArray(chunk.content)
                ? chunk.content
                    .map((part) => (typeof part === 'string' ? part : part.text ?? ''))
                    .join('')
                : '';

          if (text) {
            send({ type: 'token', content: text });
          }
        }

        send({ type: 'done' });
      } catch (error) {
        const message =
          error instanceof Error ? error.message : '답변 생성 중 오류가 발생했습니다.';
        send({ type: 'error', message });
      } finally {
        controller.close();
      }
    },
  });
}
