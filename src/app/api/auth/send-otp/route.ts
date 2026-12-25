import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hashOtp } from "@/lib/auth";
import { sendOtpEmail } from "@/lib/email";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { sendOtpSchema } from "@/lib/validation";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const body = await req.json();
    const parsed = sendOtpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid email" },
        { status: 400 }
      );
    }

    const email = parsed.data.email;
    const rl = checkRateLimit(`otp:${ip}:${email}`, 5, 10 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many OTP requests. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = hashOtp(email, code);
    const expiresAt = new Date(Date.now() + 10 * 60_000);

    await prisma.emailOtp.deleteMany({ where: { email } });
    await prisma.emailOtp.create({
      data: {
        email,
        codeHash,
        expiresAt,
      },
    });

    const result = await sendOtpEmail(email, code);
    if (!result.sent && process.env.NODE_ENV === "production") {
      return NextResponse.json(
        { error: "Could not send verification email. Please try Google sign-in or contact support." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      message: "Verification code sent to your email.",
      // In local development without RESEND_API_KEY, expose devOtp only when email wasn't sent & non-prod
      ...(process.env.NODE_ENV !== "production" && !result.sent
        ? { devOtp: code }
        : {}),
    });
  } catch (err) {
    console.error("send-otp error:", err);
    return NextResponse.json(
      { error: "Failed to generate verification code." },
      { status: 500 }
    );
  }
}
