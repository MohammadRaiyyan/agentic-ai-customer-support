/**
 * LESSON 1: the raw model call.   Run: pnpm lesson:1
 *
 * Mental model: the model is a pure function.  text in -> text out.
 * It has no memory, no database, and it cannot DO anything.
 * Everything else in this project is code we wrap around this one call.
 */
import { z } from 'zod';
import { ai, MODEL } from '../gemini';

const complaint = 'My headphones from order ORD-1001 arrived broken and I need my money back TODAY.';

// 1. A plain call. Fluent, but it invents a policy it has never seen and cannot look up the order.
const first = await ai.models.generateContent({
  model: MODEL,
  contents: complaint,
  config: { systemInstruction: 'You are the support assistant for Northwind Goods, an online shop. Be brief.' },
});
console.log('1. plain call ->', first.text);

// 2. Proof that it is stateless: a second call knows nothing about the first.
const second = await ai.models.generateContent({ model: MODEL, contents: 'Which order did I just mention?' });
console.log('\n2. no memory  ->', second.text);

// 3. "Memory" is just you sending the earlier turns again.
const third = await ai.models.generateContent({
  model: MODEL,
  contents: [
    { role: 'user', parts: [{ text: complaint }] },
    { role: 'model', parts: [{ text: first.text ?? '' }] },
    { role: 'user', parts: [{ text: 'Which order did I just mention?' }] },
  ],
});
console.log('\n3. replayed   ->', third.text);

// 4. Structured output: make the model fill a schema so your CODE can route the ticket.
const ticket = z.object({
  intent: z.enum(['refund', 'shipping', 'warranty', 'other']),
  orderId: z.string().nullable(),
  urgency: z.enum(['low', 'medium', 'high']),
});
const fourth = await ai.models.generateContent({
  model: MODEL,
  contents: complaint,
  config: { responseMimeType: 'application/json', responseJsonSchema: z.toJSONSchema(ticket) },
});
console.log('\n4. structured ->', ticket.parse(JSON.parse(fourth.text ?? '{}')));
