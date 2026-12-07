import 'dotenv/config';
import { setDefaultResultOrder } from 'node:dns';
import { setDefaultAutoSelectFamily } from 'node:net';
import { definePrismaConfig } from '@prisma/cli-engine';
import { defineConfig as ormConfig } from '@prisma/orm-postgres/config';

// The Prisma CLI loads this file but not src/config/db.ts, so apply the same IPv4 pin here.
// Without it, WSL2 (no IPv6 route) times out connecting to Neon.
setDefaultResultOrder('ipv4first');
setDefaultAutoSelectFamily(false);

const directUrl = (url: string) => {
  try {
    const u = new URL(url);
    if (u.hostname.endsWith('.neon.tech')) u.hostname = u.hostname.replace('-pooler.', '.');
    return u.toString();
  } catch {
    return url;
  }
};

export default definePrismaConfig({
  orm: ormConfig({
    contract: "./src/prisma/contract.prisma",
    db: {
      // Migrations go to Neon's direct (unpooled) endpoint: schema changes and the migration lock
      // shouldn't run through PgBouncer. The app itself uses the pooled DATABASE_URL (src/prisma/db.ts).
      // Neon's direct URL is the pooled one without "-pooler" in the host, so it's derived when
      // DATABASE_URL_UNPOOLED isn't set (the pooler rejects a startup option the migrator sends).
      connection: process.env['DATABASE_URL_UNPOOLED'] || directUrl(process.env['DATABASE_URL']!),
    },
  }),
});
