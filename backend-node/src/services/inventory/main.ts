import 'reflect-metadata';
import { bootstrapMicroservice } from '../../common/http';
import { createInventoryModule, defaultInventoryConfig } from './inventory.module';

async function main() {
  const config = defaultInventoryConfig();
  const AppModule = createInventoryModule(config);
  await bootstrapMicroservice(AppModule, config);
}

main().catch((err) => {
  console.error('[AUTO360.Inventory.API] Fatal startup error:', err);
  process.exit(1);
});
