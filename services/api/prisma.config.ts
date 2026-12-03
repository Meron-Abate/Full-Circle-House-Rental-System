import { config as loadEnv } from 'dotenv';
import { defineConfig, env } from 'prisma/config';

// The single .env lives at the repository root; load it for Prisma CLI commands.
loadEnv({ path: '../../.env' });

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
  },
  datasource: {
    url: env('DATABASE_URL'),
  },
});
