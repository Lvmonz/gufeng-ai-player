import { neon } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-http";
import { drizzle as drizzleNodePg } from "drizzle-orm/node-postgres";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema";

export type AppDb = PgDatabase<PgQueryResultHKT, typeof schema>;

function isNeonUrl(url: string): boolean {
  return url.includes("neon.tech") || url.includes("neon-http");
}

function createDb(): AppDb {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error("DATABASE_URL is not configured");
  }
  if (isNeonUrl(url)) {
    const sql = neon(url);
    return drizzleNeon(sql, { schema }) as unknown as AppDb;
  }
  const pool = new Pool({
    connectionString: url,
    max: 10,
  });
  return drizzleNodePg(pool, { schema }) as unknown as AppDb;
}

let _db: AppDb | null = null;

/** Lazily instantiate PostgreSQL (node-postgres or Neon HTTP) Drizzle client. */
export function getDb(): AppDb {
  if (!_db) {
    _db = createDb();
  }
  return _db;
}
