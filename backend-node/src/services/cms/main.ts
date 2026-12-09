import 'reflect-metadata';
import { bootstrapMicroservice } from '../../common/http';
import { createCmsModule, defaultCmsConfig } from './cms.module';

async function main() {
  const config = defaultCmsConfig();
  const AppModule = createCmsModule(config);
  await bootstrapMicroservice(AppModule, config);
}

main().catch((err) => {
  console.error('[AUTO360.Cms.API] Fatal startup error:', err);
  process.exit(1);
});
