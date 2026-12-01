import {sql} from "drizzle-orm";
import { db } from "./index";

await db.execute(sql`CREATE EXTENSION IF NOT EXISTS vector`)