import "dotenv/config";
import cron from "node-cron";
import { createApp } from "./app";
import { runBookingReminders } from "./routes/webhooks";

const port = Number(process.env.PORT || 5000);
const app = createApp();

if (process.env.ENABLE_CRON !== "false") {
  cron.schedule("0 * * * *", async () => {
    try {
      const sent = await runBookingReminders();
      if (sent > 0) {
        console.log(`[Cron] Sent ${sent} booking reminder email(s).`);
      }
    } catch (err) {
      console.error("[Cron] Reminder job failed:", err);
    }
  });
}

app.listen(port, () => {
  console.log(`CoWorkMysore backend listening on http://localhost:${port}`);
});
