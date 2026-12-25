import crypto from "node:crypto";
import type { Request, Response } from "express";
import { SignJWT, jwtVerify } from "jose";

export const USER_COOKIE_NAME = "cwm_user_session";

export interface UserSession {
  id: string;
  email: string;
  name: string | null;
}

function getUserJwtSecret(): Uint8Array {
  const secret =
    process.env.AUTH_JWT_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "dev-fallback-user-secret-change-me";
  return new TextEncoder().encode(secret);
}

export function hashOtp(email: string, code: string): string {
  const secret =
    process.env.AUTH_JWT_SECRET ||
    process.env.NEXTAUTH_SECRET ||
    "dev-otp-secret";
  return crypto
    .createHmac("sha256", secret)
    .update(`${email.toLowerCase()}:${code}`)
    .digest("hex");
}

export async function signUserToken(payload: UserSession): Promise<string> {
  return new SignJWT({
    id: payload.id,
    email: payload.email,
    name: payload.name || null,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getUserJwtSecret());
}

export async function verifyUserToken(
  token: string
): Promise<UserSession | null> {
  try {
    const { payload } = await jwtVerify(token, getUserJwtSecret());
    if (!payload.id || !payload.email) return null;
    return {
      id: String(payload.id),
      email: String(payload.email).toLowerCase(),
      name: payload.name ? String(payload.name) : null,
    };
  } catch {
    return null;
  }
}

export async function getUserSession(req: Request): Promise<UserSession | null> {
  const token = req.cookies?.[USER_COOKIE_NAME];
  if (!token) return null;
  return verifyUserToken(token);
}

export function setUserSessionCookie(res: Response, token: string): void {
  res.cookie(USER_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 30 * 24 * 60 * 60 * 1000,
  });
}

export function clearUserSessionCookie(res: Response): void {
  res.clearCookie(USER_COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
  });
}
