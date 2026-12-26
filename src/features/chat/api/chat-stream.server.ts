import 'server-only';

import { ChatGoogleGenerativeAI } from '@langchain/google-genai';

import {
  createGeminiEmbedder,
  expandNeighborChunks,
  verifyDocumentSearch,
} from '@/features/admin-documents/server';
import { getServerEnv } from '@/shared/config/env.server';

import {
  buildGeneralPrompt,
  buildQueryClassificationPrompt,
  buildRagPrompt,
  NO_CONTEXT_ANSWER,
  parseQueryIntent,
  toSourceCitations,
  type ConversationMessage,
} from '../model/rag-prompt';

export const GEMINI_CHAT_MODEL = 'gemini-3.5-flash-lite';

function extractChunkText(content: unknown): string {
  if (typeof content === 'string') {
    return content;
  }
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === 'string' ? part : (part as { text?: string }).text ?? ''))
      .join('');
  }
  return '';
}

export function createRagAnswerStream(
  question: string,
  history: ConversationMessage[] = [],
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();

  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (payload: Record<string, unknown>) => {
        controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
      };

      try {
        const { geminiApiKey } = getServerEnv();
        const classifier = new ChatGoogleGenerativeAI({
          apiKey: geminiApiKey,
          model: GEMINI_CHAT_MODEL,
          temperature: 0,
        });

        const classificationResult = await classifier.invoke(
          buildQueryClassificationPrompt(question, history),
        );
        const intent = parseQueryIntent(extractChunkText(classificationResult.content));

        const model = new ChatGoogleGenerativeAI({
          apiKey: geminiApiKey,
          model: GEMINI_CHAT_MODEL,
          temperature: intent === 'general' ? 0.5 : 0.2,
          streaming: true,
        });

        if (intent === 'general') {
          send({ type: 'sources', sources: [] });
          const prompt = buildGeneralPrompt(question, history);
          const stream = await model.stream(prompt);

          for await (const chunk of stream) {
            const text = extractChunkText(chunk.content);
            if (text) {
              send({ type: 'token', content: text });
            }
          }

          send({ type: 'done' });
          return;
        }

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

        const prompt = buildRagPrompt(question, expandedMatches, history);
        const stream = await model.stream(prompt);

        for await (const chunk of stream) {
          const text = extractChunkText(chunk.content);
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
