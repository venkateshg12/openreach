import 'dotenv/config';
import { setDefaultResultOrder } from 'node:dns';
import { setDefaultAutoSelectFamily } from 'node:net';
import pg from 'pg';
import postgres from '@prisma/orm-postgres/runtime';
import { contractFromJson } from '@prisma/orm-postgres/static';
import type { Contract } from './contract.d';
import contractJson from './contract.json' with { type: 'json' };

// Pin Neon connections to IPv4 before the pool exists. WSL2 and some containers have no IPv6 route,
// so Node's dual-stack race times out. Doing it here (not only in config/db.ts) covers every entry
// point that imports the pool: the API, the worker and the seed/match/find-emails scripts.
setDefaultResultOrder('ipv4first');
setDefaultAutoSelectFamily(false);

// One pool shared by the ORM and by hand-written SQL (health check, dashboard reports).
// The database is far away (about 280 ms a round trip from India to Neon's us-east-2), and opening a
// TLS connection costs about 2.5 s. pg closes idle connections after 10 s by default, which made the
// first request after a short pause slow, so idle connections are kept for 5 minutes and TCP
// keepalive stops networks from silently dropping them. Neon may still close them when the compute
// scales to zero; the 'error' handler below covers that and the pool reconnects.
export const pool = new pg.Pool({
  connectionString: process.env['DATABASE_URL']!,
  max: 10,
  idleTimeoutMillis: 5 * 60_000,
  keepAlive: true,
  connectionTimeoutMillis: 15_000,
});

// An idle connection can drop at any time, and Neon drops them when it scales to zero. Without a
// listener that 'error' event crashes the process. The pool replaces the connection on its own.
pool.on('error', (error) => {
  console.warn(`[db] idle connection lost: ${error.message}`);
});

export const contract = contractFromJson<Contract>(contractJson);

export const db = postgres({
  contract,
  pg: pool,
});

// Every model here lives in the `public` schema, so callers reach for `orm.Session`,
// `orm.User`, etc. instead of repeating `db.orm.public.<Model>` everywhere.
export const orm = db.orm.public;
