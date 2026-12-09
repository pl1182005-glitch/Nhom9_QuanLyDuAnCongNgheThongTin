import 'reflect-metadata';
import { bootstrapMicroservice } from '../../common/http';
import { createPaymentModule, defaultPaymentConfig } from './payment.module';

async function main() {
  const config = defaultPaymentConfig();
  const AppModule = createPaymentModule(config);
  await bootstrapMicroservice(AppModule, config);
}

main().catch((err) => {
  console.error('[AUTO360.Payment.API] Fatal startup error:', err);
  process.exit(1);
});
