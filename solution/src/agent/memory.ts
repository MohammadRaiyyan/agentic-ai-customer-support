import type { Content } from '@google/genai';
import { and, desc, eq } from 'drizzle-orm';
import { db } from '../db';
import { conversations, messages } from '../db/schema';

/**
 * MEMORY: the model remembers nothing between calls. "Memory" is the harness
 * saving messages in Postgres and replaying them into the next request.
 */

const HISTORY_LIMIT = 40;

export async function getOrCreateConversation(conversationId: string | undefined, customerEmail: string): Promise<string> {
  if (conversationId) {
    const [found] = await db
      .select({ id: conversations.id })
      .from(conversations)
      .where(and(eq(conversations.id, conversationId), eq(conversations.customerEmail, customerEmail)));
    if (!found) throw new Error('Conversation not found.');
    return found.id;
  }
  const [created] = await db.insert(conversations).values({ customerEmail }).returning({ id: conversations.id });
  return created!.id;
}

export async function loadHistory(conversationId: string): Promise<Content[]> {
  const rows = await db
    .select({ content: messages.content })
    .from(messages)
    .where(eq(messages.conversationId, conversationId))
    .orderBy(desc(messages.id))
    .limit(HISTORY_LIMIT);
  const history = rows.reverse().map((row) => row.content);

  // Context management: when trimming old messages, never start in the middle of a
  // tool exchange. Drop from the front until we reach a real user message.
  while (history.length && !isUserText(history[0]!)) history.shift();
  return history;
}

export async function saveMessages(conversationId: string, contents: Content[]): Promise<void> {
  if (contents.length === 0) return;
  await db.insert(messages).values(contents.map((content) => ({ conversationId, content })));
}

function isUserText(content: Content): boolean {
  return content.role === 'user' && !!content.parts?.some((part) => typeof part.text === 'string');
}
