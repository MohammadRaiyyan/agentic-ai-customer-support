import { Content } from "@google/genai";
import { db } from "../db";
import { conversations, messages } from "../db/schema";
import { and, desc, eq } from "drizzle-orm";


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
    .where(eq(messages.conversationId, conversationId)).orderBy(desc(messages.id)).limit(HISTORY_LIMIT);
  return rows.reverse().map(row=> row.content)
}

export async function saveMessages(conversationId:string,turns:Content[]) {
  await db.insert(messages).values(turns.map((content=>({conversationId,content}))))
}
