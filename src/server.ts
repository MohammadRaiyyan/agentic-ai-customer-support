import express, { Request, Response } from "express";
import { chat, ChatSchema } from "./agent/support-agent";
import z, { ZodError } from "zod";
import { env } from "./env";

const app = express();

app.use(express.json());

app.post("/chat", async (req: Request, response: Response) => {
  const body = ChatSchema.parse(req.body);
  return response.json(await chat(body));
})

app.use((error: unknown, _req: Request, res: Response) => {
  if (error instanceof ZodError) {
    res.status(400).json({ error: z.prettifyError(error) });
    return;
  }
  res.status(500).json({ error: "Internal server error"});
})

app.listen(env.PORT, () => {
  console.log(`Agent API is live one PORT:${env.PORT}`)
})
