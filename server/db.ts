import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from "@shared/schema";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new Pool({ 
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 10000,
  maxUses: 7500,
  allowExitOnIdle: false
});

// Add pool error handling
pool.on('error', (err) => {
  console.error('Unexpected error on idle database client', err);
  // Don't exit the process, just log the error
});

// Basic startup checks to surface DB issues early
void (async () => {
  try {
    const client = await pool.connect();
    try {
      await client.query('select 1');
      await client.query('CREATE EXTENSION IF NOT EXISTS "pgcrypto";');
      const { rows } = await client.query<{ table: string | null }>(
        "SELECT to_regclass('public.users') as table",
      );
      if (!rows[0]?.table) {
        console.error('Database schema missing: users table not found. Run `npm run db:push` to initialize the database.');
      }
    } finally {
      client.release();
    }
  } catch (err) {
    console.error('Database initialization error', err);
  }
})();

export const db = drizzle(pool, { schema });
