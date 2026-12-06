import { config as loadEnv } from 'dotenv';
import path from 'node:path';
import { createPrismaClient } from '../shared/prisma/client.js';
import { runSeed } from './seed.js';

// Repository-root .env is the single source of configuration.
loadEnv({ path: path.resolve(import.meta.dirname, '../../../../.env') });

async function main(): Promise<void> {
  const prisma = createPrismaClient();
  try {
    const report = await runSeed(prisma, {
      bootstrapEmail: process.env.BOOTSTRAP_ADMIN_EMAIL,
      bootstrapPassword: process.env.BOOTSTRAP_ADMIN_PASSWORD,
    });
    console.log(JSON.stringify({ seed: 'ok', ...report }));
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err: Error) => {
  console.error(JSON.stringify({ seed: 'failed', error: err.message }));
  process.exit(1);
});
