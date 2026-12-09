import 'reflect-metadata';
import { bootstrapMicroservice } from '../../common/http';
import { createConfiguratorModule, defaultConfiguratorConfig } from './configurator.module';

async function main() {
  const config = defaultConfiguratorConfig();
  const AppModule = createConfiguratorModule(config);
  await bootstrapMicroservice(AppModule, config);
}

main().catch((err) => {
  console.error('[AUTO360.Configurator.API] Fatal startup error:', err);
  process.exit(1);
});
