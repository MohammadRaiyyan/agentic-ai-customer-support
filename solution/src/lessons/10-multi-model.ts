/**
 * LESSON 10: multi-model routing.   Run: pnpm solution:lesson:10
 *
 * Mental model: models are staff with different salaries. Give the cheap, fast one
 * the simple, frequent jobs and keep the expensive one for work that needs it.
 * A tiny classification call decides which, and a fallback covers outages.
 */
import { checkInput } from '../agent/guardrails';
import { MODELS } from '../gemini';
import { generate } from '../llm';

console.log('Models in play:', MODELS, '\n');

const messages = [
  'Hi! Where is my order ORD-1003?',
  'What is your return window?',
  'My desk arrived damaged, I want a refund for it and also to know if the warranty covers the motor.',
];

for (const message of messages) {
  const started = Date.now();
  const verdict = await checkInput(message); // runs on the fast model
  const route = verdict.allowed ? verdict.complexity : 'blocked';
  const models = route === 'simple' ? [MODELS.fast, MODELS.agent] : [MODELS.agent, MODELS.fallback];
  console.log(`${route.padEnd(8)} -> ${route === 'blocked' ? '-' : models[0]}   (classified in ${Date.now() - started} ms)\n   "${message}"`);
}

// Fallback: the first model name is wrong on purpose, so the call moves on to the next one.
const result = await generate({ models: ['this-model-does-not-exist', MODELS.fast], contents: 'Reply with the single word: ok' });
console.log(`\nfallback demo answered with ${result.model}: ${result.text.trim()}`);
