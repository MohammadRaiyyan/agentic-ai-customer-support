import { drizzle } from 'drizzle-orm/neon-http';
import { env } from '../env';
import * as schema from './schema';

if (!env.DATABASE_URL) throw new Error('DATABASE_URL is not set. Add your Neon connection string to .env');

/**
 * Drizzle over Neon's HTTP driver: each query is one HTTPS request, no pool to manage.
 * casing: 'snake_case' maps customerEmail in TypeScript to customer_email in Postgres.
 */
export const db = drizzle(env.DATABASE_URL, { schema, casing: 'snake_case' });
