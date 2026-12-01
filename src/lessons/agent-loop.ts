import { runAgentLoop } from "../agent/harness";
import { supportTools } from "../agent/tools";

const result = await runAgentLoop({
  history: [
    {
      role: "user",
      parts: [
        {
          // text: "Which orders have not arrived, and what did I spend in total?",
          text: "Tell me about my order ORD-2001"
        },
      ],
    },
  ],
  systemInstruction:
    "You are support for Northwind Goods. Look up every fact with a tool.",
  tools: supportTools,
  ctx: { customerEmail: "alice@example.com" },
});

console.log("Result: ",result)
