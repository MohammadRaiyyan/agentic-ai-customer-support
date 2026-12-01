import type { Content, FunctionCall, Part } from '@google/genai';
import { bigserial, index, integer, jsonb, pgTable, text, timestamp, uuid, vector } from 'drizzle-orm/pg-core';

const createdAt = () => timestamp({ withTimezone: true }).notNull().defaultNow();

// --- Memory: the conversation the harness replays to the model on every turn ---
export const conversations = pgTable('conversations', {
  id: uuid().primaryKey().defaultRandom(),
  customerEmail: text().notNull(),
  createdAt: createdAt(),
});

export const messages = pgTable(
  'messages',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    conversationId: uuid()
      .notNull()
      .references(() => conversations.id, { onDelete: 'cascade' }),
    content: jsonb().$type<Content>().notNull(), // one Gemini Content: { role, parts }
    createdAt: createdAt(),
  },
  (t) => [index('messages_conversation_idx').on(t.conversationId, t.id)],
);

// --- Trace: every step of every run, so you can see what the agent did and why ---
export const agentSteps = pgTable(
  'agent_steps',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    runId: uuid().notNull(),
    conversationId: uuid(),
    kind: text().notNull(),
    payload: jsonb().notNull(),
    createdAt: createdAt(),
  },
  (t) => [index('agent_steps_run_idx').on(t.runId, t.id)],
);

// --- Human in the loop: a risky tool call parked until a person decides ---
export const approvals = pgTable('approvals', {
  id: uuid().primaryKey().defaultRandom(),
  conversationId: uuid()
    .notNull()
    .references(() => conversations.id, { onDelete: 'cascade' }),
  runId: uuid().notNull(),
  call: jsonb().$type<FunctionCall>().notNull(), // the tool call the model proposed: { id, name, args }
  completedParts: jsonb().$type<Part[]>().notNull(), // results of other tools from the same turn
  status: text({ enum: ['pending', 'approved', 'rejected'] }).notNull().default('pending'),
  decidedBy: text(),
  createdAt: createdAt(),
  decidedAt: timestamp({ withTimezone: true }),
});

// --- RAG: text chunks plus their embedding vectors (pgvector) ---
export const chunks = pgTable(
  'chunks',
  {
    id: bigserial({ mode: 'number' }).primaryKey(),
    source: text().notNull(),
    chunkIndex: integer().notNull(),
    content: text().notNull(),
    embedding: vector({ dimensions: 768 }).notNull(),
  },
  (t) => [index('chunks_embedding_idx').using('hnsw', t.embedding.op('vector_cosine_ops'))],
);

// --- Business data the tools act on ---
export const orders = pgTable('orders', {
  id: text().primaryKey(),
  customerEmail: text().notNull(),
  item: text().notNull(),
  status: text({ enum: ['processing', 'shipped', 'delivered'] }).notNull(),
  totalCents: integer().notNull(),
  createdAt: createdAt(),
});

export const refunds = pgTable('refunds', {
  id: bigserial({ mode: 'number' }).primaryKey(),
  orderId: text()
    .notNull()
    .references(() => orders.id),
  amountCents: integer().notNull(),
  reason: text().notNull(),
  createdAt: createdAt(),
});
