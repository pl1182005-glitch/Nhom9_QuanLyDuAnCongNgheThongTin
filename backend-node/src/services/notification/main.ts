import 'reflect-metadata';
import { bootstrapMicroservice } from '../../common/http';
import { createNotificationModule, defaultNotificationConfig } from './notification.module';

async function main() {
  const config = defaultNotificationConfig();
  const AppModule = createNotificationModule(config);
  await bootstrapMicroservice(AppModule, config);
}

main().catch((err) => {
  console.error('[AUTO360.Notification.API] Fatal startup error:', err);
  process.exit(1);
});
