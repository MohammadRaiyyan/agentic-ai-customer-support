/**
 * LESSON 4: the agent loop (the harness).   Run: pnpm lesson:4
 *
 * Mental model: an agent = a model + tools + a LOOP.
 * Lesson 3 was one round. Put it in a loop and let the model decide when it is
 * finished, and you have an agent. Read src/agent/harness.ts next to this.
 */
import { runAgentLoop } from '../agent/harness';
import { supportTools } from '../agent/tools';

// Needs several steps: list the orders, pick the right ones, look each up, then add.
const question = 'Which of my orders have not arrived yet, and how much have I spent on delivered orders in total?';

const result = await runAgentLoop({
  history: [{ role: 'user', parts: [{ text: question }] }],
  systemInstruction: 'You are the support assistant for Northwind Goods. Look up every fact with a tool. Amounts are in cents; answer in USD.',
  tools: supportTools.filter((tool) => ['list_orders', 'get_order'].includes(tool.name)),
  ctx: { customerEmail: 'alice@example.com' },
  maxSteps: 6,
  onEvent: (event) => console.log(`  [step ${event.step}] ${event.kind}`, JSON.stringify(event).slice(0, 160)),
});

console.log(`\nAnswer (${result.steps} model calls, stop: ${result.stopReason}):\n${result.text}`);
