import { FunctionDeclaration } from "@google/genai";
import z from "zod"

export interface ToolContext {
  customerEmail:string
}

export interface Tool<S extends z.ZodType = z.ZodType> {
  name: string
  description: string,
  schema: S,
  execute(args:z.infer<S>,ctx:ToolContext):Promise<unknown>
}

export const defineTool = <S extends z.ZodType>(tool:Tool<S>) => tool;

export const toDeclaration = (tool: Tool): FunctionDeclaration => {
  const { $schema, ...jsonSchema } = z.toJSONSchema(tool.schema);
  return {
    name: tool.name,
    description: tool.description,
    parametersJsonSchema: jsonSchema
  }
}
