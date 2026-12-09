import 'reflect-metadata';
import { bootstrapMicroservice } from '../../common/http';
import { createAppointmentModule, defaultAppointmentConfig } from './appointment.module';

async function main() {
  const config = defaultAppointmentConfig();
  const AppModule = createAppointmentModule(config);
  await bootstrapMicroservice(AppModule, config);
}

main().catch((err) => {
  console.error('[AUTO360.Appointment.API] Fatal startup error:', err);
  process.exit(1);
});
