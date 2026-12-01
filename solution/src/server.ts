import { asc, eq } from 'drizzle-orm';
import express, { type ErrorRequestHandler } from 'express';
import { z } from 'zod';
import { chat, decideApproval } from './agent/support-agent';
import { db } from './db';
import { agentSteps, approvals } from './db/schema';
import { env } from './env';

const app = express();
app.use(express.json({ limit: '100kb' }));

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// ---------- Customer side ----------

const chatBody = z.object({
  message: z.string().min(1),
  conversationId: z.uuid().optional(),
  // In a real app this comes from your auth middleware (session / JWT), not from the body.
  customerEmail: z.email(),
});

app.post('/chat', async (req, res) => {
  const body = chatBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: z.prettifyError(body.error) });
    return;
  }
  res.json(await chat(body.data));
});

// ---------- Staff side (protect these with staff-only auth in a real app) ----------

/** The review queue: every tool call waiting for a human. */
app.get('/approvals', async (_req, res) => {
  const pending = await db
    .select({ id: approvals.id, conversationId: approvals.conversationId, call: approvals.call, createdAt: approvals.createdAt })
    .from(approvals)
    .where(eq(approvals.status, 'pending'))
    .orderBy(asc(approvals.createdAt));
  res.json(pending);
});

const decisionBody = z.object({ approved: z.boolean(), decidedBy: z.string().min(1) });

app.post('/approvals/:id/decision', async (req, res) => {
  const id = z.uuid().safeParse(req.params.id);
  const body = decisionBody.safeParse(req.body);
  if (!id.success || !body.success) {
    res.status(400).json({ error: 'Send { "approved": true|false, "decidedBy": "name" } to a valid approval id.' });
    return;
  }
  res.json(await decideApproval(id.data, body.data.approved, body.data.decidedBy));
});

/** See exactly what the agent did during one run: guardrails, model calls, tool calls, approvals. */
app.get('/runs/:runId/trace', async (req, res) => {
  const runId = z.uuid().safeParse(req.params.runId);
  if (!runId.success) {
    res.status(400).json({ error: 'runId must be a UUID' });
    return;
  }
  const steps = await db
    .select({ kind: agentSteps.kind, payload: agentSteps.payload, createdAt: agentSteps.createdAt })
    .from(agentSteps)
    .where(eq(agentSteps.runId, runId.data))
    .orderBy(asc(agentSteps.id));
  res.json({ runId: runId.data, steps });
});

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: err instanceof Error ? err.message : 'Internal error' });
};
app.use(onError);

app.listen(env.PORT, () => console.log(`Agent API listening on http://localhost:${env.PORT}`));
