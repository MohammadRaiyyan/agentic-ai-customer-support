import z from "zod";
import { defineTool } from "./tool";
import { db } from "../db";
import { orders } from "../db/schema";
import { and, eq } from "drizzle-orm";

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

export const supportTools = [listOrders, getOrder];
