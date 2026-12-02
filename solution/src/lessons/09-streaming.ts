/**
 * LESSON 9: streaming.   Run: pnpm solution:lesson:9
 *
 * Mental model: streaming changes WHEN the user sees the text, not WHAT the model
 * produces. The same turn arrives in pieces; you forward the pieces and still
 * rebuild the whole turn for history.
 */
import { ThinkingLevel } from '@google/genai';
import { MODELS } from '../gemini';
import { generate } from '../llm';

const question = 'Explain in about 80 words why a support agent should confirm the amount before refunding.';

async function run(label: string, thinkingLevel?: ThinkingLevel) {
  const started = Date.now();
  let firstTextAt: number | undefined;
  let chunks = 0;

  console.log(`\n--- ${label} ---`);
  const result = await generate({
    models: [MODELS.agent, MODELS.fallback],
    contents: question,
    config: thinkingLevel ? { thinkingConfig: { thinkingLevel } } : undefined,
    onText: (delta) => {
      firstTextAt ??= Date.now() - started;
      chunks++;
      process.stdout.write(delta); // each piece appears the moment it arrives
    },
  });

  console.log(`\n\n${chunks} chunks, ${result.totalTokens} tokens, rebuilt into ${result.content?.parts?.length} part(s)`);
  console.log(`first text after ${firstTextAt} ms, finished after ${Date.now() - started} ms`);
}

// Streaming only helps once the model starts writing. Time spent thinking is silent.
await run('default thinking');
await run('low thinking', ThinkingLevel.LOW);
