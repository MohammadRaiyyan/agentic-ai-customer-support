/**
 * LESSON 3: tool calling, done by hand, one round.   Run: pnpm lesson:3
 *
 * Mental model: the model never runs your function. It writes a REQUEST
 * ("please call get_order with orderId=ORD-1003") and stops. Your code runs it
 * against the real database and sends the result back. The model proposes, your code disposes.
 */
import type { Content, FunctionDeclaration } from '@google/genai';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { orders } from '../db/schema';
import { ai, MODEL } from '../gemini';

// Step 1. Describe the tool. The description is the model's only documentation, so write it well.
const getOrder: FunctionDeclaration = {
  name: 'get_order',
  description: 'Get the item, status and total of one order by its id.',
  parametersJsonSchema: {
    type: 'object',
    properties: { orderId: { type: 'string', description: 'Order id such as ORD-1001' } },
    required: ['orderId'],
  },
};
const config = { tools: [{ functionDeclarations: [getOrder] }] };

const history: Content[] = [{ role: 'user', parts: [{ text: 'Has my order ORD-1003 shipped yet?' }] }];

// Step 2. Call the model with the tool menu. It replies with a function call instead of text.
const first = await ai.models.generateContent({ model: MODEL, contents: history, config });
const call = first.functionCalls?.[0];
console.log('model proposed ->', JSON.stringify(call));
if (!call) {
  console.log('model answered directly ->', first.text);
  process.exit(0);
}

// Step 3. Run the real query ourselves. The model never touches the database.
const [order] = await db.select().from(orders).where(eq(orders.id, String(call.args?.orderId)));
const result = order ?? { error: 'Order not found' };
console.log('we executed    ->', result);

// Step 4. Send back: the model's own turn (unchanged) + our result. Then it can answer.
history.push(first.candidates![0]!.content!);
history.push({ role: 'user', parts: [{ functionResponse: { id: call.id, name: call.name, response: { output: result } } }] });

const second = await ai.models.generateContent({ model: MODEL, contents: history, config });
console.log('final answer   ->', second.text);
