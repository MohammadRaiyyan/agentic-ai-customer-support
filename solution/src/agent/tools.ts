import { and, desc, eq, sum } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db';
import { orders, refunds } from '../db/schema';
import { retrieve } from '../rag/retrieve';
import { defineTool, type Tool } from './tool';

const AUTO_REFUND_LIMIT_CENTS = 5000;

/** Tool guardrail: always scoped to the signed-in customer, whatever id the model asks for. */
async function findOrder(orderId: string, customerEmail: string) {
  const [order] = await db
    .select()
    .from(orders)
    .where(and(eq(orders.id, orderId), eq(orders.customerEmail, customerEmail)));
  if (!order) throw new Error(`No order ${orderId} found for this customer.`);

  const [refunded] = await db.select({ total: sum(refunds.amountCents) }).from(refunds).where(eq(refunds.orderId, orderId));
  return { ...order, refundedCents: Number(refunded?.total ?? 0) };
}

const listOrders = defineTool({
  name: 'list_orders',
  description: "List the current customer's orders with id, item, status and total. Use this first when the customer does not give an order id.",
  schema: z.object({}),
  async execute(_args, ctx) {
    return db
      .select({ id: orders.id, item: orders.item, status: orders.status, totalCents: orders.totalCents })
      .from(orders)
      .where(eq(orders.customerEmail, ctx.customerEmail))
      .orderBy(desc(orders.createdAt));
  },
});

const getOrder = defineTool({
  name: 'get_order',
  description: 'Get one order by id, including how much has already been refunded.',
  schema: z.object({ orderId: z.string().describe('Order id such as ORD-1001') }),
  async execute({ orderId }, ctx) {
    return findOrder(orderId, ctx.customerEmail);
  },
});

const searchKnowledgeBase = defineTool({
  name: 'search_knowledge_base',
  description:
    'Search company policy documents (returns, refunds, shipping, warranty). Use this before answering any policy question. Returns text passages with their source file.',
  schema: z.object({ query: z.string().describe('A short, specific search query') }),
  async execute({ query }) {
    const hits = await retrieve(query, 4);
    return hits.length ? hits : 'No relevant passages found.';
  },
});

const createRefund = defineTool({
  name: 'create_refund',
  description:
    'Refund money for a delivered order. Only call after the customer clearly asked for a refund and you have checked the order and the refund policy.',
  schema: z.object({
    orderId: z.string(),
    amountCents: z.number().int().min(1).describe('Amount to refund, in cents'),
    reason: z.string().min(3).describe("The customer's reason, in a few words"),
  }),
  // Human in the loop: big refunds are proposed by the agent but decided by a person.
  needsApproval: ({ amountCents }) => amountCents > AUTO_REFUND_LIMIT_CENTS,
  async execute({ orderId, amountCents, reason }, ctx) {
    const order = await findOrder(orderId, ctx.customerEmail);

    // Tool guardrails: business rules enforced in code. The prompt asks; the code decides.
    if (order.status !== 'delivered') throw new Error(`Order is "${order.status}". Only delivered orders can be refunded.`);
    const remaining = order.totalCents - order.refundedCents;
    if (amountCents > remaining) throw new Error(`Amount exceeds the refundable balance of ${remaining} cents.`);

    const [refund] = await db.insert(refunds).values({ orderId, amountCents, reason }).returning({ id: refunds.id });
    return { status: 'refunded', refundId: refund?.id, amountCents };
  },
});

export const supportTools: Tool[] = [listOrders, getOrder, searchKnowledgeBase, createRefund];
