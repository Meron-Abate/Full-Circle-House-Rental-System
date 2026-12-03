import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

/** Creates a Prisma client bound to the PostgreSQL adapter. Used by the app, the seed script and tests. */
export function createPrismaClient(connectionString = process.env.DATABASE_URL): PrismaClient {
  return new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
}
