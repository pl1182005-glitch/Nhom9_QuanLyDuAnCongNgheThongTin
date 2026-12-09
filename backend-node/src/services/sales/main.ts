import 'reflect-metadata';
import { bootstrapMicroservice } from '../../common/http';
import { createSalesModule, defaultSalesConfig } from './sales.module';

async function main() {
  const config = defaultSalesConfig();
  const AppModule = createSalesModule(config);
  await bootstrapMicroservice(AppModule, config);
}

main().catch((err) => {
  console.error('[AUTO360.Sales.API] Fatal startup error:', err);
  process.exit(1);
});
