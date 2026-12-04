import { prisma } from './client';
import { seedReference } from './reference';
import { seedDemo } from './demo';

async function main() {
  await seedReference();
  if (process.argv.includes('--demo') || process.env.SEED_DEMO === 'true') await seedDemo();
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
