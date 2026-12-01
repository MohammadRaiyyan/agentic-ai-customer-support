import "dotenv/config";
import z from "zod";

export const env = z.object({
    GEMINI_API_KEY: z.string().nonempty(),
    DATABASE_URL:z.url(),
    GEMINI_MODEL:z.string().nonempty().default("gemini-3.8-flash"),
    EMBEDDING_MODEL:z.string().nonempty().default("gemini-embedding-001"),
    PORT:z.coerce.number().default(3000)
}).parse(process.env);