import 'reflect-metadata';
import { bootstrapMicroservice } from '../../common/http';
import { createIdentityModule, defaultIdentityConfig } from './identity.module';

async function main() {
  const config = defaultIdentityConfig();
  const AppModule = createIdentityModule(config);
  await bootstrapMicroservice(AppModule, config);
}

main().catch((err) => {
  console.error('[AUTO360.Identity.API] Fatal startup error:', err);
  process.exit(1);
});
