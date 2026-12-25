import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { authRouter } from "./routes/auth";
import { publicRouter } from "./routes/public";
import { checkoutRouter } from "./routes/checkout";
import { accountRouter } from "./routes/account";
import { adminRouter } from "./routes/admin";
import { handleRazorpayWebhook, handleRemindersCron } from "./routes/webhooks";

export function createApp() {
  const app = express();
  const allowedOrigin = process.env.FRONTEND_URL || "http://localhost:5173";

  app.set("trust proxy", 1);

  app.use(
    cors({
      origin(origin, callback) {
        // Allow same-origin/non-browser calls (e.g. Razorpay webhooks, curl) and strictly FRONTEND_URL for browsers
        if (!origin || origin === allowedOrigin) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );

  // Mount Razorpay webhook with raw body BEFORE express.json() so HMAC signature uses exact raw payload
  app.post(
    "/api/webhooks/razorpay",
    express.raw({ type: "application/json" }),
    handleRazorpayWebhook
  );

  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, service: "coworkmysore-backend" });
  });

  app.get("/api/cron/reminders", handleRemindersCron);

  app.use("/api/auth", authRouter);
  app.use("/api", publicRouter);
  app.use("/api", checkoutRouter);
  app.use("/api", accountRouter);
  app.use("/api", adminRouter);

  app.use((_req, res) => {
    res.status(404).json({ error: "API route not found" });
  });

  return app;
}
