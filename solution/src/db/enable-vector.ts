import { sql } from 'drizzle-orm';
import { db } from './index';

// pgvector must exist before drizzle-kit can create a vector(768) column.
await db.execute(sql`CREATE EXTENSION IF NOT EXISTS vector`);
console.log('pgvector extension enabled.');
