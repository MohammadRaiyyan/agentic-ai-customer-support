import type { FunctionDeclaration } from '@google/genai';
import { z } from 'zod';

/**
 * Trusted facts about the request. They come from YOUR code (auth/session),
 * never from the model. The model cannot change who the customer is.
 */
export interface ToolContext {
  customerEmail: string;
}

/** A tool = a description the model reads + a schema it must satisfy + code that you run. */
export interface Tool<S extends z.ZodType = z.ZodType> {
  name: string;
  description: string;
  schema: S;
  execute(args: z.infer<S>, ctx: ToolContext): Promise<unknown>;
  /** Return true to pause the run until a human approves this exact call. */
  needsApproval?(args: z.infer<S>, ctx: ToolContext): boolean | Promise<boolean>;
}

export function defineTool<S extends z.ZodType>(tool: Tool<S>): Tool<S> {
  return tool;
}

/** Convert our tool into the JSON the Gemini API expects. The zod schema is the single source of truth. */
export function toDeclaration(tool: Tool): FunctionDeclaration {
  const { $schema: _ignored, ...jsonSchema } = z.toJSONSchema(tool.schema);
  return { name: tool.name, description: tool.description, parametersJsonSchema: jsonSchema };
}
