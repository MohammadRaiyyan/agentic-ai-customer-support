import z from "zod";
import { defineTool } from "./tool";
import { db } from "../db";
import { orders } from "../db/schema";
import { and, eq } from "drizzle-orm";
import { retrieve } from "../rag/retrieve";

export const listOrders = defineTool({
  name: "list_orders",
  description:
    "List the current customer's orders. Use this first when no order id is given.",
  schema: z.object({}),
  async execute(_args, ctx) {
    return db
      .select()
      .from(orders)
      .where(eq(orders.customerEmail, ctx.customerEmail));
  },
});
export const getOrder = defineTool({
  name: "get_order",
  description: "Get one order by id: item, status and total in cents.",
  schema: z.object({
    orderId: z.string().describe("Order id such as ORD-1001"),
  }),
  async execute({ orderId }, ctx) {
    const [order] = await db
      .select()
      .from(orders)
      .where(
        and(
          eq(orders.id, orderId),
          eq(orders.customerEmail, ctx.customerEmail),
        ),
      );
    if (!order) throw new Error(`No order ${orderId} found for this customer.`);
    return order;
  },
});

export const searchKnowledgeBase = defineTool({
  name: "search_knowledge_base",
  description:
    "Search policy documents (returns, refunds, shipping, warranty). Use before any policy answer.",
  schema: z.object({
    query: z.string().describe("A short, specific search query"),
  }),
  async execute({ query }) {
    return retrieve(query);
  },
});

export const supportTools = [listOrders, getOrder,searchKnowledgeBase];
