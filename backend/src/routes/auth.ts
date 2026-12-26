import crypto from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { getRequestOrigin } from "../lib/utils";
import {
  clearUserSessionCookie,
  getUserSession,
  hashOtp,
  setUserSessionCookie,
  signUserToken,
} from "../lib/auth";
import { sendOtpEmail } from "../lib/email";
import { checkRateLimit, getClientIp } from "../lib/rate-limit";
import { sendOtpSchema } from "../lib/validation";

const verifyOtpSchema = z.object({
  email: z.string().trim().email("Valid email is required").toLowerCase(),
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit verification code"),
});

export const authRouter = Router();

authRouter.get("/session", async (req, res) => {
  try {
    const session = await getUserSession(req);
    if (!session) {
      res.json({ user: null });
      return;
    }
    res.json({ user: session });
  } catch {
    res.json({ user: null });
  }
});

authRouter.post("/send-otp", async (req, res) => {
  try {
    const ip = getClientIp(req);
    const parsed = sendOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      res
        .status(400)
        .json({ error: parsed.error.issues[0]?.message || "Invalid email" });
      return;
    }

    const email = parsed.data.email;
    const rl = checkRateLimit(`otp:${ip}:${email}`, 5, 10 * 60_000);
    if (!rl.allowed) {
      res
        .status(429)
        .json({ error: "Too many OTP requests. Please wait a few minutes." });
      return;
    }

    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = hashOtp(email, code);
    const expiresAt = new Date(Date.now() + 10 * 60_000);

    await prisma.emailOtp.deleteMany({ where: { email } });
    await prisma.emailOtp.create({
      data: { email, codeHash, expiresAt },
    });

    const smtpConfigured = Boolean(
      process.env.SMTP_HOST?.trim() &&
        process.env.SMTP_USER?.trim() &&
        process.env.SMTP_PASSWORD?.trim()
    );

    const result = await sendOtpEmail(email, code);
    if (!result.sent) {
      console.error(
        `[POST /api/auth/send-otp] Failed to send OTP to ${email}: ${
          result.error || "Unknown error"
        }`
      );
      if (process.env.NODE_ENV !== "production" && !smtpConfigured) {
        console.log(`[DEV OTP - SMTP not configured] ${email}: ${code}`);
      }
      res.status(500).json({
        error: "Couldn't send the code, please try again",
      });
      return;
    }

    res.json({
      ok: true,
      message: "Verification code sent to your email.",
    });
  } catch (err) {
    console.error("POST /api/auth/send-otp error:", err);
    res.status(500).json({ error: "Failed to generate verification code." });
  }
});

authRouter.post("/verify-otp", async (req, res) => {
  try {
    const ip = getClientIp(req);
    const parsed = verifyOtpSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || "Invalid email or OTP code",
      });
      return;
    }

    const { email, code } = parsed.data;
    const rl = checkRateLimit(`verify-otp:${ip}:${email}`, 10, 10 * 60_000);
    if (!rl.allowed) {
      res.status(429).json({
        error: "Too many verification attempts. Please request a new code.",
      });
      return;
    }

    const otpRecord = await prisma.emailOtp.findFirst({
      where: { email },
      orderBy: { createdAt: "desc" },
    });

    if (!otpRecord) {
      res.status(401).json({ error: "Invalid or expired verification code." });
      return;
    }

    if (otpRecord.expiresAt < new Date()) {
      await prisma.emailOtp.deleteMany({ where: { email } });
      res.status(401).json({ error: "Verification code expired. Request a new one." });
      return;
    }

    if (otpRecord.attempts >= 5) {
      res.status(401).json({ error: "Too many incorrect attempts. Request a new code." });
      return;
    }

    const incomingHash = hashOtp(email, code);
    if (incomingHash !== otpRecord.codeHash) {
      await prisma.emailOtp.update({
        where: { id: otpRecord.id },
        data: { attempts: { increment: 1 } },
      });
      res.status(401).json({ error: "Invalid verification code." });
      return;
    }

    await prisma.emailOtp.deleteMany({ where: { email } });

    const user = await prisma.user.upsert({
      where: { email },
      update: { emailVerified: new Date() },
      create: {
        email,
        name: email.split("@")[0],
        emailVerified: new Date(),
      },
    });

    const token = await signUserToken({
      id: user.id,
      email: user.email,
      name: user.name,
    });
    setUserSessionCookie(res, token);

    res.json({
      ok: true,
      user: { id: user.id, email: user.email, name: user.name },
    });
  } catch (err) {
    console.error("POST /api/auth/verify-otp error:", err);
    res.status(500).json({ error: "Verification failed." });
  }
});

authRouter.post("/logout", (_req, res) => {
  clearUserSessionCookie(res);
  res.json({ ok: true });
});

authRouter.get("/google", (req, res) => {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const requestOrigin = getRequestOrigin(req);
  const frontendUrl =
    process.env.FRONTEND_URL || requestOrigin || "http://localhost:5173";
  const backendUrl =
    process.env.BACKEND_URL || requestOrigin || "http://localhost:5000";

  if (!clientId) {
    res.redirect(`${frontendUrl}/account?error=google_not_configured`);
    return;
  }

  const state = crypto.randomBytes(16).toString("hex");
  res.cookie("cwm_oauth_state", state, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 10 * 60 * 1000,
  });

  const redirectUri = `${backendUrl}/api/auth/google/callback`;
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid email profile",
    state,
    prompt: "select_account",
  });

  res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
});

authRouter.get("/google/callback", async (req, res) => {
  const requestOrigin = getRequestOrigin(req);
  const frontendUrl =
    process.env.FRONTEND_URL || requestOrigin || "http://localhost:5173";
  const backendUrl =
    process.env.BACKEND_URL || requestOrigin || "http://localhost:5000";

  try {
    const code = typeof req.query.code === "string" ? req.query.code : "";
    const state = typeof req.query.state === "string" ? req.query.state : "";
    const savedState = req.cookies?.cwm_oauth_state;
    res.clearCookie("cwm_oauth_state");

    if (!code || !state || state !== savedState) {
      res.redirect(`${frontendUrl}/account?error=oauth_state_mismatch`);
      return;
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      res.redirect(`${frontendUrl}/account?error=google_not_configured`);
      return;
    }

    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${backendUrl}/api/auth/google/callback`,
        grant_type: "authorization_code",
      }),
    });

    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenRes.ok || !tokenJson.access_token) {
      res.redirect(`${frontendUrl}/account?error=google_token_failed`);
      return;
    }

    const userInfoRes = await fetch(
      "https://www.googleapis.com/oauth2/v3/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      }
    );
    const profile = (await userInfoRes.json()) as {
      email?: string;
      name?: string;
      picture?: string;
    };

    if (!profile.email) {
      res.redirect(`${frontendUrl}/account?error=google_email_missing`);
      return;
    }

    const email = profile.email.toLowerCase();
    const user = await prisma.user.upsert({
      where: { email },
      update: {
        name: profile.name || undefined,
        image: profile.picture || undefined,
        emailVerified: new Date(),
      },
      create: {
        email,
        name: profile.name || email.split("@")[0],
        image: profile.picture || null,
        emailVerified: new Date(),
      },
    });

    const token = await signUserToken({
      id: user.id,
      email: user.email,
      name: user.name,
    });
    setUserSessionCookie(res, token);

    res.redirect(`${frontendUrl}/account`);
  } catch (err) {
    console.error("GET /api/auth/google/callback error:", err);
    res.redirect(`${frontendUrl}/account?error=google_login_failed`);
  }
});
