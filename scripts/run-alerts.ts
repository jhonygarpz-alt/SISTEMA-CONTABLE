/** Genera notificaciones de vencimientos (para cron del sistema operativo). */
import { runAlerts } from "../src/lib/services/alerts";
runAlerts()
  .then((r) => console.log("✓ Alertas", r))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => process.exit(0));
